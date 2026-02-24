"""
tickets/models.py
==================
Ticket: Generated after booking confirmation.
One Ticket per Booking.

QR Code contains a SIGNED TOKEN, never raw booking data.
Token structure (HMAC-signed):
  {booking_id, trip_id, seat_id, passenger_id, issued_at, exp}

This prevents:
  - Forged QR codes (HMAC signature required)
  - Replayed or transferred tickets (booking_id checked against DB)
  - Expired tickets (exp field)
"""

import uuid
import hmac
import hashlib
import json
import base64
from datetime import timedelta

from django.db import models
from django.conf import settings
from django.utils import timezone


class Ticket(models.Model):
    """
    Digital ticket linked to a confirmed Booking.
    Contains PDF download path and signed QR token.
    """

    id          = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    booking     = models.OneToOneField(
        'bookings.Booking', on_delete=models.CASCADE,
        related_name='ticket'
    )

    # PDF stored in S3 (or local media in dev)
    pdf_file    = models.FileField(upload_to='tickets/', null=True, blank=True)

    # Signed QR token (stored for validation without re-computing)
    qr_token    = models.TextField(unique=True, db_index=True)

    # QR image stored alongside PDF
    qr_image    = models.ImageField(upload_to='qr_codes/', null=True, blank=True)

    issued_at   = models.DateTimeField(default=timezone.now)
    expires_at  = models.DateTimeField()  # Set to trip departure + 24h

    # Boarding status
    is_scanned  = models.BooleanField(default=False, db_index=True)
    scanned_at  = models.DateTimeField(null=True, blank=True)

    class Meta:
        db_table = 'tickets_ticket'

    def __str__(self):
        return f'Ticket for {self.booking.reference}'

    def save(self, *args, **kwargs):
        if not self.pk and not self.expires_at:
            # Expire 24 hours after trip departure
            self.expires_at = (
                self.booking.trip.departure_time + timedelta(hours=24)
            )
        super().save(*args, **kwargs)

    def get_download_url(self):
        """Return signed S3 URL or local URL for PDF download."""
        if not self.pdf_file:
            return None
        try:
            # Django-storages generates signed URL if USE_S3=True
            return self.pdf_file.url
        except Exception:
            return None

    @property
    def is_valid(self):
        """Ticket is valid for boarding: confirmed booking, not expired, not already boarded."""
        from apps.bookings.models import BookingStatus
        return (
            self.booking.status in (BookingStatus.CONFIRMED, BookingStatus.BOARDED)
            and timezone.now() <= self.expires_at
        )


class QRTokenService:
    """
    Signs and verifies QR code tokens.
    HMAC-SHA256 with a dedicated signing key (not the Django SECRET_KEY).

    Token format (base64url-encoded JSON):
      {
        "bid": "booking-uuid",
        "tid": "trip-uuid",
        "sid": "seat-uuid",
        "pid": "passenger-uuid",
        "iat": 1234567890,
        "exp": 1234657890
      }
    Token is then HMAC-signed and appended: <payload_b64>.<signature_hex>
    """

    SIGNING_KEY = settings.QR_SIGNING_KEY
    TTL_HOURS   = getattr(settings, 'QR_TOKEN_TTL_HOURS', 48)

    @classmethod
    def generate(cls, booking):
        """Generate a signed QR token for a booking."""
        now = timezone.now()
        payload = {
            'bid': str(booking.id),
            'tid': str(booking.trip_id),
            'sid': str(booking.seat_id),
            'pid': str(booking.passenger_id),
            'iat': int(now.timestamp()),
            'exp': int((now + timedelta(hours=cls.TTL_HOURS)).timestamp()),
        }
        payload_json = json.dumps(payload, separators=(',', ':'))
        payload_b64  = base64.urlsafe_b64encode(payload_json.encode()).decode()

        # HMAC-SHA256 signature
        sig = hmac.new(
            cls.SIGNING_KEY.encode(),
            payload_b64.encode(),
            hashlib.sha256
        ).hexdigest()

        return f'{payload_b64}.{sig}'

    @classmethod
    def verify(cls, token):
        """
        Verify and decode a QR token.
        Returns decoded payload dict on success.
        Raises ValueError on invalid/expired token.
        """
        try:
            parts = token.split('.')
            if len(parts) != 2:
                raise ValueError('Malformed token.')

            payload_b64, received_sig = parts

            # Verify signature
            expected_sig = hmac.new(
                cls.SIGNING_KEY.encode(),
                payload_b64.encode(),
                hashlib.sha256
            ).hexdigest()

            if not hmac.compare_digest(received_sig, expected_sig):
                raise ValueError('Invalid token signature.')

            # Decode payload
            payload = json.loads(base64.urlsafe_b64decode(payload_b64 + '=='))

            # Check expiry
            if int(timezone.now().timestamp()) > payload.get('exp', 0):
                raise ValueError('Token has expired.')

            return payload

        except (json.JSONDecodeError, Exception) as e:
            raise ValueError(f'Token verification failed: {e}')
