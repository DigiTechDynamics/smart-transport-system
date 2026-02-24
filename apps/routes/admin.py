from django.contrib import admin
from .models import Route, Trip


@admin.register(Route)
class RouteAdmin(admin.ModelAdmin):
    list_display = ['origin', 'destination', 'company', 'distance_km', 'is_active']
    list_filter  = ['company', 'is_active']
    search_fields = ['origin', 'destination']


@admin.register(Trip)
class TripAdmin(admin.ModelAdmin):
    list_display = ['route', 'bus', 'departure_time', 'price', 'status', 'available_seats']
    list_filter  = ['status', 'company']
    search_fields = ['route__origin', 'route__destination']
    readonly_fields = ['available_seats', 'total_seats']
