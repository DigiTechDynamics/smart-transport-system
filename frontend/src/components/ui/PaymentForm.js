/**
 * PaymentForm.js — Payment Simulation
 * =====================================
 * In production: redirects user to payment_url from createBooking response.
 * In mock/demo mode: simulates payment with a fake card form.
 *
 * Depends on:
 *   GET  /api/v1/payments/{reference}/ — poll payment status
 *   POST /api/v1/payments/webhook/     — triggered by gateway (server-side)
 */

import React, { useState, useEffect, useRef } from 'react';
import { paymentsAPI } from '../../services/api';
import { CreditCard, Smartphone, Check, X, Loader } from 'lucide-react';
import { formatCurrency } from '../../utils/helpers';

const PAYMENT_METHODS = [
  { id: 'ecocash',  label: 'EcoCash',      icon: '📱', mobile: true  },
  { id: 'innbucks', label: 'InnBucks',     icon: '💚', mobile: true  },
  { id: 'visa',     label: 'Visa / Mastercard', icon: '💳', mobile: false },
  { id: 'zipit',    label: 'ZimSwitch',    icon: '🏦', mobile: false },
];

const PaymentForm = ({ booking, onSuccess, onFailure, onCancel }) => {
  const [method,   setMethod]   = useState('ecocash');
  const [phone,    setPhone]    = useState('');
  const [card,     setCard]     = useState({ number: '', expiry: '', cvv: '', name: '' });
  const [status,   setStatus]   = useState('idle');   // idle | processing | polling | success | failed
  const [message,  setMessage]  = useState('');
  const [pollRef,  setPollRef]  = useState(null);
  const pollTimer = useRef(null);

  const selectedMethod = PAYMENT_METHODS.find(m => m.id === method);

  useEffect(() => {
    return () => { if (pollTimer.current) clearInterval(pollTimer.current); };
  }, []);

  const startPolling = (paymentRef) => {
    setStatus('polling');
    setPollRef(paymentRef);
    let attempts = 0;

    pollTimer.current = setInterval(async () => {
      attempts++;
      try {
        const { data } = await paymentsAPI.getPaymentStatus(paymentRef);
        if (data.status === 'SUCCESS') {
          clearInterval(pollTimer.current);
          setStatus('success');
          setMessage('Payment confirmed! Your ticket is being generated...');
          setTimeout(() => onSuccess(data), 1500);
        } else if (data.status === 'FAILED') {
          clearInterval(pollTimer.current);
          setStatus('failed');
          setMessage('Payment was declined.');
          onFailure?.('Payment declined');
        } else if (attempts >= 15) {
          clearInterval(pollTimer.current);
          setStatus('failed');
          setMessage('Payment timed out. Please try again.');
          onFailure?.('Timeout');
        }
      } catch {}
    }, 2000);
  };

  const handleSubmit = async () => {
    setStatus('processing');
    setMessage('');

    try {
      // In production: redirect to booking.payment_url
      // In mock: simulate payment then poll
      await new Promise(r => setTimeout(r, 1000)); // Simulate gateway call
      const paymentRef = `ST-PAY-${booking.reference}`;
      startPolling(paymentRef);
    } catch (err) {
      setStatus('failed');
      setMessage(err.message || 'Payment failed. Please try again.');
    }
  };

  const handleSimulateFailure = async () => {
    setStatus('processing');
    await new Promise(r => setTimeout(r, 1500));
    setStatus('failed');
    setMessage('Payment declined by your bank. Please try a different method.');
    onFailure?.('Bank declined');
  };

  if (status === 'processing') {
    return (
      <div style={{ textAlign: 'center', padding: '3rem 1rem' }}>
        <div className="spinner" style={{ width: 48, height: 48, margin: '0 auto 1.5rem', borderWidth: 3 }} />
        <h3 style={{ fontFamily: 'var(--font-display)', marginBottom: 8 }}>Processing Payment</h3>
        <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem' }}>
          Connecting to {selectedMethod?.label}...
        </p>
      </div>
    );
  }

  if (status === 'polling') {
    return (
      <div style={{ textAlign: 'center', padding: '3rem 1rem' }}>
        <div style={{
          width: 64, height: 64, borderRadius: '50%',
          background: 'rgba(245,158,11,0.1)', border: '2px solid var(--amber-500)',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          margin: '0 auto 1.5rem', animation: 'pulse 1.5s infinite',
        }}>
          <Smartphone size={28} color="var(--amber-500)" />
        </div>
        <h3 style={{ fontFamily: 'var(--font-display)', marginBottom: 8 }}>Waiting for Payment</h3>
        <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem', marginBottom: '2rem' }}>
          Check your {selectedMethod?.label} and confirm the payment prompt.
        </p>
        <div style={{ display: 'flex', gap: '0.75rem', justifyContent: 'center' }}>
          <div className="spinner" style={{ borderTopColor: 'var(--amber-500)' }} />
          <span style={{ color: 'var(--text-muted)', fontSize: '0.85rem' }}>Polling payment status...</span>
        </div>
      </div>
    );
  }

  if (status === 'success') {
    return (
      <div style={{ textAlign: 'center', padding: '3rem 1rem' }} className="animate-scale-in">
        <div style={{
          width: 72, height: 72, borderRadius: '50%',
          background: 'rgba(16,185,129,0.15)', border: '2px solid #10b981',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          margin: '0 auto 1.5rem',
        }}>
          <Check size={36} color="#10b981" strokeWidth={3} />
        </div>
        <h3 style={{ fontFamily: 'var(--font-display)', color: '#10b981', marginBottom: 8 }}>Payment Successful!</h3>
        <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem' }}>{message}</p>
      </div>
    );
  }

  if (status === 'failed') {
    return (
      <div style={{ textAlign: 'center', padding: '3rem 1rem' }} className="animate-scale-in">
        <div style={{
          width: 72, height: 72, borderRadius: '50%',
          background: 'rgba(239,68,68,0.12)', border: '2px solid #ef4444',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          margin: '0 auto 1.5rem',
        }}>
          <X size={36} color="#ef4444" />
        </div>
        <h3 style={{ fontFamily: 'var(--font-display)', color: '#ef4444', marginBottom: 8 }}>Payment Failed</h3>
        <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem', marginBottom: '2rem' }}>{message}</p>
        <div style={{ display: 'flex', gap: '0.75rem', justifyContent: 'center' }}>
          <button className="btn btn-primary" onClick={() => setStatus('idle')}>Try Again</button>
          <button className="btn btn-ghost" onClick={onCancel}>Cancel</button>
        </div>
      </div>
    );
  }

  return (
    <div>
      {/* Booking summary */}
      <div style={{
        background: 'var(--bg-input)', borderRadius: 12, padding: '1rem',
        marginBottom: '1.5rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center',
      }}>
        <div>
          <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginBottom: 2 }}>Total to pay</div>
          <div style={{ fontFamily: 'var(--font-display)', fontSize: '1.8rem', fontWeight: 800, color: 'var(--amber-500)' }}>
            {formatCurrency(booking?.total_price || '15.00', booking?.currency)}
          </div>
        </div>
        <div style={{ textAlign: 'right', fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
          <div>{booking?.origin} → {booking?.destination}</div>
          <div style={{ fontWeight: 600 }}>Seat {booking?.seat_number || '—'}</div>
          <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>{booking?.reference}</div>
        </div>
      </div>

      {/* Payment method tabs */}
      <div style={{ marginBottom: '1.25rem' }}>
        <div style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: 8 }}>
          Payment Method
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '0.5rem' }}>
          {PAYMENT_METHODS.map(m => (
            <button
              key={m.id}
              onClick={() => setMethod(m.id)}
              style={{
                padding: '0.65rem 0.75rem', borderRadius: 10,
                border: `1.5px solid ${method === m.id ? 'var(--amber-500)' : 'var(--border-default)'}`,
                background: method === m.id ? 'rgba(245,158,11,0.08)' : 'var(--bg-input)',
                color: method === m.id ? 'var(--amber-500)' : 'var(--text-secondary)',
                display: 'flex', alignItems: 'center', gap: '0.5rem',
                fontSize: '0.82rem', fontWeight: 600, cursor: 'pointer',
                transition: 'all var(--transition)',
              }}
            >
              <span>{m.icon}</span> {m.label}
            </button>
          ))}
        </div>
      </div>

      {/* Method-specific fields */}
      {selectedMethod?.mobile ? (
        <div className="form-group">
          <label className="form-label">Mobile Number</label>
          <input
            type="tel" className="form-input" placeholder="+263 77 123 4567"
            value={phone} onChange={e => setPhone(e.target.value)}
          />
          <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
            You will receive a payment prompt on this number.
          </span>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
          <div className="form-group">
            <label className="form-label">Card Number</label>
            <input
              type="text" className="form-input" placeholder="0000 0000 0000 0000" maxLength={19}
              value={card.number}
              onChange={e => setCard({...card, number: e.target.value.replace(/\D/g,'').replace(/(.{4})/g,'$1 ').trim()})}
            />
          </div>
          <div className="grid-2">
            <div className="form-group">
              <label className="form-label">Expiry</label>
              <input type="text" className="form-input" placeholder="MM/YY" maxLength={5}
                value={card.expiry} onChange={e => setCard({...card, expiry: e.target.value})} />
            </div>
            <div className="form-group">
              <label className="form-label">CVV</label>
              <input type="text" className="form-input" placeholder="123" maxLength={3}
                value={card.cvv} onChange={e => setCard({...card, cvv: e.target.value})} />
            </div>
          </div>
        </div>
      )}

      <div style={{ marginTop: '1.5rem', display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
        <button className="btn btn-primary btn-full btn-lg" onClick={handleSubmit}>
          Pay {formatCurrency(booking?.total_price || '15.00', booking?.currency)}
        </button>
        {/* Demo: test failure path */}
        <button className="btn btn-ghost btn-sm" onClick={handleSimulateFailure}
          style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
          🧪 Simulate payment failure
        </button>
        <button className="btn btn-ghost btn-sm" onClick={onCancel}>Cancel booking</button>
      </div>
    </div>
  );
};

export default PaymentForm;
