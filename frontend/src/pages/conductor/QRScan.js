/**
 * QRScan.js — Conductor QR Code Scanner
 * ========================================
 * Depends on: POST /api/v1/boarding/scan/
 *
 * In production: integrates with device camera via jsQR or a scanner SDK.
 * In mock/demo: manual token entry or preset test tokens.
 */

import React, { useState, useRef, useEffect } from 'react';
import { boardingAPI } from '../../services/api';
import { QrCode, Camera, CheckCircle, XCircle, AlertTriangle, RotateCcw, Keyboard } from 'lucide-react';
import toast from 'react-hot-toast';

const SCAN_RESULT_STYLES = {
  SUCCESS:        { bg: 'rgba(16,185,129,0.12)',  border: 'rgba(16,185,129,0.4)',  icon: CheckCircle,    color: '#10b981', label: 'BOARDED'  },
  ALREADY_BOARDED:{ bg: 'rgba(245,158,11,0.12)',  border: 'rgba(245,158,11,0.4)',  icon: AlertTriangle,  color: '#f59e0b', label: 'DUPLICATE' },
  INVALID_TOKEN:  { bg: 'rgba(239,68,68,0.12)',   border: 'rgba(239,68,68,0.4)',   icon: XCircle,        color: '#ef4444', label: 'INVALID'  },
  WRONG_TRIP:     { bg: 'rgba(239,68,68,0.12)',   border: 'rgba(239,68,68,0.4)',   icon: XCircle,        color: '#ef4444', label: 'WRONG TRIP'},
  ERROR:          { bg: 'rgba(239,68,68,0.12)',   border: 'rgba(239,68,68,0.4)',   icon: XCircle,        color: '#ef4444', label: 'ERROR'    },
};

