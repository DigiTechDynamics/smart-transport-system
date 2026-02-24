"""
bookings/booking_engine.py
===========================
BookingEngine: Encapsulates all transactional booking logic.

This is the most critical module — all seat allocation goes through here.
Never bypass this class and write to Booking/Trip directly.

Concurrency guarantee:
  select_for_update() on Trip prevents race conditions where two users
  simultaneously book the last seat. PostgreSQL row-level lock ensures
  only one transaction succeeds; the other gets a serialization error.

Flow:
  1. acquire_lock()     → SeatLockManager.acquire_lock()
  2. create_booking()   → DB transaction: create Booking(PENDING)
  3. confirm_booking()  → DB transaction (called from payment webhook):
       - select_for_update() on Trip
       - verify seat not already booked
       - decrement available_seats
       - transition Booking to CONFIRMED
       - release SeatLock
       - trigger async ticket generation
"""

import logging
from django.db import transaction
from django.utils import timezone

from .models import Booking, BookingStatus, SeatLock
from .seat_lock import SeatLockManager, SeatAlreadyLockedError, SeatAlreadyBookedError, SeatLockError

logger = logging.getLogger('apps.bookings')
audit_logger = logging.getLogger('audit')


class BookingEngineError(Exception):
    pass


class BookingEngine:
    """
    Stateless service class for booking operations.
    Instantiate per-request; thread safe.
    """

    def __init__(self):
        self.lock_manager = SeatLockManager()

    # ------------------------------------------------------------------ #
    # Step 1: Lock a seat                                                  #
    # ------------------------------------------------------------------ #

    def lock_seat(self, trip, seat, user):
        """
        Temporarily reserve a seat for the authenticated user.
        Returns SeatLock record on success.

        Raises:
          SeatAlreadyLockedError: seat held by another user
          SeatAlreadyBookedError: seat already confirmed/boarded
          BookingEngineError: trip not bookable
        """
        # Guard: trip must accept bookings
        if not trip.is_bookable:
            raise BookingEngineError(
                f'Trip {trip.id} is not accepting bookings '
                f'(status={trip.status}, available={trip.available_seats})'
            )

        # Guard: seat must belong to trip's bus
        if str(seat.bus_id) != str(trip.bus_id):
            raise BookingEngineError('Seat does not belong to this trip\'s bus.')

        # Guard: seat must not already be confirmed-booked for this trip
        already_booked = Booking.objects.filter(
            trip=trip,
            seat=seat,
            status__in=[
                BookingStatus.CONFIRMED,
                BookingStatus.BOARDED,
                BookingStatus.COMPLETED,
            ]
        ).exists()
        if already_booked:
            raise SeatAlreadyBookedError(f'Seat {seat.seat_number} is already booked.')

        # Acquire Redis lock (raises SeatAlreadyLockedError if taken)
        self.lock_manager.acquire_lock(trip.id, seat.id, user.id)

        audit_logger.info(
            f'SEAT_LOCK_ACQUIRED trip={trip.id} seat={seat.seat_number} user={user.id}'
        )

        # Return DB lock record
        return SeatLock.objects.get(trip=trip, seat=seat)

    # ------------------------------------------------------------------ #
    # Step 2: Create a pending booking                                     #
    # ------------------------------------------------------------------ #

    def create_booking(self, trip, seat, user):
        """
        Create a PENDING booking. Must be called AFTER lock_seat().
        The booking is NOT confirmed until payment webhook fires.

        Returns: Booking instance
        """
        # Verify user still holds the lock
        if not self.lock_manager.verify_lock(trip.id, seat.id, user.id):
            raise BookingEngineError(
                'Seat lock has expired. Please select the seat again.'
            )

        with transaction.atomic():
            # Generate unique reference (retry on collision — extremely rare)
            for _ in range(5):
                reference = Booking.generate_reference()
                if not Booking.objects.filter(reference=reference).exists():
                    break
            else:
                raise BookingEngineError('Failed to generate unique booking reference.')

            booking = Booking.objects.create(
                reference       = reference,
                company         = trip.company,
                trip            = trip,
                seat            = seat,
                passenger       = user,
                passenger_name  = user.get_full_name(),
                passenger_email = user.email,
                passenger_phone = user.phone,
                total_price     = trip.price,
                currency        = trip.currency,
                status          = BookingStatus.PENDING,
            )

        audit_logger.info(
            f'BOOKING_CREATED id={booking.id} ref={booking.reference} '
            f'trip={trip.id} seat={seat.seat_number} passenger={user.id}'
        )
        return booking

    # ------------------------------------------------------------------ #
    # Step 3: Confirm booking (called from payment webhook handler)        #
    # ------------------------------------------------------------------ #

    def confirm_booking(self, booking):
        """
        Atomically confirm a booking after successful payment.

        Uses select_for_update() to prevent concurrent confirms on same trip.
        This is the ONLY path by which a booking becomes CONFIRMED.

        Returns: confirmed Booking instance
        """
        from apps.routes.models import Trip

        with transaction.atomic():
            # Lock the trip row to prevent concurrent seat allocation
            trip = Trip.objects.select_for_update().get(id=booking.trip_id)

            # Re-fetch booking inside transaction for fresh state
            booking = Booking.objects.select_for_update().get(id=booking.id)

            # Guard: booking must be in PAYMENT_PROCESSING state
            if booking.status != BookingStatus.PAYMENT_PROCESSING:
                raise BookingEngineError(
                    f'Cannot confirm booking in state: {booking.status}'
                )

            # Guard: seat must not have been booked by someone else
            conflicting = Booking.objects.filter(
                trip=trip,
                seat_id=booking.seat_id,
                status__in=[BookingStatus.CONFIRMED, BookingStatus.BOARDED, BookingStatus.COMPLETED]
            ).exclude(id=booking.id).exists()

            if conflicting:
                # Another booking snuck in — fail this one
                booking.transition_to(BookingStatus.FAILED)
                booking.notes = 'Seat confirmed by another booking during payment processing.'
                booking.save()
                raise BookingEngineError(
                    'Seat was booked by another passenger. Payment will be refunded.'
                )

            # Guard: trip still has seats
            if trip.available_seats <= 0:
                booking.transition_to(BookingStatus.FAILED)
                booking.save()
                raise BookingEngineError('No available seats on trip.')

            # All checks passed — confirm the booking
            booking.transition_to(BookingStatus.CONFIRMED)
            booking.save()

            # Decrement trip seat count atomically
            trip.available_seats = max(0, trip.available_seats - 1)
            trip.save(update_fields=['available_seats', 'updated_at'])

            # Release seat lock (no longer needed)
            try:
                self.lock_manager.release_lock(trip.id, booking.seat_id, booking.passenger_id)
            except SeatLockError:
                pass  # Lock may have already expired; that's OK

        # Trigger async ticket generation (outside transaction for performance)
        from apps.tickets.tasks import generate_ticket_async
        generate_ticket_async.delay(str(booking.id))

        audit_logger.info(
            f'BOOKING_CONFIRMED id={booking.id} ref={booking.reference} '
            f'trip={trip.id} seat_id={booking.seat_id}'
        )
        return booking

    # ------------------------------------------------------------------ #
    # Cancellation                                                         #
    # ------------------------------------------------------------------ #

    def cancel_booking(self, booking, cancelled_by):
        """
        Cancel a CONFIRMED booking (admin or passenger within policy).
        Restores the seat to available inventory.
        """
        from apps.routes.models import Trip

        with transaction.atomic():
            trip = Trip.objects.select_for_update().get(id=booking.trip_id)
            booking = Booking.objects.select_for_update().get(id=booking.id)

            booking.transition_to(BookingStatus.CANCELLED)
            booking.notes = f'Cancelled by {cancelled_by}'
            booking.save()

            # Restore seat count
            trip.available_seats = min(trip.total_seats, trip.available_seats + 1)
            trip.save(update_fields=['available_seats', 'updated_at'])

        audit_logger.info(
            f'BOOKING_CANCELLED id={booking.id} ref={booking.reference} by={cancelled_by}'
        )
        return booking
