/**
 * BusCard.js — Trip listing card
 * ================================
 * Displayed in SearchRoutes results and admin trip lists.
 */

import React from 'react';
import { ArrowRight, Clock, Users, Star } from 'lucide-react';
import { formatDate, formatTime, formatCurrency, statusColor, statusLabel } from '../../utils/helpers';

const OccupancyBar = ({ available, total }) => {
  const pct = total > 0 ? ((total - available) / total) * 100 : 0;
  const color = available <= 5 ? '#ef4444' : available <= 10 ? '#f59e0b' : '#10b981';

  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
      <div style={{
        flex: 1, height: 4, background: 'var(--bg-input)', borderRadius: 999,
        overflow: 'hidden',
      }}>
        <div style={{
          width: `${pct}%`, height: '100%', background: color,
          borderRadius: 999, transition: 'width 0.5s ease',
        }} />
      </div>
      <span style={{ fontSize: '0.72rem', color: available <= 5 ? color : 'var(--text-muted)', fontWeight: 600, whiteSpace: 'nowrap' }}>
        {available} left
      </span>
    </div>
  );
};

const BusCard = ({ trip, onSelect, compact = false }) => {
  const durationMs = trip.arrival_time
    ? new Date(trip.arrival_time) - new Date(trip.departure_time)
    : null;
  const durationHrs = durationMs ? Math.floor(durationMs / 3600000) : null;
  const durationMins = durationMs ? Math.floor((durationMs % 3600000) / 60000) : null;

  return (
    <div
      className="card animate-fade-in"
      style={{
        cursor: trip.is_bookable ? 'pointer' : 'default',
        opacity: trip.is_bookable ? 1 : 0.65,
        transition: 'all var(--transition)',
      }}
      onClick={() => trip.is_bookable && onSelect?.(trip)}
      onMouseEnter={e => { if (trip.is_bookable) e.currentTarget.style.borderColor = 'var(--amber-500)'; e.currentTarget.style.boxShadow = 'var(--glow-amber)'; }}
      onMouseLeave={e => { e.currentTarget.style.borderColor = 'var(--border-subtle)'; e.currentTarget.style.boxShadow = 'none'; }}
    >
      {/* Header row */}
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: '1rem', gap: '1rem' }}>
        <div>
          <div style={{ fontSize: '0.72rem', color: 'var(--amber-500)', fontWeight: 700, letterSpacing: '0.06em', textTransform: 'uppercase', marginBottom: 4 }}>
            {trip.company_name}
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
            <div style={{ textAlign: 'center' }}>
              <div style={{ fontFamily: 'var(--font-display)', fontSize: '1.4rem', fontWeight: 800, lineHeight: 1 }}>{formatTime(trip.departure_time)}</div>
              <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)', marginTop: 2 }}>{trip.origin}</div>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', flex: 1, minWidth: 80 }}>
              {durationHrs != null && (
                <div style={{ fontSize: '0.68rem', color: 'var(--text-muted)', marginBottom: 3, display: 'flex', alignItems: 'center', gap: 3 }}>
                  <Clock size={10} /> {durationHrs}h {durationMins}m
                </div>
              )}
              <div style={{ width: '100%', display: 'flex', alignItems: 'center', gap: 3 }}>
                <div style={{ height: 1, flex: 1, background: 'var(--border-default)' }} />
                <ArrowRight size={14} color="var(--amber-500)" />
              </div>
              <div style={{ fontSize: '0.65rem', color: 'var(--text-muted)', marginTop: 3 }}>direct</div>
            </div>

            <div style={{ textAlign: 'center' }}>
              <div style={{ fontFamily: 'var(--font-display)', fontSize: '1.4rem', fontWeight: 800, lineHeight: 1 }}>
                {trip.arrival_time ? formatTime(trip.arrival_time) : '—'}
              </div>
              <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)', marginTop: 2 }}>{trip.destination}</div>
            </div>
          </div>
          <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', marginTop: 6 }}>
            {formatDate(trip.departure_time)}
          </div>
        </div>

        {/* Price + status */}
        <div style={{ textAlign: 'right', flexShrink: 0 }}>
          <div style={{ fontFamily: 'var(--font-display)', fontSize: '1.5rem', fontWeight: 800, color: 'var(--amber-500)', lineHeight: 1 }}>
            ${trip.price}
          </div>
          <div style={{ fontSize: '0.68rem', color: 'var(--text-muted)', marginBottom: 8 }}>{trip.currency}</div>
          <span className={`badge ${statusColor(trip.status)}`}>{statusLabel(trip.status)}</span>
        </div>
      </div>

      {/* Footer row */}
      {!compact && (
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', paddingTop: '0.75rem', borderTop: '1px solid var(--border-subtle)' }}>
          <div style={{ flex: 1, maxWidth: 180 }}>
            <OccupancyBar available={trip.available_seats} total={trip.total_seats} />
          </div>
          {trip.is_bookable && (
            <button
              onClick={e => { e.stopPropagation(); onSelect?.(trip); }}
              className="btn btn-primary btn-sm"
              style={{ marginLeft: '1rem' }}
            >
              Select seats
            </button>
          )}
          {!trip.is_bookable && (
            <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>Not bookable</span>
          )}
        </div>
      )}
    </div>
  );
};

export default BusCard;
