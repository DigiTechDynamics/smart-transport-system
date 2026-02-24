/**
 * TicketPreview.js — Digital Boarding Pass
 * ==========================================
 * Depends on: GET /api/v1/tickets/{booking_ref}/
 *
 * Features:
 *  - Animated ticket card with QR code
 *  - Download PDF (backend or client-side fallback)
 *  - Share / print support
 */

import React, { useState, useEffect, useRef } from 'react';
import { useParams, useNavigate, useLocation } from 'react-router-dom';
import { ticketsAPI } from '../../services/api';
import { downloadTicketPDF, qrElementToDataUrl } from '../../utils/pdfGenerator';
import QRCode from 'react-qr-code';
import { ArrowLeft, Download, Printer, Share2, CheckCircle, Clock } from 'lucide-react';
import toast from 'react-hot-toast';
import { formatDateTime, formatDate } from '../../utils/helpers';

const BookingSuccess = () => {
  const location   = useLocation();
  const navigate   = useNavigate();
  const stateData  = location.state;

  return (
    <div className="page-enter" style={{
      minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center',
      padding: '2rem',
    }}>
      <div style={{ textAlign: 'center', maxWidth: 480 }}>
        <div className="animate-scale-in" style={{
          width: 96, height: 96, borderRadius: '50%',
          background: 'rgba(16,185,129,0.12)', border: '2px solid #10b981',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          margin: '0 auto 2rem',
        }}>
          <CheckCircle size={48} color="#10b981" />
        </div>
        <h1 style={{ marginBottom: '0.75rem', color: '#10b981' }}>Booking Confirmed!</h1>
        <p style={{ color: 'var(--text-secondary)', marginBottom: '2rem', fontSize: '1.05rem' }}>
          Your ticket is being generated. Check your email for a confirmation.
        </p>
        {stateData?.bookingRef && (
          <div style={{
            background: 'var(--bg-card)', border: '1px solid var(--border-default)',
            borderRadius: 12, padding: '1rem 1.5rem', marginBottom: '2rem', display: 'inline-block',
          }}>
            <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginBottom: 4 }}>Booking Reference</div>
            <div style={{ fontFamily: 'var(--font-display)', fontSize: '1.4rem', fontWeight: 800, color: 'var(--amber-500)', letterSpacing: '0.05em' }}>
              {stateData.bookingRef}
            </div>
          </div>
        )}
        <div style={{ display: 'flex', gap: '0.75rem', justifyContent: 'center', flexWrap: 'wrap' }}>
          {stateData?.bookingRef && (
            <button
              className="btn btn-primary"
              onClick={() => navigate(`/tickets/${stateData.bookingRef}`)}
            >
              View Ticket
            </button>
          )}
          <button className="btn btn-secondary" onClick={() => navigate('/bookings')}>
            My Bookings
          </button>
        </div>
      </div>
    </div>
  );
};

