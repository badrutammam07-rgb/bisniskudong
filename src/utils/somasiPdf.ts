import { jsPDF } from 'jspdf';
import { ComputedMotorUnit } from '../types/motor';
import { cleanWhatsAppNumber, formatDateIndo, formatRupiah, toISODateString } from './calculations';

export type SomasiLevel = 'I' | 'II' | 'TERAKHIR';

export interface SomasiConfig {
  level: SomasiLevel;
  nomorSurat: string;
  tanggalSurat: string; // YYYY-MM-DD
  batasHari: number; // e.g., 3, 5, 7 hari kalender
  kotaSurat: string;
  namaPengelola: string;
  jabatanPengelola: string;
  catatanKelengkapanSurat: string;
}

export const SOMASI_SIGNATURE_PATH = '/assets/aistudio/1797438494124_7c2b6936.png';

let cachedSignatureAsset: { dataUrl: string; aspectRatio: number } | null = null;

async function loadTransparentSignatureAsset(): Promise<{ dataUrl: string; aspectRatio: number } | null> {
  if (cachedSignatureAsset) return cachedSignatureAsset;
  if (typeof window === 'undefined' || typeof Image === 'undefined') return null;

  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const natW = img.naturalWidth || 960;
        const natH = img.naturalHeight || 1044;
        const aspectRatio = natW / natH;
        const targetH = 360;
        const targetW = Math.max(1, Math.round(targetH * aspectRatio));

        const canvas = document.createElement('canvas');
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(null);
          return;
        }
        ctx.drawImage(img, 0, 0, targetW, targetH);

        const imageData = ctx.getImageData(0, 0, targetW, targetH);
        const data = imageData.data;
        for (let i = 0; i < data.length; i += 4) {
          const r = data[i];
          const g = data[i + 1];
          const b = data[i + 2];
          if (r > 235 && g > 235 && b > 235) {
            data[i + 3] = 0;
          }
        }
        ctx.putImageData(imageData, 0, 0);

        const dataUrl = canvas.toDataURL('image/png');
        cachedSignatureAsset = { dataUrl, aspectRatio };
        resolve(cachedSignatureAsset);
      } catch {
        resolve(null);
      }
    };
    img.onerror = () => resolve(null);
    img.src = SOMASI_SIGNATURE_PATH;
  });
}

const ROMAN_MONTHS = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'];

export function generateDefaultNomorSurat(unit: ComputedMotorUnit, level: SomasiLevel, dateStr: string): string {
  const d = dateStr ? new Date(dateStr) : new Date();
  const monthIdx = isNaN(d.getMonth()) ? new Date().getMonth() : d.getMonth();
  const year = isNaN(d.getFullYear()) ? new Date().getFullYear() : d.getFullYear();
  const romanMonth = ROMAN_MONTHS[monthIdx] || 'XII';
  const rawSeq = (unit.no_struk || unit.nopol || '001').replace(/[^a-zA-Z0-9]/g, '').slice(-4).toUpperCase() || '001';
  const levelTag = level === 'TERAKHIR' ? 'SOM-III' : `SOM-${level}`;
  return `${rawSeq}/${levelTag}/MTK/${romanMonth}/${year}`;
}

export function getRecommendedSomasiLevel(unit: ComputedMotorUnit): SomasiLevel {
  if (unit.display_status === 'Lelang') return 'TERAKHIR';
  if (unit.kategori_tempo === 'Lewat') return 'II';
  return 'I';
}

export function getDefaultSomasiConfig(unit: ComputedMotorUnit): SomasiConfig {
  const todayStr = toISODateString(new Date());
  const level = getRecommendedSomasiLevel(unit);
  return {
    level,
    nomorSurat: generateDefaultNomorSurat(unit, level, todayStr),
    tanggalSurat: todayStr,
    batasHari: level === 'TERAKHIR' ? 3 : 5,
    kotaSurat: 'Jakarta',
    namaPengelola: 'Badru Tammam',
    jabatanPengelola: 'Pengelola MOTORKU',
    catatanKelengkapanSurat:
      'BPKB asli (atau pengurusan/penyelesaian dokumen kepemilikan apabila BPKB hilang/belum ada), STNK asli yang dipegang Pihak Peminjam, serta dokumen kendaraan lainnya sesuai berita acara serah terima',
  };
}

