/**
 * TripsDashboard.js — Admin Overview Dashboard
 * ===============================================
 * Depends on:
 *   GET /api/v1/routes/trips/    (admin trips)
 *   GET /api/v1/bookings/        (admin bookings)
 *   GET /api/v1/reports/revenue/ (revenue stats)
 *   GET /api/v1/reports/bookings/ (booking stats)
 */

import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { routesAPI, bookingsAPI, reportingAPI } from '../../services/api';
import BusCard from '../../components/ui/BusCard';
import { formatDateTime, formatCurrency, statusColor, statusLabel, timeAgo } from '../../utils/helpers';
import { TrendingUp, Users, Bus, DollarSign, Calendar, ArrowRight, RefreshCw } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import toast from 'react-hot-toast';

const StatCard = ({ label, value, sub, icon: Icon, color, trend }) => (
  <div className="card animate-fade-in" style={{ position: 'relative', overflow: 'hidden' }}>
    <div style={{
      position: 'absolute', right: -10, top: -10, width: 80, height: 80, borderRadius: '50%',
      background: `${color}18`, pointerEvents: 'none',
    }} />
    <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: '0.75rem' }}>
      <div style={{
        width: 42, height: 42, borderRadius: 10,
        background: `${color}18`, border: `1px solid ${color}30`,
        display: 'flex', alignItems: 'center', justifyContent: 'center',
      }}>
        <Icon size={20} color={color} />
      </div>
      {trend !== undefined && (
        <span style={{ fontSize: '0.72rem', fontWeight: 700, color: trend >= 0 ? '#10b981' : '#ef4444' }}>
          {trend >= 0 ? '↑' : '↓'} {Math.abs(trend)}%
        </span>
      )}
    </div>
    <div style={{ fontFamily: 'var(--font-display)', fontSize: '1.9rem', fontWeight: 800, lineHeight: 1, marginBottom: 4 }}>
      {value}
    </div>
    <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', fontWeight: 500 }}>{label}</div>
    {sub && <div style={{ fontSize: '0.72rem', color: 'var(--text-disabled)', marginTop: 2 }}>{sub}</div>}
  </div>
);

