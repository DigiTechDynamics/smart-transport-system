"""
config/celery_beat_schedule.py
================================
Celery Beat periodic task schedule.
Add this to CELERY_BEAT_SCHEDULE in settings.py or configure via Django admin.
"""

from celery.schedules import crontab

CELERY_BEAT_SCHEDULE = {
    # Clean up expired seat locks every 5 minutes
    'cleanup-expired-seat-locks': {
        'task': 'bookings.cleanup_expired_locks',
        'schedule': crontab(minute='*/5'),
    },

    # Expire pending bookings every 10 minutes
    'expire-pending-bookings': {
        'task': 'bookings.expire_pending_bookings',
        'schedule': crontab(minute='*/10'),
    },
}
