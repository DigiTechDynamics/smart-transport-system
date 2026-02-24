"""
bookings/tasks.py
==================
Celery periodic and async tasks for the booking subsystem.
"""

import logging
from celery import shared_task
from django.utils import timezone

logger = logging.getLogger('apps.bookings')


@shared_task(name='bookings.cleanup_expired_locks')
def cleanup_expired_locks():
    """
    Remove expired seat lock DB records.
    Scheduled every 5 minutes via Celery Beat.
    Redis keys expire automatically (TTL), but DB records need manual cleanup.
    """
    from .seat_lock import SeatLockManager
    count = SeatLockManager().cleanup_expired_db_locks()
    logger.info(f'Cleaned up {count} expired seat locks')
    return count


@shared_task(name='bookings.expire_pending_bookings')
def expire_pending_bookings():
    """
    Mark PENDING bookings older than 15 minutes as FAILED.
    Runs every 10 minutes.
    """
    from .models import Booking, BookingStatus
    cutoff = timezone.now() - timezone.timedelta(minutes=15)
    expired = Booking.objects.filter(
        status=BookingStatus.PENDING,
        created_at__lt=cutoff,
    )
    count = 0
    for booking in expired:
        try:
            booking.transition_to(BookingStatus.FAILED)
            booking.notes = 'Automatically expired — payment not initiated in time.'
            booking.save()
            count += 1
        except ValueError:
            pass  # Already in terminal state
    logger.info(f'Expired {count} pending bookings')
    return count
