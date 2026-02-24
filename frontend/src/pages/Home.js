import React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Bus, Shield, Zap, Smartphone, ArrowRight, Star } from 'lucide-react';

const Home = () => {
  const navigate = useNavigate();

  return (
    <div className="page-enter">
      {/* Hero */}
      <section style={{
        minHeight: '90vh', display: 'flex', alignItems: 'center',
        padding: '5rem 0 3rem', position: 'relative', overflow: 'hidden',
      }}>
        {/* Background glow */}
        <div style={{ position: 'absolute', top: '10%', left: '50%', transform: 'translateX(-50%)', width: 600, height: 600, borderRadius: '50%', background: 'radial-gradient(circle, rgba(245,158,11,0.06) 0%, transparent 70%)', pointerEvents: 'none' }} />

        <div className="container" style={{ textAlign: 'center', position: 'relative' }}>
          <div style={{
            display: 'inline-flex', alignItems: 'center', gap: '0.5rem',
            background: 'rgba(245,158,11,0.1)', border: '1px solid rgba(245,158,11,0.3)',
            borderRadius: 999, padding: '0.4rem 1.25rem', marginBottom: '2rem',
            fontSize: '0.8rem', fontWeight: 600, color: 'var(--amber-500)',
          }}>
            🚌 Zimbabwe's Smart Bus Booking Platform
          </div>

          <h1 style={{ maxWidth: 700, margin: '0 auto 1.5rem', fontSize: 'clamp(2.5rem, 6vw, 4.5rem)' }}>
            Book Bus Tickets.<br />
            <span style={{
              background: 'linear-gradient(135deg, var(--amber-400), var(--amber-600))',
              WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent',
            }}>Instantly.</span>
          </h1>

          <p style={{ color: 'var(--text-secondary)', fontSize: '1.15rem', maxWidth: 540, margin: '0 auto 2.5rem', lineHeight: 1.7 }}>
            Real-time seat availability, secure payments, and instant digital tickets for all major Zimbabwe routes.
          </p>

          <div style={{ display: 'flex', gap: '1rem', justifyContent: 'center', flexWrap: 'wrap' }}>
            <button className="btn btn-primary btn-lg" onClick={() => navigate('/search')}>
              Book Now <ArrowRight size={18} />
            </button>
            <Link to="/login" className="btn btn-secondary btn-lg">Sign In</Link>
          </div>

          {/* Stats */}
          <div style={{
            display: 'flex', justifyContent: 'center', gap: '3rem', flexWrap: 'wrap',
            marginTop: '4rem', padding: '2rem',
            background: 'var(--bg-card)', borderRadius: 20, border: '1px solid var(--border-subtle)',
            maxWidth: 600, margin: '4rem auto 0',
          }}>
            {[
              { value: '50+', label: 'Daily routes' },
              { value: '10K+', label: 'Happy passengers' },
              { value: '99.9%', label: 'Uptime' },
              { value: '$0', label: 'Booking fees' },
            ].map(stat => (
              <div key={stat.label} style={{ textAlign: 'center' }}>
                <div style={{ fontFamily: 'var(--font-display)', fontSize: '1.75rem', fontWeight: 800, color: 'var(--amber-500)' }}>{stat.value}</div>
                <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: 2 }}>{stat.label}</div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Features */}
      <section style={{ padding: '5rem 0', background: 'var(--bg-surface)' }}>
        <div className="container">
          <div style={{ textAlign: 'center', marginBottom: '3rem' }}>
            <h2 style={{ marginBottom: '0.75rem' }}>Everything you need</h2>
            <p style={{ color: 'var(--text-secondary)' }}>Built for travellers, powered by technology.</p>
          </div>
          <div className="grid-3 stagger">
            {[
              { icon: Zap,        color: '#f59e0b', title: 'Instant Booking',     desc: 'Select your seat, pay, and receive your digital ticket in seconds.' },
              { icon: Shield,     color: '#10b981', title: 'Secure Payments',     desc: 'EcoCash, InnBucks, Visa — pay with the method you trust most.' },
              { icon: Smartphone, color: '#3b82f6', title: 'Mobile Ticket',       desc: 'Your QR code ticket lives on your phone. No printing needed.' },
              { icon: Bus,        color: '#6366f1', title: 'Live Seat Maps',      desc: 'See exactly which seats are available, locked, or booked in real-time.' },
              { icon: Star,       color: '#f59e0b', title: 'Top Operators',       desc: 'Partnered with FastLink, Pioneer, Munhumutapa, and more.' },
              { icon: ArrowRight, color: '#2dd4bf', title: 'Easy Cancellations',  desc: 'Change of plans? Cancel confirmed bookings with a tap.' },
            ].map(f => (
              <div key={f.title} className="card animate-fade-in" style={{ textAlign: 'center' }}>
                <div style={{
                  width: 52, height: 52, borderRadius: 14,
                  background: `${f.color}18`, display: 'flex', alignItems: 'center', justifyContent: 'center',
                  margin: '0 auto 1rem',
                }}>
                  <f.icon size={24} color={f.color} />
                </div>
                <h3 style={{ fontSize: '1rem', marginBottom: '0.5rem' }}>{f.title}</h3>
                <p style={{ color: 'var(--text-secondary)', fontSize: '0.85rem', lineHeight: 1.6 }}>{f.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* CTA */}
      <section style={{ padding: '5rem 0' }}>
        <div className="container" style={{ textAlign: 'center' }}>
          <div style={{
            maxWidth: 580, margin: '0 auto',
            background: 'linear-gradient(135deg, rgba(245,158,11,0.12), rgba(20,184,166,0.08))',
            border: '1px solid rgba(245,158,11,0.2)', borderRadius: 24, padding: '3rem 2rem',
          }}>
            <h2 style={{ marginBottom: '1rem' }}>Ready to travel smarter?</h2>
            <p style={{ color: 'var(--text-secondary)', marginBottom: '2rem' }}>
              Join thousands of Zimbabweans who book their bus tickets online.
            </p>
            <button className="btn btn-primary btn-lg" onClick={() => navigate('/search')}>
              Search Trips Now <ArrowRight size={18} />
            </button>
          </div>
        </div>
      </section>
    </div>
  );
};

export default Home;
