/**
 * BoardingDashboard.js — Conductor Boarding Dashboard
 * =====================================================
 * Depends on:
 *   GET /api/v1/boarding/trips/{id}/manifest/
 *   GET /api/v1/boarding/trips/{id}/logs/
 *   GET /api/v1/boarding/ (conductor active trips)
 */

import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { boardingAPI } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { Users, QrCode, RefreshCw, ChevronRight, CheckCircle, Clock, AlertTriangle } from 'lucide-react';
import { formatDateTime, statusColor, statusLabel, getInitials } from '../../utils/helpers';
import toast from 'react-hot-toast';

const PassengerRow = ({ passenger }) => {
  const boarded = passenger.status === 'BOARDED';
  return (
    <div style={{
      display: 'flex', alignItems: 'center', gap: '0.875rem',
      padding: '0.75rem 1rem', borderRadius: 10,
      background: boarded ? 'rgba(16,185,129,0.06)' : 'var(--bg-input)',
      border: `1px solid ${boarded ? 'rgba(16,185,129,0.2)' : 'var(--border-subtle)'}`,
      transition: 'all var(--transition)',
    }}>
      <div style={{
        width: 36, height: 36, borderRadius: 8, flexShrink: 0,
        background: boarded ? 'rgba(16,185,129,0.15)' : 'var(--bg-elevated)',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        fontSize: '0.75rem', fontWeight: 700,
        color: boarded ? '#10b981' : 'var(--text-muted)',
      }}>
        {boarded ? <CheckCircle size={18} /> : getInitials(passenger.name)}
      </div>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontWeight: 600, fontSize: '0.875rem', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
          {passenger.name}
        </div>
        <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
          Seat {passenger.seat_number} · {passenger.email}
        </div>
      </div>
      <div style={{ textAlign: 'right', flexShrink: 0 }}>
        <span className={`badge ${statusColor(passenger.status)}`} style={{ fontSize: '0.62rem' }}>
          {statusLabel(passenger.status)}
        </span>
        <div style={{ fontSize: '0.68rem', color: 'var(--text-muted)', marginTop: 2 }}>#{passenger.booking_ref?.slice(-6)}</div>
      </div>
    </div>
  );
};

const TripCard = ({ trip, onSelect }) => (
  <button
    onClick={() => onSelect(trip.id)}
    className="card"
    style={{
      cursor: 'pointer', width: '100%', textAlign: 'left',
      display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '1rem',
      background: 'none',
    }}
    onMouseEnter={e => e.currentTarget.style.borderColor = 'var(--amber-500)'}
    onMouseLeave={e => e.currentTarget.style.borderColor = 'var(--border-subtle)'}
  >
    <div>
      <div style={{ fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: '1.05rem', marginBottom: 4 }}>
        {trip.origin} <span style={{ color: 'var(--amber-500)' }}>→</span> {trip.destination}
      </div>
      <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
        {formatDateTime(trip.departure_time)} · {trip.total_seats - trip.available_seats}/{trip.total_seats} booked
      </div>
    </div>
    <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
      <span className={`badge ${statusColor(trip.status)}`}>{statusLabel(trip.status)}</span>
      <ChevronRight size={16} color="var(--text-muted)" />
    </div>
  </button>
);

// ---- Trip list (select active trip) ----
const ConductorTripList = () => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [trips, setTrips] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const load = async () => {
      setLoading(true);
      try {
        const { data } = await boardingAPI.getConductorTrips();
        setTrips(data.results || []);
      } catch { toast.error('Failed to load trips.'); }
      finally { setLoading(false); }
    };
    load();
  }, []);

  return (
    <div className="page-enter" style={{ minHeight: '100vh', padding: '2rem 0 4rem' }}>
      <div className="container" style={{ maxWidth: 680 }}>
        <div style={{ marginBottom: '2rem' }}>
          <h2 style={{ marginBottom: 4 }}>My Trips</h2>
          <p style={{ color: 'var(--text-muted)', fontSize: '0.875rem' }}>
            Welcome, {user?.first_name}. Select a trip to manage boarding.
          </p>
        </div>

        <div style={{ display: 'flex', gap: '0.75rem', marginBottom: '1.5rem' }}>
          <button className="btn btn-primary" onClick={() => navigate('/conductor/scan')} style={{ flex: 1 }}>
            <QrCode size={16} /> Open Scanner
          </button>
        </div>

        {loading ? (
          Array.from({ length: 3 }).map((_, i) => <div key={i} className="skeleton" style={{ height: 90, borderRadius: 16, marginBottom: '0.75rem' }} />)
        ) : trips.length > 0 ? (
          <div className="stagger" style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
            {trips.map(trip => (
              <TripCard key={trip.id} trip={trip} onSelect={(id) => navigate(`/conductor/trips/${id}`)} />
            ))}
          </div>
        ) : (
          <div style={{ textAlign: 'center', padding: '3rem', background: 'var(--bg-card)', borderRadius: 20, border: '1px solid var(--border-subtle)' }}>
            <div style={{ fontSize: '2.5rem', marginBottom: '0.75rem' }}>🚌</div>
            <h3 style={{ marginBottom: '0.5rem' }}>No active trips</h3>
            <p style={{ color: 'var(--text-secondary)', fontSize: '0.875rem' }}>No trips are currently scheduled for boarding.</p>
          </div>
        )}
      </div>
    </div>
  );
};

