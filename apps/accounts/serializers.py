"""
accounts/serializers.py
========================
Serializers for authentication and user management.
JWT tokens are returned on successful login/register.
"""

from django.contrib.auth import authenticate
from django.contrib.auth.password_validation import validate_password
from rest_framework import serializers
from rest_framework_simplejwt.tokens import RefreshToken

from .models import User, Role


class RegisterSerializer(serializers.ModelSerializer):
    """
    Passenger self-registration.
    Staff (admin/conductor) are created by SuperAdmin via UserManagementSerializer.
    """

    password         = serializers.CharField(write_only=True, validators=[validate_password])
    password_confirm = serializers.CharField(write_only=True)
    tokens           = serializers.SerializerMethodField(read_only=True)

    class Meta:
        model  = User
        fields = ['id', 'email', 'first_name', 'last_name', 'phone',
                  'password', 'password_confirm', 'tokens']

    def validate(self, attrs):
        if attrs['password'] != attrs.pop('password_confirm'):
            raise serializers.ValidationError({'password_confirm': 'Passwords do not match.'})
        return attrs

    def create(self, validated_data):
        user = User.objects.create_user(
            email      = validated_data['email'],
            password   = validated_data['password'],
            first_name = validated_data['first_name'],
            last_name  = validated_data['last_name'],
            phone      = validated_data.get('phone', ''),
            role       = Role.PASSENGER,  # Self-registration is always passenger
        )
        return user

    def get_tokens(self, obj):
        """Return JWT token pair so client can start session immediately."""
        refresh = RefreshToken.for_user(obj)
        return {
            'refresh': str(refresh),
            'access':  str(refresh.access_token),
        }


class LoginSerializer(serializers.Serializer):
    """Email + password login — returns JWT pair plus user context."""

    email    = serializers.EmailField()
    password = serializers.CharField(write_only=True)

    def validate(self, attrs):
        user = authenticate(
            request  = self.context.get('request'),
            username = attrs['email'],
            password = attrs['password'],
        )
        if not user:
            raise serializers.ValidationError('Invalid email or password.')
        if not user.is_active:
            raise serializers.ValidationError('Account is disabled. Contact support.')

        attrs['user'] = user
        return attrs


class UserProfileSerializer(serializers.ModelSerializer):
    """
    Read/update own profile.
    Frontend: use GET /auth/me/ to hydrate user context after login.
    """

    company_name = serializers.CharField(source='company.name', read_only=True)
    company_id   = serializers.UUIDField(source='company.id', read_only=True)

    class Meta:
        model  = User
        fields = ['id', 'email', 'first_name', 'last_name', 'phone',
                  'role', 'company_id', 'company_name', 'date_joined']
        read_only_fields = ['id', 'email', 'role', 'company_id', 'company_name', 'date_joined']


class UserManagementSerializer(serializers.ModelSerializer):
    """
    SuperAdmin / Admin creating staff users.
    Admins can only assign CONDUCTOR role; SuperAdmin can assign any role.
    """

    password = serializers.CharField(write_only=True, validators=[validate_password])

    class Meta:
        model  = User
        fields = ['id', 'email', 'first_name', 'last_name', 'phone',
                  'role', 'company', 'password', 'is_active']

    def validate_role(self, value):
        request_user = self.context['request'].user
        if request_user.is_company_admin and value not in [Role.CONDUCTOR, Role.PASSENGER]:
            raise serializers.ValidationError(
                'Company admins can only create CONDUCTOR or PASSENGER accounts.'
            )
        return value

    def create(self, validated_data):
        password = validated_data.pop('password')
        user = User(**validated_data)
        user.set_password(password)
        user.save()
        return user


class ChangePasswordSerializer(serializers.Serializer):
    old_password = serializers.CharField(write_only=True)
    new_password = serializers.CharField(write_only=True, validators=[validate_password])

    def validate_old_password(self, value):
        user = self.context['request'].user
        if not user.check_password(value):
            raise serializers.ValidationError('Current password is incorrect.')
        return value