export function computeDeadlineDateStr(tanggalSurat: string, batasHari: number): string {
  const base = tanggalSurat ? new Date(`${tanggalSurat.slice(0, 10)}T00:00:00`) : new Date();
  if (isNaN(base.getTime())) {
    const fallback = new Date();
    fallback.setDate(fallback.getDate() + Math.max(1, batasHari));
    return toISODateString(fallback);
  }
  base.setDate(base.getDate() + Math.max(1, batasHari));
  return toISODateString(base);
}

export function getSomasiTitleLabel(level: SomasiLevel): string {
  if (level === 'I') return 'SOMASI I (PERINGATAN PERTAMA)';
  if (level === 'II') return 'SOMASI II (PERINGATAN KEDUA)';
  return 'SOMASI TERAKHIR (PERINGATAN PRA-LELANG)';
}

export function getSomasiPerihal(level: SomasiLevel): string {
  if (level === 'I') {
    return 'Somasi I / Teguran Hukum Pertama Kewajiban Pelunasan atau Pembayaran Jasa Parkir & Pemberitahuan Pelaksanaan Kuasa Menjual Unit Terparkir Sesuai Perjanjian Awal';
  }
  if (level === 'II') {
    return 'Somasi II / Teguran Hukum Kedua Kewajiban Pelunasan atau Pembayaran Jasa Parkir & Pemberitahuan Pelaksanaan Kuasa Menjual Unit Terparkir Sesuai Perjanjian Awal';
  }
  return 'Somasi Terakhir / Peringatan Final Pelaksanaan Kuasa Menjual Unit Kendaraan Terparkir & Kewajiban Penyerahan BPKB/Surat kepada Pembeli';
}

function terbilangHari(n: number): string {
  const map: Record<number, string> = {
    1: 'satu',
    2: 'dua',
    3: 'tiga',
    4: 'empat',
    5: 'lima',
    6: 'enam',
    7: 'tujuh',
    10: 'sepuluh',
    14: 'empat belas',
  };
  return map[n] || String(n);
}

/**
 * Teks pengantar & ringkasan Somasi untuk dikirim melalui WhatsApp bersama file PDF
 */
