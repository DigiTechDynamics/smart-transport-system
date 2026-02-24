from django.contrib import admin
from .models import BoardingLog


@admin.register(BoardingLog)
class BoardingLogAdmin(admin.ModelAdmin):
    list_display  = ['trip', 'booking', 'conductor', 'result', 'scanned_at']
    list_filter   = ['result', 'trip__company']
    readonly_fields = ['scanned_at', 'token_preview']
    ordering = ['-scanned_at']
