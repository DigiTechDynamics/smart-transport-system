"""
tickets/views.py
=================
Frontend integration notes:
  GET /api/v1/tickets/{booking_ref}/         → ticket detail + PDF URL + QR
  GET /api/v1/tickets/{booking_ref}/download/ → redirect to PDF download
"""

from django.http import HttpResponseRedirect
from rest_framework import status, views
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from apps.accounts.permissions import IsConductor
from .models import Ticket, QRTokenService
from apps.bookings.models import Booking


class TicketDetailView(views.APIView):
    """
    GET /api/v1/tickets/{booking_ref}/
    Returns ticket metadata and download URL.
    """
    permission_classes = [IsAuthenticated]

    def get(self, request, booking_ref):
        try:
            booking = Booking.objects.select_related(
                'trip__route', 'seat', 'company', 'ticket'
            ).get(reference=booking_ref)
        except Booking.DoesNotExist:
            return Response({'detail': 'Booking not found.'}, status=status.HTTP_404_NOT_FOUND)

        # Authorization: passenger sees own ticket; admin sees company tickets
        user = request.user
        if not user.is_superadmin:
            if user.is_company_admin and str(booking.company_id) != str(user.company_id):
                return Response({'detail': 'Not authorized.'}, status=status.HTTP_403_FORBIDDEN)
            elif user.is_passenger and str(booking.passenger_id) != str(user.id):
                return Response({'detail': 'Not authorized.'}, status=status.HTTP_403_FORBIDDEN)

        try:
            ticket = booking.ticket
        except Ticket.DoesNotExist:
            return Response(
                {'detail': 'Ticket not yet generated. Please try again in a moment.'},
                status=status.HTTP_202_ACCEPTED
            )

        return Response({
            'booking_reference': booking.reference,
            'passenger':         booking.passenger_name,
            'origin':            booking.trip.route.origin,
            'destination':       booking.trip.route.destination,
            'departure':         booking.trip.departure_time,
            'seat':              booking.seat.seat_number,
            'status':            booking.status,
            'pdf_url':           ticket.get_download_url(),
            'qr_token':          ticket.qr_token,   # Send to frontend for QR display
            'is_valid':          ticket.is_valid,
            'expires_at':        ticket.expires_at,
        })


class TicketDownloadView(views.APIView):
    """Redirect to the signed PDF download URL."""
    permission_classes = [IsAuthenticated]

    def get(self, request, booking_ref):
        try:
            ticket = Ticket.objects.select_related('booking').get(
                booking__reference=booking_ref,
                booking__passenger=request.user,
            )
        except Ticket.DoesNotExist:
            return Response({'detail': 'Ticket not found.'}, status=status.HTTP_404_NOT_FOUND)

        url = ticket.get_download_url()
        if not url:
            return Response({'detail': 'PDF not yet available.'}, status=status.HTTP_202_ACCEPTED)

        return HttpResponseRedirect(url)


# ---- URLs ----
from django.urls import path

urlpatterns = [
    path('<str:booking_ref>/',          TicketDetailView.as_view(),   name='ticket-detail'),
    path('<str:booking_ref>/download/', TicketDownloadView.as_view(), name='ticket-download'),
]
