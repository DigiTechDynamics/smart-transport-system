"""
accounts/permissions.py
========================
Role-based permission classes.
Import these in any view to enforce access control.

Usage:
    class MyView(APIView):
        permission_classes = [IsAuthenticated, IsCompanyAdmin]
"""

from rest_framework.permissions import BasePermission
from .models import Role


class IsSuperAdmin(BasePermission):
    """Only platform-level super admins."""
    def has_permission(self, request, view):
        return request.user.is_authenticated and request.user.is_superadmin


class IsCompanyAdmin(BasePermission):
    """Company admins and super admins."""
    def has_permission(self, request, view):
        return request.user.is_authenticated and request.user.role in [
            Role.SUPERADMIN, Role.ADMIN
        ]


class IsConductor(BasePermission):
    """Conductors (and above) — used for boarding/scanning endpoints."""
    def has_permission(self, request, view):
        return request.user.is_authenticated and request.user.role in [
            Role.SUPERADMIN, Role.ADMIN, Role.CONDUCTOR
        ]


class IsPassengerOrAbove(BasePermission):
    """Any authenticated user."""
    def has_permission(self, request, view):
        return request.user.is_authenticated


class IsSameCompany(BasePermission):
    """
    Object-level permission: user can only access objects belonging to their company.
    SUPERADMIN bypasses this check.

    Use with get_object() for detail endpoints.
    """

    def has_object_permission(self, request, view, obj):
        if request.user.is_superadmin:
            return True
        # obj must have a .company_id attribute
        company_id = getattr(obj, 'company_id', None)
        if company_id is None:
            return True
        return str(request.user.company_id) == str(company_id)


class IsCompanyAdminForObject(BasePermission):
    """Company admin access + same-company check."""

    def has_permission(self, request, view):
        return request.user.is_authenticated and request.user.role in [
            Role.SUPERADMIN, Role.ADMIN
        ]

    def has_object_permission(self, request, view, obj):
        if request.user.is_superadmin:
            return True
        company_id = getattr(obj, 'company_id', None)
        return company_id is None or str(request.user.company_id) == str(company_id)
