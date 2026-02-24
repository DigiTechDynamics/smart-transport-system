/**
 * useSeatLock.js
 * ==============
 * Manages the seat lock lifecycle:
 *   1. Lock acquisition via API
 *   2. Countdown timer (expires_at)
 *   3. Auto-release on unmount or expiry
 *
 * Depends on: POST /api/v1/bookings/lock/
 */

import { useState, useEffect, useRef, useCallback } from 'react';
import { bookingsAPI } from '../services/api';

const useSeatLock = () => {
  const [lock,            setLock]           = useState(null);   // Current lock data
  const [countdown,       setCountdown]      = useState(null);   // Seconds remaining
  const [isLocking,       setIsLocking]      = useState(false);
  const [lockError,       setLockError]      = useState(null);
  const timerRef = useRef(null);

  // Start countdown when a lock is acquired
  useEffect(() => {
    if (!lock?.expires_at) return;

    const tick = () => {
      const remaining = Math.floor((new Date(lock.expires_at) - Date.now()) / 1000);
      if (remaining <= 0) {
        setCountdown(0);
        setLock(null);
        clearInterval(timerRef.current);
      } else {
        setCountdown(remaining);
      }
    };

    tick();
    timerRef.current = setInterval(tick, 1000);
    return () => clearInterval(timerRef.current);
  }, [lock?.expires_at]);

  const acquireLock = useCallback(async (trip_id, seat_id) => {
    setIsLocking(true);
    setLockError(null);
    try {
      const { data } = await bookingsAPI.lockSeat({ trip_id, seat_id });
      setLock(data);
      return data;
    } catch (err) {
      const msg = err.response?.data?.detail || 'Failed to lock seat. Please try another.';
      setLockError(msg);
      throw new Error(msg);
    } finally {
      setIsLocking(false);
    }
  }, []);

  const releaseLock = useCallback(() => {
    clearInterval(timerRef.current);
    setLock(null);
    setCountdown(null);
    setLockError(null);
  }, []);

  // Format countdown as MM:SS
  const formattedCountdown = countdown != null
    ? `${Math.floor(countdown / 60).toString().padStart(2, '0')}:${(countdown % 60).toString().padStart(2, '0')}`
    : null;

  const isExpired   = countdown === 0;
  const isWarning   = countdown != null && countdown <= 60;

  return {
    lock,
    countdown,
    formattedCountdown,
    isExpired,
    isWarning,
    isLocking,
    lockError,
    acquireLock,
    releaseLock,
  };
};

export default useSeatLock;
