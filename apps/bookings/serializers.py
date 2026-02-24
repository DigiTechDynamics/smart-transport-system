"""
bookings/serializers.py
========================
"""

from rest_framework import serializers
from .models import Booking, SeatLock
from apps.routes.serializers import TripListSerializer
from apps.companies.serializers import SeatSerializer


class SeatLockRequestSerializer(serializers.Serializer):
    trip_id = serializers.UUIDField()
    seat_id = serializers.UUIDField()


class CreateBookingSerializer(serializers.Serializer):
    trip_id = serializers.UUIDField()
    seat_id = serializers.UUIDField()


class BookingSerializer(serializers.ModelSerializer):
    """
    Full booking detail.
    Frontend: use this for booking confirmation screen and "My Bookings" list.
    ticket_url is populated after payment confirmation (async generation).
    """

    origin      = serializers.CharField(source='trip.route.origin', read_only=True)
    destination = serializers.CharField(source='trip.route.destination', read_only=True)
    departure_time = serializers.DateTimeField(source='trip.departure_time', read_only=True)
    seat_number = serializers.CharField(source='seat.seat_number', read_only=True)
    company_name = serializers.CharField(source='company.name', read_only=True)
    ticket_url  = serializers.SerializerMethodField()

    class Meta:
        model = Booking
        fields = [
            'id', 'reference', 'company_name',
            'origin', 'destination', 'departure_time',
            'seat_number', 'passenger_name', 'passenger_email',
            'total_price', 'currency', 'status',
            'ticket_url', 'created_at', 'confirmed_at',
        ]

    def get_ticket_url(self, obj):
        """Return ticket download URL if ticket has been generated."""
        try:
            return obj.ticket.get_download_url()
        except Exception:
            return None
