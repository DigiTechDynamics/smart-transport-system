"""
reporting/views.py
===================
Admin dashboard reporting endpoints.

All queries are scoped to company (multi-tenant enforcement).
SuperAdmin can query across all companies or specify company_id.

Endpoints:
  GET /api/v1/reports/revenue/       → revenue summary (daily/weekly/monthly)
  GET /api/v1/reports/occupancy/     → seat occupancy rate per trip
  GET /api/v1/reports/bookings/      → booking stats by status
  GET /api/v1/reports/trips/         → trip performance summary

Frontend: Feed data to chart.js / recharts dashboard.
All money values returned as Decimal strings.
"""

import logging
from decimal import Decimal
from django.db.models import Sum, Count, Avg, Q, F
from django.db.models.functions import TruncDay, TruncWeek, TruncMonth
from django.utils import timezone
from django.utils.dateparse import parse_date
from rest_framework import views
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from apps.accounts.permissions import IsCompanyAdmin
from apps.bookings.models import Booking, BookingStatus
from apps.payments.models import Payment, PaymentStatus
from apps.routes.models import Trip

logger = logging.getLogger('apps.reporting')


def get_company_filter(request):
    """Return Q filter scoped to the requesting user's company."""
    user = request.user
    if user.is_superadmin:
        company_id = request.query_params.get('company_id')
        if company_id:
            return Q(company_id=company_id)
        return Q()  # All companies
    return Q(company=user.company)


def parse_date_range(request):
    """Parse date_from / date_to query params. Default: last 30 days."""
    date_to = timezone.now().date()
    date_from = date_to - timezone.timedelta(days=30)

    if request.query_params.get('date_from'):
        parsed = parse_date(request.query_params['date_from'])
        if parsed:
            date_from = parsed
    if request.query_params.get('date_to'):
        parsed = parse_date(request.query_params['date_to'])
        if parsed:
            date_to = parsed

    return date_from, date_to


class RevenueReportView(views.APIView):
    """
    GET /api/v1/reports/revenue/?period=daily&date_from=2024-01-01&date_to=2024-01-31

    Returns revenue aggregated by period (daily/weekly/monthly).
    Frontend: Line/bar chart of revenue over time.
    """
    permission_classes = [IsAuthenticated, IsCompanyAdmin]

    def get(self, request):
        company_filter = get_company_filter(request)
        date_from, date_to = parse_date_range(request)
        period = request.query_params.get('period', 'daily')

        # Map period to Django aggregation function
        trunc_map = {
            'daily':   TruncDay,
            'weekly':  TruncWeek,
            'monthly': TruncMonth,
        }
        TruncFn = trunc_map.get(period, TruncDay)

        # Revenue from confirmed payments
        revenue_qs = (
            Payment.objects
            .filter(
                company_filter,
                status=PaymentStatus.SUCCESS,
                created_at__date__gte=date_from,
                created_at__date__lte=date_to,
            )
            .annotate(period=TruncFn('created_at'))
            .values('period')
            .annotate(
                total_revenue=Sum('amount'),
                transaction_count=Count('id'),
            )
            .order_by('period')
        )

        # Summary totals
        totals = Payment.objects.filter(
            company_filter,
            status=PaymentStatus.SUCCESS,
            created_at__date__gte=date_from,
            created_at__date__lte=date_to,
        ).aggregate(
            total_revenue=Sum('amount'),
            total_transactions=Count('id'),
        )

        return Response({
            'period':       period,
            'date_from':    date_from,
            'date_to':      date_to,
            'totals': {
                'revenue':      str(totals['total_revenue'] or Decimal('0')),
                'transactions': totals['total_transactions'] or 0,
            },
            'series': [
                {
                    'date':         item['period'].date().isoformat() if item['period'] else None,
                    'revenue':      str(item['total_revenue'] or 0),
                    'transactions': item['transaction_count'],
                }
                for item in revenue_qs
            ]
        })


