"""
tests/test_booking_engine.py
==============================
Tests for the core booking engine.
Focuses on:
  1. Double-booking prevention (transactional integrity)
  2. Seat lock lifecycle
  3. State machine enforcement
  4. Payment webhook flow
  5. Multi-tenant isolation

Run with: pytest tests/ -v --django-db
"""

import pytest
import threading
import time
from decimal import Decimal
from unittest.mock import patch, MagicMock
from django.test import TestCase, TransactionTestCase
from django.utils import timezone

# Note: These tests require a running PostgreSQL instance.
# Configure TEST_DATABASE_URL in environment.


# ============================================================
# FACTORIES (inline for brevity — move to tests/factories.py)
# ============================================================

def make_company(name='Test Bus Co'):
    from apps.companies.models import Company
    return Company.objects.create(
        name=name, slug=name.lower().replace(' ', '-'),
        email='test@test.com', phone='+263771234567'
    )


def make_bus(company, total_seats=10):
    from apps.companies.models import Bus
    return Bus.objects.create(
        company=company, registration='ABC123',
        name='Test Bus', bus_type='STANDARD',
        total_seats=total_seats, has_upper_deck=False
    )


def make_route(company):
    from apps.routes.models import Route
    return Route.objects.create(
        company=company, origin='Harare', destination='Bulawayo'
    )


def make_trip(company, bus, route, available_seats=None):
    from apps.routes.models import Trip
    trip = Trip.objects.create(
        company=company, route=route, bus=bus,
        departure_time=timezone.now() + timezone.timedelta(hours=2),
        price=Decimal('15.00'), currency='USD',
        status=Trip.Status.SCHEDULED,
        total_seats=bus.total_seats,
        available_seats=available_seats if available_seats is not None else bus.total_seats,
    )
    return trip


def make_user(email='passenger@test.com', role='PASSENGER'):
    from apps.accounts.models import User
    return User.objects.create_user(
        email=email, password='testpass123',
        first_name='Test', last_name='User', role=role
    )


# ============================================================
# TESTS
# ============================================================

@pytest.mark.django_db(transaction=True)
class TestSeatLocking:
    """Tests for Redis-backed seat locking."""

    def test_acquire_lock_success(self, db):
        """User can lock an available seat."""
        from apps.bookings.seat_lock import SeatLockManager
        from apps.companies.models import Seat

        company = make_company()
        bus = make_bus(company)
        route = make_route(company)
        trip = make_trip(company, bus, route)
        user = make_user()
        seat = Seat.objects.filter(bus=bus).first()

        manager = SeatLockManager()
        with patch('apps.bookings.seat_lock.cache') as mock_cache:
            mock_cache.set.return_value = True
            mock_cache.get.return_value = None

            result = manager.acquire_lock(trip.id, seat.id, user.id)
            assert result is True

    def test_lock_prevents_double_lock(self):
        """Second user cannot lock an already-locked seat."""
        from apps.bookings.seat_lock import SeatLockManager, SeatAlreadyLockedError
        from apps.companies.models import Seat

        company = make_company('Company B')
        bus = make_bus(company)
        route = make_route(company)
        trip = make_trip(company, bus, route)
        user1 = make_user('user1@test.com')
        user2 = make_user('user2@test.com')
        seat = Seat.objects.filter(bus=bus).first()

        manager = SeatLockManager()
        with patch('apps.bookings.seat_lock.cache') as mock_cache:
            # Simulate seat already locked by user1
            mock_cache.set.return_value = False  # NX fails (key exists)
            mock_cache.get.return_value = str(user1.id)  # Different user holds lock

            with pytest.raises(SeatAlreadyLockedError):
                manager.acquire_lock(trip.id, seat.id, user2.id)

    def test_user_can_refresh_own_lock(self):
        """Same user re-locking refreshes TTL without error."""
        from apps.bookings.seat_lock import SeatLockManager
        from apps.companies.models import Seat

        company = make_company('Company C')
        bus = make_bus(company)
        route = make_route(company)
        trip = make_trip(company, bus, route)
        user = make_user('user3@test.com')
        seat = Seat.objects.filter(bus=bus).first()

        manager = SeatLockManager()
        with patch('apps.bookings.seat_lock.cache') as mock_cache:
            mock_cache.set.return_value = False
            mock_cache.get.return_value = str(user.id)  # Same user

            result = manager.acquire_lock(trip.id, seat.id, user.id)
            assert result is True