// ---- Trip manifest + boarding stats ----
const BoardingDashboard = () => {
  const { tripId } = useParams();
  const navigate   = useNavigate();
  const [manifest,  setManifest]  = useState(null);
  const [logs,      setLogs]      = useState([]);
  const [loading,   setLoading]   = useState(true);
  const [search,    setSearch]    = useState('');
  const [activeTab, setActiveTab] = useState('manifest');

  const load = useCallback(async () => {
    try {
      const [mRes, lRes] = await Promise.all([
        boardingAPI.getTripManifest(tripId),
        boardingAPI.getBoardingLogs(tripId),
      ]);
      setManifest(mRes.data);
      setLogs(lRes.data.logs || []);
    } catch { toast.error('Failed to load manifest.'); }
    finally { setLoading(false); }
  }, [tripId]);

  useEffect(() => {
    load();
    const interval = setInterval(load, 30000); // refresh every 30s
    return () => clearInterval(interval);
  }, [load]);

  const boarded  = manifest?.passengers?.filter(p => p.status === 'BOARDED').length  || 0;
  const total    = manifest?.total_booked || 0;
  const pct      = total > 0 ? Math.round((boarded / total) * 100) : 0;

  const filtered = (manifest?.passengers || []).filter(p =>
    !search ||
    p.name?.toLowerCase().includes(search.toLowerCase()) ||
    p.seat_number?.includes(search) ||
    p.booking_ref?.toLowerCase().includes(search.toLowerCase())
  );

  if (loading) {
    return (
      <div className="container" style={{ padding: '3rem 1.5rem' }}>
        <div className="skeleton" style={{ height: 120, borderRadius: 16, marginBottom: '1.5rem' }} />
        {Array.from({ length: 6 }).map((_, i) => <div key={i} className="skeleton" style={{ height: 60, borderRadius: 10, marginBottom: '0.5rem' }} />)}
      </div>
    );
  }

  return (
    <div className="page-enter" style={{ minHeight: '100vh', padding: '2rem 0 4rem' }}>
      <div className="container" style={{ maxWidth: 680 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1.5rem', flexWrap: 'wrap', gap: '1rem' }}>
          <div>
            <h2 style={{ marginBottom: 4 }}>{manifest?.route || 'Trip Manifest'}</h2>
            <p style={{ color: 'var(--text-muted)', fontSize: '0.875rem' }}>
              {manifest?.departure ? formatDateTime(manifest.departure) : ''}
            </p>
          </div>
          <div style={{ display: 'flex', gap: '0.5rem' }}>
            <button className="btn btn-ghost btn-sm" onClick={load}><RefreshCw size={13} /> Refresh</button>
            <button className="btn btn-primary btn-sm" onClick={() => navigate('/conductor/scan')}>
              <QrCode size={14} /> Scan
            </button>
          </div>
        </div>

        {/* Boarding progress */}
        <div className="card" style={{ marginBottom: '1.5rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
            <div>
              <div style={{ fontFamily: 'var(--font-display)', fontSize: '2rem', fontWeight: 800, lineHeight: 1 }}>
                {boarded}<span style={{ fontSize: '1.1rem', color: 'var(--text-muted)', fontWeight: 400 }}>/{total}</span>
              </div>
              <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: 2 }}>Passengers boarded</div>
            </div>
            <div style={{ textAlign: 'right' }}>
              <div style={{ fontFamily: 'var(--font-display)', fontSize: '2rem', fontWeight: 800, color: pct >= 80 ? '#10b981' : 'var(--amber-500)', lineHeight: 1 }}>
                {pct}%
              </div>
              <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: 2 }}>complete</div>
            </div>
          </div>
          <div style={{ height: 10, background: 'var(--bg-input)', borderRadius: 999, overflow: 'hidden' }}>
            <div style={{
              width: `${pct}%`, height: '100%', borderRadius: 999,
              background: `linear-gradient(90deg, var(--amber-500), ${pct >= 80 ? '#10b981' : 'var(--amber-600)'})`,
              transition: 'width 0.6s ease',
            }} />
          </div>
          <div style={{ display: 'flex', gap: '1.5rem', marginTop: '0.75rem', fontSize: '0.75rem' }}>
            <span style={{ color: '#10b981' }}>✓ {boarded} boarded</span>
            <span style={{ color: 'var(--text-muted)' }}>⏳ {total - boarded} pending</span>
            <span style={{ color: '#ef4444' }}>✗ {logs.filter(l => l.result !== 'SUCCESS').length} errors</span>
          </div>
        </div>

        {/* Tabs */}
        <div style={{ display: 'flex', gap: 0, marginBottom: '1.25rem', background: 'var(--bg-card)', borderRadius: 10, padding: 4 }}>
          {['manifest', 'logs'].map(tab => (
            <button
              key={tab}
              onClick={() => setActiveTab(tab)}
              style={{
                flex: 1, padding: '0.6rem', borderRadius: 8, border: 'none', cursor: 'pointer',
                background: activeTab === tab ? 'var(--bg-elevated)' : 'transparent',
                color: activeTab === tab ? 'var(--text-primary)' : 'var(--text-muted)',
                fontWeight: 600, fontSize: '0.85rem', textTransform: 'capitalize',
                transition: 'all var(--transition)',
              }}
            >
              {tab === 'manifest' ? `Manifest (${total})` : `Scan Logs (${logs.length})`}
            </button>
          ))}
        </div>

        {/* Search */}
        {activeTab === 'manifest' && (
          <input
            type="search" className="form-input" placeholder="Search by name, seat, or reference..."
            value={search} onChange={e => setSearch(e.target.value)}
            style={{ marginBottom: '1rem' }}
          />
        )}

        {/* Manifest list */}
        {activeTab === 'manifest' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
            {filtered.length > 0 ? filtered.map((p, i) => (
              <PassengerRow key={i} passenger={p} />
            )) : (
              <div style={{ textAlign: 'center', padding: '2rem', color: 'var(--text-muted)' }}>
                {search ? 'No matching passengers.' : 'No passengers booked yet.'}
              </div>
            )}
          </div>
        )}

        {/* Scan logs */}
        {activeTab === 'logs' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
            {logs.length > 0 ? logs.map((log, i) => {
              const isOk = log.result === 'SUCCESS';
              return (
                <div key={i} style={{
                  display: 'flex', alignItems: 'center', gap: '0.75rem',
                  padding: '0.75rem 1rem', borderRadius: 10,
                  background: isOk ? 'rgba(16,185,129,0.06)' : 'rgba(245,158,11,0.06)',
                  border: `1px solid ${isOk ? 'rgba(16,185,129,0.2)' : 'rgba(245,158,11,0.2)'}`,
                  fontSize: '0.82rem',
                }}>
                  {isOk ? <CheckCircle size={16} color="#10b981" /> : <AlertTriangle size={16} color="#f59e0b" />}
                  <div style={{ flex: 1 }}>
                    <div style={{ fontWeight: 600 }}>{log.booking_ref}</div>
                    <div style={{ color: 'var(--text-muted)', fontSize: '0.72rem' }}>by {log.conductor}</div>
                  </div>
                  <div style={{ textAlign: 'right' }}>
                    <span className={`badge ${isOk ? 'badge-success' : 'badge-warning'}`} style={{ fontSize: '0.6rem' }}>{log.result}</span>
                    <div style={{ fontSize: '0.68rem', color: 'var(--text-muted)', marginTop: 2 }}>
                      {new Date(log.scanned_at).toLocaleTimeString()}
                    </div>
                  </div>
                </div>
              );
            }) : (
              <div style={{ textAlign: 'center', padding: '2rem', color: 'var(--text-muted)' }}>No scans yet.</div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

export { ConductorTripList };
export default BoardingDashboard;
