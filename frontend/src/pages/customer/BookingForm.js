/**
 * BookingForm.js — Passenger Details + Payment
 * ================================================
 * Step 3 of booking flow: collect passenger info, create booking, process payment.
 *
 * Depends on:
 *   POST /api/v1/bookings/create/           — creates PENDING booking
 *   GET  /api/v1/payments/{ref}/            — polls payment status
 */

import React, { useState, useEffect } from 'react';
import { useParams, useNavigate, useLocation } from 'react-router-dom';
import { bookingsAPI, routesAPI } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import PaymentForm from '../../components/ui/PaymentForm';
import { ArrowLeft, User, Phone, IdCard, Luggage, CheckCircle } from 'lucide-react';
import toast from 'react-hot-toast';
import { formatDateTime, formatCurrency } from '../../utils/helpers';

const STEPS = [
  { id: 'details',  label: 'Passenger Info' },
  { id: 'summary',  label: 'Review' },
  { id: 'payment',  label: 'Payment' },
];

const StepIndicator = ({ currentStep }) => (
  <div style={{ display: 'flex', alignItems: 'center', gap: 0, marginBottom: '2.5rem', justifyContent: 'center' }}>
    {STEPS.map((step, i) => {
      const idx = STEPS.findIndex(s => s.id === currentStep);
      const done = i < idx;
      const active = i === idx;
      return (
        <React.Fragment key={step.id}>
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6 }}>
            <div style={{
              width: 34, height: 34, borderRadius: '50%',
              background: done ? '#10b981' : active ? 'var(--amber-500)' : 'var(--bg-elevated)',
              border: `2px solid ${done ? '#10b981' : active ? 'var(--amber-500)' : 'var(--border-default)'}`,
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              fontSize: '0.8rem', fontWeight: 700,
              color: (done || active) ? '#0a0f1e' : 'var(--text-muted)',
              transition: 'all var(--transition)',
            }}>
              {done ? '✓' : i + 1}
            </div>
            <span style={{ fontSize: '0.7rem', fontWeight: 600, color: active ? 'var(--amber-500)' : done ? '#10b981' : 'var(--text-muted)' }}>
              {step.label}
            </span>
          </div>
          {i < STEPS.length - 1 && (
            <div style={{
              width: 80, height: 2, marginBottom: 22,
              background: done ? '#10b981' : 'var(--border-default)',
              transition: 'background var(--transition)',
            }} />
          )}
        </React.Fragment>
      );
    })}
  </div>
);

