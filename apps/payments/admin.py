from django.contrib import admin
from .models import Payment


@admin.register(Payment)
class PaymentAdmin(admin.ModelAdmin):
    list_display  = ['reference', 'booking', 'amount', 'currency', 'status', 'payment_method', 'created_at']
    list_filter   = ['status', 'company', 'payment_method']
    search_fields = ['reference', 'gateway_reference', 'booking__reference']
    readonly_fields = ['reference', 'webhook_payload', 'webhook_received_at', 'created_at']
