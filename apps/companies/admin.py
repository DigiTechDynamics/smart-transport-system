from django.contrib import admin
from .models import Company, Bus, Seat


@admin.register(Company)
class CompanyAdmin(admin.ModelAdmin):
    list_display  = ['name', 'email', 'phone', 'is_active', 'created_at']
    list_filter   = ['is_active']
    search_fields = ['name', 'email']
    prepopulated_fields = {'slug': ('name',)}


@admin.register(Bus)
class BusAdmin(admin.ModelAdmin):
    list_display = ['registration', 'name', 'company', 'bus_type', 'total_seats', 'is_active']
    list_filter  = ['company', 'bus_type', 'is_active']


@admin.register(Seat)
class SeatAdmin(admin.ModelAdmin):
    list_display = ['seat_number', 'bus', 'deck', 'position', 'is_window', 'is_active']
    list_filter  = ['bus__company', 'deck', 'is_active']
