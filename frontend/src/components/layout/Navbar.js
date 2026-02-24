import React, { useState } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { Menu, X, Bus, User, LogOut, LayoutDashboard, ChevronDown } from 'lucide-react';
import { getInitials } from '../../utils/helpers';

const Navbar = () => {
  const { user, isAuthenticated, logout, isAdmin, isConductor, isSuperAdmin } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [dropdownOpen, setDropdownOpen] = useState(false);

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const navLinks = isAdmin || isSuperAdmin
    ? [
        { to: '/admin',          label: 'Dashboard' },
        { to: '/admin/trips',    label: 'Trips' },
        { to: '/admin/bookings', label: 'Bookings' },
        { to: '/admin/reports',  label: 'Reports' },
      ]
    : isConductor
    ? [
        { to: '/conductor',          label: 'My Trips' },
        { to: '/conductor/scan',     label: 'Scan QR' },
      ]
    : [
        { to: '/search',     label: 'Book a Trip' },
        { to: '/bookings',   label: 'My Bookings' },
      ];

  const isActive = (path) => location.pathname === path || location.pathname.startsWith(path + '/');

  return (
    <nav style={{
      background: 'rgba(10,15,30,0.85)',
      backdropFilter: 'blur(20px)',
      borderBottom: '1px solid var(--border-subtle)',
      position: 'sticky', top: 0, zIndex: 100,
    }}>
      <div className="container" style={{ display: 'flex', alignItems: 'center', height: 64, gap: '2rem' }}>
        {/* Logo */}
        <Link to="/" style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', textDecoration: 'none' }}>
          <div style={{
            width: 36, height: 36, borderRadius: 10,
            background: 'linear-gradient(135deg, var(--amber-500), var(--amber-600))',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            boxShadow: 'var(--glow-amber)',
          }}>
            <Bus size={20} color="#0a0f1e" />
          </div>
          <span style={{ fontFamily: 'var(--font-display)', fontWeight: 800, fontSize: '1.15rem', letterSpacing: '-0.02em' }}>
            Smart<span style={{ color: 'var(--amber-500)' }}>Transport</span>
          </span>
        </Link>

        {/* Desktop nav links */}
        <div className="hide-mobile" style={{ display: 'flex', alignItems: 'center', gap: '0.25rem', flex: 1 }}>
          {navLinks.map(link => (
            <Link
              key={link.to}
              to={link.to}
              style={{
                padding: '0.5rem 1rem',
                borderRadius: 8,
                fontSize: '0.875rem',
                fontWeight: 500,
                color: isActive(link.to) ? 'var(--amber-500)' : 'var(--text-secondary)',
                background: isActive(link.to) ? 'rgba(245,158,11,0.1)' : 'transparent',
                transition: 'all var(--transition)',
              }}
            >
              {link.label}
            </Link>
          ))}
        </div>

        {/* Right side */}
        <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: '1rem' }}>
          {isAuthenticated ? (
            <div style={{ position: 'relative' }}>
              <button
                onClick={() => setDropdownOpen(!dropdownOpen)}
                style={{
                  display: 'flex', alignItems: 'center', gap: '0.6rem',
                  background: 'var(--bg-card)', border: '1px solid var(--border-default)',
                  borderRadius: 10, padding: '0.4rem 0.75rem 0.4rem 0.5rem',
                  cursor: 'pointer', color: 'var(--text-primary)',
                }}
              >
                <div style={{
                  width: 30, height: 30, borderRadius: 8,
                  background: 'linear-gradient(135deg, var(--amber-500), var(--amber-600))',
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  fontSize: '0.7rem', fontWeight: 700, color: '#0a0f1e',
                }}>
                  {getInitials(`${user?.first_name} ${user?.last_name}`)}
                </div>
                <span className="hide-mobile" style={{ fontSize: '0.875rem', fontWeight: 500 }}>
                  {user?.first_name}
                </span>
                <ChevronDown size={14} color="var(--text-muted)" />
              </button>

              {dropdownOpen && (
                <div
                  className="animate-scale-in"
                  style={{
                    position: 'absolute', right: 0, top: '110%',
                    background: 'var(--bg-card)', border: '1px solid var(--border-default)',
                    borderRadius: 12, padding: '0.5rem', minWidth: 200,
                    boxShadow: 'var(--shadow-xl)', zIndex: 200,
                  }}
                  onMouseLeave={() => setDropdownOpen(false)}
                >
                  <div style={{ padding: '0.5rem 0.75rem 0.75rem', borderBottom: '1px solid var(--border-subtle)' }}>
                    <div style={{ fontSize: '0.875rem', fontWeight: 600 }}>{user?.first_name} {user?.last_name}</div>
                    <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>{user?.email}</div>
                    <span className={`badge badge-warning`} style={{ marginTop: 4, fontSize: '0.65rem' }}>
                      {user?.role}
                    </span>
                  </div>
                  <Link
                    to="/profile"
                    onClick={() => setDropdownOpen(false)}
                    style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', padding: '0.6rem 0.75rem', borderRadius: 8, color: 'var(--text-secondary)', fontSize: '0.875rem', transition: 'all var(--transition)' }}
                    onMouseEnter={e => e.currentTarget.style.background = 'var(--bg-elevated)'}
                    onMouseLeave={e => e.currentTarget.style.background = 'transparent'}
                  >
                    <User size={15} /> Profile
                  </Link>
                  {(isAdmin || isSuperAdmin) && (
                    <Link
                      to="/admin"
                      onClick={() => setDropdownOpen(false)}
                      style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', padding: '0.6rem 0.75rem', borderRadius: 8, color: 'var(--text-secondary)', fontSize: '0.875rem', transition: 'all var(--transition)' }}
                      onMouseEnter={e => e.currentTarget.style.background = 'var(--bg-elevated)'}
                      onMouseLeave={e => e.currentTarget.style.background = 'transparent'}
                    >
                      <LayoutDashboard size={15} /> Admin Panel
                    </Link>
                  )}
                  <button
                    onClick={handleLogout}
                    style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', padding: '0.6rem 0.75rem', borderRadius: 8, color: 'var(--error)', fontSize: '0.875rem', width: '100%', background: 'none', border: 'none', transition: 'all var(--transition)', cursor: 'pointer' }}
                    onMouseEnter={e => e.currentTarget.style.background = 'rgba(239,68,68,0.08)'}
                    onMouseLeave={e => e.currentTarget.style.background = 'transparent'}
                  >
                    <LogOut size={15} /> Log out
                  </button>
                </div>
              )}
            </div>
          ) : (
            <div style={{ display: 'flex', gap: '0.5rem' }}>
              <Link to="/login"  className="btn btn-ghost btn-sm">Log in</Link>
              <Link to="/register" className="btn btn-primary btn-sm">Sign up</Link>
            </div>
          )}

          {/* Mobile menu toggle */}
          <button
            className="hide-desktop"
            onClick={() => setMobileOpen(!mobileOpen)}
            style={{ background: 'none', border: 'none', color: 'var(--text-primary)', padding: 4 }}
          >
            {mobileOpen ? <X size={22} /> : <Menu size={22} />}
          </button>
        </div>
      </div>

      {/* Mobile menu */}
      {mobileOpen && (
        <div style={{
          background: 'var(--bg-surface)', borderTop: '1px solid var(--border-subtle)',
          padding: '1rem', display: 'flex', flexDirection: 'column', gap: '0.5rem',
        }}>
          {navLinks.map(link => (
            <Link
              key={link.to}
              to={link.to}
              onClick={() => setMobileOpen(false)}
              style={{
                padding: '0.75rem 1rem', borderRadius: 8, fontSize: '0.9rem', fontWeight: 500,
                color: isActive(link.to) ? 'var(--amber-500)' : 'var(--text-primary)',
                background: isActive(link.to) ? 'rgba(245,158,11,0.1)' : 'transparent',
              }}
            >
              {link.label}
            </Link>
          ))}
        </div>
      )}

      <style>{`.hide-desktop { display: none; } @media(max-width:768px){ .hide-desktop{display:flex !important;} }`}</style>
    </nav>
  );
};

export default Navbar;
