/**
 * SeatMap.js — Interactive Bus Seat Picker
 * =========================================
 * Renders a visual bus seat layout with color-coded availability.
 * Calls GET /api/v1/routes/trips/{trip_id}/seats/ for seat data.
 *
 * Seat status colors:
 *   AVAILABLE  → green  (selectable)
 *   LOCKED     → amber  (held by another user, not selectable)
 *   BOOKED     → red    (confirmed booking, not selectable)
 *   HELD       → blue   (current user's own lock)
 *   SELECTED   → indigo (user's current selection, not yet locked)
 *
 * Props:
 *   seats         — array from API
 *   selectedSeat  — currently selected seat ID (or null)
 *   onSeatSelect  — callback(seat) when seat is clicked
 *   isLoading     — show skeleton
 */

import React, { useMemo } from 'react';

const SEAT_SIZE = 38;
const SEAT_GAP  = 6;
const AISLE_GAP = 18;
const SEATS_PER_ROW = 4; // 2 + aisle + 2

const SeatCell = ({ seat, isSelected, onClick }) => {
  const isSelectable = seat.status === 'AVAILABLE' || seat.status === 'HELD';

  const colors = {
    AVAILABLE: { bg: 'rgba(16,185,129,0.15)',  border: 'rgba(16,185,129,0.5)',  text: '#10b981' },
    LOCKED:    { bg: 'rgba(245,158,11,0.15)',  border: 'rgba(245,158,11,0.4)',  text: '#f59e0b' },
    BOOKED:    { bg: 'rgba(239,68,68,0.15)',   border: 'rgba(239,68,68,0.4)',   text: '#ef4444' },
    HELD:      { bg: 'rgba(99,102,241,0.2)',   border: 'rgba(99,102,241,0.6)',  text: '#6366f1' },
    SELECTED:  { bg: 'rgba(59,130,246,0.3)',   border: 'rgba(59,130,246,0.8)',  text: '#3b82f6' },
  };

  const state = isSelected ? 'SELECTED' : seat.status;
  const c = colors[state] || colors.AVAILABLE;

  return (
    <button
      onClick={() => isSelectable && onClick(seat)}
      title={`Seat ${seat.seat_number} — ${seat.status}${seat.is_window ? ' (Window)' : ''}`}
      style={{
        width: SEAT_SIZE, height: SEAT_SIZE,
        background: c.bg,
        border: `1.5px solid ${c.border}`,
        borderRadius: '8px 8px 6px 6px',
        display: 'flex', alignItems: 'center', justifyContent: 'center', flexDirection: 'column',
        cursor: isSelectable ? 'pointer' : 'not-allowed',
        transition: 'all 180ms ease',
        transform: isSelected ? 'scale(1.08)' : 'scale(1)',
        boxShadow: isSelected ? `0 0 12px ${c.border}` : 'none',
        position: 'relative',
        flexShrink: 0,
      }}
    >
      {/* Seat back nub */}
      <div style={{
        position: 'absolute', top: -3, left: '50%', transform: 'translateX(-50%)',
        width: 16, height: 5, background: c.border,
        borderRadius: '3px 3px 0 0',
      }} />

      <span style={{ fontSize: '0.68rem', fontWeight: 700, color: c.text, lineHeight: 1 }}>
        {seat.seat_number}
      </span>
      {seat.is_window && (
        <span style={{ fontSize: '0.45rem', color: c.text, opacity: 0.7, lineHeight: 1 }}>W</span>
      )}
    </button>
  );
};

const SeatMapSkeleton = () => (
  <div style={{ display: 'flex', flexDirection: 'column', gap: 8, alignItems: 'center' }}>
    {Array.from({ length: 11 }).map((_, r) => (
      <div key={r} style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
        {Array.from({ length: 5 }).map((_, c) => (
          <div
            key={c}
            className="skeleton"
            style={{
              width: c === 2 ? 18 : SEAT_SIZE,
              height: c === 2 ? SEAT_SIZE : SEAT_SIZE,
              borderRadius: 8,
              opacity: c === 2 ? 0 : 1,
            }}
          />
        ))}
      </div>
    ))}
  </div>
);

