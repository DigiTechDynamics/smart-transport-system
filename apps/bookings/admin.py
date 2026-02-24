from django.contrib import admin
from .models import Booking, SeatLock


@admin.register(Booking)
class BookingAdmin(admin.ModelAdmin):
    list_display  = ['reference', 'passenger_name', 'trip', 'seat', 'status', 'total_price', 'created_at']
    list_filter   = ['status', 'company', 'created_at']
    search_fields = ['reference', 'passenger_name', 'passenger_email']
    readonly_fields = ['reference', 'confirmed_at', 'cancelled_at', 'created_at', 'updated_at']
    ordering = ['-created_at']


@admin.register(SeatLock)
class SeatLockAdmin(admin.ModelAdmin):
    list_display = ['trip', 'seat', 'user', 'locked_at', 'expires_at', 'is_expired']
    list_filter  = ['trip__company']
    readonly_fields = ['locked_at']

    def is_expired(self, obj):
        return obj.is_expired
    is_expired.boolean = True
