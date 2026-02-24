/**
 * SearchRoutes.js — Customer Trip Search
 * =========================================
 * Depends on: GET /api/v1/routes/trips/?origin=&destination=&date=
 */

import React, { useState, useEffect } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { routesAPI } from '../../services/api';
import BusCard from '../../components/ui/BusCard';
import { Search, MapPin, Calendar, ArrowRightLeft, Bus } from 'lucide-react';
import toast from 'react-hot-toast';
import { formatDate } from '../../utils/helpers';

const DESTINATIONS = ['Harare', 'Bulawayo', 'Mutare', 'Gweru', 'Masvingo', 'Victoria Falls', 'Marondera', 'Bindura', 'Karoi', 'Hwange'];

const SearchForm = ({ onSearch, initialValues }) => {
  const [origin,      setOrigin]      = useState(initialValues?.origin || '');
  const [destination, setDestination] = useState(initialValues?.destination || '');
  const [date,        setDate]        = useState(initialValues?.date || '');
  const [isLoading,   setIsLoading]   = useState(false);

  const swap = () => { setOrigin(destination); setDestination(origin); };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!origin || !destination) { toast.error('Please select origin and destination'); return; }
    setIsLoading(true);
    await onSearch({ origin, destination, date });
    setIsLoading(false);
  };

  return (
    <form onSubmit={handleSubmit} style={{
      background: 'var(--bg-card)', borderRadius: 20,
      border: '1px solid var(--border-default)',
      padding: '1.5rem', boxShadow: 'var(--shadow-xl)',
    }}>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr auto 1fr', gap: '0.75rem', alignItems: 'end', marginBottom: '0.75rem' }}>
        {/* Origin */}
        <div className="form-group">
          <label className="form-label" style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
            <MapPin size={11} /> From
          </label>
          <div style={{ position: 'relative' }}>
            <select
              className="form-input"
              value={origin}
              onChange={e => setOrigin(e.target.value)}
              style={{ paddingLeft: '1rem', appearance: 'none' }}
            >
              <option value="">Select city...</option>
              {DESTINATIONS.map(d => <option key={d} value={d}>{d}</option>)}
            </select>
          </div>
        </div>

        {/* Swap button */}
        <button
          type="button" onClick={swap}
          style={{
            width: 40, height: 40, borderRadius: 10, marginBottom: 1,
            background: 'var(--bg-elevated)', border: '1px solid var(--border-default)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            cursor: 'pointer', color: 'var(--amber-500)', transition: 'all var(--transition)',
            flexShrink: 0,
          }}
          onMouseEnter={e => e.currentTarget.style.background = 'rgba(245,158,11,0.1)'}
          onMouseLeave={e => e.currentTarget.style.background = 'var(--bg-elevated)'}
        >
          <ArrowRightLeft size={16} />
        </button>

        {/* Destination */}
        <div className="form-group">
          <label className="form-label" style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
            <MapPin size={11} /> To
          </label>
          <select
            className="form-input"
            value={destination}
            onChange={e => setDestination(e.target.value)}
            style={{ appearance: 'none' }}
          >
            <option value="">Select city...</option>
            {DESTINATIONS.filter(d => d !== origin).map(d => <option key={d} value={d}>{d}</option>)}
          </select>
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr auto', gap: '0.75rem', alignItems: 'end' }}>
        <div className="form-group">
          <label className="form-label" style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
            <Calendar size={11} /> Travel Date
          </label>
          <input
            type="date" className="form-input"
            value={date}
            min={new Date().toISOString().split('T')[0]}
            onChange={e => setDate(e.target.value)}
          />
        </div>
        <button
          type="submit"
          className="btn btn-primary"
          disabled={isLoading}
          style={{ height: 44, minWidth: 140, marginBottom: 1 }}
        >
          {isLoading ? <><div className="spinner" /> Searching...</> : <><Search size={16} /> Search Trips</>}
        </button>
      </div>
    </form>
  );
};

