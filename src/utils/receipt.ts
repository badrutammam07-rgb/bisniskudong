import { ComputedMotorUnit } from '../types/motor';
import { cleanWhatsAppNumber, formatDateIndo, formatRupiah } from './calculations';

/**
 * Generate official receipt text for WhatsApp.
 * CATATAN PENTING SESUAI ATURAN:
 * Menginfokan:
 * - Nama pemilik
 * - Jenis motor & tahun
 * - Nopol
 * - Tanggal masuk & jumlah hari
 * - JASA PARKIR HARIAN YANG TELAH DITENTUKAN (e.g. Rp 5.000 / hari)
 * - Jumlah pokok
 * - Total jasa parkir (jumlah hari x jasa parkir)
 * - Pemasukan yang sudah dibayarkan
 * - Jasa parkir yang belum dibayarkan (total jasa parkir - pemasukan)
 * - Total penembusan jika ingin ditebus (nominal pokok + jasa parkir yang belum dibayarkan)
 * TANPA mengirimkan pemilik modal.
 */
export function generateWhatsAppReceiptText(unit: ComputedMotorUnit): string {
  const tglMasuk = formatDateIndo(unit.tanggal_masuk);
  const tglCetak = formatDateIndo(new Date().toISOString().slice(0, 10));

  const sortedPayments = [...(unit.pemasukan_detail || [])].sort(
    (a, b) => new Date(a.tanggal).getTime() - new Date(b.tanggal).getTime()
  );
  const paymentLines =
    sortedPayments.length > 0
      ? sortedPayments
          .map(
            (p, idx) =>
              `   ${idx + 1}. ${formatDateIndo(p.tanggal)}: ${formatRupiah(p.jumlah)}${
                p.catatan && p.catatan !== 'Pembayaran jasa parkir' ? ` (${p.catatan})` : ''
              }`
          )
          .join('\n')
      : '   - Belum ada pembayaran masuk';

  const text = `*MOTORKU - STRUK PENITIPAN & PINJAM MEMINJAM*
No. Struk: ${unit.no_struk || '-'}
Tanggal: ${tglCetak}

Kepada Yth.
*Nama Peminjam:* ${unit.nama_pemilik}
${unit.nik ? `*NIK:* ${unit.nik}\n` : ''}${unit.alamat ? `*Alamat:* ${unit.alamat}\n` : ''}
*DETAIL KENDARAAN:*
- Jenis Motor: ${unit.jenis_motor} (${unit.tahun})
- Nopol: ${unit.nopol}
- Tanggal Masuk: ${tglMasuk}
- Jumlah Hari: ${unit.jumlah_hari} Hari
- Tarif Jasa Parkir Harian: ${formatRupiah(unit.jasa_parkir)} / hari

*RINCIAN BIAYA & ADMINISTRASI:*
1. Jumlah Pokok: ${formatRupiah(unit.nominal_pokok)}
2. Jasa Parkir Harian: ${formatRupiah(unit.jasa_parkir)} / hari
3. Total Jasa Parkir (${unit.jumlah_hari} hari x ${formatRupiah(unit.jasa_parkir)}): ${formatRupiah(unit.total_jasa_parkir)}
4. Total Pemasukan / Terbayar (${sortedPayments.length}x): ${formatRupiah(unit.total_pemasukan)}
   *Rincian Tanggal Pemasukan Jasa Parkir:*
${paymentLines}
5. Jasa Parkir Belum Dibayarkan: ${formatRupiah(unit.jasa_parkir_belum_bayar)}${
    unit.total_pengeluaran > 0
      ? `\n6. Biaya Pengeluaran (Bensin/Service): +${formatRupiah(unit.total_pengeluaran)}`
      : ''
  }

================================
*TOTAL PENEBUSAN:* ${formatRupiah(unit.total_penebusan)}
*(Nominal Pokok + Sisa Jasa Parkir${unit.total_pengeluaran > 0 ? ' + Pengeluaran' : ''})*
================================

*Status Unit:* ${unit.display_status.toUpperCase()}

segera lakukan pembayaran ke
BCA 2410037249
a/n Badru Tammam`;

  return text;
}

/**
 * Buat URL WhatsApp langsung
 */
export function generateWhatsAppLink(unit: ComputedMotorUnit): string {
  const phone = cleanWhatsAppNumber(unit.no_whatsapp);
  const message = generateWhatsAppReceiptText(unit);
  const encoded = encodeURIComponent(message);
  
  if (phone) {
    return `https://wa.me/${phone}?text=${encoded}`;
  }
  return `https://wa.me/?text=${encoded}`;
}
