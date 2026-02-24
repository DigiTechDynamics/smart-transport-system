# SmartTransport Frontend

React PWA for the SmartTransport bus booking system.

## Quick Start

```bash
cd frontend
cp .env.example .env
npm install
npm start
```

Open http://localhost:3000

## Demo Accounts (mock mode)

| Role      | Email                        | Password      |
|-----------|------------------------------|---------------|
| Passenger | passenger1@example.com       | pass1234      |
| Admin     | admin@fastlink.co.zw         | admin123      |
| Conductor | conductor1@fastlink.co.zw    | conductor123  |

Use the "Demo Accounts" shortcuts on the login page.

## Architecture

```
src/
├── App.js                  # Router, auth guards, app shell
├── pages/
│   ├── Home.js             # Landing page
│   ├── Login.js            # Login + Register
│   ├── customer/
│   │   ├── SearchRoutes.js # Trip search & results
│   │   ├── SeatMap.js      # Seat picker with lock timer
│   │   ├── BookingForm.js  # Passenger details + payment steps
│   │   ├── TicketPreview.js# Digital boarding pass with QR
│   │   └── MyBookings.js   # Booking history
│   ├── admin/
│   │   ├── TripsDashboard.js  # Admin overview + trips + bookings
│   │   └── Reports.js      # Revenue charts and analytics
│   └── conductor/
│       ├── QRScan.js       # QR scanner (camera + manual)
│       └── BoardingDashboard.js # Trip manifest + boarding progress
├── components/
│   ├── layout/Navbar.js    # Top navigation with role-aware links
│   └── ui/
│       ├── SeatMap.js      # Interactive seat picker grid
│       ├── BusCard.js      # Trip result card
│       └── PaymentForm.js  # Payment method & simulation
├── services/api.js         # All API calls + mock data
├── context/AuthContext.js  # Auth state, JWT management
├── hooks/useSeatLock.js    # Seat lock countdown timer
└── utils/
    ├── pdfGenerator.js     # Client-side PDF ticket generation
    └── helpers.js          # Date, currency, status formatters
```

## API Integration

All backend calls go through `src/services/api.js`. Each function includes:
- The exact endpoint it calls (`// GET /api/v1/...`)
- Mock data fallback when `REACT_APP_USE_MOCK_API=true`

To connect to a real backend:
1. Set `REACT_APP_API_URL=http://your-backend:8000` in `.env`
2. Set `REACT_APP_USE_MOCK_API=false`
3. Ensure backend CORS allows `http://localhost:3000`

## PWA

The app is PWA-ready:
- `public/manifest.json` configured for install
- Mobile-first responsive design
- Works offline with cached assets (add service worker for full offline)

## Build for Production

```bash
npm run build
# Serve the build/ directory with nginx or any static host
```
