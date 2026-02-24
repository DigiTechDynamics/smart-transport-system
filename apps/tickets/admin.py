from django.contrib import admin
from .models import Ticket


@admin.register(Ticket)
class TicketAdmin(admin.ModelAdmin):
    list_display  = ['booking', 'issued_at', 'expires_at', 'is_scanned', 'scanned_at']
    list_filter   = ['is_scanned']
    search_fields = ['booking__reference']
    readonly_fields = ['qr_token', 'issued_at', 'scanned_at']