const BookingForm = () => {
  const { tripId }   = useParams();
  const navigate     = useNavigate();
  const location     = useLocation();
  const { user }     = useAuth();

  const stateData = location.state;
  const [trip, setTrip] = useState(stateData?.trip || null);
  const seat = stateData?.seat;

  const [step,    setStep]    = useState('details');
  const [booking, setBooking] = useState(null);
  const [isLoading, setIsLoading] = useState(false);

  const [form, setForm] = useState({
    name:  user ? `${user.first_name} ${user.last_name}` : '',
    phone: user?.phone || '',
    id_number: '',
    luggage: 'none',
    notes: '',
  });
  const [errors, setErrors] = useState({});

  useEffect(() => {
    if (!trip) {
      routesAPI.getTripDetail(tripId).then(r => setTrip(r.data)).catch(() => navigate('/search'));
    }
    if (!seat) {
      navigate(`/book/${tripId}`);
    }
  }, []);

  const validate = () => {
    const e = {};
    if (!form.name.trim())  e.name  = 'Full name is required';
    if (!form.phone.trim()) e.phone = 'Phone number is required';
    if (!form.id_number.trim()) e.id_number = 'ID / Passport number is required';
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const handleCreateBooking = async () => {
    if (!validate()) return;
    setIsLoading(true);
    try {
      const { data } = await bookingsAPI.createBooking({ trip_id: tripId, seat_id: seat.id });
      // Add passenger info to booking for display
      const enriched = { ...data.booking, seat_number: seat.seat_number, ...data };
      setBooking(enriched);
      setStep('summary');
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Failed to create booking.');
    } finally {
      setIsLoading(false);
    }
  };

  const handlePaymentSuccess = (paymentData) => {
    navigate('/booking-success', {
      state: {
        bookingRef: paymentData.booking_ref || booking?.booking?.reference,
        trip, seat
      }
    });
  };

  const handlePaymentCancel = () => {
    toast('Booking cancelled.');
    navigate('/search');
  };

  const inputStyle = (field) => ({
    ...( errors[field] ? { borderColor: 'var(--error)' } : {} )
  });

  if (!seat) return null;

  return (
    <div className="page-enter" style={{ minHeight: '100vh', padding: '2rem 0 4rem' }}>
      <div className="container" style={{ maxWidth: 720 }}>
        <button
          onClick={() => step === 'details' ? navigate(-1) : setStep(STEPS[STEPS.findIndex(s => s.id === step) - 1].id)}
          style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', background: 'none', border: 'none', color: 'var(--text-secondary)', cursor: 'pointer', marginBottom: '1.5rem', fontSize: '0.875rem' }}
        >
          <ArrowLeft size={15} /> Back
        </button>

        <h2 style={{ marginBottom: '0.25rem' }}>Complete Your Booking</h2>
        <p style={{ color: 'var(--text-muted)', marginBottom: '2rem', fontSize: '0.875rem' }}>
          {trip?.origin} → {trip?.destination} · Seat {seat?.seat_number}
        </p>

        <StepIndicator currentStep={step} />

        {/* ---- Step 1: Passenger details ---- */}
        {step === 'details' && (
          <div className="card animate-fade-in">
            <h3 style={{ marginBottom: '1.5rem' }}>Passenger Information</h3>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
              <div className="form-group">
                <label className="form-label" style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                  <User size={11} /> Full Name *
                </label>
                <input
                  type="text" className={`form-input ${errors.name ? 'error' : ''}`}
                  placeholder="Enter full name as on ID"
                  value={form.name} onChange={e => setForm({...form, name: e.target.value})}
                  style={inputStyle('name')}
                />
                {errors.name && <div className="form-error">{errors.name}</div>}
              </div>

              <div className="grid-2">
                <div className="form-group">
                  <label className="form-label" style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                    <Phone size={11} /> Phone Number *
                  </label>
                  <input
                    type="tel" className={`form-input ${errors.phone ? 'error' : ''}`}
                    placeholder="+263 77 123 4567"
                    value={form.phone} onChange={e => setForm({...form, phone: e.target.value})}
                    style={inputStyle('phone')}
                  />
                  {errors.phone && <div className="form-error">{errors.phone}</div>}
                </div>

                <div className="form-group">
                  <label className="form-label" style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                    <IdCard size={11} /> National ID / Passport *
                  </label>
                  <input
                    type="text" className={`form-input ${errors.id_number ? 'error' : ''}`}
                    placeholder="63-123456A45"
                    value={form.id_number} onChange={e => setForm({...form, id_number: e.target.value})}
                    style={inputStyle('id_number')}
                  />
                  {errors.id_number && <div className="form-error">{errors.id_number}</div>}
                </div>
              </div>

              <div className="form-group">
                <label className="form-label" style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                  <Luggage size={11} /> Luggage
                </label>
                <select className="form-input" value={form.luggage} onChange={e => setForm({...form, luggage: e.target.value})}>
                  <option value="none">No luggage</option>
                  <option value="1bag">1 bag (up to 15kg)</option>
                  <option value="2bags">2 bags (up to 30kg)</option>
                  <option value="oversized">Oversized item</option>
                </select>
              </div>

              <div className="form-group">
                <label className="form-label">Special Requirements (optional)</label>
                <textarea
                  className="form-input" rows={2}
                  placeholder="Wheelchair access, dietary needs, etc."
                  value={form.notes} onChange={e => setForm({...form, notes: e.target.value})}
                  style={{ resize: 'vertical', minHeight: 70 }}
                />
              </div>
            </div>

            <div style={{ marginTop: '2rem' }}>
              <button
                className="btn btn-primary btn-full btn-lg"
                onClick={handleCreateBooking}
                disabled={isLoading}
              >
                {isLoading ? <><div className="spinner" /> Creating Booking...</> : 'Continue to Review'}
              </button>
            </div>
          </div>
        )}

        {/* ---- Step 2: Summary ---- */}
        {step === 'summary' && booking && (
          <div className="animate-fade-in" style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            <div className="card">
              <h3 style={{ marginBottom: '1.25rem' }}>Booking Summary</h3>
              <div style={{ display: 'grid', gap: '0.75rem', fontSize: '0.875rem' }}>
                {[
                  ['Booking Reference', booking.booking?.reference || booking.reference, true],
                  ['Passenger',   form.name],
                  ['Phone',       form.phone],
                  ['From',        trip?.origin],
                  ['To',          trip?.destination],
                  ['Departure',   trip ? formatDateTime(trip.departure_time) : ''],
                  ['Seat',        `#${seat.seat_number}${seat.is_window ? ' (Window)' : ''}`],
                  ['Luggage',     { none: 'No luggage', '1bag': '1 bag', '2bags': '2 bags', oversized: 'Oversized' }[form.luggage]],
                ].map(([label, value, highlight]) => (
                  <div key={label} style={{ display: 'flex', justifyContent: 'space-between', paddingBottom: '0.5rem', borderBottom: '1px solid var(--border-subtle)' }}>
                    <span style={{ color: 'var(--text-muted)' }}>{label}</span>
                    <span style={{ fontWeight: highlight ? 700 : 500, color: highlight ? 'var(--amber-500)' : 'inherit', fontFamily: highlight ? 'var(--font-display)' : 'inherit' }}>
                      {value}
                    </span>
                  </div>
                ))}
                <div style={{ display: 'flex', justifyContent: 'space-between', paddingTop: '0.25rem' }}>
                  <span style={{ fontWeight: 700, fontSize: '1rem' }}>Total</span>
                  <span style={{ fontFamily: 'var(--font-display)', fontSize: '1.5rem', fontWeight: 800, color: 'var(--amber-500)' }}>
                    {formatCurrency(trip?.price || '0', trip?.currency)}
                  </span>
                </div>
              </div>
            </div>

            <button className="btn btn-primary btn-full btn-lg" onClick={() => setStep('payment')}>
              Proceed to Payment →
            </button>
          </div>
        )}

        {/* ---- Step 3: Payment ---- */}
        {step === 'payment' && booking && (
          <div className="card animate-fade-in">
            <h3 style={{ marginBottom: '1.5rem' }}>Payment</h3>
            <PaymentForm
              booking={{ ...booking.booking, total_price: trip?.price, currency: trip?.currency, seat_number: seat?.seat_number, origin: trip?.origin, destination: trip?.destination }}
              onSuccess={handlePaymentSuccess}
              onFailure={(msg) => toast.error(msg)}
              onCancel={handlePaymentCancel}
            />
          </div>
        )}
      </div>
    </div>
  );
};

export default BookingForm;