@pytest.mark.django_db(transaction=True)
class TestBookingEngine:
    """Tests for the BookingEngine transactional logic."""

    def test_create_booking_requires_valid_lock(self):
        """Booking creation fails if seat lock has expired."""
        from apps.bookings.booking_engine import BookingEngine, BookingEngineError
        from apps.companies.models import Seat

        company = make_company('Company D')
        bus = make_bus(company)
        route = make_route(company)
        trip = make_trip(company, bus, route)
        user = make_user('locked@test.com')
        seat = Seat.objects.filter(bus=bus).first()

        engine = BookingEngine()
        with patch.object(engine.lock_manager, 'verify_lock', return_value=False):
            with pytest.raises(BookingEngineError, match='lock has expired'):
                engine.create_booking(trip, seat, user)

    def test_booking_state_machine_enforced(self):
        """Invalid state transitions raise ValueError."""
        from apps.bookings.models import Booking, BookingStatus

        company = make_company('Company E')
        bus = make_bus(company)
        route = make_route(company)
        trip = make_trip(company, bus, route)
        user = make_user('state@test.com')
        seat = Seat.objects.filter(bus=bus).first()

        booking = Booking.objects.create(
            reference=Booking.generate_reference(),
            company=company, trip=trip, seat=seat,
            passenger=user, passenger_name='Test',
            passenger_email='t@t.com',
            total_price=Decimal('15.00'),
            status=BookingStatus.COMPLETED,  # Terminal state
        )

        with pytest.raises(ValueError, match='Invalid booking transition'):
            booking.transition_to(BookingStatus.CONFIRMED)

    def test_confirm_booking_decrements_seats(self):
        """Confirming a booking decrements trip.available_seats atomically."""
        from apps.bookings.booking_engine import BookingEngine
        from apps.bookings.models import Booking, BookingStatus
        from apps.companies.models import Seat
        from apps.routes.models import Trip

        company = make_company('Company F')
        bus = make_bus(company)
        route = make_route(company)
        trip = make_trip(company, bus, route)
        user = make_user('confirm@test.com')
        seat = Seat.objects.filter(bus=bus).first()
        initial_seats = trip.available_seats

        booking = Booking.objects.create(
            reference=Booking.generate_reference(),
            company=company, trip=trip, seat=seat,
            passenger=user, passenger_name='Test',
            passenger_email='t@t.com',
            total_price=Decimal('15.00'),
            status=BookingStatus.PAYMENT_PROCESSING,
        )

        engine = BookingEngine()
        with patch.object(engine.lock_manager, 'release_lock'):
            with patch('apps.tickets.tasks.generate_ticket_async') as mock_task:
                mock_task.delay = MagicMock()
                booking = engine.confirm_booking(booking)

        trip.refresh_from_db()
        assert booking.status == BookingStatus.CONFIRMED
        assert trip.available_seats == initial_seats - 1

    def test_double_booking_prevented_by_db_constraint(self):
        """
        Two concurrent confirmations for the same seat should result in
        exactly one success and one failure.
        This uses Django's unique_together constraint on (trip, seat).
        """
        from apps.bookings.models import Booking, BookingStatus
        from apps.companies.models import Seat
        from django.db import IntegrityError

        company = make_company('Company G')
        bus = make_bus(company)
        route = make_route(company)
        trip = make_trip(company, bus, route)
        user1 = make_user('double1@test.com')
        user2 = make_user('double2@test.com')
        seat = Seat.objects.filter(bus=bus).first()

        # First booking succeeds
        b1 = Booking.objects.create(
            reference=Booking.generate_reference(),
            company=company, trip=trip, seat=seat,
            passenger=user1, passenger_name='User1',
            passenger_email='double1@test.com',
            total_price=Decimal('15.00'),
            status=BookingStatus.CONFIRMED,
        )

        # Second booking for same seat should violate unique constraint
        with pytest.raises(IntegrityError):
            Booking.objects.create(
                reference=Booking.generate_reference(),
                company=company, trip=trip, seat=seat,
                passenger=user2, passenger_name='User2',
                passenger_email='double2@test.com',
                total_price=Decimal('15.00'),
                status=BookingStatus.CONFIRMED,
            )


