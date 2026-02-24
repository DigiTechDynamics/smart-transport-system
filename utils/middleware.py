"""
utils/middleware.py
====================
AuditLogMiddleware:   Logs every mutating request (POST/PUT/PATCH/DELETE).
TenantContextMiddleware: Stores current user's company_id in thread-local
                          for use in model save hooks if needed.
"""

import threading
import logging
import time

audit_logger = logging.getLogger('audit')
_thread_locals = threading.local()


def get_current_company_id():
    """Access current tenant from anywhere in request cycle."""
    return getattr(_thread_locals, 'company_id', None)


class TenantContextMiddleware:
    """
    Stores company_id from authenticated user in thread-local storage.
    Useful for model-level multi-tenant enforcement without passing request everywhere.
    """

    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        # Clear previous tenant context
        _thread_locals.company_id = None

        if hasattr(request, 'user') and request.user.is_authenticated:
            _thread_locals.company_id = getattr(request.user, 'company_id', None)

        response = self.get_response(request)

        # Clean up
        _thread_locals.company_id = None
        return response


class AuditLogMiddleware:
    """
    Logs all mutating API requests with user, method, path, and response code.
    Helps with security auditing and debugging.
    """
    MUTATING_METHODS = {'POST', 'PUT', 'PATCH', 'DELETE'}

    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        start = time.monotonic()
        response = self.get_response(request)
        duration = (time.monotonic() - start) * 1000

        if request.method in self.MUTATING_METHODS and request.path.startswith('/api/'):
            user_id = (
                request.user.id if hasattr(request, 'user') and request.user.is_authenticated
                else 'anonymous'
            )
            ip = request.META.get('HTTP_X_FORWARDED_FOR', request.META.get('REMOTE_ADDR'))
            audit_logger.info(
                f'API {request.method} {request.path} '
                f'user={user_id} status={response.status_code} '
                f'duration={duration:.1f}ms ip={ip}'
            )

        return response
