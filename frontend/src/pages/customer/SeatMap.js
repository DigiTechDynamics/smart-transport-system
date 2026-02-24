/**
 * SeatMap.js (page) — Seat Selection
 * =====================================
 * Depends on:
 *   GET  /api/v1/routes/trips/{id}/seats/ — seat availability
 *   POST /api/v1/bookings/lock/           — lock a seat
 */

import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { routesAPI, bookingsAPI } from '../../services/api';
import SeatMapComponent from '../../components/ui/SeatMap';
import { useAuth } from '../../context/AuthContext';
import useSeatLock from '../../hooks/useSeatLock';
import toast from 'react-hot-toast';
import { ArrowLeft, Timer, AlertTriangle, ArrowRight } from 'lucide-react';
import { formatDateTime, formatCurrency } from '../../utils/helpers';

const SeatSelectionPage = () => {
  const { tripId } = useParams();
  const navigate   = useNavigate();
  const { isAuthenticated } = useAuth();

  const [trip,         setTrip]         = useState(null);
  const [seats,        setSeats]        = useState([]);
  const [selectedSeat, setSelectedSeat] = useState(null);
  const [loadingTrip,  setLoadingTrip]  = useState(true);
  const [loadingSeats, setLoadingSeats] = useState(true);
  const [isConfirming, setIsConfirming] = useState(false);

  const { lock, formattedCountdown, isExpired, isWarning, isLocking, lockError, acquireLock, releaseLock } = useSeatLock();

  // Load trip and seats
  useEffect(() => {
    const load = async () => {
      try {
        const [tripRes, seatsRes] = await Promise.all([
          routesAPI.getTripDetail(tripId),
          routesAPI.getTripSeats(tripId),
        ]);
        setTrip(tripRes.data);
        setSeats(seatsRes.data.seats || []);
      } catch {
        toast.error('Failed to load trip details.');
        navigate('/search');
      } finally {
        setLoadingTrip(false);
        setLoadingSeats(false);
      }
    };
    load();

    // Poll seat availability every 15s (show lock changes from other users)
    const interval = setInterval(async () => {
      try {
        const { data } = await routesAPI.getTripSeats(tripId);
        setSeats(data.seats || []);
      } catch {}
    }, 15000);

    return () => clearInterval(interval);
  }, [tripId]);

  // Handle lock expiry
  useEffect(() => {
    if (isExpired && lock) {
      toast.error('Your seat hold has expired. Please select again.');
      setSelectedSeat(null);
    }
  }, [isExpired]);

  const handleSeatSelect = async (seat) => {
    if (!isAuthenticated) {
      toast.error('Please log in to book a seat.');
      navigate('/login');
      return;
    }

    // If same seat clicked, deselect
    if (selectedSeat?.id === seat.id) {
      releaseLock();
      setSelectedSeat(null);
      return;
    }

    // Release previous lock
    if (lock) releaseLock();

    setSelectedSeat(seat);

    try {
      await acquireLock(tripId, seat.id);
      toast.success(`Seat ${seat.seat_number} held for 10 minutes!`);
    } catch (err) {
      setSelectedSeat(null);
      toast.error(err.message || 'Could not hold this seat.');
    }
  };

  const handleContinue = () => {
    if (!selectedSeat || !lock) return;
    navigate(`/book/${tripId}/confirm`, {
      state: { trip, seat: selectedSeat, lock }
    });
  };

  if (loadingTrip) {
    return (
      <div className="container" style={{ padding: '3rem 1.5rem' }}>
        <div className="skeleton" style={{ height: 80, borderRadius: 12, marginBottom: '2rem' }} />
        <div style={{ display: 'flex', gap: '2rem' }}>
          <div className="skeleton" style={{ flex: 1, height: 500, borderRadius: 12 }} />
          <div className="skeleton" style={{ width: 280, height: 400, borderRadius: 12 }} />
        </div>
      </div>
    );
  }

  return (
    <div className="page-enter" style={{ minHeight: '100vh', padding: '2rem 0 4rem' }}>
      <div className="container">
        {/* Back link */}
        <button
          onClick={() => navigate(-1)}
          style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', background: 'none', border: 'none', color: 'var(--text-secondary)', cursor: 'pointer', marginBottom: '1.5rem', fontSize: '0.875rem' }}
        >
          <ArrowLeft size={15} /> Back to results
        </button>

        {/* Trip info bar */}
        {trip && (
          <div className="card" style={{ marginBottom: '2rem', display: 'flex', flexWrap: 'wrap', gap: '1.5rem', alignItems: 'center' }}>
            <div style={{ flex: 1 }}>
              <div style={{ fontFamily: 'var(--font-display)', fontSize: '1.4rem', fontWeight: 800, marginBottom: 4 }}>
                {trip.origin} <span style={{ color: 'var(--amber-500)' }}>→</span> {trip.destination}
              </div>
              <div style={{ color: 'var(--text-secondary)', fontSize: '0.875rem' }}>
                {formatDateTime(trip.departure_time)} · {trip.company_name}
              </div>
            </div>
            <div style={{ textAlign: 'right' }}>
              <div style={{ fontFamily: 'var(--font-display)', fontSize: '2rem', fontWeight: 800, color: 'var(--amber-500)', lineHeight: 1 }}>
                ${trip.price}
              </div>
              <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>per seat</div>
            </div>
          </div>
        )}

        {/* Lock expiry warning */}
        {lock && (
          <div className="animate-fade-in" style={{
            marginBottom: '1.5rem',
            padding: '0.75rem 1rem',
            borderRadius: 10,
            background: isWarning ? 'rgba(239,68,68,0.1)' : 'rgba(245,158,11,0.08)',
            border: `1px solid ${isWarning ? 'rgba(239,68,68,0.4)' : 'rgba(245,158,11,0.3)'}`,
            display: 'flex', alignItems: 'center', gap: '0.75rem',
          }}>
            {isWarning ? <AlertTriangle size={16} color="#ef4444" /> : <Timer size={16} color="var(--amber-500)" />}
            <span style={{ fontSize: '0.875rem', color: isWarning ? '#ef4444' : 'var(--amber-500)', fontWeight: 600 }}>
              Seat {selectedSeat?.seat_number} reserved for {formattedCountdown}
            </span>
            <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
              · Complete payment before time runs out
            </span>
          </div>
        )}

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 300px', gap: '2rem' }}>
          {/* Seat map */}
          <div className="card">
            <h3 style={{ marginBottom: '1.5rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              Select Your Seat
              <span style={{ fontSize: '0.75rem', fontWeight: 400, color: 'var(--text-muted)' }}>
                ({seats.filter(s => s.status === 'AVAILABLE').length} available)
              </span>
            </h3>
            <SeatMapComponent
              seats={seats}
              selectedSeat={selectedSeat}
              onSeatSelect={handleSeatSelect}
              isLoading={loadingSeats || isLocking}
            />
            {lockError && (
              <div style={{ marginTop: '1rem', color: 'var(--error)', fontSize: '0.85rem', textAlign: 'center' }}>
                ⚠️ {lockError}
              </div>
            )}
          </div>

          {/* Booking summary sidebar */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            <div className="card">
              <h3 style={{ marginBottom: '1.25rem', fontSize: '1rem' }}>Booking Summary</h3>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', fontSize: '0.875rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span style={{ color: 'var(--text-muted)' }}>Route</span>
                  <span style={{ fontWeight: 600 }}>{trip?.origin} → {trip?.destination}</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span style={{ color: 'var(--text-muted)' }}>Date</span>
                  <span>{trip ? formatDateTime(trip.departure_time) : '—'}</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span style={{ color: 'var(--text-muted)' }}>Seat</span>
                  <span style={{ fontWeight: 700, color: selectedSeat ? '#3b82f6' : 'var(--text-muted)' }}>
                    {selectedSeat ? `#${selectedSeat.seat_number}${selectedSeat.is_window ? ' (Window)' : ''}` : 'Not selected'}
                  </span>
                </div>
                <div style={{ height: 1, background: 'var(--border-subtle)' }} />
                <div style={{ display: 'flex', justifyContent: 'space-between', fontFamily: 'var(--font-display)' }}>
                  <span style={{ fontWeight: 700 }}>Total</span>
                  <span style={{ fontSize: '1.25rem', fontWeight: 800, color: 'var(--amber-500)' }}>
                    {trip ? formatCurrency(trip.price, trip.currency) : '—'}
                  </span>
                </div>
              </div>
            </div>

            <button
              className="btn btn-primary btn-full btn-lg"
              disabled={!selectedSeat || !lock || isExpired}
              onClick={handleContinue}
            >
              Continue <ArrowRight size={16} />
            </button>

            {!selectedSeat && (
              <p style={{ textAlign: 'center', fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                👆 Click a green seat to select it
              </p>
            )}

            {/* Seat type hint */}
            <div className="card" style={{ padding: '0.75rem' }}>
              <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', fontWeight: 600, marginBottom: 8 }}>
                Seat Types
              </div>
              <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', lineHeight: 1.8 }}>
                🪟 <strong>W</strong> = Window seat<br />
                Standard seats — all same price
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default SeatSelectionPage;
