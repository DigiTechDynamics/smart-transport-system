# SmartTransport — Full-Stack Bus Booking System

A production-ready bus booking platform for Zimbabwe with:
- **Django REST API** backend (8 apps)
- **React PWA** frontend (customer, admin, conductor portals)
- Real-time seat locking, payment webhooks, QR tickets, analytics

---

## 🏗 Project Structure

```
smarttransport/
├── manage.py
├── requirements.txt
├── docker-compose.yml
├── Dockerfile
├── pytest.ini
│
├── config/
│   ├── settings.py          # Production-ready Django settings
│   ├── urls.py              # Root URL dispatcher
│   ├── celery.py            # Async task queue
│   ├── celery_beat_schedule.py  # Periodic task schedules
│   ├── wsgi.py              # WSGI entrypoint
│   └── asgi.py              # ASGI entrypoint
│
├── apps/
│   ├── accounts/            # Users, roles, JWT auth
│   ├── companies/           # Company, Bus, Seat (multi-tenant)
│   ├── routes/              # Route, Trip management
│   ├── bookings/            # Booking engine, seat locking
│   ├── payments/            # Paynow webhook, payment processing
│   ├── tickets/             # PDF + QR ticket generation
│   ├── boarding/            # QR scan validation, boarding logs
│   └── reporting/           # Revenue, occupancy, booking analytics
│
├── utils/
│   ├── exceptions.py        # Custom DRF exception handlers
│   ├── middleware.py        # Audit log + tenant context middleware
│   └── pagination.py       # Consistent API pagination
│
├── tests/
│   └── test_booking_engine.py  # Transaction integrity tests
│
└── frontend/                # React PWA (see frontend/README.md)
    ├── src/
    │   ├── pages/customer/  # Search, SeatMap, Booking, Ticket
    │   ├── pages/admin/     # Dashboard, Trips, Bookings, Reports
    │   ├── pages/conductor/ # QR Scanner, Boarding Manifest
    │   ├── components/      # SeatMap, BusCard, PaymentForm
    │   ├── services/api.js  # All API calls + mock data
    │   ├── context/         # AuthContext
    │   ├── hooks/           # useSeatLock
    │   └── utils/           # PDF generator, helpers
    └── public/
```

---

## 🚀 Quick Start

### Option A: Docker (recommended)

```bash
# Clone and start
git clone <repo>
cd smarttransport
cp .env.example .env   # fill in secrets

docker-compose up -d

# Seed demo data
docker-compose exec api python manage.py migrate
docker-compose exec api python manage.py seed_demo_data
```

Backend: http://localhost:8000
Admin:   http://localhost:8000/admin  (superadmin@smarttransport.co.zw / admin123)

### Option B: Local dev

```bash
# Backend
pip install -r requirements.txt
python manage.py migrate
python manage.py seed_demo_data
python manage.py runserver

# Frontend (separate terminal)
cd frontend
npm install
cp .env.example .env
npm start
```

Frontend: http://localhost:3000

---

## 👥 Demo Accounts

| Role      | Email                           | Password        |
|-----------|---------------------------------|-----------------|
| SuperAdmin | superadmin@smarttransport.co.zw | admin123        |
| Admin     | admin@fastlink.co.zw            | admin123        |
| Conductor | conductor1@fastlink.co.zw       | conductor123    |
| Passenger | passenger1@example.com          | pass1234        |

---

## 🔌 Key API Endpoints

| Method | Endpoint                              | Description              |
|--------|---------------------------------------|--------------------------|
| POST   | /api/v1/auth/login/                   | Get JWT tokens           |
| GET    | /api/v1/routes/trips/?origin=&destination= | Search trips        |
| GET    | /api/v1/routes/trips/{id}/seats/      | Seat availability map    |
| POST   | /api/v1/bookings/lock/                | Lock seat (10 min hold)  |
| POST   | /api/v1/bookings/create/              | Create PENDING booking   |
| POST   | /api/v1/payments/webhook/             | Payment gateway webhook  |
| GET    | /api/v1/payments/{ref}/               | Poll payment status      |
| GET    | /api/v1/tickets/{ref}/                | Get digital ticket       |
| POST   | /api/v1/boarding/scan/                | Validate QR at boarding  |
| GET    | /api/v1/reports/revenue/              | Revenue analytics        |

Full API docs: http://localhost:8000/api/schema/swagger/ (when running)

---

## 🏛 Architecture Highlights

### Concurrency-safe seat booking
1. User selects seat → Redis `SET NX EX 600` atomic lock
2. DB `SeatLock` record created with 10-min TTL
3. Payment confirmed → `select_for_update(trip)` + decrement `available_seats`
4. Unique constraint `(trip, seat)` as DB-level safety net

### Multi-tenancy
Every API view filters by `company_id`. Passengers book across companies; admins/conductors see only their company's data.

### Payment flow
```
Frontend → POST /bookings/create/ → {payment_url, payment_ref}
         → Redirect to Paynow gateway
         → Poll GET /payments/{ref}/
Gateway  → POST /payments/webhook/ (HMAC-verified)
         → atomic: confirm booking + decrement seats + generate ticket
```

### QR ticket
`{payload_b64}.{HMAC_SHA256_signature}` — no raw booking data exposed. Conductor app posts token to `/boarding/scan/`, backend verifies signature and marks boarded atomically.

---

## 🧪 Testing

```bash
pytest tests/ -v --django-db
```

Covers: seat locking, double-booking prevention, state machine enforcement, payment idempotency, multi-tenant isolation, QR verification.

---

## 🌿 Environment Variables

See `.env.example` for all required variables including:
- `SECRET_KEY`, `DB_*`, `REDIS_URL`
- `JWT_ACCESS_MINUTES`, `SEAT_LOCK_TTL_SECONDS`
- `QR_SIGNING_KEY` (separate from SECRET_KEY)
- `PAYNOW_INTEGRATION_ID`, `PAYNOW_INTEGRATION_KEY`
- `AWS_*` (S3 for ticket PDFs — optional, falls back to local storage)
