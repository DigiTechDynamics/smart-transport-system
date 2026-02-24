"""
companies/views.py
===================
Endpoints for company, fleet, and seat management.

Access control:
  SuperAdmin: full CRUD on all companies/buses
  Admin:      manage their own company's fleet only
  All:        read company public info

Frontend integration notes:
  GET /api/v1/companies/                       → company list (public)
  GET /api/v1/companies/{id}/buses/            → bus list (admin)
  GET /api/v1/companies/buses/{id}/seats/      → seat map (used in booking UI)
"""

from rest_framework import generics, status
from rest_framework.permissions import IsAuthenticated, AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounts.permissions import IsSuperAdmin, IsCompanyAdmin, IsSameCompany
from .models import Company, Bus, Seat
from .serializers import (
    CompanySerializer, CompanyPublicSerializer, BusSerializer, SeatSerializer
)


# ---------- Company ----------

class CompanyListView(generics.ListAPIView):
    """
    Public: list all active companies.
    Used by booking search UI to let passengers select a company.
    """
    permission_classes = [AllowAny]
    serializer_class   = CompanyPublicSerializer
    queryset = Company.objects.filter(is_active=True).order_by('name')


class CompanyAdminListCreateView(generics.ListCreateAPIView):
    """SuperAdmin only: list and create companies."""
    permission_classes = [IsAuthenticated, IsSuperAdmin]
    serializer_class = CompanySerializer
    queryset = Company.objects.all().order_by('name')


class CompanyDetailView(generics.RetrieveUpdateDestroyAPIView):
    """
    SuperAdmin: full CRUD.
    Admin: read/update own company.
    """
    serializer_class = CompanySerializer

    def get_permissions(self):
        if self.request.method in ['PUT', 'PATCH', 'DELETE']:
            return [IsAuthenticated(), IsCompanyAdmin(), IsSameCompany()]
        return [IsAuthenticated(), IsCompanyAdmin()]

    def get_queryset(self):
        user = self.request.user
        if user.is_superadmin:
            return Company.objects.all()
        return Company.objects.filter(id=user.company_id)


# ---------- Bus ----------

class BusListCreateView(generics.ListCreateAPIView):
    """
    List/create buses for a company.
    Admin can only manage their own company's buses.
    """
    permission_classes = [IsAuthenticated, IsCompanyAdmin]
    serializer_class = BusSerializer

    def get_queryset(self):
        user = self.request.user
        company_id = self.kwargs.get('company_id')

        qs = Bus.objects.select_related('company')
        if user.is_superadmin:
            if company_id:
                return qs.filter(company_id=company_id)
            return qs.all()
        # Admin: own company only
        return qs.filter(company=user.company)

    def perform_create(self, serializer):
        user = self.request.user
        if user.is_superadmin:
            company_id = self.kwargs.get('company_id') or self.request.data.get('company')
            serializer.save(company_id=company_id)
        else:
            serializer.save(company=user.company)


class BusDetailView(generics.RetrieveUpdateDestroyAPIView):
    """Bus CRUD detail."""
    permission_classes = [IsAuthenticated, IsCompanyAdmin, IsSameCompany]
    serializer_class = BusSerializer

    def get_queryset(self):
        user = self.request.user
        if user.is_superadmin:
            return Bus.objects.select_related('company').all()
        return Bus.objects.filter(company=user.company)

    def perform_destroy(self, instance):
        # Soft-disable rather than hard delete (trips may reference bus)
        instance.is_active = False
        instance.save()


# ---------- Seats ----------

class SeatListView(generics.ListAPIView):
    """
    List all seats for a bus.
    Frontend: use this to render the seat picker grid on the booking page.
    Trip-specific availability is obtained via GET /api/v1/routes/trips/{id}/seats/
    """
    permission_classes = [IsAuthenticated]
    serializer_class = SeatSerializer

    def get_queryset(self):
        bus_id = self.kwargs['bus_id']
        user = self.request.user

        # Verify bus belongs to user's company (tenancy check)
        if not user.is_superadmin:
            return Seat.objects.filter(
                bus_id=bus_id,
                bus__company=user.company,
                is_active=True,
            )
        return Seat.objects.filter(bus_id=bus_id, is_active=True)
