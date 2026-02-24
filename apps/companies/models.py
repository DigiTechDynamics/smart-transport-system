"""
companies/models.py
=====================
Multi-tenant foundation models.

Company:  The tenant. Each company owns buses, routes, trips.
Bus:      A vehicle owned by a company with a fixed seat layout.
Seat:     Individual seat on a bus (persists across trips).
          Seat *availability* per trip is tracked in bookings.Booking.

Design decisions:
  - company_id is the tenant discriminator on every query
  - Seats are pre-populated when a bus is created (see signals.py)
  - Seat numbering format: {deck}{row}{col} e.g. A1, B12, L1 (lower/upper)
"""

import uuid
from django.db import models
from django.core.validators import MinValueValidator


class Company(models.Model):
    """
    Represents one bus company (tenant).
    All fleet, route, and booking data scoped to company_id.
    """

    id          = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    name        = models.CharField(max_length=200, unique=True)
    slug        = models.SlugField(max_length=200, unique=True, db_index=True)
    email       = models.EmailField()
    phone       = models.CharField(max_length=20)
    address     = models.TextField(blank=True)
    logo        = models.ImageField(upload_to='company_logos/', null=True, blank=True)

    # Paynow / payment gateway credentials (per-tenant)
    payment_integration_id  = models.CharField(max_length=100, blank=True)
    payment_integration_key = models.CharField(max_length=200, blank=True)  # Encrypted in prod

    is_active   = models.BooleanField(default=True)
    created_at  = models.DateTimeField(auto_now_add=True)
    updated_at  = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'companies_company'
        verbose_name_plural = 'Companies'

    def __str__(self):
        return self.name


class Bus(models.Model):
    """
    A vehicle in a company's fleet.
    Seat layout is defined by total_seats; individual Seat rows
    are created via signal after bus is saved.
    """

    class BusType(models.TextChoices):
        STANDARD  = 'STANDARD',  'Standard Coach'
        LUXURY    = 'LUXURY',    'Luxury Coach'
        MINIBUS   = 'MINIBUS',   'Minibus'
        DOUBLE_DECK = 'DOUBLE_DECK', 'Double Decker'

    id           = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    company      = models.ForeignKey(Company, on_delete=models.CASCADE, related_name='buses', db_index=True)
    registration = models.CharField(max_length=20)  # e.g. "ABC 1234 ZW"
    name         = models.CharField(max_length=100)  # e.g. "Volvo Express #3"
    bus_type     = models.CharField(max_length=20, choices=BusType.choices, default=BusType.STANDARD)
    total_seats  = models.PositiveIntegerField(validators=[MinValueValidator(1)])
    has_upper_deck = models.BooleanField(default=False)
    is_active    = models.BooleanField(default=True)

    created_at   = models.DateTimeField(auto_now_add=True)
    updated_at   = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'companies_bus'
        unique_together = [['company', 'registration']]
        indexes = [
            models.Index(fields=['company', 'is_active']),
        ]

    def __str__(self):
        return f'{self.registration} — {self.company.name}'


class Seat(models.Model):
    """
    A physical seat on a specific bus.
    Created once per bus; availability per trip is tracked via Booking.

    seat_number: human-readable label shown to passenger (e.g. "1A", "U12")
    position:    sequential integer for layout rendering (frontend use)

    Multi-tenancy: enforced via bus → company relationship.
    """

    class DeckType(models.TextChoices):
        LOWER = 'L', 'Lower Deck'
        UPPER = 'U', 'Upper Deck'

    id          = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    bus         = models.ForeignKey(Bus, on_delete=models.CASCADE, related_name='seats', db_index=True)
    seat_number = models.CharField(max_length=10)   # Display label: "1A", "U05"
    position    = models.PositiveIntegerField()      # Sequential index for frontend layout
    deck        = models.CharField(max_length=1, choices=DeckType.choices, default=DeckType.LOWER)
    is_window   = models.BooleanField(default=False)
    is_active   = models.BooleanField(default=True)  # Disabled for broken/removed seats

    class Meta:
        db_table = 'companies_seat'
        unique_together = [['bus', 'seat_number']]
        indexes = [
            models.Index(fields=['bus', 'deck', 'is_active']),
        ]
        ordering = ['position']

    def __str__(self):
        return f'Seat {self.seat_number} on {self.bus.registration}'