export function generateSomasiWhatsAppText(
  unit: ComputedMotorUnit,
  config: SomasiConfig,
  overrideWaNumber?: string
): string {
  const titleLabel = getSomasiTitleLabel(config.level);
  const tglSuratIndo = formatDateIndo(config.tanggalSurat);
  const deadlineStr = computeDeadlineDateStr(config.tanggalSurat, config.batasHari);
  const tglBatasIndo = formatDateIndo(deadlineStr);
  const tglMasukIndo = formatDateIndo(unit.tanggal_masuk);
  const waShown = overrideWaNumber?.trim() || unit.no_whatsapp || '-';

  return `*${titleLabel} — MOTORKU*
Nomor Surat: ${config.nomorSurat}
Tanggal: ${tglSuratIndo}

Kepada Yth.
*Sdr./Sdri. ${unit.nama_pemilik}*
${unit.nik ? `NIK: ${unit.nik}\n` : ''}${unit.alamat ? `Alamat: ${unit.alamat}\n` : ''}No. WhatsApp: ${waShown}

Dengan hormat,
Bersama pesan ini kami sampaikan *Surat Somasi Resmi (terlampir dalam file PDF)* yang mengacu pada *SURAT PERJANJIAN PINJAM-MEMINJAM & PENITIPAN KENDARAAN* antara Pihak Peminjam dengan Pihak Pemberi Pinjaman (Pengelola MOTORKU):

• *No. Struk / Berita Acara:* ${unit.no_struk || '-'}
• *Unit Kendaraan:* ${unit.jenis_motor} (${unit.tahun})
• *Nomor Polisi:* ${unit.nopol}
• *Tanggal Masuk:* ${tglMasukIndo} (${unit.jumlah_hari} Hari)
• *Status Unit Saat Ini:* ${unit.display_status.toUpperCase()}

*Rincian Kewajiban Finansial (0% Bunga & 0% Denda):*
• Pokok Pinjaman (0% Bunga & Denda): ${formatRupiah(unit.nominal_pokok)}
• Biaya Jasa Penitipan/Pengelolaan (${formatRupiah(unit.jasa_parkir)}/hr x ${unit.jumlah_hari} hr): ${formatRupiah(unit.total_jasa_parkir)}
• Sudah Dibayarkan: -${formatRupiah(unit.total_pemasukan)}
• *Tunggakan Jasa Penitipan Belum Bayar:* ${formatRupiah(unit.jasa_parkir_belum_bayar)}${
    unit.total_pengeluaran > 0
      ? `\n• Biaya Pengeluaran Unit: +${formatRupiah(unit.total_pengeluaran)}`
      : ''
  }
• *TOTAL KEWAJIBAN PELUNASAN:* *${formatRupiah(unit.total_penebusan)}*

*ACUAN PERJANJIAN AWAL & PERINGATAN HUKUM (SOMASI):*
1. *Ketentuan Pinjam-Meminjam & Jasa Penitipan (Huruf A.3 & B):* Pokok pinjaman diberikan *0% bunga dan tanpa denda keterlambatan*, serta biaya jasa penitipan sesuai skema yang disepakati (Roda 2: Rp15.000/hr < Rp3jt & Rp20.000/hr >= Rp3jt; Roda 4: Rp20.000/hr per kelipatan Rp4jt; tercatat unit ini *${formatRupiah(unit.jasa_parkir)}/hari*, dibayar setiap 30 hari dari hari pertama berjalan). Anda diperingatkan untuk melunasi kewajiban atau membayar tunggakan jasa penitipan selambat-lambatnya *${config.batasHari} (${terbilangHari(config.batasHari)}) hari kalender*, yakni paling lambat tanggal *${tglBatasIndo}*.
2. *Kuasa Menjual Kendaraan pada Harga Pasar Wajar (Huruf C.1):* Apabila Pihak Peminjam tidak membayar jasa penitipan dan tidak ada pemasukan/konfirmasi maupun itikad baik dalam *5 (lima) hari kalender sejak jatuh tempo* (atau menunggak tanpa pembayaran jasa parkir selama *90 hari berturut-turut* setelah pemberitahuan/somasi, senilai ${formatRupiah(unit.batas_nominal_lelang)}), maka Pihak Peminjam sepakat dan memberikan kuasa penuh kepada Pihak Pemberi Pinjaman untuk menjual unit kendaraan tersebut pada harga pasar yang wajar guna melunasi kewajiban.
3. *Negosiasi & Penyelesaian BPKB Langsung dengan Pembeli (Huruf A.1, A.2 & C.2):* Kendaraan dijamin milik pribadi sah (apabila BPKB hilang/tidak ditampilkan, identitas pada STNK wajib segaris/sama dengan KTP asli Peminjam). Terkait BPKB asli maupun pengurusan dokumen apabila BPKB hilang/belum ada, *Pihak Peminjam sepakat bernegosiasi dan menyelesaikannya secara langsung dengan pembeli unit tanpa campur tangan, perantaraan harga, maupun jaminan dari Pihak Pemberi Pinjaman*; Pemberi Pinjaman hanya memberikan kontak Peminjam kepada pembeli untuk keperluan negosiasi BPKB tersebut.
4. *Perhitungan Hasil Penjualan (Huruf C.3):* Hasil penjualan unit oleh Pihak Pemberi Pinjaman diperhitungkan terlebih dahulu untuk melunasi seluruh pokok pinjaman dan tunggakan biaya penitipan/perawatan yang sah. *Kelebihan dana hasil penjualan wajib dikembalikan kepada Pihak Peminjam*; apabila masih terdapat kekurangan, tetap menjadi kewajiban Pihak Peminjam sesuai kesepakatan.

*Pembayaran Resmi melalui Rekening:*
BCA *2410037249* a/n *Badru Tammam*
(Mohon kirimkan bukti transfer setelah melakukan pembayaran).

Demikian surat peringatan hukum ini disampaikan agar menjadi perhatian serius.

Hormat kami,
*${config.namaPengelola}*
${config.jabatanPengelola}`;
}

/**
 * Menghasilkan file PDF resmi ukuran A4 menggunakan jsPDF (teks vektor tajam & profesional)
 */
