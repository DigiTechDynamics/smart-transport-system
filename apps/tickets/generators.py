"""
tickets/generators.py
======================
TicketGenerator: Creates PDF tickets with embedded QR codes.

PDF layout:
  - Company logo + name
  - Booking reference (large, scannable)
  - Passenger name
  - Route: Origin → Destination
  - Departure date/time
  - Seat number
  - Price paid
  - QR code (signed token)
  - Terms / cancellation notice

Uses reportlab for PDF generation and qrcode library for QR image.
Files are saved to Django's configured storage backend (S3 or local).
"""

import io
import logging
import qrcode
from PIL import Image

from django.core.files.base import ContentFile
from django.core.files.storage import default_storage

logger = logging.getLogger('apps.tickets')


def generate_qr_image(token: str) -> bytes:
    """
    Generate QR code PNG image from a signed token.
    Returns PNG bytes.
    """
    qr = qrcode.QRCode(
        version=None,          # Auto-size
        error_correction=qrcode.constants.ERROR_CORRECT_H,  # High error correction
        box_size=10,
        border=4,
    )
    qr.add_data(token)
    qr.make(fit=True)

    img = qr.make_image(fill_color='black', back_color='white')
    buffer = io.BytesIO()
    img.save(buffer, format='PNG')
    buffer.seek(0)
    return buffer.getvalue()


