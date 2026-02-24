/**
 * MyBookings.js — Passenger Booking History
 * Depends on: GET /api/v1/bookings/
 */

import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { bookingsAPI } from '../../services/api';
import { formatDateTime, formatCurrency, statusColor, statusLabel } from '../../utils/helpers';
import { ArrowRight, Search, Filter, QrCode, Download } from 'lucide-react';
import toast from 'react-hot-toast';

const BookingRow = ({ booking, onViewTicket, onCancel }) => {
  const canCancel = booking.status === 'CONFIRMED';
  const hasTicket = ['CONFIRMED', 'BOARDED', 'COMPLETED'].includes(booking.status);

  return (
    <div className="card animate-fade-in" style={{ transition: 'all var(--transition)' }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '1rem', alignItems: 'center', justifyContent: 'space-between' }}>
        <div style={{ flex: 1, minWidth: 200 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', marginBottom: 6 }}>
            <span style={{ fontFamily: 'var(--font-display)', fontWeight: 800, color: 'var(--amber-500)', fontSize: '0.95rem' }}>
              {booking.reference}
            </span>
            <span className={`badge ${statusColor(booking.status)}`}>{statusLabel(booking.status)}</span>
          </div>
          <div style={{ fontFamily: 'var(--font-display)', fontSize: '1.1rem', fontWeight: 700, marginBottom: 4 }}>
            {booking.origin} <span style={{ color: 'var(--amber-500)' }}>→</span> {booking.destination}
          </div>
          <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
            {formatDateTime(booking.departure_time)} · Seat {booking.seat_number} · {booking.company_name}
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '1.5rem' }}>
          <div style={{ textAlign: 'right' }}>
            <div style={{ fontFamily: 'var(--font-display)', fontSize: '1.25rem', fontWeight: 800, color: 'var(--amber-500)' }}>
              {formatCurrency(booking.total_price, booking.currency)}
            </div>
          </div>
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            {hasTicket && (
              <button className="btn btn-secondary btn-sm" onClick={() => onViewTicket(booking.reference)}
                style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                <QrCode size={14} /> Ticket
              </button>
            )}
            {canCancel && (
              <button className="btn btn-danger btn-sm" onClick={() => onCancel(booking)}>
                Cancel
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

const MyBookings = () => {
  const navigate = useNavigate();
  const [bookings,    setBookings]    = useState([]);
  const [loading,     setLoading]     = useState(true);
  const [statusFilter, setStatusFilter] = useState('');
  const [cancelling,  setCancelling]  = useState(null);
  const [showCancel,  setShowCancel]  = useState(null);

  useEffect(() => { loadBookings(); }, [statusFilter]);

  const loadBookings = async () => {
    setLoading(true);
    try {
      const { data } = await bookingsAPI.getMyBookings({ status: statusFilter || undefined });
      setBookings(data.results || data);
    } catch { toast.error('Failed to load bookings.'); }
    finally { setLoading(false); }
  };

  const handleCancel = async (booking) => {
    setCancelling(booking.id);
    try {
      await bookingsAPI.cancelBooking(booking.id);
      toast.success('Booking cancelled.');
      setBookings(prev => prev.map(b => b.id === booking.id ? { ...b, status: 'CANCELLED' } : b));
    } catch { toast.error('Could not cancel booking.'); }
    finally { setCancelling(null); setShowCancel(null); }
  };

  const STATUS_FILTERS = ['', 'CONFIRMED', 'COMPLETED', 'CANCELLED', 'PENDING'];

  return (
    <div className="page-enter" style={{ minHeight: '100vh', padding: '2rem 0 4rem' }}>
      <div className="container">
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '2rem', flexWrap: 'wrap', gap: '1rem' }}>
          <div>
            <h2 style={{ marginBottom: 4 }}>My Bookings</h2>
            <p style={{ color: 'var(--text-muted)', fontSize: '0.875rem' }}>
              {bookings.length} booking{bookings.length !== 1 ? 's' : ''} found
            </p>
          </div>
          <button className="btn btn-primary" onClick={() => navigate('/search')}>
            Book New Trip
          </button>
        </div>

        {/* Filters */}
        <div style={{ display: 'flex', gap: '0.5rem', marginBottom: '1.5rem', flexWrap: 'wrap' }}>
          {STATUS_FILTERS.map(s => (
            <button
              key={s || 'all'}
              onClick={() => setStatusFilter(s)}
              className="btn btn-ghost btn-sm"
              style={{
                borderColor: statusFilter === s ? 'var(--amber-500)' : 'var(--border-subtle)',
                color: statusFilter === s ? 'var(--amber-500)' : 'var(--text-secondary)',
                background: statusFilter === s ? 'rgba(245,158,11,0.08)' : 'transparent',
              }}
            >
              {s || 'All'}
            </button>
          ))}
        </div>

        {loading ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            {Array.from({ length: 3 }).map((_, i) => (
              <div key={i} className="skeleton" style={{ height: 100, borderRadius: 16 }} />
            ))}
          </div>
        ) : bookings.length > 0 ? (
          <div className="stagger" style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            {bookings.map(b => (
              <BookingRow
                key={b.id} booking={b}
                onViewTicket={(ref) => navigate(`/tickets/${ref}`)}
                onCancel={(booking) => setShowCancel(booking)}
              />
            ))}
          </div>
        ) : (
          <div style={{ textAlign: 'center', padding: '4rem 2rem', background: 'var(--bg-card)', borderRadius: 20, border: '1px solid var(--border-subtle)' }}>
            <div style={{ fontSize: '3rem', marginBottom: '1rem' }}>🎫</div>
            <h3 style={{ marginBottom: '0.5rem' }}>No bookings yet</h3>
            <p style={{ color: 'var(--text-secondary)', marginBottom: '1.5rem' }}>Book your first trip to get started.</p>
            <button className="btn btn-primary" onClick={() => navigate('/search')}>Search Trips</button>
          </div>
        )}

        {/* Cancel confirmation modal */}
        {showCancel && (
          <div style={{
            position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.7)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            zIndex: 1000, padding: '1rem',
          }} onClick={() => setShowCancel(null)}>
            <div
              className="card animate-scale-in"
              style={{ maxWidth: 400, width: '100%' }}
              onClick={e => e.stopPropagation()}
            >
              <h3 style={{ marginBottom: '0.75rem' }}>Cancel Booking?</h3>
              <p style={{ color: 'var(--text-secondary)', marginBottom: '1.5rem', fontSize: '0.875rem' }}>
                Are you sure you want to cancel booking <strong style={{ color: 'var(--amber-500)' }}>{showCancel.reference}</strong>?
                This action cannot be undone.
              </p>
              <div style={{ display: 'flex', gap: '0.75rem' }}>
                <button className="btn btn-danger" disabled={cancelling === showCancel.id} onClick={() => handleCancel(showCancel)} style={{ flex: 1 }}>
                  {cancelling === showCancel.id ? <><div className="spinner" /> Cancelling...</> : 'Yes, Cancel'}
                </button>
                <button className="btn btn-secondary" onClick={() => setShowCancel(null)}>Keep Booking</button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default MyBookings;
