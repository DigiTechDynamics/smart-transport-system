"""
Management command: seed_demo_data
====================================
Creates demo data for development and testing.

Usage:
  python manage.py seed_demo_data

Creates:
  - 1 demo company (FastLink Express)
  - 1 SuperAdmin, 1 Admin, 2 Conductors, 5 Passengers
  - 2 buses with auto-generated seats
  - 3 routes (Harare→Bulawayo, Harare→Mutare, Bulawayo→Victoria Falls)
  - 6 trips (2 per route, upcoming)
"""

import random
from decimal import Decimal
from datetime import timedelta
from django.core.management.base import BaseCommand
from django.utils import timezone
from django.utils.text import slugify


class Command(BaseCommand):
    help = 'Seed the database with demo data for development'

    def handle(self, *args, **options):
        self.stdout.write(self.style.MIGRATE_HEADING('🌱 Seeding demo data...'))

        # ---- Company ----
        from apps.companies.models import Company, Bus
        company, _ = Company.objects.get_or_create(
            slug='fastlink-express',
            defaults={
                'name':    'FastLink Express',
                'email':   'info@fastlink.co.zw',
                'phone':   '+263 77 123 4567',
                'address': '45 Nelson Mandela Ave, Harare, Zimbabwe',
            }
        )
        self.stdout.write(f'  ✓ Company: {company.name}')

        # ---- Users ----
        from apps.accounts.models import User, Role

        superadmin, _ = User.objects.get_or_create(
            email='superadmin@smarttransport.co.zw',
            defaults={
                'first_name': 'Super', 'last_name': 'Admin',
                'role': Role.SUPERADMIN, 'is_staff': True, 'is_superuser': True,
                'phone': '+263771000001',
            }
        )
        superadmin.set_password('admin123')
        superadmin.save()

        admin, _ = User.objects.get_or_create(
            email='admin@fastlink.co.zw',
            defaults={
                'first_name': 'Fleet', 'last_name': 'Manager',
                'role': Role.ADMIN, 'company': company,
                'phone': '+263771000002',
            }
        )
        admin.set_password('admin123')
        admin.save()

        for i, (fn, ln) in enumerate([('John', 'Moyo'), ('Grace', 'Chigumba')], 1):
            c, _ = User.objects.get_or_create(
                email=f'conductor{i}@fastlink.co.zw',
                defaults={
                    'first_name': fn, 'last_name': ln,
                    'role': Role.CONDUCTOR, 'company': company,
                    'phone': f'+26377100000{i+2}',
                }
            )
            c.set_password('conductor123')
            c.save()

        for i in range(1, 6):
            p, _ = User.objects.get_or_create(
                email=f'passenger{i}@example.com',
                defaults={
                    'first_name': f'Passenger', 'last_name': f'{i}',
                    'role': Role.PASSENGER,
                    'phone': f'+2637710000{10+i}',
                }
            )
            p.set_password('pass1234')
            p.save()

        self.stdout.write(f'  ✓ Users created (superadmin / admin / 2 conductors / 5 passengers)')

        # ---- Buses ----
        bus1, _ = Bus.objects.get_or_create(
            company=company, registration='AAA 1234 ZW',
            defaults={'name': 'Volvo Stargate #1', 'bus_type': 'LUXURY', 'total_seats': 44}
        )
        bus2, _ = Bus.objects.get_or_create(
            company=company, registration='BBB 5678 ZW',
            defaults={'name': 'Scania Intercape #2', 'bus_type': 'STANDARD', 'total_seats': 50}
        )
        self.stdout.write(f'  ✓ Buses: {bus1.registration}, {bus2.registration}')

        # ---- Routes ----
        from apps.routes.models import Route, Trip
        routes_data = [
            ('Harare', 'Bulawayo',       440, 300, bus1, Decimal('15.00')),
            ('Harare', 'Mutare',         265, 210, bus2, Decimal('10.00')),
            ('Bulawayo', 'Victoria Falls', 440, 360, bus1, Decimal('20.00')),
        ]
        routes = []
        for origin, dest, dist, dur, bus, price in routes_data:
            r, _ = Route.objects.get_or_create(
                company=company, origin=origin, destination=dest,
                defaults={'distance_km': dist, 'duration_minutes': dur}
            )
            routes.append((r, bus, price))

        self.stdout.write(f'  ✓ Routes: {len(routes)} routes')

        # ---- Trips (upcoming) ----
        now = timezone.now()
        trips_created = 0
        for offset_days in [1, 2, 3, 5, 7]:
            for route, bus, price in routes[:2]:  # 2 routes × 5 days = 10 trips
                departure = now.replace(hour=8, minute=0, second=0) + timedelta(days=offset_days)
                trip, created = Trip.objects.get_or_create(
                    company=company,
                    route=route,
                    bus=bus,
                    departure_time=departure,
                    defaults={
                        'price': price,
                        'currency': 'USD',
                        'status': 'SCHEDULED',
                        'total_seats': bus.total_seats,
                        'available_seats': bus.total_seats,
                    }
                )
                if created:
                    trips_created += 1

        self.stdout.write(f'  ✓ Trips: {trips_created} upcoming trips created')

        self.stdout.write(self.style.SUCCESS('\n✅ Demo data seeded successfully!\n'))
        self.stdout.write('  Login credentials:')
        self.stdout.write('    SuperAdmin:  superadmin@smarttransport.co.zw / admin123')
        self.stdout.write('    Admin:       admin@fastlink.co.zw / admin123')
        self.stdout.write('    Conductor 1: conductor1@fastlink.co.zw / conductor123')
        self.stdout.write('    Passenger 1: passenger1@example.com / pass1234')