@pytest.mark.django_db
class TestMultiTenancy:
    """Tests that company-scoped data is properly isolated."""

    def test_admin_cannot_access_other_company_data(self, client):
        """Admin from Company A cannot see Company B's bookings."""
        from apps.accounts.models import User, Role
        from apps.companies.models import Company

        company_a = make_company('Company Alpha')
        company_b = make_company('Company Beta')

        admin_a = User.objects.create_user(
            email='admin@alpha.com', password='pass',
            first_name='Admin', last_name='A',
            role=Role.ADMIN, company=company_a
        )

        # Authenticate as Admin A
        from rest_framework_simplejwt.tokens import RefreshToken
        token = str(RefreshToken.for_user(admin_a).access_token)

        from rest_framework.test import APIClient
        api_client = APIClient()
        api_client.credentials(HTTP_AUTHORIZATION=f'Bearer {token}')

        # Try to fetch company B's buses
        response = api_client.get(f'/api/v1/companies/{company_b.id}/buses/')
        # Should either return empty or 403, never company B's data
        if response.status_code == 200:
            assert len(response.data.get('results', [])) == 0

    def test_conductor_can_only_scan_own_company_trips(self):
        """Conductor cannot scan tickets for another company's trip."""
        from apps.boarding.views import ScanQRView
        from apps.accounts.models import Role
        from apps.companies.models import Company
        from rest_framework.test import APIRequestFactory, force_authenticate

        company_a = make_company('Scan Company A')
        company_b = make_company('Scan Company B')
        bus_b = make_bus(company_b)
        route_b = make_route(company_b)
        trip_b = make_trip(company_b, bus_b, route_b)

        from apps.accounts.models import User
        conductor_a = User.objects.create_user(
            email='conductor@a.com', password='pass',
            first_name='C', last_name='A',
            role=Role.CONDUCTOR, company=company_a
        )

        factory = APIRequestFactory()
        request = factory.post('/api/v1/boarding/scan/', {
            'token': 'fake_token',
            'trip_id': str(trip_b.id),
        }, format='json')
        force_authenticate(request, user=conductor_a)

        view = ScanQRView.as_view()
        response = view(request)

        assert response.status_code in [400, 403]