const TicketCard = ({ ticket, qrRef }) => (
  <div style={{
    background: 'var(--bg-card)', borderRadius: 24,
    border: '1px solid var(--border-default)',
    overflow: 'hidden', maxWidth: 420, margin: '0 auto',
    boxShadow: 'var(--shadow-xl)',
    position: 'relative',
  }}>
    {/* Header band */}
    <div style={{
      background: 'linear-gradient(135deg, var(--amber-500), var(--amber-600))',
      padding: '1.25rem 1.5rem',
      display: 'flex', justifyContent: 'space-between', alignItems: 'center',
    }}>
      <div>
        <div style={{ fontFamily: 'var(--font-display)', fontSize: '1.2rem', fontWeight: 800, color: '#0a0f1e' }}>
          SmartTransport
        </div>
        <div style={{ fontSize: '0.7rem', color: 'rgba(10,15,30,0.7)', fontWeight: 600, letterSpacing: '0.08em', textTransform: 'uppercase' }}>
          Boarding Pass
        </div>
      </div>
      <div style={{
        background: '#0a0f1e', borderRadius: 8,
        padding: '0.3rem 0.75rem', fontSize: '0.7rem',
        fontWeight: 700, color: 'var(--amber-500)', letterSpacing: '0.06em',
      }}>
        {ticket.status || 'CONFIRMED'}
      </div>
    </div>

    {/* Route */}
    <div style={{ padding: '1.5rem 1.5rem 0' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', marginBottom: '1.5rem' }}>
        <div style={{ flex: 1 }}>
          <div style={{ fontSize: '0.65rem', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 2 }}>From</div>
          <div style={{ fontFamily: 'var(--font-display)', fontSize: '1.6rem', fontWeight: 800, lineHeight: 1 }}>{ticket.origin}</div>
        </div>
        <div style={{ color: 'var(--amber-500)', fontWeight: 800, fontSize: '1.25rem', flexShrink: 0 }}>→</div>
        <div style={{ flex: 1, textAlign: 'right' }}>
          <div style={{ fontSize: '0.65rem', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 2 }}>To</div>
          <div style={{ fontFamily: 'var(--font-display)', fontSize: '1.6rem', fontWeight: 800, lineHeight: 1 }}>{ticket.destination}</div>
        </div>
      </div>

      {/* Details grid */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem', marginBottom: '1.25rem' }}>
        {[
          ['Departure', ticket.departure ? formatDateTime(ticket.departure) : '—'],
          ['Seat',      ticket.seat || '—'],
          ['Passenger', ticket.passenger],
          ['Ref',       ticket.booking_reference],
        ].map(([label, val]) => (
          <div key={label}>
            <div style={{ fontSize: '0.65rem', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 2 }}>{label}</div>
            <div style={{ fontWeight: 600, fontSize: '0.85rem', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{val}</div>
          </div>
        ))}
      </div>
    </div>

    {/* Ticket tear perforation */}
    <div style={{
      display: 'flex', alignItems: 'center', margin: '0 1rem',
      gap: 6, position: 'relative',
    }}>
      {/* Left notch */}
      <div style={{ width: 20, height: 20, borderRadius: '50%', background: 'var(--bg-base)', flexShrink: 0, marginLeft: -28 }} />
      {/* Dashed line */}
      <div style={{ flex: 1, borderTop: '1.5px dashed var(--border-default)' }} />
      {/* Right notch */}
      <div style={{ width: 20, height: 20, borderRadius: '50%', background: 'var(--bg-base)', flexShrink: 0, marginRight: -28 }} />
    </div>

    {/* QR section */}
    <div style={{
      padding: '1.25rem 1.5rem 1.5rem',
      display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.75rem',
    }}>
      <div ref={qrRef} style={{ background: '#fff', padding: 12, borderRadius: 12 }}>
        <QRCode
          value={ticket.qr_token || `ST-${ticket.booking_reference}`}
          size={140}
          bgColor="#ffffff"
          fgColor="#0a0f1e"
          level="H"
        />
      </div>
      <div style={{ textAlign: 'center', fontSize: '0.72rem', color: 'var(--text-muted)' }}>
        Present this QR code to the conductor at boarding<br />
        <span style={{ color: 'var(--text-disabled)' }}>
          Valid until {ticket.expires_at ? formatDate(ticket.expires_at) : '48hrs after departure'}
        </span>
      </div>
    </div>
  </div>
);

const TicketPreview = () => {
  const { bookingRef } = useParams();
  const navigate = useNavigate();
  const qrRef    = useRef(null);
  const [ticket,    setTicket]    = useState(null);
  const [loading,   setLoading]   = useState(true);
  const [downloading, setDownloading] = useState(false);
  const [polling,   setPolling]   = useState(false);

  useEffect(() => {
    loadTicket();
  }, [bookingRef]);

  const loadTicket = async () => {
    setLoading(true);
    try {
      const { data } = await ticketsAPI.getTicket(bookingRef);
      setTicket(data);
    } catch (err) {
      if (err.response?.status === 202) {
        // Ticket still being generated
        setPolling(true);
        setTimeout(() => { loadTicket(); }, 3000);
      } else {
        toast.error('Ticket not found.');
        navigate('/bookings');
      }
    } finally {
      setLoading(false);
    }
  };

  const handleDownloadPDF = async () => {
    setDownloading(true);
    try {
      // Try backend PDF first
      const backendUrl = ticketsAPI.getDownloadUrl(bookingRef);
      if (backendUrl && ticket?.pdf_url) {
        window.open(ticket.pdf_url, '_blank');
      } else {
        // Generate client-side PDF
        const qrDataUrl = await qrElementToDataUrl(qrRef.current);
        await downloadTicketPDF(ticket, qrDataUrl);
        toast.success('Ticket downloaded!');
      }
    } catch (err) {
      toast.error('Download failed. Please try again.');
    } finally {
      setDownloading(false);
    }
  };

  const handleShare = async () => {
    if (navigator.share) {
      await navigator.share({
        title: `SmartTransport Ticket — ${bookingRef}`,
        text: `My bus ticket for ${ticket?.origin} → ${ticket?.destination}`,
        url: window.location.href,
      });
    } else {
      navigator.clipboard.writeText(window.location.href);
      toast.success('Link copied to clipboard!');
    }
  };

  if (loading) {
    return (
      <div className="container" style={{ padding: '4rem 1.5rem', textAlign: 'center' }}>
        <div className="skeleton" style={{ height: 500, maxWidth: 420, margin: '0 auto', borderRadius: 24 }} />
      </div>
    );
  }

  if (polling) {
    return (
      <div style={{ minHeight: '60vh', display: 'flex', alignItems: 'center', justifyContent: 'center', flexDirection: 'column', gap: '1rem' }}>
        <div style={{ animation: 'spin 1.5s linear infinite', fontSize: '2rem' }}>🎟️</div>
        <h3>Generating your ticket...</h3>
        <p style={{ color: 'var(--text-secondary)' }}>This usually takes a few seconds.</p>
      </div>
    );
  }

  if (!ticket) return null;

  return (
    <div className="page-enter" style={{ minHeight: '100vh', padding: '2rem 0 4rem' }}>
      <div className="container" style={{ maxWidth: 560 }}>
        <button onClick={() => navigate('/bookings')}
          style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', background: 'none', border: 'none', color: 'var(--text-secondary)', cursor: 'pointer', marginBottom: '1.5rem', fontSize: '0.875rem' }}>
          <ArrowLeft size={15} /> My Bookings
        </button>

        <h2 style={{ marginBottom: '0.25rem' }}>Your Ticket</h2>
        <p style={{ color: 'var(--text-muted)', fontSize: '0.875rem', marginBottom: '2rem' }}>
          Ref: <strong style={{ color: 'var(--amber-500)' }}>{ticket.booking_reference}</strong>
        </p>

        <TicketCard ticket={ticket} qrRef={qrRef} />

        {/* Actions */}
        <div style={{ display: 'flex', gap: '0.75rem', marginTop: '1.5rem', flexWrap: 'wrap' }}>
          <button className="btn btn-primary" onClick={handleDownloadPDF} disabled={downloading} style={{ flex: 1 }}>
            {downloading ? <><div className="spinner" /> Preparing...</> : <><Download size={16} /> Download PDF</>}
          </button>
          <button className="btn btn-secondary" onClick={() => window.print()}>
            <Printer size={16} /> Print
          </button>
          <button className="btn btn-secondary" onClick={handleShare}>
            <Share2 size={16} /> Share
          </button>
        </div>

        {/* Validity info */}
        {ticket.is_valid ? (
          <div style={{
            marginTop: '1rem', padding: '0.75rem 1rem', borderRadius: 10,
            background: 'rgba(16,185,129,0.08)', border: '1px solid rgba(16,185,129,0.25)',
            display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.82rem',
          }}>
            <CheckCircle size={15} color="#10b981" />
            <span style={{ color: '#10b981', fontWeight: 600 }}>Valid for boarding</span>
          </div>
        ) : (
          <div style={{
            marginTop: '1rem', padding: '0.75rem 1rem', borderRadius: 10,
            background: 'rgba(239,68,68,0.08)', border: '1px solid rgba(239,68,68,0.2)',
            display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.82rem',
          }}>
            <Clock size={15} color="var(--error)" />
            <span style={{ color: 'var(--error)' }}>Ticket invalid or expired</span>
          </div>
        )}
      </div>
    </div>
  );
};

export { BookingSuccess };
export default TicketPreview;
