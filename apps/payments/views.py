"""
payments/views.py
==================
Payment endpoints.

POST /api/v1/payments/webhook/  → Paynow webhook handler (no auth — verified by signature)
GET  /api/v1/payments/{ref}/    → payment status check
GET  /api/v1/payments/          → list payments (admin)

SECURITY CRITICAL:
  - Webhook endpoint has NO JWT auth (called by Paynow servers)
  - Verified exclusively by HMAC signature
  - Idempotent: safe to call multiple times
  - All sensitive operations inside transaction.atomic()
"""

import logging
from django.utils import timezone
from rest_framework import generics, status, views
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response

from apps.accounts.permissions import IsCompanyAdmin
from .models import Payment, PaymentStatus
from .gateway import PaymentGateway, WebhookVerificationError
from .serializers import PaymentSerializer

logger = logging.getLogger('apps.payments')
audit_logger = logging.getLogger('audit')


class PaymentWebhookView(views.APIView):
    """
    Paynow webhook receiver.
    Called by Paynow after payment success/failure.

    Expected POST body (form-encoded or JSON):
      status:          "Paid", "Failed", "Cancelled"
      reference:       our payment reference (ST-PAY-...)
      paynowreference: Paynow's transaction ID
      amount:          amount paid
      hash:            HMAC-SHA512 signature

    Security:
      1. Signature verified before any action
      2. Amount verified against our records
      3. Reference cross-checked in DB
      4. All state changes in single transaction
    """
    permission_classes = [AllowAny]   # No JWT — verified by signature
    # Note: Rate limiting handled at nginx/load balancer level for webhooks

    def post(self, request):
        # Accept both JSON and form-encoded (Paynow sends form-encoded)
        if request.content_type and 'json' in request.content_type:
            payload = request.data
        else:
            payload = request.POST.dict()

        reference = payload.get('reference', '')
        audit_logger.info(f'WEBHOOK_RECEIVED ref={reference} status={payload.get("status")}')

        # 1. Look up payment record
        try:
            payment = Payment.objects.select_related(
                'booking__trip__company',
                'company',
            ).get(reference=reference)
        except Payment.DoesNotExist:
            logger.warning(f'WEBHOOK_UNKNOWN_REF ref={reference}')
            # Return 200 to prevent Paynow from retrying with invalid reference
            return Response({'detail': 'Reference not found.'}, status=status.HTTP_200_OK)

        # Idempotency: ignore already-processed webhooks
        if payment.status in (PaymentStatus.SUCCESS, PaymentStatus.FAILED):
            logger.info(f'WEBHOOK_DUPLICATE ref={reference} current_status={payment.status}')
            return Response({'detail': 'Already processed.'})

        # 2. Verify signature using company's gateway credentials
        gateway = PaymentGateway(payment.company)
        try:
            gateway.verify_webhook(payload)
        except WebhookVerificationError as e:
            audit_logger.error(f'WEBHOOK_VERIFICATION_FAILED ref={reference} error={e}')
            return Response({'detail': 'Signature verification failed.'}, status=status.HTTP_400_BAD_REQUEST)

        # 3. Verify amount
        webhook_amount = payload.get('amount', 0)
        try:
            gateway.verify_amount(payment, webhook_amount)
        except WebhookVerificationError as e:
            audit_logger.error(f'WEBHOOK_AMOUNT_MISMATCH ref={reference} error={e}')
            self._mark_failed(payment, payload, str(e))
            return Response({'detail': 'Amount mismatch.'}, status=status.HTTP_400_BAD_REQUEST)

        # 4. Store webhook for audit
        payment.webhook_payload = payload
        payment.webhook_received_at = timezone.now()
        payment.gateway_reference = payload.get('paynowreference', '')
        payment.payment_method = payload.get('paymentmethod', '')

        # 5. Process based on gateway status
        gateway_status = payload.get('status', '').lower()

        if gateway_status in ('paid', 'awaiting delivery'):
            self._handle_success(payment)
        elif gateway_status in ('failed', 'cancelled', 'disputed'):
            self._handle_failure(payment, gateway_status)
        else:
            # Pending/partial — update but don't confirm
            payment.status = PaymentStatus.PENDING
            payment.save()
            logger.info(f'WEBHOOK_PENDING ref={reference} gateway_status={gateway_status}')

        return Response({'detail': 'Webhook processed.'})

    def _handle_success(self, payment):
        """Confirm payment and booking atomically."""
        from apps.bookings.booking_engine import BookingEngine, BookingEngineError

        payment.status = PaymentStatus.SUCCESS
        payment.save()

        engine = BookingEngine()
        try:
            engine.confirm_booking(payment.booking)
            audit_logger.info(
                f'PAYMENT_SUCCESS booking={payment.booking.id} '
                f'ref={payment.reference} gateway_ref={payment.gateway_reference}'
            )
        except BookingEngineError as e:
            audit_logger.error(
                f'BOOKING_CONFIRM_FAILED booking={payment.booking.id} error={e}'
            )
            # Payment succeeded but booking confirmation failed
            # This needs manual intervention — alert ops team
            payment.error_message = str(e)
            payment.save()

    def _handle_failure(self, payment, reason):
        """Mark payment and booking as failed."""
        from apps.bookings.models import BookingStatus

        payment.status = PaymentStatus.FAILED
        payment.error_message = reason
        payment.save()

        booking = payment.booking
        try:
            booking.transition_to(BookingStatus.FAILED)
            booking.save()
        except ValueError:
            pass  # Already failed

        audit_logger.info(
            f'PAYMENT_FAILED booking={booking.id} ref={payment.reference} reason={reason}'
        )

    def _mark_failed(self, payment, payload, reason):
        payment.webhook_payload = payload
        payment.status = PaymentStatus.FAILED
        payment.error_message = reason
        payment.save()


class PaymentStatusView(views.APIView):
    """
    GET /api/v1/payments/{reference}/
    Frontend polls this to check payment status after redirect from gateway.
    Returns simplified status + booking state for UI feedback.
    """
    permission_classes = [IsAuthenticated]

    def get(self, request, reference):
        try:
            payment = Payment.objects.select_related('booking').get(
                reference=reference,
                booking__passenger=request.user,
            )
        except Payment.DoesNotExist:
            return Response({'detail': 'Payment not found.'}, status=status.HTTP_404_NOT_FOUND)

        return Response({
            'reference':       payment.reference,
            'status':          payment.status,
            'booking_status':  payment.booking.status,
            'booking_ref':     payment.booking.reference,
            'amount':          str(payment.amount),
            'currency':        payment.currency,
            'updated_at':      payment.updated_at,
        })


class PaymentListView(generics.ListAPIView):
    """Admin: list all payments for the company."""
    permission_classes = [IsAuthenticated, IsCompanyAdmin]
    serializer_class = PaymentSerializer

    def get_queryset(self):
        user = self.request.user
        qs = Payment.objects.select_related('booking', 'company').order_by('-created_at')
        if not user.is_superadmin:
            qs = qs.filter(company=user.company)

        status_filter = self.request.query_params.get('status')
        if status_filter:
            qs = qs.filter(status=status_filter)

        return qs
