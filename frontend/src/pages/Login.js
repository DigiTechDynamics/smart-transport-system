/**
 * Login.js + Register.js — Authentication pages
 */

import React, { useState } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { Bus, Eye, EyeOff, Mail, Lock, User, Phone } from 'lucide-react';
import toast from 'react-hot-toast';

// ---- Shared layout ----
const AuthLayout = ({ title, subtitle, children, footer }) => (
  <div style={{
    minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center',
    padding: '2rem 1rem',
    background: 'radial-gradient(ellipse at 20% 50%, rgba(245,158,11,0.07) 0%, transparent 60%), radial-gradient(ellipse at 80% 20%, rgba(20,184,166,0.05) 0%, transparent 60%)',
  }}>
    <div style={{ width: '100%', maxWidth: 420 }}>
      {/* Logo */}
      <div style={{ textAlign: 'center', marginBottom: '2rem' }}>
        <div style={{
          width: 56, height: 56, borderRadius: 16,
          background: 'linear-gradient(135deg, var(--amber-500), var(--amber-600))',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          margin: '0 auto 1rem', boxShadow: 'var(--glow-amber)',
        }}>
          <Bus size={28} color="#0a0f1e" />
        </div>
        <h1 style={{ fontSize: '1.75rem', marginBottom: '0.4rem' }}>{title}</h1>
        <p style={{ color: 'var(--text-muted)', fontSize: '0.875rem' }}>{subtitle}</p>
      </div>

      <div className="card animate-scale-in" style={{ padding: '2rem' }}>
        {children}
      </div>

      {footer && <div style={{ textAlign: 'center', marginTop: '1.5rem', fontSize: '0.875rem', color: 'var(--text-muted)' }}>{footer}</div>}
    </div>
  </div>
);

// ---- Login ----
export const Login = () => {
  const { login } = useAuth();
  const navigate  = useNavigate();
  const location  = useLocation();
  const [form, setForm]         = useState({ email: '', password: '' });
  const [showPass, setShowPass] = useState(false);
  const [loading, setLoading]   = useState(false);
  const [errors, setErrors]     = useState({});

  const from = location.state?.from?.pathname || '/';

  const validate = () => {
    const e = {};
    if (!form.email)    e.email    = 'Email is required';
    if (!form.password) e.password = 'Password is required';
    setErrors(e);
    return !Object.keys(e).length;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!validate()) return;
    setLoading(true);
    try {
      const user = await login(form);
      toast.success(`Welcome back, ${user.first_name}!`);
      // Route by role
      if (['ADMIN','SUPERADMIN'].includes(user.role)) navigate('/admin');
      else if (user.role === 'CONDUCTOR')             navigate('/conductor');
      else                                            navigate(from === '/' ? '/search' : from);
    } catch (err) {
      const msg = err.response?.data?.detail || 'Invalid email or password.';
      toast.error(msg);
      setErrors({ submit: msg });
    } finally {
      setLoading(false);
    }
  };

  const fillDemo = (role) => {
    const map = {
      passenger: { email: 'passenger1@example.com', password: 'pass1234' },
      admin:     { email: 'admin@fastlink.co.zw',  password: 'admin123' },
      conductor: { email: 'conductor1@fastlink.co.zw', password: 'conductor123' },
    };
    setForm(map[role]);
  };

  return (
    <AuthLayout
      title="Welcome back"
      subtitle="Sign in to your SmartTransport account"
      footer={<>Don't have an account? <Link to="/register" style={{ color: 'var(--amber-500)', fontWeight: 600 }}>Sign up</Link></>}
    >
      <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
        <div className="form-group">
          <label className="form-label">Email Address</label>
          <div style={{ position: 'relative' }}>
            <Mail size={15} style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)', pointerEvents: 'none' }} />
            <input
              type="email" className={`form-input ${errors.email ? 'error' : ''}`}
              placeholder="you@example.com"
              value={form.email} onChange={e => setForm({...form, email: e.target.value})}
              style={{ paddingLeft: '2.25rem' }}
            />
          </div>
          {errors.email && <div className="form-error">{errors.email}</div>}
        </div>

        <div className="form-group">
          <label className="form-label">Password</label>
          <div style={{ position: 'relative' }}>
            <Lock size={15} style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)', pointerEvents: 'none' }} />
            <input
              type={showPass ? 'text' : 'password'} className={`form-input ${errors.password ? 'error' : ''}`}
              placeholder="Your password"
              value={form.password} onChange={e => setForm({...form, password: e.target.value})}
              style={{ paddingLeft: '2.25rem', paddingRight: '2.5rem' }}
            />
            <button type="button" onClick={() => setShowPass(!showPass)}
              style={{ position: 'absolute', right: 12, top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', padding: 2 }}>
              {showPass ? <EyeOff size={15} /> : <Eye size={15} />}
            </button>
          </div>
          {errors.password && <div className="form-error">{errors.password}</div>}
        </div>

        <button type="submit" className="btn btn-primary btn-full" disabled={loading}>
          {loading ? <><div className="spinner" /> Signing in...</> : 'Sign In'}
        </button>

        {/* Demo accounts */}
        <div style={{ paddingTop: '0.75rem', borderTop: '1px solid var(--border-subtle)' }}>
          <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', textAlign: 'center', marginBottom: '0.6rem', textTransform: 'uppercase', letterSpacing: '0.05em', fontWeight: 600 }}>
            🧪 Demo Accounts
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '0.4rem' }}>
            {['passenger','admin','conductor'].map(role => (
              <button key={role} type="button" onClick={() => fillDemo(role)}
                className="btn btn-ghost btn-sm"
                style={{ textTransform: 'capitalize', fontSize: '0.72rem' }}>
                {role}
              </button>
            ))}
          </div>
        </div>
      </form>
    </AuthLayout>
  );
};

