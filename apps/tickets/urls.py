from django.urls import path
from .views import TicketDetailView, TicketDownloadView

urlpatterns = [
    path('<str:booking_ref>/',          TicketDetailView.as_view(),   name='ticket-detail'),
    path('<str:booking_ref>/download/', TicketDownloadView.as_view(), name='ticket-download'),
]
