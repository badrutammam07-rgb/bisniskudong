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
      'BPKB asli dan/atau kelengkapan surat sah kendaraan lainnya yang belum diserahkan pada saat penitipan unit',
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
    return 'Somasi I / Teguran Hukum Pertama Kewajiban Pelunasan atau Pembayaran Tunggakan Jasa Parkir & Pemberitahuan Ketentuan Lelang serta Penyerahan BPKB/Surat Kendaraan';
  }
  if (level === 'II') {
    return 'Somasi II / Teguran Hukum Kedua Kewajiban Pelunasan atau Pembayaran Tunggakan Jasa Parkir & Pemberitahuan Ketentuan Lelang serta Penyerahan BPKB/Surat Kendaraan';
  }
  return 'Somasi Terakhir / Peringatan Final Sebelum Pelaksanaan Lelang Unit & Kewajiban Penyerahan BPKB/Surat Kendaraan kepada Pembeli Lelang';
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
Bersama pesan ini kami sampaikan *Surat Somasi Resmi (terlampir dalam file PDF)* terkait kewajiban perjanjian penitipan/gadai unit kendaraan bermotor sebagai berikut:

• *No. Struk:* ${unit.no_struk || '-'}
• *Unit Motor:* ${unit.jenis_motor} (${unit.tahun})
• *Nomor Polisi:* ${unit.nopol}
• *Tanggal Masuk:* ${tglMasukIndo} (${unit.jumlah_hari} Hari)
• *Status Unit Saat Ini:* ${unit.display_status.toUpperCase()}

*Rincian Kewajiban Finansial:*
• Pinjaman Pokok: ${formatRupiah(unit.nominal_pokok)}
• Total Jasa Parkir (${unit.jumlah_hari} hr): ${formatRupiah(unit.total_jasa_parkir)}
• Sudah Dibayarkan: -${formatRupiah(unit.total_pemasukan)}
• *Sisa Jasa Parkir Belum Bayar:* ${formatRupiah(unit.jasa_parkir_belum_bayar)}${
    unit.total_pengeluaran > 0
      ? `\n• Biaya Pengeluaran Unit (Bensin/Service): +${formatRupiah(unit.total_pengeluaran)}`
      : ''
  }
• *TOTAL KEWAJIBAN PENEBUSAN:* *${formatRupiah(unit.total_penebusan)}*