// ---- Register ----
export const Register = () => {
  const { login } = useAuth();
  const navigate  = useNavigate();
  const { register: registerUser } = { register: async () => {} }; // placeholder
  const [form, setForm]     = useState({ first_name: '', last_name: '', email: '', phone: '', password: '', confirm_password: '' });
  const [showPass, setShowPass] = useState(false);
  const [loading, setLoading]   = useState(false);
  const [errors, setErrors]     = useState({});

  const validate = () => {
    const e = {};
    if (!form.first_name.trim()) e.first_name = 'First name required';
    if (!form.last_name.trim())  e.last_name  = 'Last name required';
    if (!form.email.trim())      e.email      = 'Email required';
    if (!form.phone.trim())      e.phone      = 'Phone required';
    if (form.password.length < 8) e.password  = 'Min 8 characters';
    if (form.password !== form.confirm_password) e.confirm_password = 'Passwords do not match';
    setErrors(e);
    return !Object.keys(e).length;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!validate()) return;
    setLoading(true);
    try {
      // In production: POST /api/v1/auth/register/ then auto-login
      // Mock: simulate registration then login
      await new Promise(r => setTimeout(r, 1000));
      const user = await login({ email: form.email, password: form.password });
      toast.success('Account created! Welcome aboard 🎉');
      navigate('/search');
    } catch (err) {
      const data = err.response?.data;
      if (data?.email) setErrors({ email: data.email[0] });
      else toast.error('Registration failed. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const field = (key, label, type = 'text', placeholder = '', icon = null) => (
    <div className="form-group">
      <label className="form-label">{label}</label>
      <div style={{ position: 'relative' }}>
        {icon && React.cloneElement(icon, { style: { position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)', pointerEvents: 'none' } })}
        <input
          type={key === 'password' || key === 'confirm_password' ? (showPass ? 'text' : 'password') : type}
          className={`form-input ${errors[key] ? 'error' : ''}`}
          placeholder={placeholder}
          value={form[key]} onChange={e => setForm({...form, [key]: e.target.value})}
          style={icon ? { paddingLeft: '2.25rem' } : {}}
        />
      </div>
      {errors[key] && <div className="form-error">{errors[key]}</div>}
    </div>
  );

  return (
    <AuthLayout
      title="Create account"
      subtitle="Join SmartTransport and book your first trip"
      footer={<>Already have an account? <Link to="/login" style={{ color: 'var(--amber-500)', fontWeight: 600 }}>Sign in</Link></>}
    >
      <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
        <div className="grid-2">
          {field('first_name', 'First Name', 'text', 'Tinashe', <User size={14} />)}
          {field('last_name',  'Last Name',  'text', 'Moyo',    <User size={14} />)}
        </div>
        {field('email', 'Email Address', 'email', 'you@example.com', <Mail size={14} />)}
        {field('phone', 'Phone Number', 'tel', '+263 77 123 4567', <Phone size={14} />)}

        <div className="form-group">
          <label className="form-label">Password</label>
          <div style={{ position: 'relative' }}>
            <Lock size={14} style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)', pointerEvents: 'none' }} />
            <input
              type={showPass ? 'text' : 'password'} className={`form-input ${errors.password ? 'error' : ''}`}
              placeholder="Min 8 characters"
              value={form.password} onChange={e => setForm({...form, password: e.target.value})}
              style={{ paddingLeft: '2.25rem', paddingRight: '2.5rem' }}
            />
            <button type="button" onClick={() => setShowPass(!showPass)}
              style={{ position: 'absolute', right: 12, top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer' }}>
              {showPass ? <EyeOff size={14} /> : <Eye size={14} />}
            </button>
          </div>
          {errors.password && <div className="form-error">{errors.password}</div>}
        </div>

        {field('confirm_password', 'Confirm Password', 'password', 'Repeat password', <Lock size={14} />)}

        <button type="submit" className="btn btn-primary btn-full" disabled={loading} style={{ marginTop: '0.5rem' }}>
          {loading ? <><div className="spinner" /> Creating account...</> : 'Create Account'}
        </button>

        <p style={{ fontSize: '0.72rem', color: 'var(--text-muted)', textAlign: 'center' }}>
          By registering, you agree to our Terms of Service and Privacy Policy.
        </p>
      </form>
    </AuthLayout>
  );
};

export default Login;
