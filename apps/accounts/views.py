"""
accounts/views.py
==================
Authentication endpoints.

Frontend integration notes:
  POST /api/v1/auth/register/  → self-registration (passenger)
  POST /api/v1/auth/login/     → returns {access, refresh, user}
  POST /api/v1/auth/logout/    → blacklists refresh token
  POST /api/v1/auth/token/refresh/ → exchange refresh for new access
  GET  /api/v1/auth/me/        → current user profile
  PUT  /api/v1/auth/me/        → update profile
  POST /api/v1/auth/change-password/
  GET/POST/PUT/DELETE /api/v1/auth/users/ → SuperAdmin/Admin user management
"""

import logging
from django.contrib.auth import update_session_auth_hash
from rest_framework import generics, status, views
from rest_framework.permissions import IsAuthenticated, AllowAny
from rest_framework.response import Response
from rest_framework_simplejwt.tokens import RefreshToken
from rest_framework_simplejwt.views import TokenRefreshView

from .models import User, Role
from .serializers import (
    RegisterSerializer, LoginSerializer, UserProfileSerializer,
    UserManagementSerializer, ChangePasswordSerializer,
)
from .permissions import IsSuperAdmin, IsCompanyAdmin, IsSameCompany

logger = logging.getLogger('apps.accounts')
audit_logger = logging.getLogger('audit')


class RegisterView(generics.CreateAPIView):
    """
    Passenger self-registration.
    Returns JWT tokens immediately upon successful registration.
    """
    permission_classes = [AllowAny]
    serializer_class = RegisterSerializer

    def create(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user = serializer.save()
        audit_logger.info(f'USER_REGISTERED email={user.email} ip={self._get_ip(request)}')
        return Response(serializer.data, status=status.HTTP_201_CREATED)

    def _get_ip(self, request):
        return request.META.get('HTTP_X_FORWARDED_FOR', request.META.get('REMOTE_ADDR'))


class LoginView(views.APIView):
    """
    Email/password login.
    Returns: {access, refresh, user: {id, email, role, company_id, ...}}
    Frontend: Store access token in memory, refresh token in httpOnly cookie.
    """
    permission_classes = [AllowAny]

    def post(self, request):
        serializer = LoginSerializer(data=request.data, context={'request': request})
        serializer.is_valid(raise_exception=True)

        user = serializer.validated_data['user']
        refresh = RefreshToken.for_user(user)

        # Add custom claims to JWT payload
        refresh['role'] = user.role
        refresh['company_id'] = str(user.company_id) if user.company_id else None

        audit_logger.info(f'USER_LOGIN email={user.email} role={user.role}')

        return Response({
            'access':  str(refresh.access_token),
            'refresh': str(refresh),
            'user':    UserProfileSerializer(user).data,
        })


class LogoutView(views.APIView):
    """
    Blacklists the refresh token.
    Frontend: DELETE stored tokens after calling this endpoint.
    """
    permission_classes = [IsAuthenticated]

    def post(self, request):
        try:
            token = RefreshToken(request.data.get('refresh'))
            token.blacklist()
            audit_logger.info(f'USER_LOGOUT user_id={request.user.id}')
            return Response({'detail': 'Successfully logged out.'})
        except Exception:
            return Response({'detail': 'Invalid or expired token.'}, status=status.HTTP_400_BAD_REQUEST)


class MeView(generics.RetrieveUpdateAPIView):
    """
    GET  → current user profile
    PUT/PATCH → update own profile (name, phone only)
    """
    permission_classes = [IsAuthenticated]
    serializer_class = UserProfileSerializer

    def get_object(self):
        return self.request.user


class ChangePasswordView(views.APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        serializer = ChangePasswordSerializer(data=request.data, context={'request': request})
        serializer.is_valid(raise_exception=True)
        request.user.set_password(serializer.validated_data['new_password'])
        request.user.save()
        audit_logger.info(f'PASSWORD_CHANGED user_id={request.user.id}')
        return Response({'detail': 'Password updated successfully.'})


class UserListCreateView(generics.ListCreateAPIView):
    """
    SuperAdmin: list/create all users.
    Admin: list/create only their company's staff (CONDUCTOR only).

    Frontend: Admin panel user management table.
    """
    permission_classes = [IsAuthenticated, IsCompanyAdmin]
    serializer_class = UserManagementSerializer

    def get_queryset(self):
        user = self.request.user
        qs = User.objects.filter(is_deleted=False).select_related('company')

        if user.is_superadmin:
            # SuperAdmin sees everything; allow filtering by company
            company_id = self.request.query_params.get('company_id')
            if company_id:
                qs = qs.filter(company_id=company_id)
        else:
            # Admin sees only their company's staff
            qs = qs.filter(company=user.company).exclude(role=Role.SUPERADMIN)

        role = self.request.query_params.get('role')
        if role:
            qs = qs.filter(role=role)

        return qs.order_by('first_name')

    def perform_create(self, serializer):
        user = self.request.user
        # Admin can only create users for their own company
        if user.is_company_admin and not user.is_superadmin:
            serializer.save(company=user.company)
        else:
            serializer.save()
        audit_logger.info(f'USER_CREATED by={user.id} new_user={serializer.instance.id}')


class UserDetailView(generics.RetrieveUpdateDestroyAPIView):
    """
    GET/PUT/PATCH → view/update user
    DELETE → soft delete
    """
    permission_classes = [IsAuthenticated, IsCompanyAdmin, IsSameCompany]
    serializer_class = UserManagementSerializer

    def get_queryset(self):
        user = self.request.user
        qs = User.objects.filter(is_deleted=False).select_related('company')
        if not user.is_superadmin:
            qs = qs.filter(company=user.company)
        return qs

    def perform_destroy(self, instance):
        # Soft delete — preserve audit trail
        instance.is_deleted = True
        instance.is_active = False
        instance.save()
        audit_logger.info(f'USER_DELETED by={self.request.user.id} target={instance.id}')