const AdminDashboard = () => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [trips,    setTrips]    = useState([]);
  const [bookings, setBookings] = useState([]);
  const [revenue,  setRevenue]  = useState(null);
  const [stats,    setStats]    = useState(null);
  const [loading,  setLoading]  = useState(true);

  useEffect(() => { loadData(); }, []);

  const loadData = async () => {
    setLoading(true);
    try {
      const [tripsRes, bookingsRes, revRes, statsRes] = await Promise.all([
        routesAPI.adminGetTrips(),
        bookingsAPI.adminGetBookings(),
        reportingAPI.getRevenue(),
        reportingAPI.getBookingStats(),
      ]);
      setTrips(tripsRes.data.results || []);
      setBookings(bookingsRes.data.results || []);
      setRevenue(revRes.data);
      setStats(statsRes.data);
    } catch { toast.error('Failed to load dashboard data.'); }
    finally { setLoading(false); }
  };

  const confirmedBookings = stats?.by_status?.find(s => s.status === 'CONFIRMED')?.count || 0;
  const totalRevenue = revenue?.totals?.revenue || '0.00';

  return (
    <div className="page-enter" style={{ minHeight: '100vh', padding: '2rem 0 4rem' }}>
      <div className="container">
        {/* Header */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '2rem', flexWrap: 'wrap', gap: '1rem' }}>
          <div>
            <h2 style={{ marginBottom: 4 }}>Dashboard</h2>
            <p style={{ color: 'var(--text-muted)', fontSize: '0.875rem' }}>
              Welcome back, {user?.first_name}. Here's what's happening today.
            </p>
          </div>
          <div style={{ display: 'flex', gap: '0.5rem' }}>
            <button className="btn btn-ghost btn-sm" onClick={loadData}>
              <RefreshCw size={14} /> Refresh
            </button>
            <button className="btn btn-primary btn-sm" onClick={() => navigate('/admin/trips/new')}>
              + New Trip
            </button>
          </div>
        </div>

        {/* Stats */}
        <div className="grid-4 stagger" style={{ marginBottom: '2rem' }}>
          <StatCard label="Total Revenue (30d)" value={`$${parseFloat(totalRevenue).toFixed(0)}`}
            icon={DollarSign} color="#f59e0b" trend={12} sub={`${revenue?.totals?.transactions || 0} transactions`} />
          <StatCard label="Active Bookings" value={confirmedBookings}
            icon={Calendar} color="#3b82f6" trend={5} />
          <StatCard label="Total Trips" value={trips.length}
            icon={Bus} color="#10b981" />
          <StatCard label="Passengers (30d)" value={stats?.total || 0}
            icon={Users} color="#6366f1" trend={-2} />
        </div>

        {/* Recent trips + recent bookings */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1.5rem' }}>
          {/* Upcoming Trips */}
          <div>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1rem' }}>
              <h3 style={{ fontSize: '1rem', fontWeight: 700 }}>Upcoming Trips</h3>
              <button className="btn btn-ghost btn-sm" onClick={() => navigate('/admin/trips')}>
                View all <ArrowRight size={12} />
              </button>
            </div>
            {loading ? (
              Array.from({ length: 3 }).map((_, i) => <div key={i} className="skeleton" style={{ height: 70, borderRadius: 12, marginBottom: '0.75rem' }} />)
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                {trips.filter(t => ['SCHEDULED','BOARDING'].includes(t.status)).slice(0, 4).map(trip => (
                  <div key={trip.id} className="card" style={{ padding: '0.875rem', cursor: 'pointer' }}
                    onClick={() => navigate(`/admin/trips/${trip.id}`)}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <div>
                        <div style={{ fontWeight: 700, fontSize: '0.9rem', marginBottom: 2 }}>
                          {trip.route?.origin || trip.origin} → {trip.route?.destination || trip.destination}
                        </div>
                        <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                          {formatDateTime(trip.departure_time)} · {trip.bus?.registration}
                        </div>
                      </div>
                      <div style={{ textAlign: 'right' }}>
                        <div style={{ fontSize: '0.8rem', color: 'var(--amber-500)', fontWeight: 700 }}>
                          {trip.available_seats}/{trip.total_seats}
                        </div>
                        <span className={`badge ${statusColor(trip.status)}`} style={{ fontSize: '0.6rem' }}>
                          {statusLabel(trip.status)}
                        </span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Recent Bookings */}
          <div>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1rem' }}>
              <h3 style={{ fontSize: '1rem', fontWeight: 700 }}>Recent Bookings</h3>
              <button className="btn btn-ghost btn-sm" onClick={() => navigate('/admin/bookings')}>
                View all <ArrowRight size={12} />
              </button>
            </div>
            {loading ? (
              Array.from({ length: 5 }).map((_, i) => <div key={i} className="skeleton" style={{ height: 56, borderRadius: 10, marginBottom: '0.5rem' }} />)
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                {bookings.slice(0, 6).map(b => (
                  <div key={b.id} className="card" style={{ padding: '0.75rem', display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                    <div style={{
                      width: 34, height: 34, borderRadius: 8, flexShrink: 0,
                      background: 'var(--bg-elevated)', display: 'flex', alignItems: 'center', justifyContent: 'center',
                      fontSize: '0.7rem', fontWeight: 700, color: 'var(--amber-500)',
                    }}>
                      {(b.passenger_name || 'UN').split(' ').map(p => p[0]).join('').toUpperCase()}
                    </div>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontSize: '0.82rem', fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {b.passenger_name}
                      </div>
                      <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>
                        {b.origin} → {b.destination} · {timeAgo(b.created_at)}
                      </div>
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 2 }}>
                      <span className={`badge ${statusColor(b.status)}`} style={{ fontSize: '0.6rem' }}>{statusLabel(b.status)}</span>
                      <span style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--amber-500)' }}>
                        ${b.total_price}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

// ---- Admin Trips Page ----
const AdminTrips = () => {
  const navigate = useNavigate();
  const [trips, setTrips] = useState([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('');

  useEffect(() => { loadTrips(); }, []);

  const loadTrips = async () => {
    setLoading(true);
    try {
      const { data } = await routesAPI.adminGetTrips();
      setTrips(data.results || []);
    } catch { toast.error('Failed to load trips.'); }
    finally { setLoading(false); }
  };

  const filtered = statusFilter ? trips.filter(t => t.status === statusFilter) : trips;

  return (
    <div className="page-enter" style={{ minHeight: '100vh', padding: '2rem 0 4rem' }}>
      <div className="container">
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '2rem', flexWrap: 'wrap', gap: '1rem' }}>
          <h2>Trip Management</h2>
          <button className="btn btn-primary" onClick={() => navigate('/admin/trips/new')}>+ Schedule Trip</button>
        </div>

        <div style={{ display: 'flex', gap: '0.5rem', marginBottom: '1.5rem', flexWrap: 'wrap' }}>
          {['', 'SCHEDULED', 'BOARDING', 'DEPARTED', 'COMPLETED', 'CANCELLED'].map(s => (
            <button key={s || 'all'} onClick={() => setStatusFilter(s)}
              className="btn btn-ghost btn-sm"
              style={{
                borderColor: statusFilter === s ? 'var(--amber-500)' : 'var(--border-subtle)',
                color: statusFilter === s ? 'var(--amber-500)' : 'var(--text-secondary)',
              }}>
              {s || 'All'} {s === '' ? `(${trips.length})` : `(${trips.filter(t => t.status === s).length})`}
            </button>
          ))}
        </div>

        {loading ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            {Array.from({ length: 4 }).map((_, i) => <div key={i} className="skeleton" style={{ height: 120, borderRadius: 16 }} />)}
          </div>
        ) : (
          <div className="stagger" style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            {filtered.map(trip => (
              <div key={trip.id} className="card" style={{ display: 'flex', flexWrap: 'wrap', gap: '1rem', alignItems: 'center', justifyContent: 'space-between' }}>
                <div style={{ flex: 1 }}>
                  <div style={{ fontFamily: 'var(--font-display)', fontSize: '1.1rem', fontWeight: 700, marginBottom: 4 }}>
                    {trip.route?.origin || '—'} <span style={{ color: 'var(--amber-500)' }}>→</span> {trip.route?.destination || '—'}
                  </div>
                  <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                    {formatDateTime(trip.departure_time)} · {trip.bus?.registration} · {trip.bus?.name}
                  </div>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '1.5rem', flexWrap: 'wrap' }}>
                  <div style={{ textAlign: 'center' }}>
                    <div style={{ fontFamily: 'var(--font-display)', fontSize: '1.25rem', fontWeight: 800, color: 'var(--amber-500)' }}>
                      {trip.available_seats}
                    </div>
                    <div style={{ fontSize: '0.65rem', color: 'var(--text-muted)' }}>seats left</div>
                  </div>
                  <span className={`badge ${statusColor(trip.status)}`}>{statusLabel(trip.status)}</span>
                  <button className="btn btn-secondary btn-sm" onClick={() => navigate(`/admin/trips/${trip.id}`)}>
                    Manage
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

// ---- Admin Bookings Page ----
const AdminBookings = () => {
  const [bookings, setBookings] = useState([]);
  const [loading,  setLoading]  = useState(true);
  const [statusFilter, setStatusFilter] = useState('');
  const [search, setSearch] = useState('');

  useEffect(() => { loadBookings(); }, [statusFilter]);

  const loadBookings = async () => {
    setLoading(true);
    try {
      const { data } = await bookingsAPI.adminGetBookings({ status: statusFilter || undefined });
      setBookings(data.results || []);
    } catch { toast.error('Failed to load bookings.'); }
    finally { setLoading(false); }
  };

  const filtered = search
    ? bookings.filter(b =>
        b.reference?.toLowerCase().includes(search.toLowerCase()) ||
        b.passenger_name?.toLowerCase().includes(search.toLowerCase())
      )
    : bookings;

  const downloadCSV = () => {
    const headers = ['Reference', 'Passenger', 'Route', 'Departure', 'Seat', 'Amount', 'Status', 'Date'];
    const rows = filtered.map(b => [
      b.reference, b.passenger_name,
      `${b.origin} → ${b.destination}`,
      b.departure_time, b.seat_number,
      `${b.currency} ${b.total_price}`, b.status, b.created_at,
    ]);
    const csv = [headers, ...rows].map(r => r.join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = `bookings_${new Date().toISOString().split('T')[0]}.csv`;
    a.click(); URL.revokeObjectURL(url);
  };

  return (
    <div className="page-enter" style={{ minHeight: '100vh', padding: '2rem 0 4rem' }}>
      <div className="container">
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '2rem', flexWrap: 'wrap', gap: '1rem' }}>
          <h2>Bookings</h2>
          <button className="btn btn-secondary btn-sm" onClick={downloadCSV}>⬇ Export CSV</button>
        </div>

        <div style={{ display: 'flex', gap: '0.75rem', marginBottom: '1.5rem', flexWrap: 'wrap' }}>
          <input
            type="search" className="form-input" placeholder="Search by name or reference..."
            value={search} onChange={e => setSearch(e.target.value)}
            style={{ flex: 1, minWidth: 200, maxWidth: 300 }}
          />
          <div style={{ display: 'flex', gap: '0.5rem' }}>
            {['', 'CONFIRMED', 'BOARDED', 'COMPLETED', 'CANCELLED', 'PENDING', 'FAILED'].map(s => (
              <button key={s || 'all'} onClick={() => setStatusFilter(s)}
                className="btn btn-ghost btn-sm"
                style={{
                  borderColor: statusFilter === s ? 'var(--amber-500)' : 'var(--border-subtle)',
                  color: statusFilter === s ? 'var(--amber-500)' : 'var(--text-secondary)',
                  fontSize: '0.72rem',
                }}>
                {s || 'All'}
              </button>
            ))}
          </div>
        </div>

        {/* Table */}
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.85rem' }}>
            <thead>
              <tr style={{ borderBottom: '1px solid var(--border-default)' }}>
                {['Reference','Passenger','Route','Departure','Seat','Amount','Status','Created'].map(h => (
                  <th key={h} style={{ padding: '0.75rem 1rem', textAlign: 'left', color: 'var(--text-muted)', fontSize: '0.72rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em', whiteSpace: 'nowrap' }}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {loading ? (
                Array.from({ length: 8 }).map((_, i) => (
                  <tr key={i}>
                    {Array.from({ length: 8 }).map((_, j) => (
                      <td key={j} style={{ padding: '0.75rem 1rem' }}>
                        <div className="skeleton" style={{ height: 16, borderRadius: 4 }} />
                      </td>
                    ))}
                  </tr>
                ))
              ) : filtered.map(b => (
                <tr key={b.id} style={{ borderBottom: '1px solid var(--border-subtle)', transition: 'background var(--transition)' }}
                  onMouseEnter={e => e.currentTarget.style.background = 'var(--bg-card)'}
                  onMouseLeave={e => e.currentTarget.style.background = 'transparent'}>
                  <td style={{ padding: '0.75rem 1rem', color: 'var(--amber-500)', fontWeight: 700, fontFamily: 'var(--font-display)', fontSize: '0.82rem' }}>{b.reference}</td>
                  <td style={{ padding: '0.75rem 1rem', whiteSpace: 'nowrap' }}>{b.passenger_name}</td>
                  <td style={{ padding: '0.75rem 1rem', whiteSpace: 'nowrap' }}>{b.origin} → {b.destination}</td>
                  <td style={{ padding: '0.75rem 1rem', whiteSpace: 'nowrap', fontSize: '0.78rem', color: 'var(--text-muted)' }}>{formatDateTime(b.departure_time)}</td>
                  <td style={{ padding: '0.75rem 1rem', fontWeight: 700 }}>#{b.seat_number}</td>
                  <td style={{ padding: '0.75rem 1rem', fontWeight: 700, color: 'var(--amber-500)' }}>${b.total_price}</td>
                  <td style={{ padding: '0.75rem 1rem' }}><span className={`badge ${statusColor(b.status)}`} style={{ fontSize: '0.62rem' }}>{statusLabel(b.status)}</span></td>
                  <td style={{ padding: '0.75rem 1rem', fontSize: '0.72rem', color: 'var(--text-muted)' }}>{timeAgo(b.created_at)}</td>
                </tr>
              ))}
            </tbody>
          </table>

          {!loading && filtered.length === 0 && (
            <div style={{ textAlign: 'center', padding: '2rem', color: 'var(--text-muted)' }}>No bookings found.</div>
          )}
        </div>
      </div>
    </div>
  );
};

export { AdminTrips, AdminBookings };
export default AdminDashboard;