*PERINGATAN HUKUM & KETENTUAN LELANG:*
1. Anda diperingatkan untuk segera melakukan *pelunasan penuh* atau *pembayaran tunggakan jasa parkir* selambat-lambatnya *${config.batasHari} (${terbilangHari(config.batasHari)}) hari kalender*, yaitu paling lambat tanggal *${tglBatasIndo}*.
2. Apabila hingga batas waktu tersebut kewajiban tidak dipenuhi, maka berdasarkan ketentuan perjanjian dan Pasal 1238 KUHPerdata Anda dinyatakan wanprestasi dan unit akan *dilelang/dijual sesuai ketentuan* (apabila tunggakan jasa parkir melampaui batas 90 hari / ${formatRupiah(unit.batas_nominal_lelang)}).
3. *Kewajiban Penyerahan BPKB & Surat Kurang:* Apabila unit telah masuk tahap atau terjual dalam lelang, maka *BPKB asli maupun surat-surat kendaraan yang masih kurang WAJIB diserahkan oleh Penggadai kepada Pembeli unit lelang* melalui mekanisme *negosiasi harga yang disepakati langsung antara Penggadai dengan Pembeli unit lelang tersebut*.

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
export function generateSomasiPdfBlob(
  unit: ComputedMotorUnit,
  config: SomasiConfig,
  overrideWaNumber?: string
): { blob: Blob; fileName: string } {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
    compress: true,
  });

  const pageWidth = doc.internal.pageSize.getWidth(); // 210mm
  const pageHeight = doc.internal.pageSize.getHeight(); // 297mm
  const marginX = 18;
  const contentWidth = pageWidth - marginX * 2; // 174mm
  const bottomLimit = pageHeight - 18;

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
      y += 4;
      doc.setDrawColor(203, 213, 225);
      doc.setLineWidth(0.3);
      doc.line(marginX, y, pageWidth - marginX, y);
      y += 7;
      doc.setTextColor(15, 23, 42);
    }
  };

  const writeParagraph = (
    text: string,
    opts?: { fontSize?: number; lineHeight?: number; bold?: boolean; italic?: boolean; indent?: number; color?: [number, number, number] }
  ) => {
    const fontSize = opts?.fontSize ?? 9.8;
    const lineHeight = opts?.lineHeight ?? 4.6;
    const indent = opts?.indent ?? 0;
    const style = opts?.bold && opts?.italic ? 'bolditalic' : opts?.bold ? 'bold' : opts?.italic ? 'italic' : 'normal';
    doc.setFont('times', style);
    doc.setFontSize(fontSize);
    if (opts?.color) {
      doc.setTextColor(opts.color[0], opts.color[1], opts.color[2]);
    } else {
      doc.setTextColor(15, 23, 42);
    }

    const lines = doc.splitTextToSize(text, contentWidth - indent) as string[];
    ensureSpace(lines.length * lineHeight + 1.5);
    doc.text(lines, marginX + indent, y);
    y += lines.length * lineHeight;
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
  doc.setFontSize(15);
  doc.setTextColor(15, 23, 42);
  doc.text('MOTORKU', pageWidth / 2, y, { align: 'center' });
  y += 5;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(51, 65, 85);
  doc.text('UNIT PENGELOLAAN PENITIPAN, PARKIR & PEMBIAYAAN GADAI KENDARAAN BERMOTOR', pageWidth / 2, y, {
    align: 'center',
  });
  y += 4.2;

  doc.setFont('times', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(71, 85, 105);
  doc.text('Administrasi & Pembayaran Resmi: Bank BCA 2410037249 a/n Badru Tammam', pageWidth / 2, y, {
    align: 'center',
  });
  y += 3.5;

  // Double horizontal rule (Kop Surat)
  doc.setDrawColor(15, 23, 42);
  doc.setLineWidth(0.9);
  doc.line(marginX, y, pageWidth - marginX, y);
  y += 1.1;
  doc.setLineWidth(0.3);
  doc.line(marginX, y, pageWidth - marginX, y);
  y += 6;

  // ===== JUDUL SOMASI =====
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11.5);
  doc.setTextColor(153, 27, 27); // Deep legal crimson
  doc.text(titleLabel, pageWidth / 2, y, { align: 'center' });
  y += 6.5;

  // ===== NOMOR, SIFAT, LAMPIRAN, PERIHAL & TANGGAL =====
  doc.setFont('times', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(15, 23, 42);
  doc.text(`${config.kotaSurat || 'Jakarta'}, ${tglSuratIndo}`, pageWidth - marginX, y, { align: 'right' });

  const metaRows: Array<[string, string]> = [
    ['Nomor', `: ${config.nomorSurat}`],
    ['Sifat', ': PENTING & SEGERA'],
    ['Lampiran', ': 1 (Satu) Berkas Rincian Kewajiban'],
  ];

  for (const [label, val] of metaRows) {
    doc.setFont('times', 'normal');
    doc.text(label, marginX, y);
    doc.setFont('times', label === 'Sifat' ? 'bold' : 'normal');
    doc.text(val, marginX + 22, y);
    y += 4.6;
  }

  doc.setFont('times', 'normal');
  doc.text('Perihal', marginX, y);
  doc.setFont('times', 'bold');
  const perihalLines = doc.splitTextToSize(`: ${perihalText}`, contentWidth - 22) as string[];
  doc.text(perihalLines, marginX + 22, y);
  y += perihalLines.length * 4.5 + 3.5;

  // ===== PENERIMA SURAT =====
  doc.setFont('times', 'normal');
  doc.setFontSize(9.8);
  doc.text('Kepada Yth.', marginX, y);
  y += 4.5;
  doc.setFont('times', 'bold');
  doc.text(`Sdr./Sdri. ${unit.nama_pemilik}`, marginX, y);
  y += 4.5;
  doc.setFont('times', 'normal');
  if (unit.nik) {
    doc.text(`NIK: ${unit.nik}`, marginX, y);
    y += 4.3;
  }
  if (unit.alamat) {
    const addrLines = doc.splitTextToSize(`Alamat: ${unit.alamat}`, contentWidth) as string[];
    doc.text(addrLines, marginX, y);
    y += addrLines.length * 4.3;
  }
  doc.text(`No. WhatsApp / Telepon: ${waDisplay}`, marginX, y);
  y += 4.5;
  doc.text('Di Tempat', marginX, y);
  y += 6.5;

  // ===== PEMBUKAAN & DASAR HUKUM =====
  writeParagraph('Dengan hormat,', { bold: true });
  y += 2;

  writeParagraph(
    `Berdasarkan perjanjian penitipan, jasa parkir, dan pembiayaan gadai kendaraan bermotor yang telah disepakati antara Pengelola MOTORKU dengan Saudara/i (Nomor Struk/Registrasi: ${
      unit.no_struk || '-'
    }) tertanggal ${tglMasukIndo}, yang memiliki kekuatan hukum mengikat sebagai undang-undang bagi para pihak sesuai Pasal 1338 Kitab Undang-Undang Hukum Perdata (KUHPerdata) juncto ketentuan hukum jaminan gadai (Pasal 1150 s.d. Pasal 1156 KUHPerdata), bersama ini kami menyampaikan peringatan hukum resmi atas objek kendaraan bermotor:`,
    { fontSize: 9.6, lineHeight: 4.5 }
  );
  y += 2.5;

  // ===== KOTAK IDENTITAS UNIT & RINCIAN KEWAJIBAN =====
  ensureSpace(49);
  const boxStartY = y;
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(148, 163, 184);
  doc.setLineWidth(0.35);

  const tableRows: Array<[string, string, boolean?]> = [
    ['Unit Kendaraan / Tahun', `${unit.jenis_motor} (${unit.tahun})`],
    ['Nomor Polisi (Nopol)', unit.nopol, true],
    ['Tanggal Masuk / Durasi Berjalan', `${tglMasukIndo} (${unit.jumlah_hari} Hari)`],
    ['Tarif & Total Jasa Parkir', `${formatRupiah(unit.jasa_parkir)}/hari  |  Total: ${formatRupiah(unit.total_jasa_parkir)}`],
    ['Total Pembayaran Masuk (Terbayar)', `-${formatRupiah(unit.total_pemasukan)}`],
    [
      'Tunggakan Jasa Parkir Belum Bayar',
      `${formatRupiah(unit.jasa_parkir_belum_bayar)} (Batas Lelang 90 Hari: ${formatRupiah(unit.batas_nominal_lelang)})`,
      true,
    ],
    ['Pinjaman Pokok', formatRupiah(unit.nominal_pokok)],
  ];

  if (unit.total_pengeluaran > 0) {
    tableRows.push([
      'Biaya Pengeluaran Unit (Bensin/Service)',
      `+${formatRupiah(unit.total_pengeluaran)} (digabungkan ke penebusan)`,
    ]);
  }
  tableRows.push(['TOTAL KEWAJIBAN PENEBUSAN PENUH', formatRupiah(unit.total_penebusan), true]);

  const rowHeight = 5.2;
  const boxHeight = tableRows.length * rowHeight + 4;
  doc.rect(marginX, boxStartY, contentWidth, boxHeight, 'FD');

  let rowY = boxStartY + 4.8;
  tableRows.forEach(([k, v, highlight], idx) => {
    const isLast = idx === tableRows.length - 1;
    if (isLast) {
      doc.setDrawColor(148, 163, 184);
      doc.setLineWidth(0.3);
      doc.line(marginX + 2, rowY - 3.6, pageWidth - marginX - 2, rowY - 3.6);
    }
    doc.setFont('helvetica', highlight || isLast ? 'bold' : 'normal');
    doc.setFontSize(isLast ? 9.2 : 8.5);
    doc.setTextColor(isLast ? 153 : 51, isLast ? 27 : 65, isLast ? 27 : 85);
    doc.text(k, marginX + 3.5, rowY);

    doc.setFont('helvetica', highlight || isLast ? 'bold' : 'normal');
    doc.setTextColor(isLast ? 153 : 15, isLast ? 27 : 23, isLast ? 27 : 42);
    doc.text(v, pageWidth - marginX - 3.5, rowY, { align: 'right' });
    rowY += rowHeight;
  });

  y = boxStartY + boxHeight + 4.5;

  // ===== POKOK PERINGATAN HUKUM (SOMASI) =====
  writeParagraph(
    'Bahwa hingga diterbitkannya Surat Somasi ini, Saudara/i tercatat memiliki tunggakan kewajiban jasa parkir dan/atau belum menyelesaikan pelunasan penebusan unit kendaraan tersebut. Oleh karena itu, melalui surat ini kami memberikan PERINGATAN TEGAS (SOMASI) dengan ketentuan sebagai berikut:',
    { fontSize: 9.6, lineHeight: 4.5 }
  );
  y += 2.5;

  const clauses: Array<{ title: string; body: string }> = [
    {
      title: '1. Batas Waktu Pelunasan atau Pembayaran Jasa Parkir',
      body: `Saudara/i diperingatkan untuk segera melakukan pelunasan seluruh total kewajiban penebusan sebesar ${formatRupiah(
        unit.total_penebusan
      )} atau sekurang-kurangnya melakukan pembayaran tunggakan jasa parkir berjalan selambat-lambatnya dalam jangka waktu ${
        config.batasHari
      } (${terbilangHari(config.batasHari)}) hari kalender terhitung sejak tanggal surat ini, yakni paling lambat tanggal ${tglBatasIndo}.`,
    },
    {
      title: '2. Pernyataan Wanprestasi & Hak Eksekusi Lelang Unit Sesuai Ketentuan',
      body: `Apabila hingga batas waktu tanggal ${tglBatasIndo} tersebut Saudara/i tidak memenuhi kewajiban pembayaran atau tidak menunjukkan itikad baik penyelesaian, maka berdasarkan Pasal 1238 dan Pasal 1243 KUHPerdata Saudara/i dinyatakan sah berada dalam keadaan lalai/wanprestasi. Sesuai ketentuan perjanjian penitipan/gadai (khususnya apabila tunggakan jasa parkir melebihi ambang batas 90 hari sebesar ${formatRupiah(
        unit.batas_nominal_lelang
      )}), Pengelola MOTORKU berhak penuh melakukan penjualan atau lelang unit kendaraan tersebut guna menutup pinjaman pokok, tunggakan jasa parkir, serta biaya pengeluaran/pemeliharaan yang timbul tanpa memerlukan persetujuan tambahan dari Saudara/i.`,
    },
    {
      title: '3. Kewajiban Hukum Penyerahan BPKB & Kelengkapan Surat kepada Pembeli Unit Lelang',
      body: `Apabila unit kendaraan dimaksud memasuki tahap lelang atau telah terjual kepada Pembeli lelang, sedangkan ${config.catatanKelengkapanSurat}, maka Saudara/i selaku Penggadai tetap berkewajiban secara hukum untuk menyerahkan BPKB asli dan seluruh kelengkapan surat kendaraan yang kurang tersebut secara langsung kepada Pembeli unit lelang. Penyerahan BPKB dan surat kendaraan tersebut dilaksanakan melalui mekanisme negosiasi harga yang wajar dan disepakati secara langsung antara Saudara/i (Penggadai) dengan Pembeli unit lelang yang bersangkutan, tanpa membebankan tuntutan maupun ganti rugi kepada Pengelola MOTORKU. Tindakan menahan, menyembunyikan, atau menolak menyerahkan dokumen sah kendaraan atas unit yang telah dieksekusi sesuai perjanjian dapat ditindaklanjuti melalui jalur hukum perdata maupun pidana sesuai peraturan perundang-undangan yang berlaku.`,
    },
  ];

  for (const clause of clauses) {
    ensureSpace(22);
    writeParagraph(clause.title, { fontSize: 9.6, lineHeight: 4.5, bold: true });
    y += 0.6;
    writeParagraph(clause.body, { fontSize: 9.4, lineHeight: 4.4, indent: 4 });
    y += 2.4;
  }

  // ===== REKENING PEMBAYARAN =====
  ensureSpace(16);
  doc.setFillColor(254, 249, 195);
  doc.setDrawColor(217, 119, 6);
  doc.setLineWidth(0.35);
  doc.rect(marginX, y, contentWidth, 12.5, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.8);
  doc.setTextColor(120, 53, 15);
  doc.text('PEMBAYARAN RESMI PELUNASAN / JASA PARKIR HANYA MELALUI REKENING:', marginX + 4, y + 4.8);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(15, 23, 42);
  doc.text('BANK BCA  2410037249   a/n   Badru Tammam', marginX + 4, y + 9.8);
  y += 16;

  // ===== PENUTUP & TANDA TANGAN =====
  ensureSpace(34);
  writeParagraph(
    'Demikian Surat Somasi / Peringatan Hukum ini disampaikan secara resmi untuk dapat dilaksanakan sebagaimana mestinya dan guna menghindari konsekuensi hukum maupun pelaksanaan lelang unit kendaraan.',
    { fontSize: 9.5, lineHeight: 4.4 }
  );
  y += 5;

  const signX = pageWidth - marginX - 58;
  doc.setFont('times', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(15, 23, 42);
  doc.text(`${config.kotaSurat || 'Jakarta'}, ${tglSuratIndo}`, signX, y);
  y += 4.5;
  doc.text('Hormat kami,', signX, y);
  y += 4.5;
  doc.setFont('times', 'bold');
  doc.text(config.jabatanPengelola || 'Pengelola MOTORKU', signX, y);
  y += 15;
  doc.text(config.namaPengelola || 'Badru Tammam', signX, y);
  doc.setDrawColor(15, 23, 42);
  doc.setLineWidth(0.3);
  doc.line(signX, y + 1, signX + 52, y + 1);

  const safeName = unit.nama_pemilik.replace(/[^a-zA-Z0-9]+/g, '_').replace(/^_|_$/g, '');
  const safeNopol = unit.nopol.replace(/[^a-zA-Z0-9]+/g, '_').replace(/^_|_$/g, '');
  const fileName = `Surat_Somasi_${config.level}_${safeNopol}_${safeName}.pdf`;
  const blob = doc.output('blob');

  return { blob, fileName };
}
