import { jsPDF } from 'jspdf';
import { cleanWhatsAppNumber } from './calculations';
import {
  PERJANJIAN_TITLE,
  PERJANJIAN_SECTIONS,
  PERJANJIAN_CLOSING,
  PUBLIC_PERJANJIAN_PATH,
  PUBLIC_PERJANJIAN_PDF_API,
  type PerjanjianItem,
  type PerjanjianSection,
} from '../shared/perjanjianData';

export {
  PERJANJIAN_TITLE,
  PERJANJIAN_SECTIONS,
  PERJANJIAN_CLOSING,
  PUBLIC_PERJANJIAN_PATH,
  PUBLIC_PERJANJIAN_PDF_API,
  type PerjanjianItem,
  type PerjanjianSection,
};

export function getPublicPerjanjianUrl(customExternalUrl?: string): string {
  const trimmed = (customExternalUrl || '').trim();
  if (trimmed) return trimmed;
  if (typeof window === 'undefined') return PUBLIC_PERJANJIAN_PATH;
  return `${window.location.origin}${PUBLIC_PERJANJIAN_PATH}`;
}

export function generatePerjanjianShareWhatsAppUrl(phoneNumber?: string, customExternalUrl?: string): string {
  const link = getPublicPerjanjianUrl(customExternalUrl);
  const message = `*MOTORKU — SURAT PERJANJIAN PINJAM-MEMINJAM & PENITIPAN KENDARAAN*

Silakan buka dan baca dokumen PDF Surat Perjanjian lengkap melalui link berikut sebelum transaksi berlangsung:
${link}

Terima kasih.
_MOTORKU_`;

  const cleaned = cleanWhatsAppNumber(phoneNumber || '');
  if (cleaned) {
    return `https://api.whatsapp.com/send?phone=${cleaned}&text=${encodeURIComponent(message)}`;
  }
  return `https://api.whatsapp.com/send?text=${encodeURIComponent(message)}`;
}

/**
 * Menghasilkan PDF resmi 1 (satu) halaman penuh ukuran A4 untuk calon peminjam
 */
export function generatePerjanjianPdfBlob(): { blob: Blob; fileName: string } {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
    compress: true,
  });

  const pageWidth = doc.internal.pageSize.getWidth(); // 210mm
  const marginX = 18;
  const contentWidth = pageWidth - marginX * 2; // 174mm
  let y = 14;

  const writeJustified = (
    text: string,
    opts?: { fontSize?: number; lineHeight?: number; indent?: number; bold?: boolean; justify?: boolean }
  ) => {
    const fontSize = opts?.fontSize ?? 9.2;
    const lineHeight = opts?.lineHeight ?? 4.25;
    const indent = opts?.indent ?? 0;
    const justify = opts?.justify ?? true;
    const availWidth = contentWidth - indent;
    const startX = marginX + indent;

    doc.setFont('times', opts?.bold ? 'bold' : 'normal');
    doc.setFontSize(fontSize);
    doc.setTextColor(15, 23, 42);

    const lines = doc.splitTextToSize(text, availWidth) as string[];
    lines.forEach((line, idx) => {
      const isLastLine = idx === lines.length - 1;
      const trimmed = line.trim();
      if (justify && !isLastLine && trimmed.includes(' ')) {
        const words = trimmed.split(/\s+/);
        if (words.length > 1) {
          const wordsWidth = words.reduce((sum, w) => sum + doc.getTextWidth(w), 0);
          const totalGap = availWidth - wordsWidth;
          if (totalGap > 0 && totalGap < availWidth * 0.35) {
            const spaceWidth = totalGap / (words.length - 1);
            let curX = startX;
            words.forEach((w) => {
              doc.text(w, curX, y);
              curX += doc.getTextWidth(w) + spaceWidth;
            });
          } else {
            doc.text(trimmed, startX, y);
          }
        } else {
          doc.text(trimmed, startX, y);
        }
      } else {
        doc.text(trimmed, startX, y);
      }
      y += lineHeight;
    });
  };

  // ===== KOP SURAT =====
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14.5);
  doc.setTextColor(15, 23, 42);
  doc.text('MOTORKU', pageWidth / 2, y, { align: 'center' });
  y += 4.6;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.8);
  doc.setTextColor(51, 65, 85);
  doc.text('UNIT PENGELOLAAN PENITIPAN, PARKIR & PINJAM-MEMINJAM KENDARAAN', pageWidth / 2, y, {
    align: 'center',
  });
  y += 3.8;

  doc.setDrawColor(15, 23, 42);
  doc.setLineWidth(0.85);
  doc.line(marginX, y, pageWidth - marginX, y);
  y += 1.0;
  doc.setLineWidth(0.3);
  doc.line(marginX, y, pageWidth - marginX, y);
  y += 6.2;

  // ===== JUDUL PERJANJIAN =====
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.8);
  doc.setTextColor(15, 23, 42);
  doc.text(PERJANJIAN_TITLE, pageWidth / 2, y, { align: 'center' });
  const titleW = doc.getTextWidth(PERJANJIAN_TITLE);
  doc.setDrawColor(15, 23, 42);
  doc.setLineWidth(0.35);
  doc.line((pageWidth - titleW) / 2, y + 1.1, (pageWidth + titleW) / 2, y + 1.1);
  y += 7;

  // ===== ISI PASAL A, B, C =====
  for (const section of PERJANJIAN_SECTIONS) {
    doc.setFont('times', 'bold');
    doc.setFontSize(9.8);
    doc.setTextColor(15, 23, 42);
    doc.text(`${section.code}. ${section.title}`, marginX, y);
    y += 4.6;

    for (const item of section.items) {
      doc.setFont('times', 'bold');
      doc.setFontSize(9.1);
      doc.setTextColor(15, 23, 42);
      doc.text(item.num, marginX + 1.5, y);

      writeJustified(item.text, { fontSize: 9.1, lineHeight: 4.15, indent: 6.5, justify: true });

      if (item.subItems && item.subItems.length > 0) {
        y += 0.6;
        for (const sub of item.subItems) {
          doc.setFont('times', 'normal');
          doc.setFontSize(9.0);
          doc.text('•', marginX + 8.0, y);
          writeJustified(sub, { fontSize: 9.0, lineHeight: 4.1, indent: 11.5, justify: true });
          y += 0.5;
        }
      }

      if (item.closingText) {
        y += 0.4;
        writeJustified(item.closingText, { fontSize: 9.0, lineHeight: 4.1, indent: 6.5, justify: true });
      }

      y += 1.6;
    }

    y += 1.8;
  }

  // ===== PENUTUP =====
  y += 1.0;
  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.3);
  doc.line(marginX, y, pageWidth - marginX, y);
  y += 4.5;

  writeJustified(PERJANJIAN_CLOSING, {
    fontSize: 9.2,
    lineHeight: 4.3,
    indent: 0,
    bold: true,
    justify: true,
  });

  // Footer halaman
  doc.setFont('times', 'italic');
  doc.setFontSize(8);
  doc.setTextColor(100, 116, 139);
  doc.text('Dokumen Resmi MOTORKU — Halaman 1 dari 1', pageWidth / 2, 287, { align: 'center' });

  const blob = doc.output('blob');
  return {
    blob,
    fileName: 'Surat_Perjanjian_MOTORKU.pdf',
  };
}
