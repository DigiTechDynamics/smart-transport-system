from django.urls import path
from . import views

urlpatterns = [
    path('scan/',                                  views.ScanQRView.as_view(),          name='boarding-scan'),
    path('trips/<uuid:trip_id>/manifest/',         views.TripManifestView.as_view(),    name='trip-manifest'),
    path('trips/<uuid:trip_id>/logs/',             views.TripBoardingLogsView.as_view(), name='boarding-logs'),
]
