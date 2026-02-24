"""
routes/models.py
=================
Route:  A fixed origin→destination path (reusable template).
Trip:   A scheduled departure of a specific bus on a route.
        Each trip tracks its own seat availability.

Design decisions:
  - Route is a template; pricing and schedule live on Trip.
  - Trip.status drives lifecycle: SCHEDULED → DEPARTED → COMPLETED / CANCELLED.
  - available_seats is a denormalized count updated transactionally on booking.
    This enables fast "are there seats?" checks without counting bookings.
  - Trip has compound index on (company, departure_time, status) for the
    common query: "upcoming trips from Harare to Bulawayo".
"""

import uuid
from django.db import models
from django.utils import timezone
from django.core.validators import MinValueValidator
from decimal import Decimal


class Route(models.Model):
    """
    A named origin→destination pair for a company.
    Multiple trips can run the same route at different times.
    """

    id          = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    company     = models.ForeignKey(
        'companies.Company', on_delete=models.CASCADE,
        related_name='routes', db_index=True
    )
    origin      = models.CharField(max_length=200, db_index=True)
    destination = models.CharField(max_length=200, db_index=True)
    distance_km = models.PositiveIntegerField(null=True, blank=True)
    duration_minutes = models.PositiveIntegerField(null=True, blank=True)
    description = models.TextField(blank=True)
    is_active   = models.BooleanField(default=True)

    created_at  = models.DateTimeField(auto_now_add=True)
    updated_at  = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'routes_route'
        unique_together = [['company', 'origin', 'destination']]
        indexes = [
            models.Index(fields=['company', 'origin', 'destination']),
        ]

    def __str__(self):
        return f'{self.origin} → {self.destination} ({self.company.name})'


class Trip(models.Model):
    """
    A scheduled departure: bus + route + time + price.

    available_seats:  Decremented on booking, incremented on cancellation.
                      Protected by select_for_update() in booking transaction.
    """

    class Status(models.TextChoices):
        SCHEDULED  = 'SCHEDULED',  'Scheduled'
        BOARDING   = 'BOARDING',   'Boarding'
        DEPARTED   = 'DEPARTED',   'Departed'
        COMPLETED  = 'COMPLETED',  'Completed'
        CANCELLED  = 'CANCELLED',  'Cancelled'

    id              = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    company         = models.ForeignKey(
        'companies.Company', on_delete=models.CASCADE,
        related_name='trips', db_index=True
    )
    route           = models.ForeignKey(Route, on_delete=models.PROTECT, related_name='trips')
    bus             = models.ForeignKey('companies.Bus', on_delete=models.PROTECT, related_name='trips')

    departure_time  = models.DateTimeField(db_index=True)
    arrival_time    = models.DateTimeField(null=True, blank=True)
    price           = models.DecimalField(max_digits=10, decimal_places=2, validators=[MinValueValidator(Decimal('0.01'))])
    currency        = models.CharField(max_length=3, default='USD')

    status          = models.CharField(max_length=20, choices=Status.choices, default=Status.SCHEDULED, db_index=True)

    # Denormalized seat count for fast availability queries
    total_seats     = models.PositiveIntegerField()
    available_seats = models.PositiveIntegerField()

    notes           = models.TextField(blank=True)
    created_at      = models.DateTimeField(auto_now_add=True)
    updated_at      = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'routes_trip'
        indexes = [
            models.Index(fields=['company', 'departure_time', 'status']),
            models.Index(fields=['route', 'departure_time']),
            models.Index(fields=['bus', 'departure_time']),
        ]

    def __str__(self):
        return f'{self.route} @ {self.departure_time:%Y-%m-%d %H:%M}'

    def save(self, *args, **kwargs):
        # On creation, sync available_seats from bus capacity
        if not self.pk:
            self.total_seats = self.bus.total_seats
            self.available_seats = self.bus.total_seats
        super().save(*args, **kwargs)

    @property
    def is_bookable(self):
        """Can new bookings be made? Used as guard in booking endpoint."""
        return (
            self.status == self.Status.SCHEDULED
            and self.available_seats > 0
            and self.departure_time > timezone.now()
        )