class OccupancyReportView(views.APIView):
    """
    GET /api/v1/reports/occupancy/?date_from=...&date_to=...

    Returns occupancy rate per trip.
    occupancy_rate = confirmed_bookings / total_seats * 100
    Frontend: Table or heatmap showing which routes are most popular.
    """
    permission_classes = [IsAuthenticated, IsCompanyAdmin]

    def get(self, request):
        company_filter = get_company_filter(request)
        date_from, date_to = parse_date_range(request)

        trips = (
            Trip.objects
            .filter(
                company_filter,
                departure_time__date__gte=date_from,
                departure_time__date__lte=date_to,
            )
            .select_related('route')
            .annotate(
                confirmed_bookings=Count(
                    'bookings',
                    filter=Q(bookings__status__in=[
                        BookingStatus.CONFIRMED,
                        BookingStatus.BOARDED,
                        BookingStatus.COMPLETED,
                    ])
                ),
                boarded_count=Count(
                    'bookings',
                    filter=Q(bookings__status=BookingStatus.BOARDED)
                ),
                cancelled_count=Count(
                    'bookings',
                    filter=Q(bookings__status=BookingStatus.CANCELLED)
                ),
            )
            .order_by('-departure_time')[:100]
        )

        data = []
        for trip in trips:
            rate = (
                trip.confirmed_bookings / trip.total_seats * 100
                if trip.total_seats > 0 else 0
            )
            data.append({
                'trip_id':            str(trip.id),
                'route':              f'{trip.route.origin} → {trip.route.destination}',
                'departure':          trip.departure_time.isoformat(),
                'status':             trip.status,
                'total_seats':        trip.total_seats,
                'confirmed_bookings': trip.confirmed_bookings,
                'boarded':            trip.boarded_count,
                'cancelled':          trip.cancelled_count,
                'occupancy_rate':     round(rate, 1),
                'revenue':            str(trip.price * trip.confirmed_bookings),
            })

        avg_occupancy = sum(d['occupancy_rate'] for d in data) / len(data) if data else 0

        return Response({
            'date_from':        date_from,
            'date_to':          date_to,
            'total_trips':      len(data),
            'avg_occupancy':    round(avg_occupancy, 1),
            'trips':            data,
        })


class BookingStatsView(views.APIView):
    """
    GET /api/v1/reports/bookings/
    Booking breakdown by status.
    Frontend: Donut/pie chart on admin dashboard.
    """
    permission_classes = [IsAuthenticated, IsCompanyAdmin]

    def get(self, request):
        company_filter = get_company_filter(request)
        date_from, date_to = parse_date_range(request)

        stats = (
            Booking.objects
            .filter(
                company_filter,
                created_at__date__gte=date_from,
                created_at__date__lte=date_to,
            )
            .values('status')
            .annotate(count=Count('id'), revenue=Sum('total_price'))
            .order_by('status')
        )

        total = Booking.objects.filter(
            company_filter,
            created_at__date__gte=date_from,
            created_at__date__lte=date_to,
        ).count()

        return Response({
            'date_from': date_from,
            'date_to':   date_to,
            'total':     total,
            'by_status': [
                {
                    'status':  s['status'],
                    'count':   s['count'],
                    'revenue': str(s['revenue'] or 0),
                    'pct':     round(s['count'] / total * 100, 1) if total > 0 else 0,
                }
                for s in stats
            ]
        })


class TopRoutesView(views.APIView):
    """
    GET /api/v1/reports/routes/top/?limit=10
    Most popular routes by booking count and revenue.
    """
    permission_classes = [IsAuthenticated, IsCompanyAdmin]

    def get(self, request):
        company_filter = get_company_filter(request)
        date_from, date_to = parse_date_range(request)
        limit = min(int(request.query_params.get('limit', 10)), 50)

        routes = (
            Booking.objects
            .filter(
                company_filter,
                status__in=[
                    BookingStatus.CONFIRMED,
                    BookingStatus.BOARDED,
                    BookingStatus.COMPLETED,
                ],
                created_at__date__gte=date_from,
                created_at__date__lte=date_to,
            )
            .values('trip__route__origin', 'trip__route__destination')
            .annotate(
                bookings=Count('id'),
                revenue=Sum('total_price'),
            )
            .order_by('-bookings')[:limit]
        )

        return Response({
            'routes': [
                {
                    'origin':      r['trip__route__origin'],
                    'destination': r['trip__route__destination'],
                    'bookings':    r['bookings'],
                    'revenue':     str(r['revenue'] or 0),
                }
                for r in routes
            ]
        })
