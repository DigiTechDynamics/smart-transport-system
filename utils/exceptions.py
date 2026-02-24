"""
utils/exceptions.py
=====================
Standardizes all error responses to:
  { "error": "...", "detail": "...", "code": "..." }

Frontend: check response.error to display user-friendly messages.
"""

import logging
from rest_framework.views import exception_handler
from rest_framework.response import Response
from rest_framework import status

logger = logging.getLogger('apps')


def custom_exception_handler(exc, context):
    response = exception_handler(exc, context)

    if response is not None:
        # Normalize error format
        original_data = response.data
        view = context.get('view', None)
        view_name = view.__class__.__name__ if view else 'unknown'

        logger.warning(
            f'API Error {response.status_code} in {view_name}: {original_data}'
        )

        response.data = {
            'error': True,
            'status_code': response.status_code,
            'detail': _extract_detail(original_data),
        }

    return response


def _extract_detail(data):
    """Flatten nested error messages into readable form."""
    if isinstance(data, dict):
        if 'detail' in data:
            return str(data['detail'])
        # Flatten field errors
        errors = []
        for field, messages in data.items():
            if isinstance(messages, list):
                for msg in messages:
                    errors.append(f'{field}: {msg}')
            else:
                errors.append(f'{field}: {messages}')
        return '; '.join(errors)
    if isinstance(data, list):
        return '; '.join(str(m) for m in data)
    return str(data)
