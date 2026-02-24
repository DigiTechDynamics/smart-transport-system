"""
bookings/views.py
==================
Booking endpoints.

Frontend integration notes:
  POST /api/v1/bookings/lock/           → lock a seat (step 1)
  POST /api/v1/bookings/               → create booking (step 2)
  GET  /api/v1/bookings/               → list own bookings
  GET  /api/v1/bookings/{id}/          → booking detail
  POST /api/v1/bookings/{id}/cancel/   → cancel booking

Rate limiting on booking endpoints to prevent abuse.
"""

import logging
from rest_framework import generics, status, views
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from django_ratelimit.decorators import ratelimit
from django.utils.decorators import method_decorator

from apps.accounts.permissions import IsCompanyAdmin
from apps.companies.models import Seat
from apps.routes.models import Trip
from .models import Booking, BookingStatus
from .booking_engine import BookingEngine, BookingEngineError
from .seat_lock import SeatAlreadyLockedError, SeatAlreadyBookedError
from .serializers import BookingSerializer, SeatLockRequestSerializer, CreateBookingSerializer

logger = logging.getLogger('apps.bookings')


@method_decorator(ratelimit(key='user', rate='20/h', method='POST', block=True), name='post')
class SeatLockView(views.APIView):
    """
    POST /api/v1/bookings/lock/
    Body: { trip_id, seat_id }
    Response: { lock_id, expires_at, seat, trip }

    Step 1 of booking flow. Holds the seat for SEAT_LOCK_TTL_SECONDS.
    Frontend: Show countdown timer to user.
    """
    permission_classes = [IsAuthenticated]

    def post(self, request):
        serializer = SeatLockRequestSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        trip_id = serializer.validated_data['trip_id']
        seat_id = serializer.validated_data['seat_id']

        try:
            trip = Trip.objects.select_related('bus', 'company').get(id=trip_id)
        except Trip.DoesNotExist:
            return Response({'detail': 'Trip not found.'}, status=status.HTTP_404_NOT_FOUND)

        try:
            seat = Seat.objects.get(id=seat_id, bus=trip.bus, is_active=True)
        except Seat.DoesNotExist:
            return Response({'detail': 'Seat not found on this trip.'}, status=status.HTTP_404_NOT_FOUND)

        engine = BookingEngine()
        try:
            lock = engine.lock_seat(trip, seat, request.user)
        except SeatAlreadyLockedError as e:
            return Response({'detail': str(e)}, status=status.HTTP_409_CONFLICT)
        except SeatAlreadyBookedError as e:
            return Response({'detail': str(e)}, status=status.HTTP_409_CONFLICT)
        except BookingEngineError as e:
            return Response({'detail': str(e)}, status=status.HTTP_400_BAD_REQUEST)

        return Response({
            'lock_id':    str(lock.id),
            'trip_id':    str(trip_id),
            'seat_id':    str(seat_id),
            'seat_number': seat.seat_number,
            'expires_at': lock.expires_at.isoformat(),
            'price':      str(trip.price),
            'currency':   trip.currency,
        }, status=status.HTTP_201_CREATED)


@method_decorator(ratelimit(key='user', rate='20/h', method='POST', block=True), name='post')
class BookingCreateView(views.APIView):
    """
    POST /api/v1/bookings/
    Body: { trip_id, seat_id }
    Response: Booking detail with payment initiation URL

    Step 2 of booking flow. Creates PENDING booking.
    Returns payment_url for frontend to redirect user to payment gateway.
    """
    permission_classes = [IsAuthenticated]

    def post(self, request):
        serializer = CreateBookingSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        trip_id = serializer.validated_data['trip_id']
        seat_id = serializer.validated_data['seat_id']

        try:
            trip = Trip.objects.select_related('bus', 'company').get(id=trip_id)
            seat = Seat.objects.get(id=seat_id)
        except (Trip.DoesNotExist, Seat.DoesNotExist) as e:
            return Response({'detail': str(e)}, status=status.HTTP_404_NOT_FOUND)

        engine = BookingEngine()
        try:
            booking = engine.create_booking(trip, seat, request.user)
        except BookingEngineError as e:
            return Response({'detail': str(e)}, status=status.HTTP_400_BAD_REQUEST)

        # Initiate payment (returns redirect URL for frontend)
        from apps.payments.gateway import PaymentGateway
        gateway = PaymentGateway(trip.company)
        payment_data = gateway.initiate_payment(booking)

        return Response({
            'booking': BookingSerializer(booking).data,
            'payment_url':   payment_data.get('redirect_url'),
            'payment_ref':   payment_data.get('payment_reference'),
        }, status=status.HTTP_201_CREATED)


class BookingListView(generics.ListAPIView):
    """
    GET /api/v1/bookings/?status=CONFIRMED
    Lists the authenticated user's bookings.
    Admins see all bookings for their company.
    """
    permission_classes = [IsAuthenticated]
    serializer_class = BookingSerializer

    def get_queryset(self):
        user = self.request.user
        qs = Booking.objects.select_related(
            'trip__route', 'trip__bus', 'seat', 'company'
        ).order_by('-created_at')

        if user.is_company_admin or user.is_superadmin:
            if not user.is_superadmin:
                qs = qs.filter(company=user.company)
        else:
            qs = qs.filter(passenger=user)

        # Filters
        status_filter = self.request.query_params.get('status')
        trip_id = self.request.query_params.get('trip_id')
        if status_filter:
            qs = qs.filter(status=status_filter)
        if trip_id:
            qs = qs.filter(trip_id=trip_id)

        return qs


class BookingDetailView(generics.RetrieveAPIView):
    """GET /api/v1/bookings/{id}/ — booking detail."""
    permission_classes = [IsAuthenticated]
    serializer_class = BookingSerializer

    def get_queryset(self):
        user = self.request.user
        qs = Booking.objects.select_related('trip__route', 'trip__bus', 'seat', 'company')
        if user.is_company_admin or user.is_superadmin:
            if not user.is_superadmin:
                return qs.filter(company=user.company)
            return qs.all()
        return qs.filter(passenger=user)


class BookingCancelView(views.APIView):
    """
    POST /api/v1/bookings/{id}/cancel/
    Passengers can cancel; admins can cancel any booking in their company.
    """
    permission_classes = [IsAuthenticated]

    def post(self, request, pk):
        user = request.user
        try:
            if user.is_company_admin or user.is_superadmin:
                booking = Booking.objects.get(id=pk)
                if not user.is_superadmin and str(booking.company_id) != str(user.company_id):
                    return Response({'detail': 'Not authorized.'}, status=status.HTTP_403_FORBIDDEN)
            else:
                booking = Booking.objects.get(id=pk, passenger=user)
        except Booking.DoesNotExist:
            return Response({'detail': 'Booking not found.'}, status=status.HTTP_404_NOT_FOUND)

        engine = BookingEngine()
        try:
            booking = engine.cancel_booking(booking, cancelled_by=str(user.id))
        except (BookingEngineError, ValueError) as e:
            return Response({'detail': str(e)}, status=status.HTTP_400_BAD_REQUEST)

        return Response(BookingSerializer(booking).data)
