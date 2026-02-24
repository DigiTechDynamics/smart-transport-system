"""
bookings/models.py
===================
Core booking engine models.

SeatLock:   Temporary Redis-backed hold while user completes payment.
            TTL = SEAT_LOCK_TTL_SECONDS (default 10 min).
Booking:    Confirmed or pending ticket purchase.
            Strict state machine: PENDING → PAYMENT_PROCESSING → CONFIRMED →
            BOARDED → COMPLETED (or FAILED / CANCELLED).

Critical concurrency design:
  1. User selects seat → SeatLock created (Redis + DB record)
  2. User initiates payment → Booking created (PENDING)
  3. Payment webhook arrives → transaction.atomic() + select_for_update():
       - Verify lock still valid
       - Decrement trip.available_seats
       - Set booking CONFIRMED
       - Create Ticket
  4. Lock record deleted; seat now BOOKED in perpetuity

Indexes are tuned for:
  - seat + trip lookups (double booking prevention)
  - company + status (admin dashboard queries)
  - user + status (passenger booking history)
"""

import uuid
from django.db import models
from django.utils import timezone
from django.conf import settings


class BookingStatus(models.TextChoices):
    PENDING            = 'PENDING',            'Pending Payment'
    PAYMENT_PROCESSING = 'PAYMENT_PROCESSING', 'Payment Processing'
    CONFIRMED          = 'CONFIRMED',          'Confirmed'
    BOARDED            = 'BOARDED',            'Boarded'
    COMPLETED          = 'COMPLETED',          'Completed'
    FAILED             = 'FAILED',             'Payment Failed'
    CANCELLED          = 'CANCELLED',          'Cancelled'


# Valid transitions: from_state → set of allowed to_states
BOOKING_TRANSITIONS = {
    BookingStatus.PENDING:            {BookingStatus.PAYMENT_PROCESSING, BookingStatus.FAILED},
    BookingStatus.PAYMENT_PROCESSING: {BookingStatus.CONFIRMED, BookingStatus.FAILED},
    BookingStatus.CONFIRMED:          {BookingStatus.BOARDED, BookingStatus.CANCELLED},
    BookingStatus.BOARDED:            {BookingStatus.COMPLETED},
    BookingStatus.COMPLETED:          set(),
    BookingStatus.FAILED:             set(),
    BookingStatus.CANCELLED:          set(),
}


class SeatLock(models.Model):
    """
    Temporary seat reservation during payment flow.
    DB record mirrors Redis lock for durability and audit.
    Expired locks are cleaned up by Celery task (bookings.tasks.cleanup_expired_locks).

    Constraint: One active lock per (trip, seat) at a time.
    """

    id         = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    trip       = models.ForeignKey('routes.Trip', on_delete=models.CASCADE, related_name='seat_locks')
    seat       = models.ForeignKey('companies.Seat', on_delete=models.CASCADE, related_name='locks')
    user       = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='seat_locks')
    locked_at  = models.DateTimeField(default=timezone.now)
    expires_at = models.DateTimeField(db_index=True)

    class Meta:
        db_table = 'bookings_seat_lock'
        # Enforce one active lock per seat per trip at DB level
        unique_together = [['trip', 'seat']]
        indexes = [
            models.Index(fields=['expires_at']),
            models.Index(fields=['user', 'trip']),
        ]

    def __str__(self):
        return f'Lock: seat {self.seat.seat_number} trip {self.trip_id} by {self.user_id}'

    @property
    def is_expired(self):
        return timezone.now() >= self.expires_at


class Booking(models.Model):
    """
    A booking record linking a passenger to a specific seat on a trip.

    reference:  Human-readable booking reference (e.g. "ST-20240315-XKJP")
    total_price: Snapshot of price at booking time (not affected by later price changes)
    """

    id         = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    reference  = models.CharField(max_length=30, unique=True, db_index=True)

    # Core relations
    company    = models.ForeignKey('companies.Company', on_delete=models.PROTECT, related_name='bookings', db_index=True)
    trip       = models.ForeignKey('routes.Trip', on_delete=models.PROTECT, related_name='bookings')
    seat       = models.ForeignKey('companies.Seat', on_delete=models.PROTECT, related_name='bookings')
    passenger  = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name='bookings')

    # Passenger info snapshot (denormalized in case user changes profile)
    passenger_name  = models.CharField(max_length=200)
    passenger_email = models.EmailField()
    passenger_phone = models.CharField(max_length=20, blank=True)

    # Pricing snapshot
    total_price = models.DecimalField(max_digits=10, decimal_places=2)
    currency    = models.CharField(max_length=3, default='USD')

    # State machine
    status = models.CharField(
        max_length=25,
        choices=BookingStatus.choices,
        default=BookingStatus.PENDING,
        db_index=True,
    )

    # Metadata
    notes      = models.TextField(blank=True)
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)
    updated_at = models.DateTimeField(auto_now=True)
    confirmed_at = models.DateTimeField(null=True, blank=True)
    cancelled_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        db_table = 'bookings_booking'
        # Critical: prevent double-booking at DB level
        unique_together = [['trip', 'seat']]
        indexes = [
            models.Index(fields=['company', 'status', 'created_at']),
            models.Index(fields=['passenger', 'status']),
            models.Index(fields=['trip', 'status']),
            models.Index(fields=['reference']),
        ]

    def __str__(self):
        return f'Booking {self.reference} ({self.status})'

    def transition_to(self, new_status):
        """
        Enforce state machine transitions.
        Raises ValueError if transition is not allowed.
        Always use this method instead of setting status directly.
        """
        allowed = BOOKING_TRANSITIONS.get(self.status, set())
        if new_status not in allowed:
            raise ValueError(
                f'Invalid booking transition: {self.status} → {new_status}. '
                f'Allowed: {allowed}'
            )
        self.status = new_status
        if new_status == BookingStatus.CONFIRMED:
            self.confirmed_at = timezone.now()
        elif new_status in (BookingStatus.CANCELLED, BookingStatus.FAILED):
            self.cancelled_at = timezone.now()
        return self

    @classmethod
    def generate_reference(cls):
        """Generate human-readable booking reference: ST-YYYYMMDD-XXXX."""
        import random
        import string
        suffix = ''.join(random.choices(string.ascii_uppercase + string.digits, k=6))
        date_part = timezone.now().strftime('%Y%m%d')
        return f'ST-{date_part}-{suffix}'