const SeatMap = ({ seats = [], selectedSeat, onSeatSelect, isLoading }) => {
  // Group seats into rows of 4 (2 + aisle + 2)
  const rows = useMemo(() => {
    const sorted = [...seats].sort((a, b) => a.position - b.position);
    const rowData = [];
    for (let i = 0; i < sorted.length; i += SEATS_PER_ROW) {
      rowData.push(sorted.slice(i, i + SEATS_PER_ROW));
    }
    return rowData;
  }, [seats]);

  const stats = useMemo(() => ({
    available: seats.filter(s => s.status === 'AVAILABLE').length,
    locked:    seats.filter(s => s.status === 'LOCKED').length,
    booked:    seats.filter(s => s.status === 'BOOKED').length,
    total:     seats.length,
  }), [seats]);

  if (isLoading) return <SeatMapSkeleton />;

  return (
    <div>
      {/* Legend */}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.75rem', marginBottom: '1.5rem', justifyContent: 'center' }}>
        {[
          { color: '#10b981', label: `Available (${stats.available})`, bg: 'rgba(16,185,129,0.12)' },
          { color: '#f59e0b', label: `Locked (${stats.locked})`,       bg: 'rgba(245,158,11,0.12)' },
          { color: '#ef4444', label: `Booked (${stats.booked})`,       bg: 'rgba(239,68,68,0.12)' },
          { color: '#3b82f6', label: 'Selected',                       bg: 'rgba(59,130,246,0.15)' },
        ].map(item => (
          <div key={item.label} style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: '0.78rem' }}>
            <div style={{
              width: 14, height: 14, borderRadius: 3,
              background: item.bg, border: `1.5px solid ${item.color}`,
            }} />
            <span style={{ color: 'var(--text-secondary)' }}>{item.label}</span>
          </div>
        ))}
      </div>

      {/* Bus outline */}
      <div style={{
        background: 'var(--bg-input)', borderRadius: 16,
        border: '1px solid var(--border-default)',
        padding: '1.5rem 1rem',
        maxWidth: 340, margin: '0 auto',
      }}>
        {/* Driver area */}
        <div style={{
          background: 'var(--bg-elevated)', border: '1px solid var(--border-default)',
          borderRadius: 10, padding: '0.5rem', marginBottom: '1rem',
          display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.5rem',
        }}>
          <span style={{ fontSize: '1.2rem' }}>🚌</span>
          <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)', fontWeight: 600 }}>DRIVER / FRONT</span>
        </div>

        {/* Column headers */}
        <div style={{
          display: 'grid',
          gridTemplateColumns: `${SEAT_SIZE}px ${SEAT_SIZE}px ${AISLE_GAP}px ${SEAT_SIZE}px ${SEAT_SIZE}px`,
          gap: `0 ${SEAT_GAP}px`,
          marginBottom: 8,
          justifyContent: 'center',
        }}>
          {['A','B','','C','D'].map((label, i) => (
            <div key={i} style={{
              textAlign: 'center', fontSize: '0.7rem',
              fontWeight: 700, color: 'var(--text-muted)',
              letterSpacing: '0.05em',
            }}>
              {label}
            </div>
          ))}
        </div>

        {/* Seat rows */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: SEAT_GAP, alignItems: 'center' }}>
          {rows.map((rowSeats, rowIndex) => (
            <div key={rowIndex} style={{
              display: 'grid',
              gridTemplateColumns: `${SEAT_SIZE}px ${SEAT_SIZE}px ${AISLE_GAP}px ${SEAT_SIZE}px ${SEAT_SIZE}px`,
              gap: `0 ${SEAT_GAP}px`,
              alignItems: 'center',
            }}>
              {rowSeats.slice(0, 2).map(seat => (
                <SeatCell
                  key={seat.id}
                  seat={seat}
                  isSelected={selectedSeat?.id === seat.id}
                  onClick={onSeatSelect}
                />
              ))}

              {/* Aisle label */}
              <div style={{
                width: AISLE_GAP, textAlign: 'center',
                fontSize: '0.6rem', color: 'var(--text-disabled)',
                fontWeight: 600, letterSpacing: '0.06em',
              }}>
                {rowIndex === Math.floor(rows.length / 2) ? '│' : ''}
              </div>

              {rowSeats.slice(2).map(seat => (
                <SeatCell
                  key={seat.id}
                  seat={seat}
                  isSelected={selectedSeat?.id === seat.id}
                  onClick={onSeatSelect}
                />
              ))}
            </div>
          ))}
        </div>

        {/* Rear */}
        <div style={{
          background: 'var(--bg-elevated)', borderRadius: 10,
          marginTop: '1rem', height: 28, display: 'flex',
          alignItems: 'center', justifyContent: 'center',
        }}>
          <span style={{ fontSize: '0.7rem', color: 'var(--text-disabled)', fontWeight: 600 }}>REAR</span>
        </div>
      </div>

      {/* Selected seat info */}
      {selectedSeat && (
        <div className="animate-fade-in" style={{
          marginTop: '1.5rem', padding: '1rem', borderRadius: 12,
          background: 'rgba(59,130,246,0.1)', border: '1px solid rgba(59,130,246,0.3)',
          display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '1rem',
        }}>
          <span style={{ fontSize: '1.5rem', fontWeight: 800, color: '#3b82f6' }}>
            Seat {selectedSeat.seat_number}
          </span>
          <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
            {selectedSeat.deck === 'U' ? '🏢 Upper Deck' : '🚌 Lower Deck'}
            {selectedSeat.is_window && ' · 🪟 Window'}
          </div>
        </div>
      )}
    </div>
  );
};

export default SeatMap;
