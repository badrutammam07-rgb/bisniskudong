export type PemilikDana = 'Pribadi' | 'Mamah' | 'Pecel' | string;

export type UnitStatus = 'Parkir' | 'Lelang' | 'Lunas';

export type KategoriTempo = 'H-0' | 'H-1' | 'H-2' | 'Lewat' | 'Aman' | 'Lunas';

export type TempoFilter = 'semua' | 'H-0' | 'H-1' | 'H-2' | 'lewat';

export interface PaymentEntry {
  id: string;
  tanggal: string; // YYYY-MM-DD
  jumlah: number;
  catatan?: string;
}

export type ExpenseCategory = 'Bensin' | 'Service' | string;

export interface ExpenseEntry {
  id: string;
  kategori: ExpenseCategory; // Dropdown: 'Bensin' | 'Service'
  tanggal: string; // YYYY-MM-DD
  nominal: number; // Nominal pengeluaran (Rp)
  catatan?: string; // Catatan tambahan (misal: Pertalite 3 liter, Ganti oli)
}

export interface Penggadai {
  id: string;
  nama: string; // HURUF BESAR SEMUA
  nik: string;
  alamat: string;
  no_whatsapp: string;
  created_at: string;
  updated_at: string;
}

export interface MotorUnit {
  id: string;
  no_struk: string;
  tanggal_masuk: string; // YYYY-MM-DD
  jenis_motor: string;
  nama_pemilik: string; // Nama Penggadai (HURUF BESAR SEMUA)
  nik?: string; // NIK KTP Penggadai
  alamat?: string; // Alamat Penggadai
  no_whatsapp: string;
  tahun: number;
  nopol: string;
  jasa_parkir: number; // tarif per hari (e.g. 5000)
  nominal_pokok: number; // pokok uang muka / pinjaman
  pemilik_dana: PemilikDana;
  pemasukan_detail: PaymentEntry[];
  pengeluaran_detail?: ExpenseEntry[]; // Daftar pengeluaran unit (Bensin, Service, dll)
  status: UnitStatus;
  tanggal_jatuh_tempo?: string; // YYYY-MM-DD (opsional, jika kosong dihitung otomatis 30 hari dari pembayaran terakhir / masuk)
  status_manual?: boolean;
  tanggal_lunas?: string | null; // ISO timestamp when marked Lunas
  catatan?: string;
  created_at: string;
  updated_at: string;
}

export interface ComputedMotorUnit extends MotorUnit {
  jumlah_hari: number;
  total_jasa_parkir: number;
  total_pemasukan: number;
  total_pengeluaran: number; // Total akumulasi pengeluaran unit (bensin, service)
  pengeluaran_detail: ExpenseEntry[];
  jasa_parkir_belum_bayar: number;
  batas_nominal_lelang: number; // 90 * jasa_parkir
  total_penebusan: number; // nominal_pokok + jasa_parkir_belum_bayar + total_pengeluaran
  hari_tanpa_pemasukan: number;
  is_lelang_otomatis: boolean;
  is_expired_lunas: boolean; // true if lunas > 7 days ago (data transaksi dihapus otomatis)
  sisa_hari_lunas_hapus: number; // sisa hari (0-7) sebelum data transaksi dihapus permanen
  display_status: UnitStatus;
  tanggal_jatuh_tempo: string; // YYYY-MM-DD
  sisa_hari_jatuh_tempo: number; // negatif jika sudah lewat
  kategori_tempo: KategoriTempo;
}

export type StatusFilter = 'aktif' | 'semua' | 'Parkir' | 'Lelang' | 'Lunas' | 'arsip_lunas';
