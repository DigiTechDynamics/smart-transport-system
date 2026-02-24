import React from 'react';
import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { Toaster } from 'react-hot-toast';
import { AuthProvider, useAuth } from './context/AuthContext';

// Layout
import Navbar from './components/layout/Navbar';

// Pages
import Home         from './pages/Home';
import { Login, Register } from './pages/Login';

// Customer
import SearchRoutes from './pages/customer/SearchRoutes';
import SeatMap      from './pages/customer/SeatMap';
import BookingForm  from './pages/customer/BookingForm';
import TicketPreview, { BookingSuccess } from './pages/customer/TicketPreview';
import MyBookings   from './pages/customer/MyBookings';

// Admin
import AdminDashboard, { AdminTrips, AdminBookings } from './pages/admin/TripsDashboard';
import Reports      from './pages/admin/Reports';

// Conductor
import QRScan       from './pages/conductor/QRScan';
import BoardingDashboard, { ConductorTripList } from './pages/conductor/BoardingDashboard';

// ---- Route guards ----
const RequireAuth = ({ children, roles }) => {
  const { isAuthenticated, isLoading, user } = useAuth();
  const location = useLocation();

  if (isLoading) return (
    <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
      <div style={{ textAlign: 'center' }}>
        <div className="spinner" style={{ width: 36, height: 36, margin: '0 auto 1rem', borderTopColor: 'var(--amber-500)' }} />
        <div style={{ color: 'var(--text-muted)', fontSize: '0.875rem' }}>Loading...</div>
      </div>
    </div>
  );

  if (!isAuthenticated) return <Navigate to="/login" state={{ from: location }} replace />;
  if (roles && !roles.includes(user?.role)) return <Navigate to="/" replace />;
  return children;
};

const PublicOnly = ({ children }) => {
  const { isAuthenticated, isLoading, user } = useAuth();
  if (isLoading) return null;
  if (isAuthenticated) {
    if (['ADMIN','SUPERADMIN'].includes(user?.role)) return <Navigate to="/admin" replace />;
    if (user?.role === 'CONDUCTOR') return <Navigate to="/conductor" replace />;
    return <Navigate to="/search" replace />;
  }
  return children;
};

// ---- App shell ----
const AppShell = ({ children }) => {
  const location = useLocation();
  // Hide navbar on auth pages
  const hideNav = ['/login', '/register'].includes(location.pathname);
  return (
    <>
      {!hideNav && <Navbar />}
      <main>{children}</main>
    </>
  );
};

const AppRoutes = () => (
  <AppShell>
    <Routes>
      {/* Public */}
      <Route path="/" element={<Home />} />
      <Route path="/login"    element={<PublicOnly><Login /></PublicOnly>} />
      <Route path="/register" element={<PublicOnly><Register /></PublicOnly>} />
      <Route path="/search"   element={<SearchRoutes />} />

      {/* Customer (auth required) */}
      <Route path="/book/:tripId"         element={<RequireAuth><SeatMap /></RequireAuth>} />
      <Route path="/book/:tripId/confirm" element={<RequireAuth><BookingForm /></RequireAuth>} />
      <Route path="/booking-success"      element={<RequireAuth><BookingSuccess /></RequireAuth>} />
      <Route path="/bookings"             element={<RequireAuth><MyBookings /></RequireAuth>} />
      <Route path="/tickets/:bookingRef"  element={<RequireAuth><TicketPreview /></RequireAuth>} />

      {/* Admin */}
      <Route path="/admin"          element={<RequireAuth roles={['ADMIN','SUPERADMIN']}><AdminDashboard /></RequireAuth>} />
      <Route path="/admin/trips"    element={<RequireAuth roles={['ADMIN','SUPERADMIN']}><AdminTrips /></RequireAuth>} />
      <Route path="/admin/bookings" element={<RequireAuth roles={['ADMIN','SUPERADMIN']}><AdminBookings /></RequireAuth>} />
      <Route path="/admin/reports"  element={<RequireAuth roles={['ADMIN','SUPERADMIN']}><Reports /></RequireAuth>} />

      {/* Conductor */}
      <Route path="/conductor"              element={<RequireAuth roles={['CONDUCTOR','ADMIN','SUPERADMIN']}><ConductorTripList /></RequireAuth>} />
      <Route path="/conductor/scan"         element={<RequireAuth roles={['CONDUCTOR','ADMIN','SUPERADMIN']}><QRScan /></RequireAuth>} />
      <Route path="/conductor/trips/:tripId" element={<RequireAuth roles={['CONDUCTOR','ADMIN','SUPERADMIN']}><BoardingDashboard /></RequireAuth>} />

      {/* 404 */}
      <Route path="*" element={
        <div style={{ minHeight: '80vh', display: 'flex', alignItems: 'center', justifyContent: 'center', textAlign: 'center', padding: '2rem' }}>
          <div>
            <div style={{ fontSize: '5rem', marginBottom: '1rem' }}>🚌</div>
            <h2 style={{ marginBottom: '0.5rem' }}>Page not found</h2>
            <p style={{ color: 'var(--text-muted)', marginBottom: '1.5rem' }}>This route doesn't exist.</p>
            <a href="/" className="btn btn-primary">Go Home</a>
          </div>
        </div>
      } />
    </Routes>
  </AppShell>
);

const App = () => (
  <BrowserRouter>
    <AuthProvider>
      <AppRoutes />
      <Toaster
        position="top-right"
        toastOptions={{
          style: {
            background: 'var(--bg-elevated)',
            color: 'var(--text-primary)',
            border: '1px solid var(--border-default)',
            borderRadius: '10px',
            fontFamily: 'var(--font-body)',
            fontSize: '0.875rem',
          },
          success: { iconTheme: { primary: '#10b981', secondary: '#0a0f1e' } },
          error:   { iconTheme: { primary: '#ef4444', secondary: '#0a0f1e' } },
        }}
      />
    </AuthProvider>
  </BrowserRouter>
);

export default App;
