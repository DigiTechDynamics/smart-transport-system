"""
SmartTransport URL Configuration
==================================
All API endpoints are versioned under /api/v1/.
Frontend integration note: Prefix all API calls with /api/v1/
"""

from django.contrib import admin
from django.urls import path, include
from django.conf import settings
from django.conf.urls.static import static

urlpatterns = [
    path('admin/', admin.site.urls),

    # API v1 — all application routes
    path('api/v1/', include([
        # Authentication (register, login, refresh, logout)
        path('auth/', include('apps.accounts.urls')),

        # Company & fleet management (SuperAdmin + Admin)
        path('companies/', include('apps.companies.urls')),

        # Routes & Trips
        path('routes/', include('apps.routes.urls')),

        # Booking engine (seat lock, booking creation)
        path('bookings/', include('apps.bookings.urls')),

        # Payment webhook + status
        path('payments/', include('apps.payments.urls')),

        # Ticket retrieval + QR
        path('tickets/', include('apps.tickets.urls')),

        # Conductor boarding + scan
        path('boarding/', include('apps.boarding.urls')),

        # Admin reporting
        path('reports/', include('apps.reporting.urls')),
    ])),
]

# Serve media files in development only
if settings.DEBUG:
    urlpatterns += static(settings.MEDIA_URL, document_root=settings.MEDIA_ROOT)
