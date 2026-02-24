"""
boarding/models.py + views.py
===============================
Conductor scanning and boarding validation.

BoardingLog: Immutable record of every scan event.

Scan validation logic:
  1. Decode and verify QR token signature
  2. Look up Ticket and Booking
  3. Verify: booking status = CONFIRMED, trip = this trip, seat matches
  4. Verify: ticket not already scanned (prevent double boarding)
  5. Verify: conductor belongs to same company as trip
  6. Mark Booking as BOARDED, Ticket as scanned
  7. Create BoardingLog record

All in transaction.atomic() to prevent race condition (two conductors
  scanning the same ticket simultaneously on different devices).
"""

import uuid
import logging
from django.db import models, transaction
from django.utils import timezone

logger = logging.getLogger('apps.boarding')
audit_logger = logging.getLogger('audit')


# =====================
# MODEL
# =====================

class BoardingLog(models.Model):
    """
    Immutable audit log of every QR scan event.
    Records both successful and failed scan attempts.
    """

    class ScanResult(models.TextChoices):
        SUCCESS          = 'SUCCESS',          'Boarded Successfully'
        ALREADY_BOARDED  = 'ALREADY_BOARDED',  'Already Boarded'
        INVALID_TOKEN    = 'INVALID_TOKEN',     'Invalid QR Token'
        WRONG_TRIP       = 'WRONG_TRIP',        'Wrong Trip'
        BOOKING_NOT_VALID = 'BOOKING_NOT_VALID', 'Booking Not Valid'
        TICKET_EXPIRED   = 'TICKET_EXPIRED',    'Ticket Expired'
        NOT_AUTHORIZED   = 'NOT_AUTHORIZED',    'Not Authorized'

    id         = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    trip       = models.ForeignKey('routes.Trip', on_delete=models.PROTECT, related_name='boarding_logs')
    booking    = models.ForeignKey(
        'bookings.Booking', on_delete=models.PROTECT,
        related_name='boarding_logs', null=True, blank=True
    )
    conductor  = models.ForeignKey(
        'accounts.User', on_delete=models.PROTECT,
        related_name='boarding_logs'
    )
    scanned_at = models.DateTimeField(default=timezone.now, db_index=True)
    result     = models.CharField(max_length=30, choices=ScanResult.choices, db_index=True)
    notes      = models.TextField(blank=True)

    # Raw token scanned (for debugging — store first 64 chars only)
    token_preview = models.CharField(max_length=100, blank=True)

    class Meta:
        db_table = 'boarding_log'
        indexes = [
            models.Index(fields=['trip', 'scanned_at']),
            models.Index(fields=['conductor', 'scanned_at']),
        ]
        ordering = ['-scanned_at']

    def __str__(self):
        return f'Scan {self.result} — trip {self.trip_id} by {self.conductor_id}'
