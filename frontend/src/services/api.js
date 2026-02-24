/**
 * api.js — SmartTransport API Service Layer
 * ==========================================
 * All backend communication goes through this module.
 * Each function maps to a specific backend endpoint.
 *
 * Mock mode: Set REACT_APP_USE_MOCK_API=true in .env to use mock data.
 * This lets frontend development proceed without a running backend.
 *
 * Backend base URL: REACT_APP_API_URL (default: http://localhost:8000)
 */

import axios from 'axios';

const BASE_URL = process.env.REACT_APP_API_URL || 'http://localhost:8000';
const USE_MOCK  = process.env.REACT_APP_USE_MOCK_API === 'true' || true; // Default mock ON

// ---- Axios instance ----
const api = axios.create({
  baseURL: `${BASE_URL}/api/v1`,
  headers: { 'Content-Type': 'application/json' },
  timeout: 15000,
});

// Attach JWT token to every request
api.interceptors.request.use(config => {
  const token = localStorage.getItem('access_token');
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

// Auto-refresh on 401
api.interceptors.response.use(
  res => res,
  async err => {
    const original = err.config;
    if (err.response?.status === 401 && !original._retry) {
      original._retry = true;
      const refresh = localStorage.getItem('refresh_token');
      if (refresh) {
        try {
          const { data } = await axios.post(`${BASE_URL}/api/v1/auth/token/refresh/`, { refresh });
          localStorage.setItem('access_token', data.access);
          original.headers.Authorization = `Bearer ${data.access}`;
          return api(original);
        } catch {
          localStorage.clear();
          window.location.href = '/login';
        }
      }
    }
    return Promise.reject(err);
  }
);

// ====================================================================
// MOCK DATA
// ====================================================================

const MOCK_DELAY = (ms = 600) => new Promise(r => setTimeout(r, ms));

const MOCK = {
  user: {
    id: 'u-001',
    email: 'passenger1@example.com',
    first_name: 'Tinashe',
    last_name: 'Moyo',
    phone: '+263771234567',
    role: 'PASSENGER',
    company_id: null,
  },
  adminUser: {
    id: 'a-001',
    email: 'admin@fastlink.co.zw',
    first_name: 'Fleet',
    last_name: 'Manager',
    role: 'ADMIN',
    company_id: 'c-001',
    company_name: 'FastLink Express',
  },
  conductorUser: {
    id: 'cond-001',
    email: 'conductor1@fastlink.co.zw',
    first_name: 'John',
    last_name: 'Moyo',
    role: 'CONDUCTOR',
    company_id: 'c-001',
    company_name: 'FastLink Express',
  },
  companies: [
    { id: 'c-001', name: 'FastLink Express', slug: 'fastlink-express', logo: null },
    { id: 'c-002', name: 'Pioneer Zimbabwe',  slug: 'pioneer-zim',     logo: null },
    { id: 'c-003', name: 'Munhumutapa Coach', slug: 'munhumutapa',      logo: null },
  ],
  trips: [
    {
      id: 't-001', company: 'c-001', company_name: 'FastLink Express',
      origin: 'Harare', destination: 'Bulawayo',
      departure_time: new Date(Date.now() + 86400000).toISOString(),
      arrival_time:   new Date(Date.now() + 86400000 + 18000000).toISOString(),
      price: '15.00', currency: 'USD',
      status: 'SCHEDULED', available_seats: 32, total_seats: 44, is_bookable: true,
    },
    {
      id: 't-002', company: 'c-001', company_name: 'FastLink Express',
      origin: 'Harare', destination: 'Bulawayo',
      departure_time: new Date(Date.now() + 172800000).toISOString(),
      arrival_time:   new Date(Date.now() + 172800000 + 18000000).toISOString(),
      price: '15.00', currency: 'USD',
      status: 'SCHEDULED', available_seats: 44, total_seats: 44, is_bookable: true,
    },
    {
      id: 't-003', company: 'c-002', company_name: 'Pioneer Zimbabwe',
      origin: 'Harare', destination: 'Mutare',
      departure_time: new Date(Date.now() + 86400000).toISOString(),
      arrival_time:   new Date(Date.now() + 86400000 + 12600000).toISOString(),
      price: '10.00', currency: 'USD',
      status: 'SCHEDULED', available_seats: 28, total_seats: 50, is_bookable: true,
    },
    {
      id: 't-004', company: 'c-001', company_name: 'FastLink Express',
      origin: 'Bulawayo', destination: 'Victoria Falls',
      departure_time: new Date(Date.now() + 259200000).toISOString(),
      arrival_time:   new Date(Date.now() + 259200000 + 21600000).toISOString(),
      price: '20.00', currency: 'USD',
      status: 'SCHEDULED', available_seats: 15, total_seats: 44, is_bookable: true,
    },
    {
      id: 't-005', company: 'c-001', company_name: 'FastLink Express',
      origin: 'Harare', destination: 'Bulawayo',
      departure_time: new Date(Date.now() - 3600000).toISOString(),  // past trip
      price: '15.00', currency: 'USD',
      status: 'COMPLETED', available_seats: 0, total_seats: 44, is_bookable: false,
    },
  ],
  generateSeats: (tripId, total = 44) => {
    const booked = [3, 7, 12, 15, 22, 25, 30];
    const locked = [5, 18, 35];
    return Array.from({ length: total }, (_, i) => ({
      id: `seat-${tripId}-${i + 1}`,
      seat_number: String(i + 1),
      position: i + 1,
      deck: 'L',
      is_window: (i % 4 === 0 || i % 4 === 3),
      is_active: true,
      status: booked.includes(i + 1) ? 'BOOKED'
              : locked.includes(i + 1) ? 'LOCKED' : 'AVAILABLE',
    }));
  },
  bookings: [
    {
      id: 'b-001',
      reference: 'ST-20240315-ABCD12',
      company_name: 'FastLink Express',
      origin: 'Harare',
      destination: 'Bulawayo',
      departure_time: new Date(Date.now() + 86400000).toISOString(),
      seat_number: '12',
      passenger_name: 'Tinashe Moyo',
      passenger_email: 'passenger1@example.com',
      total_price: '15.00', currency: 'USD',
      status: 'CONFIRMED',
      ticket_url: null,
      created_at: new Date().toISOString(),
      confirmed_at: new Date().toISOString(),
    },
    {
      id: 'b-002',
      reference: 'ST-20240310-XYZ789',
      company_name: 'FastLink Express',
      origin: 'Harare',
      destination: 'Mutare',
      departure_time: new Date(Date.now() - 86400000).toISOString(),
      seat_number: '7',
      passenger_name: 'Tinashe Moyo',
      passenger_email: 'passenger1@example.com',
      total_price: '10.00', currency: 'USD',
      status: 'COMPLETED',
      ticket_url: null,
      created_at: new Date(Date.now() - 172800000).toISOString(),
      confirmed_at: new Date(Date.now() - 172800000).toISOString(),
    },
  ],
  adminBookings: Array.from({ length: 20 }, (_, i) => ({
    id: `b-admin-${i}`,
    reference: `ST-2024030${i % 9 + 1}-${Math.random().toString(36).substr(2, 6).toUpperCase()}`,
    company_name: 'FastLink Express',
    origin: i % 2 === 0 ? 'Harare' : 'Bulawayo',
    destination: i % 2 === 0 ? 'Bulawayo' : 'Harare',
    departure_time: new Date(Date.now() + (i - 5) * 86400000).toISOString(),
    seat_number: String(Math.floor(Math.random() * 44) + 1),
    passenger_name: ['Tinashe Moyo', 'Grace Chigumba', 'David Ncube', 'Rumbidzai Dube', 'Farai Mupfumira'][i % 5],
    passenger_email: `passenger${(i % 5) + 1}@example.com`,
    total_price: ['15.00', '10.00', '20.00'][i % 3], currency: 'USD',
    status: ['CONFIRMED', 'BOARDED', 'COMPLETED', 'CANCELLED', 'PENDING'][i % 5],
    created_at: new Date(Date.now() - i * 3600000).toISOString(),
  })),
  revenue: {
    totals: { revenue: '4850.00', transactions: 324 },
    series: Array.from({ length: 30 }, (_, i) => ({
      date: new Date(Date.now() - (29 - i) * 86400000).toISOString().split('T')[0],
      revenue: String((80 + Math.random() * 200).toFixed(2)),
      transactions: Math.floor(5 + Math.random() * 25),
    })),
  },
  occupancy: {
    avg_occupancy: 72.4,
    trips: Array.from({ length: 10 }, (_, i) => ({
      trip_id: `t-${i + 1}`,
      route: i % 2 === 0 ? 'Harare → Bulawayo' : 'Harare → Mutare',
      departure: new Date(Date.now() + (i - 3) * 86400000).toISOString(),
      status: i < 3 ? 'COMPLETED' : 'SCHEDULED',
      total_seats: 44,
      confirmed_bookings: Math.floor(15 + Math.random() * 30),
      boarded: Math.floor(10 + Math.random() * 20),
      cancelled: Math.floor(Math.random() * 5),
      occupancy_rate: Math.round(50 + Math.random() * 50),
      revenue: String((Math.floor(15 + Math.random() * 30) * 15).toFixed(2)),
    })),
  },
  adminTrips: Array.from({ length: 8 }, (_, i) => ({
    id: `t-admin-${i}`,
    route: { origin: i % 2 === 0 ? 'Harare' : 'Bulawayo', destination: i % 2 === 0 ? 'Bulawayo' : 'Harare' },
    bus: { registration: i % 2 === 0 ? 'AAA 1234 ZW' : 'BBB 5678 ZW', name: 'Volvo Stargate' },
    departure_time: new Date(Date.now() + (i - 2) * 86400000).toISOString(),
    price: '15.00', currency: 'USD',
    status: ['SCHEDULED','BOARDING','DEPARTED','COMPLETED'][i % 4],
    available_seats: Math.floor(Math.random() * 44),
    total_seats: 44,
    is_bookable: i < 5,
  })),
  manifest: {
    trip_id: 't-001',
    route: 'Harare → Bulawayo',
    departure: new Date(Date.now() + 86400000).toISOString(),
    total_booked: 12,
    passengers: Array.from({ length: 12 }, (_, i) => ({
      booking_ref: `ST-2024030${i + 1}-${Math.random().toString(36).substr(2, 6).toUpperCase()}`,
      seat_number: String(i + 1),
      name: ['Tinashe Moyo','Grace Chigumba','David Ncube','Rumbi Dube','Farai M'][i % 5],
      email: `passenger${(i % 5) + 1}@example.com`,
      phone: `+263771${String(1000000 + i).slice(1)}`,
      status: i < 8 ? 'CONFIRMED' : 'BOARDED',
    })),
  },
};

// ====================================================================
// AUTH API
// ====================================================================

export const authAPI = {
  /** POST /api/v1/auth/login/ */
  login: async ({ email, password }) => {
    if (USE_MOCK) {
      await MOCK_DELAY();
      let user = MOCK.user;
      if (email.includes('admin'))    user = MOCK.adminUser;
      if (email.includes('conductor')) user = MOCK.conductorUser;
      const tokens = { access: 'mock-access-token', refresh: 'mock-refresh-token' };
      return { data: { ...tokens, user } };
    }
    return api.post('/auth/login/', { email, password });
  },

  /** POST /api/v1/auth/register/ */
  register: async (data) => {
    if (USE_MOCK) {
      await MOCK_DELAY();
      return { data: { ...MOCK.user, ...data, tokens: { access: 'mock-access-token', refresh: 'mock-refresh-token' } } };
    }
    return api.post('/auth/register/', data);
  },

  /** POST /api/v1/auth/logout/ */
  logout: async () => {
    if (USE_MOCK) { await MOCK_DELAY(200); return { data: {} }; }
    const refresh = localStorage.getItem('refresh_token');
    return api.post('/auth/logout/', { refresh });
  },

  /** GET /api/v1/auth/me/ */
  getMe: async () => {
    if (USE_MOCK) { await MOCK_DELAY(300); return { data: MOCK.user }; }
    return api.get('/auth/me/');
  },

  /** PUT /api/v1/auth/me/ */
  updateMe: async (data) => {
    if (USE_MOCK) { await MOCK_DELAY(); return { data: { ...MOCK.user, ...data } }; }
    return api.patch('/auth/me/', data);
  },

  /** POST /api/v1/auth/change-password/ */
  changePassword: async (data) => {
    if (USE_MOCK) { await MOCK_DELAY(); return { data: { detail: 'Password updated.' } }; }
    return api.post('/auth/change-password/', data);
  },
};

// ====================================================================
// ROUTES & TRIPS API
// ====================================================================

export const routesAPI = {
  /** GET /api/v1/routes/trips/?origin=&destination=&date= */
  searchTrips: async ({ origin, destination, date } = {}) => {
    if (USE_MOCK) {
      await MOCK_DELAY();
      let trips = MOCK.trips.filter(t => t.is_bookable);
      if (origin)      trips = trips.filter(t => t.origin.toLowerCase().includes(origin.toLowerCase()));
      if (destination) trips = trips.filter(t => t.destination.toLowerCase().includes(destination.toLowerCase()));
      return { data: { results: trips, count: trips.length } };
    }
    return api.get('/routes/trips/', { params: { origin, destination, date } });
  },

  /** GET /api/v1/routes/trips/{id}/ */
  getTripDetail: async (tripId) => {
    if (USE_MOCK) {
      await MOCK_DELAY(300);
      const trip = MOCK.trips.find(t => t.id === tripId) || MOCK.trips[0];
      return { data: trip };
    }
    return api.get(`/routes/trips/${tripId}/`);
  },

  /** GET /api/v1/routes/trips/{id}/seats/ */
  getTripSeats: async (tripId) => {
    if (USE_MOCK) {
      await MOCK_DELAY();
      const trip = MOCK.trips.find(t => t.id === tripId) || MOCK.trips[0];
      const seats = MOCK.generateSeats(tripId, trip.total_seats);
      return { data: { trip_id: tripId, total: seats.length, available: trip.available_seats, seats } };
    }
    return api.get(`/routes/trips/${tripId}/seats/`);
  },

  /** GET /api/v1/routes/?origin=&destination= */
  searchRoutes: async (params) => {
    if (USE_MOCK) { await MOCK_DELAY(300); return { data: { results: [] } }; }
    return api.get('/routes/', { params });
  },

  /** GET popular destinations from routes */
  getPopularDestinations: async () => {
    // Derived client-side from trips
    return { data: ['Harare', 'Bulawayo', 'Mutare', 'Gweru', 'Masvingo', 'Victoria Falls', 'Marondera', 'Bindura'] };
  },

  // Admin endpoints
  /** GET /api/v1/routes/trips/ (admin, all statuses) */
  adminGetTrips: async () => {
    if (USE_MOCK) { await MOCK_DELAY(); return { data: { results: MOCK.adminTrips, count: MOCK.adminTrips.length } }; }
    return api.get('/routes/trips/');
  },

  /** POST /api/v1/routes/trips/ */
  createTrip: async (data) => {
    if (USE_MOCK) { await MOCK_DELAY(); return { data: { id: 't-new', ...data, status: 'SCHEDULED' } }; }
    return api.post('/routes/trips/', data);
  },

  /** PATCH /api/v1/routes/trips/{id}/ */
  updateTrip: async (id, data) => {
    if (USE_MOCK) { await MOCK_DELAY(); return { data: { id, ...data } }; }
    return api.patch(`/routes/trips/${id}/`, data);
  },
};

// ====================================================================
// BOOKINGS API
// ====================================================================

export const bookingsAPI = {
  /**
   * POST /api/v1/bookings/lock/
   * Step 1: Lock a seat for the user (10 min hold)
   */
  lockSeat: async ({ trip_id, seat_id }) => {
    if (USE_MOCK) {
      await MOCK_DELAY(800);
      const trip = MOCK.trips.find(t => t.id === trip_id) || MOCK.trips[0];
      return {
        data: {
          lock_id: `lock-${Date.now()}`,
          trip_id, seat_id,
          seat_number: seat_id.split('-').pop(),
          expires_at: new Date(Date.now() + 600000).toISOString(),
          price: trip.price,
          currency: trip.currency,
        }
      };
    }
    return api.post('/bookings/lock/', { trip_id, seat_id });
  },

  /**
   * POST /api/v1/bookings/create/
   * Step 2: Create the booking and get payment URL
   */
  createBooking: async ({ trip_id, seat_id }) => {
    if (USE_MOCK) {
      await MOCK_DELAY(1000);
      const trip = MOCK.trips.find(t => t.id === trip_id) || MOCK.trips[0];
      const ref = `ST-${new Date().toISOString().slice(0,10).replace(/-/g,'')}-${Math.random().toString(36).substr(2,6).toUpperCase()}`;
      return {
        data: {
          booking: {
            id: `b-${Date.now()}`,
            reference: ref,
            trip_id, seat_id,
            origin: trip.origin,
            destination: trip.destination,
            departure_time: trip.departure_time,
            total_price: trip.price,
            currency: trip.currency,
            status: 'PENDING',
            passenger_name: MOCK.user.first_name + ' ' + MOCK.user.last_name,
            passenger_email: MOCK.user.email,
          },
          payment_url: `https://paynow.simulate/pay?ref=ST-PAY-${ref}`,
          payment_ref: `ST-PAY-${ref}`,
        }
      };
    }
    return api.post('/bookings/create/', { trip_id, seat_id });
  },

  /** GET /api/v1/bookings/ — own bookings */
  getMyBookings: async ({ status } = {}) => {
    if (USE_MOCK) {
      await MOCK_DELAY();
      let b = MOCK.bookings;
      if (status) b = b.filter(x => x.status === status);
      return { data: { results: b, count: b.length } };
    }
    return api.get('/bookings/', { params: { status } });
  },

  /** GET /api/v1/bookings/{id}/ */
  getBooking: async (id) => {
    if (USE_MOCK) {
      await MOCK_DELAY(300);
      const b = MOCK.bookings.find(x => x.id === id) || MOCK.bookings[0];
      return { data: b };
    }
    return api.get(`/bookings/${id}/`);
  },

  /** POST /api/v1/bookings/{id}/cancel/ */
  cancelBooking: async (id) => {
    if (USE_MOCK) {
      await MOCK_DELAY(800);
      return { data: { ...MOCK.bookings[0], id, status: 'CANCELLED' } };
    }
    return api.post(`/bookings/${id}/cancel/`);
  },

  // Admin
  adminGetBookings: async ({ status, trip_id } = {}) => {
    if (USE_MOCK) {
      await MOCK_DELAY();
      let b = MOCK.adminBookings;
      if (status) b = b.filter(x => x.status === status);
      return { data: { results: b, count: b.length } };
    }
    return api.get('/bookings/', { params: { status, trip_id } });
  },
};

// ====================================================================
// PAYMENTS API
// ====================================================================

export const paymentsAPI = {
  /**
   * GET /api/v1/payments/{reference}/
   * Poll payment status after redirect from gateway.
   * Frontend polls this every 3s after payment initiation.
   */
  getPaymentStatus: async (reference) => {
    if (USE_MOCK) {
      await MOCK_DELAY(1000);
      // Simulate payment success after ~3 polls
      const count = parseInt(localStorage.getItem(`poll_${reference}`) || '0') + 1;
      localStorage.setItem(`poll_${reference}`, count);
      if (count >= 3) {
        localStorage.removeItem(`poll_${reference}`);
        return {
          data: {
            reference,
            status: 'SUCCESS',
            booking_status: 'CONFIRMED',
            booking_ref: reference.replace('ST-PAY-', ''),
            amount: '15.00', currency: 'USD',
          }
        };
      }
      return {
        data: {
          reference, status: 'PENDING',
          booking_status: 'PAYMENT_PROCESSING',
          booking_ref: reference.replace('ST-PAY-', ''),
          amount: '15.00', currency: 'USD',
        }
      };
    }
    return api.get(`/payments/${reference}/`);
  },

  /**
   * Simulate payment (mock only — real payment goes through gateway redirect)
   * In production, frontend redirects user to payment_url returned by createBooking
   */
  simulatePayment: async (reference, succeed = true) => {
    await MOCK_DELAY(2000);
    if (!succeed) throw new Error('Payment declined by bank.');
    return {
      data: {
        reference, status: 'SUCCESS',
        booking_status: 'CONFIRMED',
        booking_ref: reference.replace('ST-PAY-', ''),
        amount: '15.00', currency: 'USD',
      }
    };
  },

  adminGetPayments: async ({ status } = {}) => {
    if (USE_MOCK) { await MOCK_DELAY(); return { data: { results: [], count: 0 } }; }
    return api.get('/payments/', { params: { status } });
  },
};

// ====================================================================
// TICKETS API
// ====================================================================

export const ticketsAPI = {
  /** GET /api/v1/tickets/{booking_ref}/ */
  getTicket: async (bookingRef) => {
    if (USE_MOCK) {
      await MOCK_DELAY(500);
      const booking = MOCK.bookings.find(b => b.reference === bookingRef) || MOCK.bookings[0];
      return {
        data: {
          booking_reference: booking.reference,
          passenger: booking.passenger_name,
          origin: booking.origin,
          destination: booking.destination,
          departure: booking.departure_time,
          seat: booking.seat_number,
          status: booking.status,
          pdf_url: null,
          qr_token: `mock.qr.token.${booking.reference}.${Date.now()}`,
          is_valid: booking.status === 'CONFIRMED',
          expires_at: new Date(Date.now() + 86400000 * 2).toISOString(),
        }
      };
    }
    return api.get(`/tickets/${bookingRef}/`);
  },

  getDownloadUrl: (bookingRef) => {
    if (USE_MOCK) return null;
    return `${BASE_URL}/api/v1/tickets/${bookingRef}/download/`;
  },
};

// ====================================================================
// BOARDING API (Conductor)
// ====================================================================

export const boardingAPI = {
  /**
   * POST /api/v1/boarding/scan/
   * Conductor submits QR token after scanning
   */
  scanQR: async ({ token, trip_id }) => {
    if (USE_MOCK) {
      await MOCK_DELAY(800);
      // Simulate various scan results
      if (token === 'INVALID') return { data: { result: 'INVALID_TOKEN', message: 'Invalid QR code.' } };
      if (token === 'BOARDED') return { data: { result: 'ALREADY_BOARDED', message: 'Passenger already boarded.', passenger_name: 'Test User', seat_number: '5', boarded_at: new Date().toISOString() } };
      return {
        data: {
          result: 'SUCCESS',
          message: 'Boarding successful. Welcome aboard!',
          passenger_name: 'Tinashe Moyo',
          seat_number: '12',
          booking_ref: `ST-20240315-MOCK01`,
        }
      };
    }
    return api.post('/boarding/scan/', { token, trip_id });
  },

  /** GET /api/v1/boarding/trips/{trip_id}/manifest/ */
  getTripManifest: async (tripId) => {
    if (USE_MOCK) { await MOCK_DELAY(600); return { data: MOCK.manifest }; }
    return api.get(`/boarding/trips/${tripId}/manifest/`);
  },

  /** GET /api/v1/boarding/trips/{trip_id}/logs/ */
  getBoardingLogs: async (tripId) => {
    if (USE_MOCK) {
      await MOCK_DELAY(400);
      return {
        data: {
          count: 5,
          logs: Array.from({ length: 5 }, (_, i) => ({
            id: `log-${i}`,
            result: i < 4 ? 'SUCCESS' : 'ALREADY_BOARDED',
            conductor: 'John Moyo',
            booking_ref: `ST-20240315-${i}MOCK`,
            scanned_at: new Date(Date.now() - i * 300000).toISOString(),
            notes: '',
          }))
        }
      };
    }
    return api.get(`/boarding/trips/${tripId}/logs/`);
  },

  /** GET active trips for conductor's company */
  getConductorTrips: async () => {
    if (USE_MOCK) {
      await MOCK_DELAY();
      const today = MOCK.trips.filter(t => ['SCHEDULED','BOARDING'].includes(t.status)).slice(0, 3);
      return { data: { results: today } };
    }
    return api.get('/routes/trips/', { params: { status: 'SCHEDULED,BOARDING' } });
  },
};

// ====================================================================
// REPORTING API (Admin)
// ====================================================================

export const reportingAPI = {
  /** GET /api/v1/reports/revenue/?period=daily&date_from=&date_to= */
  getRevenue: async ({ period = 'daily', date_from, date_to } = {}) => {
    if (USE_MOCK) { await MOCK_DELAY(700); return { data: MOCK.revenue }; }
    return api.get('/reports/revenue/', { params: { period, date_from, date_to } });
  },

  /** GET /api/v1/reports/occupancy/ */
  getOccupancy: async (params = {}) => {
    if (USE_MOCK) { await MOCK_DELAY(600); return { data: MOCK.occupancy }; }
    return api.get('/reports/occupancy/', { params });
  },

  /** GET /api/v1/reports/bookings/ */
  getBookingStats: async (params = {}) => {
    if (USE_MOCK) {
      await MOCK_DELAY(500);
      return {
        data: {
          total: 324,
          by_status: [
            { status: 'CONFIRMED',  count: 156, revenue: '2340.00', pct: 48.1 },
            { status: 'COMPLETED',  count: 102, revenue: '1530.00', pct: 31.5 },
            { status: 'BOARDED',    count: 34,  revenue: '510.00',  pct: 10.5 },
            { status: 'CANCELLED',  count: 20,  revenue: '0.00',    pct: 6.2 },
            { status: 'FAILED',     count: 12,  revenue: '0.00',    pct: 3.7 },
          ]
        }
      };
    }
    return api.get('/reports/bookings/', { params });
  },

  /** GET /api/v1/reports/routes/top/ */
  getTopRoutes: async () => {
    if (USE_MOCK) {
      await MOCK_DELAY(500);
      return {
        data: {
          routes: [
            { origin: 'Harare',   destination: 'Bulawayo',       bookings: 142, revenue: '2130.00' },
            { origin: 'Harare',   destination: 'Mutare',          bookings: 89,  revenue: '890.00' },
            { origin: 'Bulawayo', destination: 'Victoria Falls',  bookings: 56,  revenue: '1120.00' },
            { origin: 'Harare',   destination: 'Masvingo',        bookings: 37,  revenue: '555.00' },
          ]
        }
      };
    }
    return api.get('/reports/routes/top/');
  },
};

// ====================================================================
// COMPANIES API (Admin/SuperAdmin)
// ====================================================================

export const companiesAPI = {
  /** GET /api/v1/companies/ */
  list: async () => {
    if (USE_MOCK) { await MOCK_DELAY(); return { data: { results: MOCK.companies } }; }
    return api.get('/companies/');
  },

  /** GET /api/v1/companies/buses/ */
  getBuses: async () => {
    if (USE_MOCK) {
      await MOCK_DELAY();
      return {
        data: {
          results: [
            { id: 'bus-1', registration: 'AAA 1234 ZW', name: 'Volvo Stargate #1', bus_type: 'LUXURY', total_seats: 44, is_active: true },
            { id: 'bus-2', registration: 'BBB 5678 ZW', name: 'Scania Intercape #2', bus_type: 'STANDARD', total_seats: 50, is_active: true },
          ]
        }
      };
    }
    return api.get('/companies/buses/');
  },
};

export default api;
