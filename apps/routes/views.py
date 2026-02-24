"""
routes/views.py
================
Route and Trip management + public search endpoints.

Key endpoint: GET /api/v1/routes/trips/{id}/seats/
  Returns all seats annotated with status: AVAILABLE | LOCKED | BOOKED
  Frontend uses this to render the interactive seat picker.
"""

import logging
from django.db import models
from django.utils import timezone
from django.utils.dateparse import parse_date
from rest_framework import generics, filters, status
from rest_framework.permissions import IsAuthenticated, AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounts.permissions import IsCompanyAdmin, IsSameCompany
from apps.companies.models import Seat
from apps.companies.serializers import SeatSerializer
from .models import Route, Trip
from .serializers import (
    RouteSerializer, TripListSerializer, TripDetailSerializer, TripWriteSerializer
)

logger = logging.getLogger('apps.routes')


# ---------- Routes ----------

class RouteListCreateView(generics.ListCreateAPIView):
    """
    GET  (public): Search routes by origin/destination.
    POST (admin):  Create new route for own company.
    """
    serializer_class = RouteSerializer
    filter_backends = [filters.SearchFilter]
    search_fields   = ['origin', 'destination']

    def get_permissions(self):
        if self.request.method == 'POST':
            return [IsAuthenticated(), IsCompanyAdmin()]
        return [AllowAny()]

    def get_queryset(self):
        qs = Route.objects.filter(is_active=True).select_related('company')
        origin = self.request.query_params.get('origin')
        destination = self.request.query_params.get('destination')
        company_id = self.request.query_params.get('company_id')

        if origin:
            qs = qs.filter(origin__icontains=origin)
        if destination:
            qs = qs.filter(destination__icontains=destination)
        if company_id:
            qs = qs.filter(company_id=company_id)

        return qs.order_by('origin', 'destination')

    def perform_create(self, serializer):
        user = self.request.user
        company = user.company if not user.is_superadmin else None
        if not company:
            company_id = self.request.data.get('company')
            from apps.companies.models import Company
            company = Company.objects.get(id=company_id)
        serializer.save(company=company)


class RouteDetailView(generics.RetrieveUpdateDestroyAPIView):
    permission_classes = [IsAuthenticated, IsCompanyAdmin, IsSameCompany]
    serializer_class = RouteSerializer

    def get_queryset(self):
        if self.request.user.is_superadmin:
            return Route.objects.all()
        return Route.objects.filter(company=self.request.user.company)


# ---------- Trips ----------

class TripListCreateView(generics.ListCreateAPIView):
    """
    GET  (public): Search available trips.
                   Query params: route, origin, destination, date, company_id
    POST (admin):  Schedule a new trip.
    """

    def get_permissions(self):
        if self.request.method == 'POST':
            return [IsAuthenticated(), IsCompanyAdmin()]
        return [AllowAny()]

    def get_serializer_class(self):
        if self.request.method == 'POST':
            return TripWriteSerializer
        return TripListSerializer

    def get_queryset(self):
        qs = Trip.objects.select_related('route', 'bus', 'company').filter(
            status__in=[Trip.Status.SCHEDULED, Trip.Status.BOARDING],
            departure_time__gt=timezone.now(),
        )

        # Filters from query params
        origin      = self.request.query_params.get('origin')
        destination = self.request.query_params.get('destination')
        company_id  = self.request.query_params.get('company_id')
        date_str    = self.request.query_params.get('date')
        route_id    = self.request.query_params.get('route')

        if origin:
            qs = qs.filter(route__origin__icontains=origin)
        if destination:
            qs = qs.filter(route__destination__icontains=destination)
        if company_id:
            qs = qs.filter(company_id=company_id)
        if route_id:
            qs = qs.filter(route_id=route_id)
        if date_str:
            date = parse_date(date_str)
            if date:
                qs = qs.filter(departure_time__date=date)

        # Admin sees their own trips regardless of status
        user = self.request.user
        if user.is_authenticated and user.is_company_admin:
            return Trip.objects.select_related('route', 'bus', 'company').filter(
                company=user.company
            ).order_by('departure_time')

        return qs.filter(available_seats__gt=0).order_by('departure_time')

    def perform_create(self, serializer):
        user = self.request.user
        company = user.company if not user.is_superadmin else serializer.validated_data['route'].company
        trip = serializer.save(company=company)
        logger.info(f'TRIP_CREATED id={trip.id} by={user.id}')


class TripDetailView(generics.RetrieveUpdateDestroyAPIView):
    """
    GET (public):  Trip detail for booking confirmation screen.
    PUT (admin):   Update trip info (price, notes, status).
    DELETE (admin): Cancel trip.
    """

    def get_permissions(self):
        if self.request.method in ['PUT', 'PATCH', 'DELETE']:
            return [IsAuthenticated(), IsCompanyAdmin()]
        return [AllowAny()]

    def get_serializer_class(self):
        if self.request.method in ['PUT', 'PATCH']:
            return TripWriteSerializer
        return TripDetailSerializer

    def get_queryset(self):
        return Trip.objects.select_related('route', 'bus', 'company').all()

    def perform_destroy(self, instance):
        instance.status = Trip.Status.CANCELLED
        instance.save()
        logger.info(f'TRIP_CANCELLED id={instance.id}')


class TripSeatAvailabilityView(APIView):
    """
    GET /api/v1/routes/trips/{trip_id}/seats/

    Returns all seats for the trip's bus, annotated with:
      status: AVAILABLE | LOCKED | BOOKED

    Frontend: render seat picker grid.
    Locked seats (held by another user's active SeatLock) show as LOCKED.
    Booked seats (confirmed booking) show as BOOKED.
    Available seats are selectable.

    Performance: uses Redis-cached seat locks + single DB query for bookings.
    """
    permission_classes = [AllowAny]

    def get(self, request, trip_id):
        try:
            trip = Trip.objects.select_related('bus').get(id=trip_id)
        except Trip.DoesNotExist:
            return Response({'detail': 'Trip not found.'}, status=status.HTTP_404_NOT_FOUND)

        # Get all seats for this bus
        seats = Seat.objects.filter(bus=trip.bus, is_active=True).order_by('position')

        # Get confirmed bookings for this trip
        from apps.bookings.models import Booking, BookingStatus
        booked_seat_ids = set(
            Booking.objects.filter(
                trip=trip,
                status__in=[BookingStatus.CONFIRMED, BookingStatus.BOARDED, BookingStatus.COMPLETED]
            ).values_list('seat_id', flat=True)
        )

        # Get active seat locks from Redis
        from apps.bookings.seat_lock import SeatLockManager
        lock_manager = SeatLockManager()
        locked_seat_ids = set(lock_manager.get_locked_seats(trip_id))

        # Build response
        seat_data = []
        for seat in seats:
            seat_id_str = str(seat.id)
            if seat.id in booked_seat_ids:
                seat_status = 'BOOKED'
            elif seat_id_str in locked_seat_ids:
                seat_status = 'LOCKED'
                # Don't reveal who has the lock, but show if current user holds it
                lock_holder = lock_manager.get_lock_holder(trip_id, seat_id_str)
                if request.user.is_authenticated and lock_holder == str(request.user.id):
                    seat_status = 'HELD'  # Current user's own lock
            else:
                seat_status = 'AVAILABLE'

            seat_data.append({
                **SeatSerializer(seat).data,
                'status': seat_status,
            })

        return Response({
            'trip_id':    str(trip_id),
            'total':      len(seat_data),
            'available':  trip.available_seats,
            'seats':      seat_data,
        })