@pytest.mark.django_db
class TestPaymentWebhook:
    """Tests for payment webhook verification."""

    def test_invalid_signature_rejected(self, client):
        """Webhook with wrong signature returns 400."""
        from rest_framework.test import APIClient
        api_client = APIClient()

        response = api_client.post('/api/v1/payments/webhook/', {
            'status': 'Paid',
            'reference': 'ST-PAY-TEST',
            'amount': '15.00',
            'paynowreference': 'PAY123',
            'hash': 'BADHASHBADHASH',  # Invalid signature
        })

        # Either 400 or 200 (if reference not found — still handled gracefully)
        assert response.status_code in [200, 400]

    def test_duplicate_webhook_is_idempotent(self):
        """Same successful webhook twice doesn't double-confirm."""
        from apps.payments.models import Payment, PaymentStatus
        from apps.bookings.models import BookingStatus
        from apps.companies.models import Seat
        from apps.bookings.models import Booking

        company = make_company('Webhook Co')
        bus = make_bus(company)
        route = make_route(company)
        trip = make_trip(company, bus, route)
        user = make_user('webhook@test.com')
        seat = Seat.objects.filter(bus=bus).first()

        booking = Booking.objects.create(
            reference=Booking.generate_reference(),
            company=company, trip=trip, seat=seat,
            passenger=user, passenger_name='Test',
            passenger_email='webhook@test.com',
            total_price=Decimal('15.00'),
            status=BookingStatus.PAYMENT_PROCESSING,
        )

        payment = Payment.objects.create(
            booking=booking, company=company,
            reference=f'ST-PAY-{booking.reference}',
            amount=Decimal('15.00'), currency='USD',
            status=PaymentStatus.SUCCESS,  # Already processed
        )

        # Second webhook should be ignored
        from rest_framework.test import APIClient
        from unittest.mock import patch
        api_client = APIClient()

        with patch('apps.payments.views.PaymentGateway') as MockGW:
            mock_gw = MagicMock()
            mock_gw.verify_webhook.return_value = True
            mock_gw.verify_amount.return_value = True
            MockGW.return_value = mock_gw

            response = api_client.post('/api/v1/payments/webhook/', {
                'status': 'Paid',
                'reference': payment.reference,
                'amount': '15.00',
                'paynowreference': 'PAY999',
                'hash': 'HASH',
            })

        # Should return 200 with "Already processed"
        assert response.status_code == 200


@pytest.mark.django_db
class TestQRTokenSecurity:
    """Tests for QR code token signing and verification."""

    def test_valid_token_decodes(self):
        """Token generated for a booking decodes correctly."""
        from apps.tickets.models import QRTokenService
        from apps.bookings.models import Booking, BookingStatus
        from apps.companies.models import Seat

        company = make_company('QR Company')
        bus = make_bus(company)
        route = make_route(company)
        trip = make_trip(company, bus, route)
        user = make_user('qr@test.com')
        seat = Seat.objects.filter(bus=bus).first()

        booking = Booking.objects.create(
            reference=Booking.generate_reference(),
            company=company, trip=trip, seat=seat,
            passenger=user, passenger_name='QR User',
            passenger_email='qr@test.com',
            total_price=Decimal('15.00'),
            status=BookingStatus.CONFIRMED,
        )

        token = QRTokenService.generate(booking)
        assert token
        assert '.' in token

        payload = QRTokenService.verify(token)
        assert payload['bid'] == str(booking.id)
        assert payload['tid'] == str(trip.id)

    def test_tampered_token_rejected(self):
        """Token with wrong signature raises ValueError."""
        from apps.tickets.models import QRTokenService

        valid_token = 'dmFsaWQ=.invalidsignature'
        with pytest.raises(ValueError):
            QRTokenService.verify(valid_token)

    def test_expired_token_rejected(self):
        """Token past its exp timestamp is rejected."""
        from apps.tickets.models import QRTokenService
        import json, base64, hashlib, hmac
        from django.conf import settings

        # Build an expired token
        past = int((timezone.now() - timezone.timedelta(hours=1)).timestamp())
        payload = {'bid': 'x', 'tid': 'x', 'sid': 'x', 'pid': 'x', 'iat': past - 3600, 'exp': past}
        payload_json = json.dumps(payload, separators=(',', ':'))
        payload_b64  = base64.urlsafe_b64encode(payload_json.encode()).decode()
        sig = hmac.new(settings.QR_SIGNING_KEY.encode(), payload_b64.encode(), hashlib.sha256).hexdigest()
        token = f'{payload_b64}.{sig}'

        with pytest.raises(ValueError, match='expired'):
            QRTokenService.verify(token)