def generate_ticket_pdf(booking, qr_token: str) -> bytes:
    """
    Generate a PDF ticket using reportlab.
    Returns PDF bytes.

    Args:
        booking: Booking instance (with related trip, seat, company loaded)
        qr_token: Pre-generated signed QR token string
    """
    try:
        from reportlab.lib.pagesizes import A4
        from reportlab.lib.units import cm
        from reportlab.lib import colors
        from reportlab.platypus import (
            SimpleDocTemplate, Paragraph, Spacer, Image as RLImage, Table, TableStyle
        )
        from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
        from reportlab.lib.enums import TA_CENTER, TA_LEFT
    except ImportError:
        logger.error('reportlab not installed. Install it: pip install reportlab')
        raise

    buffer = io.BytesIO()

    # Page setup
    doc = SimpleDocTemplate(
        buffer,
        pagesize=A4,
        rightMargin=2*cm,
        leftMargin=2*cm,
        topMargin=2*cm,
        bottomMargin=2*cm,
    )

    styles = getSampleStyleSheet()
    story  = []

    # ---- Styles ----
    heading_style = ParagraphStyle(
        'Heading', parent=styles['Heading1'],
        fontSize=24, textColor=colors.HexColor('#1a1a2e'), alignment=TA_CENTER
    )
    subheading_style = ParagraphStyle(
        'Sub', parent=styles['Heading2'],
        fontSize=14, textColor=colors.HexColor('#16213e'), alignment=TA_CENTER
    )
    normal_style = ParagraphStyle(
        'Normal2', parent=styles['Normal'],
        fontSize=11, leading=16
    )
    label_style = ParagraphStyle(
        'Label', parent=styles['Normal'],
        fontSize=9, textColor=colors.grey
    )

    # ---- Header: Company Name ----
    company = booking.company
    story.append(Paragraph(company.name.upper(), heading_style))
    story.append(Paragraph('BOARDING PASS', subheading_style))
    story.append(Spacer(1, 0.5*cm))

    # ---- Divider ----
    story.append(Table([['']], colWidths=[17*cm], style=TableStyle([
        ('LINEABOVE', (0,0), (-1,0), 2, colors.HexColor('#e94560')),
    ])))
    story.append(Spacer(1, 0.3*cm))

    # ---- Ticket details table ----
    trip = booking.trip
    route = trip.route

    details_data = [
        ['FROM',                       'TO'],
        [route.origin.upper(),         route.destination.upper()],
        [''],
        ['DEPARTURE',                  'SEAT'],
        [trip.departure_time.strftime('%d %b %Y  %H:%M'), booking.seat.seat_number],
        [''],
        ['PASSENGER',                  'BOOKING REF'],
        [booking.passenger_name,       booking.reference],
        [''],
        ['AMOUNT PAID',                'STATUS'],
        [f'{booking.currency} {booking.total_price}', booking.status],
    ]

    detail_table = Table(details_data, colWidths=[8.5*cm, 8.5*cm])
    detail_table.setStyle(TableStyle([
        # Label rows (0, 3, 6, 9)
        ('FONTSIZE',   (0,0),  (-1,0),  8),
        ('TEXTCOLOR',  (0,0),  (-1,0),  colors.grey),
        ('FONTSIZE',   (0,3),  (-1,3),  8),
        ('TEXTCOLOR',  (0,3),  (-1,3),  colors.grey),
        ('FONTSIZE',   (0,6),  (-1,6),  8),
        ('TEXTCOLOR',  (0,6),  (-1,6),  colors.grey),
        ('FONTSIZE',   (0,9),  (-1,9),  8),
        ('TEXTCOLOR',  (0,9),  (-1,9),  colors.grey),
        # Value rows
        ('FONTSIZE',   (0,1),  (-1,1),  18),
        ('FONTNAME',   (0,1),  (-1,1),  'Helvetica-Bold'),
        ('TEXTCOLOR',  (0,1),  (-1,1),  colors.HexColor('#1a1a2e')),
        ('FONTSIZE',   (0,4),  (-1,4),  14),
        ('FONTNAME',   (0,4),  (-1,4),  'Helvetica-Bold'),
        ('FONTSIZE',   (0,7),  (-1,7),  12),
        ('FONTSIZE',   (0,10), (-1,10), 12),
        ('FONTNAME',   (0,10), (-1,10), 'Helvetica-Bold'),
        ('TEXTCOLOR',  (0,10), (-1,10), colors.HexColor('#27ae60')),
        # Overall
        ('VALIGN',     (0,0),  (-1,-1), 'TOP'),
        ('BOTTOMPADDING', (0,0), (-1,-1), 4),
    ]))
    story.append(detail_table)
    story.append(Spacer(1, 0.5*cm))

    # ---- QR Code ----
    story.append(Table([['']], colWidths=[17*cm], style=TableStyle([
        ('LINEABOVE', (0,0), (-1,0), 1, colors.lightgrey),
    ])))
    story.append(Spacer(1, 0.3*cm))

    qr_png = generate_qr_image(qr_token)
    qr_buffer = io.BytesIO(qr_png)
    qr_img = RLImage(qr_buffer, width=4*cm, height=4*cm)

    qr_table = Table([[qr_img, Paragraph(
        f'Scan this QR code at boarding.<br/>'
        f'<font size=8 color=grey>This ticket is non-transferable.<br/>'
        f'Valid for {route.origin} → {route.destination} only.</font>',
        normal_style
    )]], colWidths=[5*cm, 12*cm])
    qr_table.setStyle(TableStyle([
        ('VALIGN', (0,0), (-1,-1), 'MIDDLE'),
        ('LEFTPADDING', (1,0), (1,0), 20),
    ]))
    story.append(qr_table)
    story.append(Spacer(1, 0.5*cm))

    # ---- Footer ----
    story.append(Paragraph(
        f'<font size=8 color=grey>Issued: {booking.confirmed_at.strftime("%d %b %Y %H:%M") if booking.confirmed_at else "—"} | '
        f'Contact: {company.email} | {company.phone}</font>',
        ParagraphStyle('Footer', parent=styles['Normal'], alignment=TA_CENTER)
    ))

    doc.build(story)
    buffer.seek(0)
    return buffer.getvalue()


class TicketGenerator:
    """
    Orchestrates QR token generation, PDF creation, and storage.
    Called by Celery task after booking confirmation.
    """

    def generate(self, booking):
        """
        Full ticket generation pipeline.
        Returns: Ticket instance
        """
        from .models import Ticket, QRTokenService

        logger.info(f'Generating ticket for booking {booking.id}')

        # 1. Generate signed QR token
        qr_token = QRTokenService.generate(booking)

        # 2. Generate QR image
        qr_png = generate_qr_image(qr_token)

        # 3. Generate PDF
        pdf_bytes = generate_ticket_pdf(booking, qr_token)

        # 4. Save files to storage
        pdf_filename = f'tickets/{booking.reference}.pdf'
        qr_filename  = f'qr_codes/{booking.reference}_qr.png'

        pdf_file = default_storage.save(pdf_filename, ContentFile(pdf_bytes))
        qr_file  = default_storage.save(qr_filename,  ContentFile(qr_png))

        # 5. Create or update Ticket record
        ticket, created = Ticket.objects.update_or_create(
            booking=booking,
            defaults={
                'qr_token': qr_token,
                'pdf_file': pdf_file,
                'qr_image': qr_file,
            }
        )

        logger.info(f'Ticket {"created" if created else "updated"} for booking {booking.reference}')
        return ticket
