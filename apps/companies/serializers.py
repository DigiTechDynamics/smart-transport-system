"""
companies/serializers.py
=========================
Serializers for Company, Bus, and Seat.

Frontend integration notes:
  - CompanySerializer: public-facing info for booking UI (name, logo)
  - BusSerializer: fleet management (admin only)
  - SeatSerializer: seat map for trip seat selection UI
    Frontend renders seat grid using `position`, `deck`, `is_window` fields.
"""

from rest_framework import serializers
from .models import Company, Bus, Seat


class CompanyPublicSerializer(serializers.ModelSerializer):
    """Public-facing company info (visible to passengers)."""

    class Meta:
        model  = Company
        fields = ['id', 'name', 'slug', 'logo']


class CompanySerializer(serializers.ModelSerializer):
    """Full company data (admin only)."""

    class Meta:
        model  = Company
        fields = [
            'id', 'name', 'slug', 'email', 'phone', 'address', 'logo',
            'payment_integration_id', 'is_active', 'created_at',
        ]
        read_only_fields = ['id', 'created_at']
        extra_kwargs = {
            'payment_integration_id': {'write_only': True},  # Don't expose in list
        }


class SeatSerializer(serializers.ModelSerializer):
    """
    Seat map serializer.
    Frontend: render a grid sorted by `position`, group by `deck`.
    Status field added dynamically per-trip in views.
    """

    class Meta:
        model  = Seat
        fields = ['id', 'seat_number', 'position', 'deck', 'is_window', 'is_active']


class BusSerializer(serializers.ModelSerializer):
    """Bus detail with seat count."""

    seat_count = serializers.IntegerField(source='seats.count', read_only=True)
    company_name = serializers.CharField(source='company.name', read_only=True)

    class Meta:
        model  = Bus
        fields = [
            'id', 'company', 'company_name', 'registration', 'name',
            'bus_type', 'total_seats', 'has_upper_deck', 'is_active',
            'seat_count', 'created_at',
        ]
        read_only_fields = ['id', 'company', 'created_at']

    def validate_total_seats(self, value):
        if value < 1 or value > 100:
            raise serializers.ValidationError('Bus must have between 1 and 100 seats.')
        return value