export async function generateSomasiPdfBlob(
  unit: ComputedMotorUnit,
  config: SomasiConfig,
  overrideWaNumber?: string
): Promise<{ blob: Blob; fileName: string }> {
  const signatureAsset = await loadTransparentSignatureAsset();

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
    compress: true,
  });

  const pageWidth = doc.internal.pageSize.getWidth(); // 210mm
  const pageHeight = doc.internal.pageSize.getHeight(); // 297mm
  const marginX = 20;
  const contentWidth = pageWidth - marginX * 2; // 170mm
  const bottomLimit = pageHeight - 16;

  let y = 16;

  const ensureSpace = (neededMm: number) => {
    if (y + neededMm > bottomLimit) {
      doc.addPage();
      y = 18;
      // Running header on continuation page
      doc.setFont('times', 'italic');
      doc.setFontSize(8.5);
      doc.setTextColor(100, 116, 139);
      doc.text(`Lanjutan Surat Somasi No. ${config.nomorSurat} — ${unit.nama_pemilik} (${unit.nopol})`, marginX, y);
      doc.text(`Hal. ${doc.getNumberOfPages()}`, pageWidth - marginX, y, { align: 'right' });
      y += 3.5;
      doc.setDrawColor(203, 213, 225);
      doc.setLineWidth(0.3);
      doc.line(marginX, y, pageWidth - marginX, y);
      y += 7.5;
      doc.setTextColor(15, 23, 42);
    }
  };

  const writeParagraph = (
    text: string,
    opts?: {
      fontSize?: number;
      lineHeight?: number;
      bold?: boolean;
      italic?: boolean;
      indent?: number;
      justify?: boolean;
      color?: [number, number, number];
    }
  ) => {
    const fontSize = opts?.fontSize ?? 10;
    const lineHeight = opts?.lineHeight ?? 4.9;
    const indent = opts?.indent ?? 0;
    const justify = opts?.justify ?? false;
    const availWidth = contentWidth - indent;
    const startX = marginX + indent;
    const style = opts?.bold && opts?.italic ? 'bolditalic' : opts?.bold ? 'bold' : opts?.italic ? 'italic' : 'normal';
    doc.setFont('times', style);
    doc.setFontSize(fontSize);
    if (opts?.color) {
      doc.setTextColor(opts.color[0], opts.color[1], opts.color[2]);
    } else {
      doc.setTextColor(15, 23, 42);
    }

    const lines = doc.splitTextToSize(text, availWidth) as string[];
    lines.forEach((line, idx) => {
      ensureSpace(lineHeight + 1);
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

  const tglSuratIndo = formatDateIndo(config.tanggalSurat);
  const deadlineStr = computeDeadlineDateStr(config.tanggalSurat, config.batasHari);
  const tglBatasIndo = formatDateIndo(deadlineStr);
  const tglMasukIndo = formatDateIndo(unit.tanggal_masuk);
  const titleLabel = getSomasiTitleLabel(config.level);
  const perihalText = getSomasiPerihal(config.level);
  const cleanWa = cleanWhatsAppNumber(overrideWaNumber ?? unit.no_whatsapp);
  const waDisplay = cleanWa ? `+${cleanWa}` : overrideWaNumber || unit.no_whatsapp || '-';

  // ===== KOP SURAT RESMI =====
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.setTextColor(15, 23, 42);
  doc.text('MOTORKU', pageWidth / 2, y, { align: 'center' });
  y += 5.5;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(51, 65, 85);
  doc.text('UNIT PENGELOLAAN PENITIPAN, PARKIR & PINJAM MEMINJAM', pageWidth / 2, y, {
    align: 'center',
  });
  y += 4.5;

  doc.setFont('times', 'normal');
  doc.setFontSize(8.8);
  doc.setTextColor(71, 85, 105);
  doc.text('Administrasi & Pembayaran Resmi: Bank BCA 2410037249 a/n Badru Tammam', pageWidth / 2, y, {
    align: 'center',
  });
  y += 4;

  // Double horizontal rule (Kop Surat)
  doc.setDrawColor(15, 23, 42);
  doc.setLineWidth(0.9);
  doc.line(marginX, y, pageWidth - marginX, y);
  y += 1.1;
  doc.setLineWidth(0.3);
  doc.line(marginX, y, pageWidth - marginX, y);
  y += 7.5;

  // ===== JUDUL SOMASI =====
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11.5);
  doc.setTextColor(153, 27, 27);
  doc.text(titleLabel, pageWidth / 2, y, { align: 'center' });
  const titleW = doc.getTextWidth(titleLabel);
  doc.setDrawColor(153, 27, 27);
  doc.setLineWidth(0.35);
  doc.line((pageWidth - titleW) / 2, y + 1.1, (pageWidth + titleW) / 2, y + 1.1);
  y += 8;

  // ===== NOMOR, SIFAT, LAMPIRAN, PERIHAL & TANGGAL =====
  doc.setFont('times', 'normal');
  doc.setFontSize(9.8);
  doc.setTextColor(15, 23, 42);
  doc.text(`${config.kotaSurat || 'Jakarta'}, ${tglSuratIndo}`, pageWidth - marginX, y, { align: 'right' });

  const colonX = marginX + 20;
  const valueX = marginX + 23;
  const metaRows: Array<[string, string]> = [
    ['Nomor', config.nomorSurat],
    ['Sifat', 'PENTING & SEGERA'],
    ['Lampiran', '1 (Satu) Berkas Rincian Kewajiban'],
  ];

  for (const [label, val] of metaRows) {
    doc.setFont('times', 'normal');
    doc.text(label, marginX, y);
    doc.text(':', colonX, y);
    doc.setFont('times', label === 'Sifat' ? 'bold' : 'normal');
    doc.text(val, valueX, y);
    y += 4.9;
  }

  doc.setFont('times', 'normal');
  doc.text('Perihal', marginX, y);
  doc.text(':', colonX, y);
  doc.setFont('times', 'bold');
  const perihalLines = doc.splitTextToSize(perihalText, contentWidth - 23) as string[];
  perihalLines.forEach((line) => {
    doc.text(line, valueX, y);
    y += 4.6;
  });
  y += 4;

  // ===== PENERIMA SURAT =====
  doc.setFont('times', 'normal');
  doc.setFontSize(10);
  doc.text('Kepada Yth.', marginX, y);
  y += 4.8;
  doc.setFont('times', 'bold');
  doc.text(`Sdr./Sdri. ${unit.nama_pemilik}`, marginX, y);
  y += 4.8;
  doc.setFont('times', 'normal');
  if (unit.nik) {
    doc.text(`NIK : ${unit.nik}`, marginX, y);
    y += 4.6;
  }
  if (unit.alamat) {
    const addrLines = doc.splitTextToSize(`Alamat : ${unit.alamat}`, contentWidth * 0.78) as string[];
    addrLines.forEach((line) => {
      doc.text(line, marginX, y);
      y += 4.6;
    });
  }
  doc.text(`No. WhatsApp / Telepon : ${waDisplay}`, marginX, y);
  y += 4.8;
  doc.setFont('times', 'bold');
  doc.text('Di Tempat', marginX, y);
  y += 7.5;

  // ===== PEMBUKAAN & DASAR HUKUM =====
  writeParagraph('Dengan hormat,', { fontSize: 10, bold: true });
  y += 2;

  writeParagraph(
    `Mengacu pada SURAT PERJANJIAN PINJAM-MEMINJAM & PENITIPAN KENDARAAN (Nomor Struk/Berita Acara Serah Terima: ${
      unit.no_struk || '-'
    }) tertanggal ${tglMasukIndo} yang telah dibuat dan disepakati secara sadar oleh Saudara/i selaku Pihak Peminjam dan Pengelola MOTORKU selaku Pihak Pemberi Pinjaman dengan melampirkan bukti serah terima dana, identitas diri, serta dokumentasi kendaraan, yang mengikat sah secara hukum sesuai Pasal 1338 KUHPerdata, Pasal 1754 s.d. Pasal 1773 KUHPerdata (Pinjam-Meminjam), serta Pasal 1792 s.d. Pasal 1819 KUHPerdata (Pemberian Kuasa), bersama ini kami menyampaikan peringatan hukum resmi atas objek kendaraan bermotor:`,
    { fontSize: 10, lineHeight: 4.9, justify: true }
  );
  y += 3.5;

  // ===== KOTAK IDENTITAS UNIT & RINCIAN KEWAJIBAN =====
  const tableRows: Array<[string, string, boolean?]> = [
    ['Unit Kendaraan / Tahun', `${unit.jenis_motor} (${unit.tahun})`],
    ['Nomor Polisi (Nopol)', unit.nopol, true],
    ['Tanggal Masuk / Durasi Berjalan', `${tglMasukIndo} (${unit.jumlah_hari} Hari)`],
    ['Biaya Jasa Penitipan/Pengelolaan', `${formatRupiah(unit.jasa_parkir)}/hari  |  Total: ${formatRupiah(unit.total_jasa_parkir)}`],
    ['Total Pembayaran Masuk (Terbayar)', `-${formatRupiah(unit.total_pemasukan)}`],
    [
      'Tunggakan Jasa Penitipan Belum Bayar',
      `${formatRupiah(unit.jasa_parkir_belum_bayar)} (Batas 90 Hari: ${formatRupiah(unit.batas_nominal_lelang)})`,
      true,
    ],
    ['Pokok Pinjaman (0% Bunga & Denda)', formatRupiah(unit.nominal_pokok)],
  ];

  if (unit.total_pengeluaran > 0) {
    tableRows.push([
      'Biaya Pengeluaran Unit (Bensin/Service)',
      `+${formatRupiah(unit.total_pengeluaran)} (digabungkan ke pelunasan)`,
    ]);
  }
  tableRows.push(['TOTAL KEWAJIBAN PELUNASAN PENUH', formatRupiah(unit.total_penebusan), true]);

  const rowHeight = 5.6;
  const boxHeight = tableRows.length * rowHeight + 6;
  ensureSpace(boxHeight + 4);
  const boxStartY = y;
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(148, 163, 184);
  doc.setLineWidth(0.35);
  doc.rect(marginX, boxStartY, contentWidth, boxHeight, 'FD');

  let rowY = boxStartY + 5.6;
  tableRows.forEach(([k, v, highlight], idx) => {
    const isLast = idx === tableRows.length - 1;
    if (isLast) {
      doc.setDrawColor(148, 163, 184);
      doc.setLineWidth(0.4);
      doc.line(marginX + 3, rowY - 4, pageWidth - marginX - 3, rowY - 4);
    } else if (idx > 0) {
      doc.setDrawColor(226, 232, 240);
      doc.setLineWidth(0.2);
      doc.line(marginX + 3, rowY - 4, pageWidth - marginX - 3, rowY - 4);
    }

    doc.setFont('helvetica', highlight || isLast ? 'bold' : 'normal');
    doc.setFontSize(isLast ? 9.2 : 8.6);
    doc.setTextColor(isLast ? 153 : 51, isLast ? 27 : 65, isLast ? 27 : 85);
    doc.text(k, marginX + 4, rowY);

    doc.setFont('helvetica', highlight || isLast ? 'bold' : 'normal');
    doc.setTextColor(isLast ? 153 : 15, isLast ? 27 : 23, isLast ? 27 : 42);
    doc.text(v, pageWidth - marginX - 4, rowY, { align: 'right' });
    rowY += rowHeight;
  });

  y = boxStartY + boxHeight + 5.5;

  // ===== POKOK PERINGATAN HUKUM (SOMASI) =====
  writeParagraph(
    'Bahwa hingga diterbitkannya Surat Somasi ini, Pihak Peminjam tercatat belum memenuhi jadwal pembayaran biaya jasa penitipan/pengelolaan dan/atau pelunasan pokok pinjaman. Sesuai ketentuan dalam SURAT PERJANJIAN PINJAM-MEMINJAM & PENITIPAN KENDARAAN awal, kami menyampaikan peringatan tegas dengan rincian ketentuan sebagai berikut:',
    { fontSize: 10, lineHeight: 4.9, justify: true }
  );
  y += 3.5;

  const clauses: Array<{ num: string; title: string; body: string }> = [
    {
      num: '1.',
      title: 'Kewajiban Pinjam-Meminjam (0% Bunga & Denda) dan Jasa Penitipan & Perawatan Kendaraan (Acuan Huruf A.3 & B)',
      body: `Sesuai Huruf A angka 3 perjanjian awal, pinjaman pokok sebesar ${formatRupiah(
        unit.nominal_pokok
      )} diberikan tanpa bunga dan tanpa denda keterlambatan (0%), sehingga Pihak Peminjam wajib mengembalikan pokok pinjaman sesuai nominal yang diterima. Adapun sesuai Huruf B angka 1, biaya jasa penitipan/pengelolaan ditetapkan dengan skema: (a) untuk kendaraan roda dua / motor sebesar Rp15.000/hari (nominal pinjaman di bawah Rp3.000.000) dan Rp20.000/hari (nominal pinjaman Rp3.000.000 ke atas); serta (b) untuk kendaraan roda empat / mobil sebesar Rp20.000/hari per kelipatan Rp4.000.000 dari nominal pinjaman (contoh: pinjaman Rp20.000.000 setara dengan Rp100.000/hari) sesuai perhitungan kelipatan yang disepakati para pihak — yang pada unit kendaraan ini disepakati sebesar ${formatRupiah(
        unit.jasa_parkir
      )}/hari, terhitung sejak tanggal unit diserahkan/dicatat dan dibayarkan setiap 30 hari dari hari pertama berjalan. Sesuai Huruf B angka 3, selama Pihak Peminjam tetap melakukan pembayaran biaya jasa penitipan sesuai jadwal, perjanjian penitipan dapat terus berjalan tanpa pembatasan jangka waktu maksimal 90 hari, dan pelunasan pokok pinjaman beserta tunggakan biaya yang berjalan wajib diselesaikan oleh Pihak Peminjam. Melalui Somasi ini, Pihak Peminjam diperingatkan untuk segera melunasi total kewajiban sebesar ${formatRupiah(
        unit.total_penebusan
      )} atau membayar tunggakan jasa penitipan berjalan paling lambat ${config.batasHari} (${terbilangHari(
        config.batasHari
      )}) hari kalender sejak tanggal surat ini, yakni tanggal ${tglBatasIndo}.`,
    },
    {
      num: '2.',
      title: 'Pemberian Kuasa Menjual kepada Pihak Pemberi Pinjaman jika Terjadi Keterlambatan / Wanprestasi (Acuan Huruf C.1)',
      body: `Sesuai Huruf C angka 1 perjanjian awal, apabila Pihak Peminjam tidak melakukan pembayaran biaya jasa penitipan dan tidak terdapat pemasukan/konfirmasi maupun itikad baik dalam waktu 5 (lima) hari kalender sejak jatuh tempo atau melewati batas waktu Somasi tanggal ${tglBatasIndo} (termasuk apabila mengalami tunggakan tanpa pembayaran jasa parkir selama 90 hari berturut-turut setelah penyampaian pemberitahuan/somasi, senilai ${formatRupiah(
        unit.batas_nominal_lelang
      )}), maka berdasarkan Pasal 1238 dan Pasal 1243 KUHPerdata Pihak Peminjam dinyatakan lalai/wanprestasi. Dalam kondisi tersebut, Pihak Peminjam telah sepakat dan secara sah menurut hukum perdata (Pasal 1792 KUHPerdata) memberikan kuasa penuh kepada Pihak Pemberi Pinjaman (Pengelola MOTORKU) untuk melakukan penjualan atas kendaraan yang terparkir tersebut pada harga pasar yang wajar guna melunasi kewajiban. Tindakan penjualan tersebut murni pelaksanaan kuasa keperdataan sesuai perjanjian awal dari Pihak Peminjam sehingga tidak mengandung unsur tindak pidana apa pun bagi Pihak Pemberi Pinjaman.`,
    },
    {
      num: '3.',
      title: 'Jaminan Kepemilikan, Kesesuaian STNK-KTP, serta Penyelesaian BPKB Langsung dengan Pembeli (Acuan Huruf A.1, A.2 & C.2)',
      body: `Mengacu pada Huruf A angka 1 dan 2 perjanjian awal, Pihak Peminjam telah menjamin bahwa kendaraan merupakan milik pribadi yang sah, bebas sengketa, bukan barang operan pihak lain, serta tidak sedang terikat perjanjian pembiayaan/kredit (leasing) atau blokir, dan telah memperlihatkan BPKB asli sebagai bukti kepemilikan saat transaksi sementara STNK asli tetap dipegang oleh Pihak Peminjam (dan apabila BPKB hilang atau tidak dapat ditampilkan, identitas pada STNK wajib segaris/sama dengan KTP asli Pihak Peminjam beserta keterangan pendukung yang sah). Sesuai Huruf C angka 2 perjanjian awal, terkait ${config.catatanKelengkapanSurat}, Pihak Peminjam sepakat untuk bernegosiasi dan menyelesaikannya secara langsung dengan pihak pembeli unit mengenai pembayaran/penyerahan BPKB tersebut tanpa campur tangan, perantaraan harga, maupun jaminan dari Pihak Pemberi Pinjaman; Pihak Pemberi Pinjaman hanya memberikan kontak Pihak Peminjam kepada pembeli unit untuk keperluan negosiasi BPKB tersebut.`,
    },
    {
      num: '4.',
      title: 'Perhitungan Hasil Penjualan Kendaraan: Pengembalian Kelebihan atau Kewajiban Kekurangan (Acuan Huruf C.3)',
      body: `Sesuai Huruf C angka 3 perjanjian awal, hasil penjualan unit oleh Pihak Pemberi Pinjaman diperhitungkan terlebih dahulu untuk melunasi seluruh pokok pinjaman (0% bunga & denda) dan tunggakan biaya penitipan/perawatan yang sah. Apabila terdapat kelebihan dana dari hasil penjualan, sisa tersebut wajib dikembalikan kepada Pihak Peminjam; sebaliknya, apabila masih terdapat kekurangan, sisa kewajiban tersebut tetap menjadi tanggung jawab Pihak Peminjam sesuai kesepakatan.`,
    },
  ];

  for (const clause of clauses) {
    ensureSpace(26);
    doc.setFont('times', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(15, 23, 42);
    doc.text(clause.num, marginX, y);
    writeParagraph(clause.title, { fontSize: 10, lineHeight: 4.8, bold: true, indent: 6 });
    y += 1.2;
    writeParagraph(clause.body, { fontSize: 9.8, lineHeight: 4.7, indent: 6, justify: true });
    y += 3.2;
  }

  // ===== REKENING PEMBAYARAN =====
  ensureSpace(19);
  doc.setFillColor(254, 249, 195);
  doc.setDrawColor(217, 119, 6);
  doc.setLineWidth(0.35);
  doc.rect(marginX, y, contentWidth, 14, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.8);
  doc.setTextColor(120, 53, 15);
  doc.text('PEMBAYARAN RESMI PELUNASAN / JASA PARKIR HANYA MELALUI REKENING:', marginX + 4.5, y + 5.2);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.2);
  doc.setTextColor(15, 23, 42);
  doc.text('BANK BCA  2410037249   a/n   Badru Tammam', marginX + 4.5, y + 10.6);
  y += 18.5;

  // ===== PENUTUP & TANDA TANGAN =====
  ensureSpace(52);
  writeParagraph(
    'Demikian Surat Somasi / Peringatan Hukum ini disampaikan secara resmi untuk dapat dilaksanakan sebagaimana mestinya dan guna menghindari konsekuensi hukum maupun pelaksanaan penjualan unit kendaraan berdasarkan kuasa sesuai perjanjian awal.',
    { fontSize: 10, lineHeight: 4.9, justify: true }
  );
  y += 6;

  ensureSpace(38);
  const signX = pageWidth - marginX - 56;
  doc.setFont('times', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(15, 23, 42);
  doc.text(`${config.kotaSurat || 'Jakarta'}, ${tglSuratIndo}`, signX, y);
  y += 4.8;
  doc.text('Hormat kami,', signX, y);
  y += 4.8;
  doc.setFont('times', 'bold');
  doc.text(config.jabatanPengelola || 'Pengelola MOTORKU', signX, y);

  if (signatureAsset) {
    const sigHeight = 20;
    const sigWidth = sigHeight * signatureAsset.aspectRatio;
    doc.addImage(signatureAsset.dataUrl, 'PNG', signX + 5, y + 2, sigWidth, sigHeight);
  }

  y += 24;
  doc.setFont('times', 'bold');
  doc.setFontSize(10);
  doc.text(config.namaPengelola || 'Badru Tammam', signX, y);

  const safeName = unit.nama_pemilik.replace(/[^a-zA-Z0-9]+/g, '_').replace(/^_|_$/g, '');
  const safeNopol = unit.nopol.replace(/[^a-zA-Z0-9]+/g, '_').replace(/^_|_$/g, '');
  const fileName = `Surat_Somasi_${config.level}_${safeNopol}_${safeName}.pdf`;
  const blob = doc.output('blob');

  return { blob, fileName };
}
