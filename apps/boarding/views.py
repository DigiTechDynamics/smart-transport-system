"""
boarding/views.py
==================
Conductor-facing endpoints.

POST /api/v1/boarding/scan/               → validate and record QR scan
GET  /api/v1/boarding/trips/{id}/manifest/ → passenger manifest for a trip
GET  /api/v1/boarding/trips/{id}/logs/     → scan history for a trip

Frontend (conductor app) integration:
  - Camera scans QR code → extract token string → POST to /scan/
  - Response tells conductor: boarding success or reason for rejection
  - Manifest endpoint loads passenger list (cached in Redis)
"""

from django.db import transaction
from django.utils import timezone
from rest_framework import generics, status, views
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from django.core.cache import cache

from apps.accounts.permissions import IsConductor, IsCompanyAdmin
from apps.bookings.models import Booking, BookingStatus
from apps.tickets.models import Ticket, QRTokenService
from apps.routes.models import Trip
from .models import BoardingLog

import logging
audit_logger = logging.getLogger('audit')


class ScanQRView(views.APIView):
    """
    POST /api/v1/boarding/scan/
    Body: { token: "...", trip_id: "..." }

    The conductor's app sends the raw QR token after scanning.
    trip_id is provided by the conductor app (conductor selects their trip at start of shift).

    Returns:
      success: { result, passenger_name, seat_number, message }
      failure: { result, message }
    """
    permission_classes = [IsAuthenticated, IsConductor]

    def post(self, request):
        token   = request.data.get('token', '').strip()
        trip_id = request.data.get('trip_id')
        conductor = request.user

        if not token or not trip_id:
            return Response(
                {'detail': 'token and trip_id are required.'},
                status=status.HTTP_400_BAD_REQUEST
            )

        # Get trip
        try:
            trip = Trip.objects.select_related('company').get(id=trip_id)
        except Trip.DoesNotExist:
            return Response({'detail': 'Trip not found.'}, status=status.HTTP_404_NOT_FOUND)

        # Multi-tenant: conductor must belong to same company as trip
        if not conductor.is_superadmin and str(conductor.company_id) != str(trip.company_id):
            self._log_scan(trip, None, conductor, BoardingLog.ScanResult.NOT_AUTHORIZED, token)
            return Response(
                {'result': BoardingLog.ScanResult.NOT_AUTHORIZED, 'message': 'Not authorized for this trip.'},
                status=status.HTTP_403_FORBIDDEN
            )

        # --- Validate QR token ---
        try:
            payload = QRTokenService.verify(token)
        except ValueError as e:
            self._log_scan(trip, None, conductor, BoardingLog.ScanResult.INVALID_TOKEN, token, str(e))
            return Response({
                'result': BoardingLog.ScanResult.INVALID_TOKEN,
                'message': f'Invalid QR code: {e}',
            }, status=status.HTTP_400_BAD_REQUEST)

        # Verify token references this trip
        if str(payload.get('tid')) != str(trip_id):
            self._log_scan(trip, None, conductor, BoardingLog.ScanResult.WRONG_TRIP, token)
            return Response({
                'result': BoardingLog.ScanResult.WRONG_TRIP,
                'message': 'This ticket is for a different trip.',
            }, status=status.HTTP_400_BAD_REQUEST)

        # Get booking
        try:
            booking = Booking.objects.select_related('seat', 'passenger').get(
                id=payload.get('bid')
            )
        except Booking.DoesNotExist:
            self._log_scan(trip, None, conductor, BoardingLog.ScanResult.INVALID_TOKEN, token)
            return Response({
                'result': BoardingLog.ScanResult.INVALID_TOKEN,
                'message': 'Booking not found.',
            }, status=status.HTTP_400_BAD_REQUEST)

        # --- Atomic boarding transaction ---
        with transaction.atomic():
            # Re-fetch with lock to prevent concurrent scan race
            booking = Booking.objects.select_for_update().get(id=booking.id)
            ticket  = Ticket.objects.select_for_update().get(booking=booking)

            # Already boarded?
            if booking.status == BookingStatus.BOARDED:
                self._log_scan(trip, booking, conductor, BoardingLog.ScanResult.ALREADY_BOARDED, token)
                return Response({
                    'result':         BoardingLog.ScanResult.ALREADY_BOARDED,
                    'message':        'Passenger has already boarded.',
                    'passenger_name': booking.passenger_name,
                    'seat_number':    booking.seat.seat_number,
                    'boarded_at':     ticket.scanned_at,
                }, status=status.HTTP_409_CONFLICT)

            # Booking must be CONFIRMED
            if booking.status != BookingStatus.CONFIRMED:
                self._log_scan(trip, booking, conductor, BoardingLog.ScanResult.BOOKING_NOT_VALID, token)
                return Response({
                    'result':  BoardingLog.ScanResult.BOOKING_NOT_VALID,
                    'message': f'Booking is not valid for boarding (status: {booking.status}).',
                }, status=status.HTTP_400_BAD_REQUEST)

            # Ticket expired?
            if not ticket.is_valid:
                self._log_scan(trip, booking, conductor, BoardingLog.ScanResult.TICKET_EXPIRED, token)
                return Response({
                    'result':  BoardingLog.ScanResult.TICKET_EXPIRED,
                    'message': 'Ticket has expired.',
                }, status=status.HTTP_400_BAD_REQUEST)

            # --- All checks passed: BOARD the passenger ---
            booking.transition_to(BookingStatus.BOARDED)
            booking.save()

            ticket.is_scanned = True
            ticket.scanned_at = timezone.now()
            ticket.save()

            log = self._log_scan(trip, booking, conductor, BoardingLog.ScanResult.SUCCESS, token)

        audit_logger.info(
            f'PASSENGER_BOARDED booking={booking.id} trip={trip_id} '
            f'seat={booking.seat.seat_number} conductor={conductor.id}'
        )

        return Response({
            'result':         BoardingLog.ScanResult.SUCCESS,
            'message':        'Boarding successful. Welcome aboard!',
            'passenger_name': booking.passenger_name,
            'seat_number':    booking.seat.seat_number,
            'booking_ref':    booking.reference,
        })

    def _log_scan(self, trip, booking, conductor, result, token, notes=''):
        return BoardingLog.objects.create(
            trip          = trip,
            booking       = booking,
            conductor     = conductor,
            result        = result,
            notes         = notes,
            token_preview = token[:80],
        )


