"""
Celery Application Configuration
==================================
Handles async tasks:
- Ticket PDF generation
- Seat lock expiry cleanup
- Payment timeout handling
- Notification dispatch
"""

import os
from celery import Celery
from django.conf import settings

os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'config.settings')

app = Celery('smarttransport')
app.config_from_object('django.conf:settings', namespace='CELERY')

# Auto-discover tasks in all LOCAL_APPS
app.autodiscover_tasks(lambda: settings.LOCAL_APPS)


@app.task(bind=True)
def debug_task(self):
    print(f'Request: {self.request!r}')
