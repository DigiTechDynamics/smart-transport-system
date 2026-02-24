/**
 * pdfGenerator.js
 * ================
 * Client-side ticket PDF generation using jsPDF.
 * Used when backend PDF is not available (mock mode).
 * In production, use the backend PDF URL from ticketsAPI.getTicket()
 *
 * Depends on: jspdf
 */

import { jsPDF } from 'jspdf';
import { format } from 'date-fns';

/**
 * Generate and download a boarding pass PDF
 * @param {Object} ticket — ticket data from API
 * @param {string} qrDataUrl — QR code as base64 data URL
 */
export const downloadTicketPDF = (ticket, qrDataUrl) => {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a5',
  });

  const W = 148;  // A5 width mm
  const margin = 14;
  let y = 0;

  // --- Background ---
  doc.setFillColor(10, 15, 30);
  doc.rect(0, 0, W, 210, 'F');

  // --- Header band ---
  doc.setFillColor(245, 158, 11);
  doc.rect(0, 0, W, 30, 'F');

  // Company name
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.setTextColor(10, 15, 30);
  doc.text('SmartTransport', margin, 14);
  doc.setFontSize(8);
  doc.setFont('helvetica', 'normal');
  doc.text('BOARDING PASS', margin, 21);

  // Status badge
  doc.setFillColor(10, 15, 30);
  doc.roundedRect(W - 40, 9, 26, 10, 2, 2, 'F');
  doc.setTextColor(245, 158, 11);
  doc.setFontSize(7);
  doc.setFont('helvetica', 'bold');
  doc.text('CONFIRMED', W - 27, 15.5, { align: 'center' });

  y = 42;

  // --- Route section ---
  doc.setTextColor(148, 163, 184);
  doc.setFontSize(7);
  doc.setFont('helvetica', 'normal');
  doc.text('FROM', margin, y);
  doc.text('TO', W / 2 + 4, y);

  y += 7;
  doc.setTextColor(241, 245, 249);
  doc.setFontSize(16);
  doc.setFont('helvetica', 'bold');
  doc.text(ticket.origin || 'HARARE', margin, y);
  doc.text(ticket.destination || 'BULAWAYO', W / 2 + 4, y);

  // Arrow
  doc.setDrawColor(245, 158, 11);
  doc.setLineWidth(0.5);
  doc.line(W / 2 - 8, y - 3, W / 2 + 2, y - 3);
  doc.triangle(W / 2 + 2, y - 5, W / 2 + 2, y - 1, W / 2 + 5, y - 3, 'F');

  y += 12;

  // --- Dashed divider ---
  doc.setDrawColor(30, 45, 69);
  doc.setLineDashPattern([2, 2], 0);
  doc.line(margin, y, W - margin, y);
  doc.setLineDashPattern([], 0);

  y += 10;

  // --- Details grid ---
  const details = [
    ['DEPARTURE',   ticket.departure ? format(new Date(ticket.departure), 'dd MMM yyyy  HH:mm') : 'N/A'],
    ['SEAT',        ticket.seat || 'N/A'],
    ['PASSENGER',   ticket.passenger || 'N/A'],
    ['BOOKING REF', ticket.booking_reference || 'N/A'],
  ];

  details.forEach(([label, value], i) => {
    const col = i % 2 === 0 ? margin : W / 2 + 4;
    if (i % 2 === 0 && i > 0) y += 16;

    doc.setTextColor(100, 116, 139);
    doc.setFontSize(6.5);
    doc.setFont('helvetica', 'normal');
    doc.text(label, col, y);

    doc.setTextColor(241, 245, 249);
    doc.setFontSize(11);
    doc.setFont('helvetica', 'bold');
    doc.text(value, col, y + 6);
  });

  y += 20;

  // --- QR Code ---
  if (qrDataUrl) {
    const qrSize = 40;
    const qrX = (W - qrSize) / 2;
    doc.setFillColor(255, 255, 255);
    doc.roundedRect(qrX - 3, y - 3, qrSize + 6, qrSize + 6, 3, 3, 'F');
    doc.addImage(qrDataUrl, 'PNG', qrX, y, qrSize, qrSize);
    y += qrSize + 10;
  }

  // --- Footer ---
  doc.setDrawColor(30, 45, 69);
  doc.line(margin, y, W - margin, y);
  y += 6;
  doc.setTextColor(71, 85, 105);
  doc.setFontSize(6.5);
  doc.setFont('helvetica', 'normal');
  doc.text('This ticket is non-transferable. Valid for one journey only.', W / 2, y, { align: 'center' });
  doc.text('Present this QR code to the conductor at boarding.', W / 2, y + 5, { align: 'center' });

  // Save
  const filename = `SmartTransport_${ticket.booking_reference || 'ticket'}.pdf`;
  doc.save(filename);
};

/**
 * Convert a canvas/SVG QR code element to a base64 PNG data URL
 * @param {HTMLElement} qrElement
 */
export const qrElementToDataUrl = async (qrElement) => {
  if (!qrElement) return null;
  try {
    const { default: html2canvas } = await import('html2canvas');
    const canvas = await html2canvas(qrElement, { background: '#ffffff', scale: 2 });
    return canvas.toDataURL('image/png');
  } catch {
    return null;
  }
};

export default { downloadTicketPDF, qrElementToDataUrl };