const ResultPanel = ({ result, onReset }) => {
  const style = SCAN_RESULT_STYLES[result.result] || SCAN_RESULT_STYLES.ERROR;
  const Icon  = style.icon;

  return (
    <div className="animate-scale-in" style={{
      padding: '2rem', borderRadius: 20,
      background: style.bg, border: `2px solid ${style.border}`,
      textAlign: 'center',
    }}>
      <div style={{
        width: 72, height: 72, borderRadius: '50%',
        background: `${style.color}20`, border: `2px solid ${style.color}`,
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        margin: '0 auto 1.25rem',
      }}>
        <Icon size={36} color={style.color} strokeWidth={2.5} />
      </div>

      <div style={{ display: 'inline-block', padding: '0.25rem 1rem', borderRadius: 999, background: `${style.color}20`, marginBottom: '1rem' }}>
        <span style={{ fontWeight: 800, color: style.color, letterSpacing: '0.1em', fontSize: '0.8rem' }}>{style.label}</span>
      </div>

      <p style={{ fontWeight: 600, fontSize: '1.05rem', marginBottom: '0.5rem' }}>{result.message}</p>

      {result.passenger_name && (
        <div style={{ marginTop: '1rem', padding: '0.75rem 1rem', borderRadius: 12, background: 'rgba(0,0,0,0.2)' }}>
          <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', marginBottom: 2 }}>PASSENGER</div>
          <div style={{ fontFamily: 'var(--font-display)', fontSize: '1.25rem', fontWeight: 800 }}>{result.passenger_name}</div>
          <div style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', marginTop: 4 }}>Seat <strong>{result.seat_number}</strong></div>
          {result.booking_ref && <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', marginTop: 4 }}>{result.booking_ref}</div>}
        </div>
      )}

      <button className="btn btn-secondary" style={{ marginTop: '1.5rem', width: '100%' }} onClick={onReset}>
        <RotateCcw size={15} /> Scan Next
      </button>
    </div>
  );
};

const QRScan = () => {
  const [mode,       setMode]       = useState('manual'); // 'camera' | 'manual'
  const [tripId,     setTripId]     = useState('t-001');
  const [manualToken, setManualToken] = useState('');
  const [scanning,   setScanning]   = useState(false);
  const [result,     setResult]     = useState(null);
  const [history,    setHistory]    = useState([]);
  const videoRef = useRef(null);
  const streamRef = useRef(null);

  // Cleanup camera on unmount
  useEffect(() => {
    return () => stopCamera();
  }, []);

  const startCamera = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
      streamRef.current = stream;
      if (videoRef.current) videoRef.current.srcObject = stream;
      setMode('camera');
      toast('Camera started. Point at QR code.', { icon: '📷' });
    } catch {
      toast.error('Camera not available. Use manual entry.');
      setMode('manual');
    }
  };

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(t => t.stop());
      streamRef.current = null;
    }
  };

  const submitScan = async (token) => {
    if (!token?.trim()) { toast.error('No token provided.'); return; }
    setScanning(true);
    setResult(null);
    try {
      const { data } = await boardingAPI.scanQR({ token: token.trim(), trip_id: tripId });
      setResult(data);
      setHistory(prev => [{ ...data, token: token.trim(), scanned_at: new Date().toISOString() }, ...prev.slice(0, 9)]);
    } catch (err) {
      const msg = err.response?.data?.detail || 'Scan failed. Please try again.';
      setResult({ result: 'ERROR', message: msg });
    } finally {
      setScanning(false);
    }
  };

  const handleManualSubmit = (e) => {
    e.preventDefault();
    submitScan(manualToken);
    setManualToken('');
  };

  const reset = () => {
    setResult(null);
    setManualToken('');
  };

  return (
    <div className="page-enter" style={{ minHeight: '100vh', padding: '2rem 0 4rem' }}>
      <div className="container" style={{ maxWidth: 560 }}>
        <div style={{ marginBottom: '2rem' }}>
          <h2 style={{ marginBottom: 4 }}>QR Scanner</h2>
          <p style={{ color: 'var(--text-muted)', fontSize: '0.875rem' }}>Scan passenger boarding passes</p>
        </div>

        {/* Trip selector */}
        <div className="card" style={{ marginBottom: '1.25rem' }}>
          <div className="form-group">
            <label className="form-label">Active Trip</label>
            <select className="form-input" value={tripId} onChange={e => setTripId(e.target.value)}>
              <option value="t-001">Harare → Bulawayo (08:00 tomorrow)</option>
              <option value="t-002">Harare → Bulawayo (08:00 in 2 days)</option>
              <option value="t-003">Harare → Mutare (06:30 tomorrow)</option>
            </select>
          </div>
        </div>

        {/* Mode toggle */}
        <div style={{ display: 'flex', gap: '0.5rem', marginBottom: '1.25rem' }}>
          <button
            className={`btn ${mode === 'camera' ? 'btn-primary' : 'btn-secondary'}`}
            style={{ flex: 1 }}
            onClick={() => { setMode('camera'); startCamera(); }}
          >
            <Camera size={16} /> Camera Scan
          </button>
          <button
            className={`btn ${mode === 'manual' ? 'btn-primary' : 'btn-secondary'}`}
            style={{ flex: 1 }}
            onClick={() => { setMode('manual'); stopCamera(); }}
          >
            <Keyboard size={16} /> Manual Entry
          </button>
        </div>

        {/* Camera view */}
        {mode === 'camera' && !result && (
          <div className="card" style={{ padding: '1rem', marginBottom: '1.25rem' }}>
            <div style={{
              position: 'relative', background: '#000', borderRadius: 12,
              overflow: 'hidden', aspectRatio: '4/3',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
            }}>
              <video ref={videoRef} autoPlay playsInline style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
              {/* Scanner overlay */}
              <div style={{
                position: 'absolute', inset: 0,
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                pointerEvents: 'none',
              }}>
                <div style={{
                  width: 200, height: 200, position: 'relative',
                }}>
                  {/* Corner brackets */}
                  {[
                    { top: 0, left: 0, borderTop: '3px solid var(--amber-500)', borderLeft: '3px solid var(--amber-500)', borderRadius: '8px 0 0 0' },
                    { top: 0, right: 0, borderTop: '3px solid var(--amber-500)', borderRight: '3px solid var(--amber-500)', borderRadius: '0 8px 0 0' },
                    { bottom: 0, left: 0, borderBottom: '3px solid var(--amber-500)', borderLeft: '3px solid var(--amber-500)', borderRadius: '0 0 0 8px' },
                    { bottom: 0, right: 0, borderBottom: '3px solid var(--amber-500)', borderRight: '3px solid var(--amber-500)', borderRadius: '0 0 8px 0' },
                  ].map((s, i) => (
                    <div key={i} style={{ position: 'absolute', width: 32, height: 32, ...s }} />
                  ))}
                  {/* Scan line animation */}
                  <div style={{
                    position: 'absolute', left: 0, right: 0, height: 2,
                    background: 'linear-gradient(90deg, transparent, var(--amber-500), transparent)',
                    animation: 'scanLine 2s ease-in-out infinite',
                    top: '50%',
                  }} />
                </div>
              </div>
            </div>
            <p style={{ textAlign: 'center', fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: '0.75rem' }}>
              Auto-scanning... Point the camera at a QR code
            </p>
            <style>{`
              @keyframes scanLine {
                0%   { top: 10%; }
                50%  { top: 90%; }
                100% { top: 10%; }
              }
            `}</style>
          </div>
        )}

        {/* Manual entry */}
        {mode === 'manual' && !result && (
          <div className="card" style={{ marginBottom: '1.25rem' }}>
            <h3 style={{ fontSize: '0.95rem', marginBottom: '1rem' }}>Enter QR Token</h3>
            <form onSubmit={handleManualSubmit}>
              <div className="form-group" style={{ marginBottom: '1rem' }}>
                <label className="form-label">QR Token or Booking Reference</label>
                <input
                  type="text" className="form-input"
                  placeholder="mock.qr.token.ST-20240315-..."
                  value={manualToken}
                  onChange={e => setManualToken(e.target.value)}
                  autoFocus
                />
              </div>
              <button type="submit" className="btn btn-primary btn-full" disabled={scanning || !manualToken.trim()}>
                {scanning ? <><div className="spinner" /> Validating...</> : <><QrCode size={16} /> Validate Ticket</>}
              </button>
            </form>

            {/* Demo shortcuts */}
            <div style={{ marginTop: '1.25rem', paddingTop: '1rem', borderTop: '1px solid var(--border-subtle)' }}>
              <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '0.5rem' }}>
                🧪 Demo Tokens
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                {[
                  { label: 'Valid ticket', token: 'valid.token.abc123', desc: '→ Success' },
                  { label: 'Already boarded', token: 'BOARDED', desc: '→ Duplicate warning' },
                  { label: 'Invalid QR', token: 'INVALID', desc: '→ Error' },
                ].map(demo => (
                  <button
                    key={demo.token}
                    onClick={() => submitScan(demo.token)}
                    style={{
                      display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                      padding: '0.5rem 0.75rem', borderRadius: 8, background: 'var(--bg-input)',
                      border: '1px solid var(--border-subtle)', cursor: 'pointer', color: 'var(--text-secondary)',
                      fontSize: '0.78rem', transition: 'all var(--transition)',
                    }}
                    onMouseEnter={e => e.currentTarget.style.borderColor = 'var(--amber-500)'}
                    onMouseLeave={e => e.currentTarget.style.borderColor = 'var(--border-subtle)'}
                  >
                    <span style={{ fontWeight: 600 }}>{demo.label}</span>
                    <span style={{ color: 'var(--text-muted)' }}>{demo.desc}</span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Result */}
        {result && <ResultPanel result={result} onReset={reset} />}

        {/* Scan history */}
        {history.length > 0 && (
          <div style={{ marginTop: '1.5rem' }}>
            <h3 style={{ fontSize: '0.875rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '0.75rem' }}>
              Recent Scans ({history.length})
            </h3>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
              {history.map((h, i) => {
                const style = SCAN_RESULT_STYLES[h.result] || SCAN_RESULT_STYLES.ERROR;
                return (
                  <div key={i} style={{
                    display: 'flex', alignItems: 'center', gap: '0.75rem',
                    padding: '0.65rem 0.875rem', borderRadius: 10,
                    background: style.bg, border: `1px solid ${style.border}`,
                    fontSize: '0.82rem',
                  }}>
                    <div style={{ width: 8, height: 8, borderRadius: '50%', background: style.color, flexShrink: 0 }} />
                    <span style={{ fontWeight: 600, color: style.color }}>{style.label}</span>
                    <span style={{ color: 'var(--text-secondary)', flex: 1 }}>{h.passenger_name || 'Unknown'}</span>
                    <span style={{ color: 'var(--text-muted)', fontSize: '0.72rem' }}>
                      {new Date(h.scanned_at).toLocaleTimeString()}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default QRScan;