class TripManifestView(views.APIView):
    """
    GET /api/v1/boarding/trips/{trip_id}/manifest/

    Returns list of all confirmed passengers for a trip.
    Used by conductor to review expected passengers.
    Results cached in Redis for 5 minutes (busted on booking confirmation).

    Frontend: Display as a searchable table on conductor's tablet.
    """
    permission_classes = [IsAuthenticated, IsConductor]

    def get(self, request, trip_id):
        # Multi-tenant check
        try:
            trip = Trip.objects.select_related('route', 'company').get(id=trip_id)
        except Trip.DoesNotExist:
            return Response({'detail': 'Trip not found.'}, status=status.HTTP_404_NOT_FOUND)

        conductor = request.user
        if not conductor.is_superadmin and str(conductor.company_id) != str(trip.company_id):
            return Response({'detail': 'Not authorized.'}, status=status.HTTP_403_FORBIDDEN)

        # Try cache first
        cache_key = f'manifest:{trip_id}'
        cached = cache.get(cache_key)
        if cached:
            return Response(cached)

        bookings = Booking.objects.filter(
            trip=trip,
            status__in=[BookingStatus.CONFIRMED, BookingStatus.BOARDED]
        ).select_related('seat', 'passenger').order_by('seat__position')

        manifest = {
            'trip_id':     str(trip_id),
            'route':       f'{trip.route.origin} → {trip.route.destination}',
            'departure':   trip.departure_time.isoformat(),
            'total_booked': bookings.count(),
            'passengers': [
                {
                    'booking_ref':  b.reference,
                    'seat_number':  b.seat.seat_number,
                    'name':         b.passenger_name,
                    'email':        b.passenger_email,
                    'phone':        b.passenger_phone,
                    'status':       b.status,
                }
                for b in bookings
            ]
        }

        cache.set(cache_key, manifest, timeout=300)  # 5-min cache
        return Response(manifest)


class TripBoardingLogsView(generics.ListAPIView):
    """
    GET /api/v1/boarding/trips/{trip_id}/logs/
    Scan history for a trip (admin/conductor only).
    """
    permission_classes = [IsAuthenticated, IsConductor]

    def get_queryset(self):
        trip_id = self.kwargs['trip_id']
        return BoardingLog.objects.filter(trip_id=trip_id).select_related(
            'booking', 'conductor'
        ).order_by('-scanned_at')

    def list(self, request, *args, **kwargs):
        qs = self.get_queryset()
        data = [
            {
                'id':           str(log.id),
                'result':       log.result,
                'conductor':    log.conductor.get_full_name(),
                'booking_ref':  log.booking.reference if log.booking else None,
                'scanned_at':   log.scanned_at,
                'notes':        log.notes,
            }
            for log in qs
        ]
        return Response({'count': len(data), 'logs': data})
