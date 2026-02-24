"""
payments/models.py
===================
Payment: records the financial transaction linked to a Booking.
One booking → one Payment record.

Paynow-style webhook flow:
  1. Backend calls gateway to initiate transaction
  2. Gateway returns poll URL and redirect URL
  3. User pays on gateway
  4. Gateway sends webhook to POST /api/v1/payments/webhook/
  5. Backend verifies signature, updates Payment + Booking
"""

import uuid
from django.db import models


class PaymentStatus(models.TextChoices):
    INITIATED  = 'INITIATED',  'Initiated'
    PENDING    = 'PENDING',    'Pending Gateway'
    SUCCESS    = 'SUCCESS',    'Success'
    FAILED     = 'FAILED',     'Failed'
    REFUNDED   = 'REFUNDED',   'Refunded'
    CANCELLED  = 'CANCELLED',  'Cancelled'


class Payment(models.Model):
    """
    Tracks a single payment attempt for a booking.
    Linked 1:1 with Booking (via OneToOneField for enforced uniqueness).
    """

    id            = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    booking       = models.OneToOneField(
        'bookings.Booking', on_delete=models.PROTECT,
        related_name='payment'
    )
    company       = models.ForeignKey(
        'companies.Company', on_delete=models.PROTECT,
        related_name='payments', db_index=True
    )

    # Our internal reference (sent to gateway)
    reference     = models.CharField(max_length=100, unique=True, db_index=True)

    # Gateway-assigned reference (returned in webhook)
    gateway_reference = models.CharField(max_length=200, blank=True, db_index=True)

    # Gateway poll URL (Paynow-specific for checking status)
    poll_url      = models.URLField(blank=True)

    amount        = models.DecimalField(max_digits=10, decimal_places=2)
    currency      = models.CharField(max_length=3, default='USD')

    payment_method = models.CharField(max_length=50, blank=True)  # ecocash, visa, etc.
    phone_number  = models.CharField(max_length=20, blank=True)   # Mobile money

    status        = models.CharField(
        max_length=20, choices=PaymentStatus.choices,
        default=PaymentStatus.INITIATED, db_index=True
    )

    # Raw webhook payload for debugging and reconciliation
    webhook_payload  = models.JSONField(null=True, blank=True)
    webhook_received_at = models.DateTimeField(null=True, blank=True)

    error_message = models.TextField(blank=True)

    created_at    = models.DateTimeField(auto_now_add=True)
    updated_at    = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'payments_payment'
        indexes = [
            models.Index(fields=['company', 'status', 'created_at']),
            models.Index(fields=['reference']),
            models.Index(fields=['gateway_reference']),
        ]

    def __str__(self):
        return f'Payment {self.reference} ({self.status})'
