"""
routes/serializers.py + views.py combined for brevity.
Actual project should split into separate files.

Frontend integration notes:
  GET /api/v1/routes/?origin=Harare&destination=Bulawayo  → route search
  GET /api/v1/routes/trips/?route={id}&date=2024-03-15    → available trips
  GET /api/v1/routes/trips/{id}/seats/                    → seat availability map
"""

from rest_framework import serializers
from .models import Route, Trip
from apps.companies.serializers import BusSerializer


# ========================
# SERIALIZERS
# ========================

class RouteSerializer(serializers.ModelSerializer):
    company_name = serializers.CharField(source='company.name', read_only=True)

    class Meta:
        model  = Route
        fields = [
            'id', 'company', 'company_name', 'origin', 'destination',
            'distance_km', 'duration_minutes', 'description', 'is_active', 'created_at',
        ]
        read_only_fields = ['id', 'company', 'created_at']


class TripListSerializer(serializers.ModelSerializer):
    """Compact trip data for search results."""
    origin      = serializers.CharField(source='route.origin', read_only=True)
    destination = serializers.CharField(source='route.destination', read_only=True)
    company_name = serializers.CharField(source='company.name', read_only=True)
    is_bookable = serializers.BooleanField(read_only=True)

    class Meta:
        model  = Trip
        fields = [
            'id', 'company', 'company_name', 'origin', 'destination',
            'departure_time', 'arrival_time', 'price', 'currency',
            'status', 'available_seats', 'total_seats', 'is_bookable',
        ]


class TripDetailSerializer(serializers.ModelSerializer):
    """Full trip detail including bus info."""
    route  = RouteSerializer(read_only=True)
    origin = serializers.CharField(source='route.origin', read_only=True)
    destination = serializers.CharField(source='route.destination', read_only=True)
    is_bookable = serializers.BooleanField(read_only=True)

    class Meta:
        model  = Trip
        fields = [
            'id', 'company', 'route', 'bus', 'origin', 'destination',
            'departure_time', 'arrival_time', 'price', 'currency',
            'status', 'available_seats', 'total_seats', 'is_bookable',
            'notes', 'created_at',
        ]
        read_only_fields = ['id', 'company', 'available_seats', 'total_seats', 'created_at']


class TripWriteSerializer(serializers.ModelSerializer):
    """Used for creating/updating trips (admin only)."""

    class Meta:
        model = Trip
        fields = [
            'route', 'bus', 'departure_time', 'arrival_time',
            'price', 'currency', 'status', 'notes',
        ]

    def validate(self, attrs):
        # Bus must belong to same company as route
        bus   = attrs.get('bus', getattr(self.instance, 'bus', None))
        route = attrs.get('route', getattr(self.instance, 'route', None))

        if bus and route:
            if str(bus.company_id) != str(route.company_id):
                raise serializers.ValidationError(
                    'Bus and Route must belong to the same company.'
                )

        # Departure must be in the future
        departure = attrs.get('departure_time')
        if departure:
            from django.utils import timezone
            if departure <= timezone.now():
                raise serializers.ValidationError(
                    {'departure_time': 'Departure time must be in the future.'}
                )

        return attrs
