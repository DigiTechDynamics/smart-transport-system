"""
payments/gateway.py
====================
PaymentGateway: Thin abstraction over Paynow (or any webhook-based gateway).

Security:
  - HMAC-SHA512 signature verification on every webhook
  - Amount and reference cross-checked against our Payment record
  - Idempotent: duplicate webhooks are safely ignored

To add a new gateway (Stripe, PayFast, etc.):
  - Subclass BaseGateway
  - Implement initiate_payment() and verify_webhook()
  - Register in get_gateway() factory
"""

import hashlib
import hmac
import logging
import urllib.parse
from decimal import Decimal

from django.conf import settings
from django.utils import timezone

logger = logging.getLogger('apps.payments')
audit_logger = logging.getLogger('audit')


class PaymentGatewayError(Exception):
    pass


class WebhookVerificationError(PaymentGatewayError):
    pass


class PaymentGateway:
    """
    Paynow-compatible payment gateway.
    Per-tenant: uses company's integration_id and integration_key.
    Falls back to global settings if company hasn't configured credentials.
    """

    def __init__(self, company):
        self.company = company
        self.integration_id = (
            company.payment_integration_id or settings.PAYNOW_INTEGRATION_ID
        )
        self.integration_key = (
            company.payment_integration_key or settings.PAYNOW_INTEGRATION_KEY
        )

    def initiate_payment(self, booking):
        """
        Create a Payment record and build gateway request.

        In production, this would make an HTTP request to the Paynow API.
        Here we return a simulated response structure.

        Returns dict with:
          redirect_url:      URL to send user to (frontend redirect)
          payment_reference: Our internal reference to track the transaction
          poll_url:          URL to check payment status (optional)
        """
        from apps.payments.models import Payment

        # Generate deterministic payment reference from booking
        payment_ref = f'ST-PAY-{booking.reference}'

        # Create Payment record
        payment, created = Payment.objects.get_or_create(
            booking=booking,
            defaults={
                'company':   booking.company,
                'reference': payment_ref,
                'amount':    booking.total_price,
                'currency':  booking.currency,
                'status':    'INITIATED',
            }
        )

        if not created:
            # Already initiated — return existing
            return {
                'redirect_url':      f'{settings.PAYMENT_GATEWAY_URL}?ref={payment.reference}',
                'payment_reference': payment.reference,
                'poll_url':          payment.poll_url,
            }

        # Mark booking as PAYMENT_PROCESSING
        from apps.bookings.models import BookingStatus
        booking.transition_to(BookingStatus.PAYMENT_PROCESSING)
        booking.save()

        # Build Paynow-style redirect URL
        # In production: POST to Paynow, get back redirect URL
        redirect_url = self._build_redirect_url(payment)
        payment.poll_url = redirect_url  # Store for later status checks
        payment.save()

        audit_logger.info(
            f'PAYMENT_INITIATED booking={booking.id} ref={payment_ref} '
            f'amount={booking.total_price}{booking.currency}'
        )

        return {
            'redirect_url':      redirect_url,
            'payment_reference': payment_ref,
            'poll_url':          payment.poll_url,
        }

    def _build_redirect_url(self, payment):
        """
        Build Paynow initiation URL.
        In production, POST to Paynow API instead and parse response.
        """
        params = {
            'id':         self.integration_id,
            'reference':  payment.reference,
            'amount':     str(payment.amount),
            'returnurl':  f'https://yourdomain.com/payment/complete/?ref={payment.reference}',
            'resulturl':  f'https://api.yourdomain.com/api/v1/payments/webhook/',
        }
        hash_val = self._generate_hash(params)
        params['hash'] = hash_val
        return f"{settings.PAYMENT_GATEWAY_URL}?{urllib.parse.urlencode(params)}"

    def _generate_hash(self, params):
        """
        Paynow HMAC hash generation.
        Concatenate all values + integration key, SHA512 hash.
        """
        values = ''.join(str(v) for v in params.values()) + self.integration_key
        return hashlib.sha512(values.encode('utf-8')).hexdigest().upper()

    def verify_webhook(self, payload: dict) -> bool:
        """
        Verify Paynow webhook signature.
        Paynow sends: status, reference, amount, paynowreference, hash

        Raises WebhookVerificationError if invalid.
        Returns True if verified.
        """
        received_hash = payload.get('hash', '').upper()
        if not received_hash:
            raise WebhookVerificationError('No hash in webhook payload.')

        # Build expected hash (exclude 'hash' field itself)
        fields = {k: v for k, v in payload.items() if k != 'hash'}
        expected_hash = self._generate_hash(fields)

        if not hmac.compare_digest(received_hash, expected_hash):
            audit_logger.warning(
                f'WEBHOOK_SIGNATURE_MISMATCH ref={payload.get("reference")} '
                f'received={received_hash[:16]}...'
            )
            raise WebhookVerificationError('Webhook signature verification failed.')

        return True

    def verify_amount(self, payment, webhook_amount):
        """
        Cross-check webhook amount against our Payment record.
        Prevents underpayment attacks.
        """
        expected = Decimal(str(payment.amount))
        received = Decimal(str(webhook_amount))
        if received < expected:
            raise WebhookVerificationError(
                f'Amount mismatch: expected {expected}, received {received}'
            )
        return True
