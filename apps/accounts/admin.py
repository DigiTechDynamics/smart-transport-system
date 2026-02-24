from django.contrib import admin
from django.contrib.auth.admin import UserAdmin as BaseUserAdmin
from .models import User


@admin.register(User)
class UserAdmin(BaseUserAdmin):
    list_display  = ['email', 'first_name', 'last_name', 'role', 'company', 'is_active']
    list_filter   = ['role', 'is_active', 'company']
    search_fields = ['email', 'first_name', 'last_name']
    ordering      = ['email']
    fieldsets = (
        (None,            {'fields': ('email', 'password')}),
        ('Personal',      {'fields': ('first_name', 'last_name', 'phone')}),
        ('Role & Tenant', {'fields': ('role', 'company')}),
        ('Permissions',   {'fields': ('is_active', 'is_staff', 'is_superuser', 'is_deleted')}),
    )
    add_fieldsets = (
        (None, {
            'classes': ('wide',),
            'fields':  ('email', 'password1', 'password2', 'first_name', 'last_name', 'role'),
        }),
    )
