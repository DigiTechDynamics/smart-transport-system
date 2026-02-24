"""
tickets/tasks.py
=================
"""
import logging
from celery import shared_task

logger = logging.getLogger('apps.tickets')


@shared_task(name='tickets.generate_ticket', bind=True, max_retries=3, default_retry_delay=30)
def generate_ticket_async(self, booking_id: str):
    """
    Async ticket generation after booking confirmation.
    Retries 3 times on failure (reportlab/S3 transient errors).
    """
    from apps.bookings.models import Booking
    from .generators import TicketGenerator

    try:
        booking = Booking.objects.select_related(
            'trip__route', 'trip__bus', 'seat', 'company', 'passenger'
        ).get(id=booking_id)

        generator = TicketGenerator()
        ticket = generator.generate(booking)
        logger.info(f'Ticket generated: booking={booking_id} ticket={ticket.id}')
        return str(ticket.id)

    except Booking.DoesNotExist:
        logger.error(f'Booking {booking_id} not found for ticket generation')
    except Exception as exc:
        logger.error(f'Ticket generation failed for {booking_id}: {exc}')
        raise self.retry(exc=exc)
