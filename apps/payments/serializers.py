"""payments/serializers.py"""
from rest_framework import serializers
from .models import Payment


class PaymentSerializer(serializers.ModelSerializer):
    booking_reference = serializers.CharField(source='booking.reference', read_only=True)

    class Meta:
        model = Payment
        fields = [
            'id', 'booking_reference', 'reference', 'gateway_reference',
            'amount', 'currency', 'payment_method', 'status',
            'error_message', 'created_at', 'updated_at',
        ]
        read_only_fields = fields
