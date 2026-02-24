"""
bookings/seat_lock.py
======================
SeatLockManager: Redis-backed seat reservation with database durability.

Redis key pattern:
  seat_lock:{trip_id}:{seat_id}  → user_id  (TTL = SEAT_LOCK_TTL_SECONDS)
  seat_locks:{trip_id}            → SET of seat_ids  (for bulk availability query)

Why Redis + DB:
  Redis: Fast atomic lock check (SET NX EX)
  DB:    Durable record for audit, cleanup, and fallback

Thread/process safety:
  Redis SET NX EX is atomic — only one process wins the lock race.
  DB SeatLock.unique_together provides a second defense.
"""

import logging
from datetime import timedelta
from django.conf import settings
from django.utils import timezone
from django.core.cache import cache

logger = logging.getLogger('apps.bookings')

LOCK_TTL = getattr(settings, 'SEAT_LOCK_TTL_SECONDS', 600)


class SeatLockError(Exception):
    pass


class SeatAlreadyLockedError(SeatLockError):
    pass


class SeatAlreadyBookedError(SeatLockError):
    pass


class SeatLockManager:
    """
    Manage seat locks via Redis with DB persistence.

    Usage:
        manager = SeatLockManager()
        lock = manager.acquire_lock(trip_id, seat_id, user_id)
        manager.release_lock(trip_id, seat_id, user_id)
    """

    def _lock_key(self, trip_id, seat_id):
        """Redis key for a specific seat lock."""
        return f'seat_lock:{trip_id}:{seat_id}'

    def _trip_locks_key(self, trip_id):
        """Redis set key tracking all locked seats for a trip."""
        return f'seat_locks_set:{trip_id}'

    def acquire_lock(self, trip_id, seat_id, user_id):
        """
        Attempt to acquire a seat lock.
        Returns True if lock acquired, raises SeatAlreadyLockedError if not.

        Uses Redis SET NX EX for atomic compare-and-set.
        Also creates a DB record for durability.
        """
        lock_key = self._lock_key(trip_id, seat_id)
        user_id_str = str(user_id)

        # Atomic SET NX EX — only succeeds if key doesn't exist
        acquired = cache.set(lock_key, user_id_str, timeout=LOCK_TTL, nx=True)

        if not acquired:
            # Check who holds the lock
            holder = cache.get(lock_key)
            if holder == user_id_str:
                # Same user re-locking — refresh TTL
                cache.set(lock_key, user_id_str, timeout=LOCK_TTL)
                return True
            raise SeatAlreadyLockedError(
                f'Seat {seat_id} is currently held by another user.'
            )

        # Add to trip's locked-seats set
        trip_set_key = self._trip_locks_key(trip_id)
        locked_seats = cache.get(trip_set_key, set())
        if isinstance(locked_seats, list):
            locked_seats = set(locked_seats)
        locked_seats.add(str(seat_id))
        cache.set(trip_set_key, list(locked_seats), timeout=LOCK_TTL + 60)

        # Create DB record for durability and audit
        from apps.bookings.models import SeatLock
        from apps.routes.models import Trip
        from apps.companies.models import Seat
        from django.contrib.auth import get_user_model
        User = get_user_model()

        try:
            SeatLock.objects.update_or_create(
                trip_id=trip_id,
                seat_id=seat_id,
                defaults={
                    'user_id': user_id,
                    'locked_at': timezone.now(),
                    'expires_at': timezone.now() + timedelta(seconds=LOCK_TTL),
                }
            )
        except Exception as e:
            # Rollback Redis lock if DB fails
            cache.delete(lock_key)
            raise SeatLockError(f'Failed to persist seat lock: {e}')

        logger.info(f'SEAT_LOCKED trip={trip_id} seat={seat_id} user={user_id}')
        return True

    def release_lock(self, trip_id, seat_id, user_id):
        """
        Release a seat lock. Only the holder can release it.
        Called on:
          - Payment success (lock becomes a confirmed booking)
          - Payment failure / timeout
          - User manually releases seat
        """
        lock_key = self._lock_key(trip_id, seat_id)
        user_id_str = str(user_id)

        holder = cache.get(lock_key)
        if holder and holder != user_id_str:
            raise SeatLockError('Cannot release a lock held by another user.')

        cache.delete(lock_key)

        # Remove from trip set
        trip_set_key = self._trip_locks_key(trip_id)
        locked_seats = set(cache.get(trip_set_key, []))
        locked_seats.discard(str(seat_id))
        cache.set(trip_set_key, list(locked_seats), timeout=LOCK_TTL + 60)

        # Remove DB record
        from apps.bookings.models import SeatLock
        SeatLock.objects.filter(trip_id=trip_id, seat_id=seat_id).delete()

        logger.info(f'SEAT_LOCK_RELEASED trip={trip_id} seat={seat_id} user={user_id}')

    def get_locked_seats(self, trip_id):
        """Return list of locked seat IDs for a trip (for availability display)."""
        return cache.get(self._trip_locks_key(trip_id), [])

    def get_lock_holder(self, trip_id, seat_id):
        """Return user_id holding the lock, or None."""
        return cache.get(self._lock_key(trip_id, seat_id))

    def verify_lock(self, trip_id, seat_id, user_id):
        """
        Verify user still holds a valid lock.
        Called before confirming payment to ensure lock hasn't expired.
        """
        holder = cache.get(self._lock_key(trip_id, seat_id))
        return holder == str(user_id)

    def cleanup_expired_db_locks(self):
        """
        Remove expired SeatLock DB records.
        Called by Celery periodic task.
        """
        from apps.bookings.models import SeatLock
        deleted, _ = SeatLock.objects.filter(expires_at__lt=timezone.now()).delete()
        logger.info(f'CLEANUP: removed {deleted} expired seat locks')
        return deleted
