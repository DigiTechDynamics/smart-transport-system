"""
accounts/models.py
===================
Custom User model with:
  - Role-based access: SUPERADMIN, ADMIN, CONDUCTOR, PASSENGER
  - Multi-tenant binding: admin/conductor linked to a company
  - Soft deletion for audit trail

Multi-tenancy rule:
  SUPERADMIN: cross-company access
  ADMIN:      company-scoped (manages own company)
  CONDUCTOR:  company-scoped (scans tickets on assigned trips)
  PASSENGER:  no company (books tickets)
"""

import uuid
from django.contrib.auth.models import AbstractBaseUser, PermissionsMixin, BaseUserManager
from django.db import models
from django.utils import timezone


class Role(models.TextChoices):
    SUPERADMIN = 'SUPERADMIN', 'Super Admin'
    ADMIN      = 'ADMIN',      'Company Admin'
    CONDUCTOR  = 'CONDUCTOR',  'Conductor'
    PASSENGER  = 'PASSENGER',  'Passenger'


class UserManager(BaseUserManager):
    """Custom manager — email is the login credential, not username."""

    def _create_user(self, email, password, **extra_fields):
        if not email:
            raise ValueError('Email address is required')
        email = self.normalize_email(email)
        user = self.model(email=email, **extra_fields)
        user.set_password(password)
        user.save(using=self._db)
        return user

    def create_user(self, email, password=None, **extra_fields):
        extra_fields.setdefault('role', Role.PASSENGER)
        extra_fields.setdefault('is_staff', False)
        extra_fields.setdefault('is_superuser', False)
        return self._create_user(email, password, **extra_fields)

    def create_superuser(self, email, password=None, **extra_fields):
        extra_fields.setdefault('role', Role.SUPERADMIN)
        extra_fields.setdefault('is_staff', True)
        extra_fields.setdefault('is_superuser', True)
        return self._create_user(email, password, **extra_fields)


class User(AbstractBaseUser, PermissionsMixin):
    """
    Central user model for all roles.

    Frontend integration note:
      JWT payload includes: user_id, email, role, company_id
      Use role to conditionally render admin/conductor UI.
    """

    id         = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    email      = models.EmailField(unique=True, db_index=True)
    first_name = models.CharField(max_length=100)
    last_name  = models.CharField(max_length=100)
    phone      = models.CharField(max_length=20, blank=True)
    role       = models.CharField(max_length=20, choices=Role.choices, default=Role.PASSENGER, db_index=True)

    # Multi-tenant: ADMIN and CONDUCTOR must belong to a company
    # NULL for SUPERADMIN and PASSENGER
    company = models.ForeignKey(
        'companies.Company',
        on_delete=models.PROTECT,
        null=True,
        blank=True,
        related_name='staff',
        db_index=True,
    )

    is_active  = models.BooleanField(default=True)
    is_staff   = models.BooleanField(default=False)  # Django admin access
    is_deleted = models.BooleanField(default=False)  # Soft delete

    date_joined = models.DateTimeField(default=timezone.now)
    last_login  = models.DateTimeField(null=True, blank=True)

    objects = UserManager()

    USERNAME_FIELD  = 'email'
    REQUIRED_FIELDS = ['first_name', 'last_name']

    class Meta:
        db_table = 'accounts_user'
        verbose_name = 'User'
        verbose_name_plural = 'Users'
        indexes = [
            models.Index(fields=['email', 'role']),
            models.Index(fields=['company', 'role']),
        ]

    def __str__(self):
        return f'{self.get_full_name()} ({self.role})'

    def get_full_name(self):
        return f'{self.first_name} {self.last_name}'.strip()

    # --- Role helpers (use in permission classes) ---

    @property
    def is_superadmin(self):
        return self.role == Role.SUPERADMIN

    @property
    def is_company_admin(self):
        return self.role == Role.ADMIN

    @property
    def is_conductor(self):
        return self.role == Role.CONDUCTOR

    @property
    def is_passenger(self):
        return self.role == Role.PASSENGER

    def belongs_to_company(self, company_id):
        """Check if user is bound to a specific company (tenant guard)."""
        return self.is_superadmin or str(self.company_id) == str(company_id)