const SearchRoutes = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [trips,    setTrips]    = useState([]);
  const [searched, setSearched] = useState(false);
  const [loading,  setLoading]  = useState(false);
  const [query,    setQuery]    = useState({ origin: '', destination: '' });

  // Auto-search if query params present
  useEffect(() => {
    const origin = searchParams.get('origin');
    const destination = searchParams.get('destination');
    const date = searchParams.get('date');
    if (origin && destination) {
      setQuery({ origin, destination, date });
      handleSearch({ origin, destination, date });
    }
  }, []);

  const handleSearch = async (params) => {
    setLoading(true);
    setQuery(params);
    try {
      const { data } = await routesAPI.searchTrips(params);
      setTrips(data.results || data);
      setSearched(true);
    } catch (err) {
      toast.error('Search failed. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleSelectTrip = (trip) => {
    navigate(`/book/${trip.id}`);
  };

  return (
    <div className="page-enter" style={{ minHeight: '100vh' }}>
      {/* Hero */}
      <div style={{
        background: 'linear-gradient(160deg, var(--bg-surface) 0%, var(--bg-base) 100%)',
        padding: '4rem 0 3rem',
        position: 'relative', overflow: 'hidden',
      }}>
        {/* Decorative elements */}
        <div style={{
          position: 'absolute', top: -80, right: -80, width: 400, height: 400,
          borderRadius: '50%', background: 'radial-gradient(circle, rgba(245,158,11,0.08) 0%, transparent 70%)',
          pointerEvents: 'none',
        }} />
        <div style={{
          position: 'absolute', bottom: -40, left: -40, width: 300, height: 300,
          borderRadius: '50%', background: 'radial-gradient(circle, rgba(20,184,166,0.06) 0%, transparent 70%)',
          pointerEvents: 'none',
        }} />

        <div className="container">
          <div style={{ maxWidth: 640, margin: '0 auto', textAlign: 'center', marginBottom: '2.5rem' }}>
            <div style={{
              display: 'inline-flex', alignItems: 'center', gap: '0.5rem',
              background: 'rgba(245,158,11,0.1)', border: '1px solid rgba(245,158,11,0.3)',
              borderRadius: 999, padding: '0.35rem 1rem', marginBottom: '1.25rem',
              fontSize: '0.78rem', fontWeight: 600, color: 'var(--amber-500)',
            }}>
              <Bus size={13} /> Zimbabwe's #1 Bus Booking Platform
            </div>
            <h1 style={{ marginBottom: '1rem' }}>
              Travel Smarter,<br />
              <span style={{ color: 'var(--amber-500)' }}>Book Instantly.</span>
            </h1>
            <p style={{ color: 'var(--text-secondary)', fontSize: '1.1rem', lineHeight: 1.7 }}>
              Secure your seat on hundreds of daily routes across Zimbabwe.
              Real-time availability, instant confirmation.
            </p>
          </div>

          <div style={{ maxWidth: 700, margin: '0 auto' }}>
            <SearchForm onSearch={handleSearch} initialValues={query} />
          </div>
        </div>
      </div>

      {/* Results */}
      <div className="container" style={{ padding: '3rem 1.5rem' }}>
        {loading && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            {Array.from({ length: 3 }).map((_, i) => (
              <div key={i} className="skeleton" style={{ height: 140, borderRadius: 16 }} />
            ))}
          </div>
        )}

        {!loading && searched && (
          <>
            <div style={{ marginBottom: '1.5rem', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <div>
                <h2 style={{ fontSize: '1.25rem', marginBottom: 4 }}>
                  {query.origin} → {query.destination}
                </h2>
                <p style={{ color: 'var(--text-muted)', fontSize: '0.85rem' }}>
                  {trips.length} trip{trips.length !== 1 ? 's' : ''} found
                  {query.date ? ` for ${formatDate(query.date + 'T00:00:00')}` : ''}
                </p>
              </div>
              {trips.length > 0 && (
                <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                  Prices from ${Math.min(...trips.map(t => parseFloat(t.price))).toFixed(2)}
                </span>
              )}
            </div>

            {trips.length > 0 ? (
              <div className="stagger" style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                {trips.map(trip => (
                  <BusCard key={trip.id} trip={trip} onSelect={handleSelectTrip} />
                ))}
              </div>
            ) : (
              <div style={{
                textAlign: 'center', padding: '4rem 2rem',
                background: 'var(--bg-card)', borderRadius: 20, border: '1px solid var(--border-subtle)',
              }}>
                <div style={{ fontSize: '3rem', marginBottom: '1rem' }}>🚌</div>
                <h3 style={{ marginBottom: '0.5rem' }}>No trips found</h3>
                <p style={{ color: 'var(--text-secondary)' }}>
                  Try a different date or check back later for new schedules.
                </p>
              </div>
            )}
          </>
        )}

        {!loading && !searched && (
          /* Popular routes */
          <div>
            <h3 style={{ marginBottom: '1.5rem', color: 'var(--text-secondary)', fontWeight: 600, fontSize: '0.85rem', textTransform: 'uppercase', letterSpacing: '0.08em' }}>
              Popular Routes
            </h3>
            <div className="grid-3 stagger">
              {[
                { origin: 'Harare', destination: 'Bulawayo', price: '15.00', duration: '5h' },
                { origin: 'Harare', destination: 'Mutare',   price: '10.00', duration: '3.5h' },
                { origin: 'Bulawayo', destination: 'Victoria Falls', price: '20.00', duration: '6h' },
                { origin: 'Harare', destination: 'Masvingo', price: '12.00', duration: '3h' },
                { origin: 'Harare', destination: 'Gweru',    price: '9.00',  duration: '2.5h' },
                { origin: 'Harare', destination: 'Kariba',   price: '18.00', duration: '4h' },
              ].map(route => (
                <button
                  key={`${route.origin}-${route.destination}`}
                  onClick={() => handleSearch({ origin: route.origin, destination: route.destination })}
                  className="card animate-fade-in"
                  style={{
                    cursor: 'pointer', border: '1px solid var(--border-subtle)',
                    textAlign: 'left', transition: 'all var(--transition)',
                    background: 'none',
                  }}
                  onMouseEnter={e => { e.currentTarget.style.borderColor = 'var(--amber-500)'; e.currentTarget.style.boxShadow = 'var(--glow-amber)'; }}
                  onMouseLeave={e => { e.currentTarget.style.borderColor = 'var(--border-subtle)'; e.currentTarget.style.boxShadow = 'none'; }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                    <div>
                      <div style={{ fontFamily: 'var(--font-display)', fontWeight: 700, marginBottom: 4 }}>
                        {route.origin}
                        <span style={{ color: 'var(--amber-500)', margin: '0 6px' }}>→</span>
                        {route.destination}
                      </div>
                      <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                        ~{route.duration} journey
                      </div>
                    </div>
                    <div style={{ fontFamily: 'var(--font-display)', color: 'var(--amber-500)', fontWeight: 800, fontSize: '1.1rem' }}>
                      ${route.price}
                    </div>
                  </div>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default SearchRoutes;
