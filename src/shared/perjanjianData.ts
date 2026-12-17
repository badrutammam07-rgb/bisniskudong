export interface PerjanjianItem {
  num: string;
  text: string;
  subItems?: string[];
  closingText?: string;
}

export interface PerjanjianSection {
  code: string;
  title: string;
  items: PerjanjianItem[];
}

export const PUBLIC_PERJANJIAN_PATH = '/dokumen/surat-perjanjian';
export const PUBLIC_PERJANJIAN_PDF_API = '/api/public/perjanjian.pdf';

export const PERJANJIAN_TITLE = 'SURAT PERJANJIAN PINJAM-MEMINJAM & PENITIPAN KENDARAAN';

export const PERJANJIAN_SECTIONS: PerjanjianSection[] = [
  {
    code: 'A',
    title: 'Ketentuan Pinjam-Meminjam (0% Bunga & Denda)',
    items: [
      {
        num: '1.',
        text: 'Pihak Peminjam menjamin bahwa kendaraan yang menjadi objek perjanjian adalah milik pribadi yang sah, bebas dari sengketa, bukan barang operan pihak lain, serta tidak sedang terikat perjanjian pembiayaan/kredit (leasing) atau blokir.',
      },
      {
        num: '2.',
        text: 'Pihak Peminjam wajib memperlihatkan/menampilkan BPKB asli sebagai bukti kepemilikan saat transaksi berlangsung, sedangkan STNK asli tetap dipegang oleh Pihak Peminjam, serta unit/dokumen yang disepakati dicatat sesuai berita acara serah terima. Apabila BPKB hilang atau tidak dapat ditampilkan, maka untuk membuktikan kesesuaian identitas kepemilikan wajib segaris/sama antara nama yang tercantum pada STNK dengan KTP asli Pihak Peminjam (serta melampirkan keterangan pendukung yang sah sesuai kondisi berkas).',
      },
      {
        num: '3.',
        text: 'Pinjaman pokok diberikan tanpa bunga dan tanpa denda keterlambatan (0%), sehingga Pihak Peminjam wajib mengembalikan pokok pinjaman sesuai dengan nominal yang diterima.',
      },
    ],
  },
  {
    code: 'B',
    title: 'Ketentuan Jasa Penitipan & Perawatan Kendaraan',
    items: [
      {
        num: '1.',
        text: 'Biaya awal (cuci/steam dan pemanasan mesin selama ada bensin) sebesar Rp100.000 dibayarkan 1 (satu) kali di awal masa penitipan.',
      },
      {
        num: '2.',
        text: 'Biaya jasa penitipan/pengelolaan ditetapkan dengan skema sebagai berikut:',
        subItems: [
          'Untuk kendaraan roda dua / motor: sebesar Rp15.000/hari (nominal pinjaman di bawah Rp3.000.000) dan Rp20.000/hari (nominal pinjaman Rp3.000.000 ke atas).',
          'Untuk kendaraan roda empat / mobil: sebesar Rp20.000/hari per kelipatan Rp4.000.000 dari nominal pinjaman (contoh: pinjaman Rp20.000.000 setara dengan Rp100.000/hari), dengan perhitungan kelipatan yang disepakati para pihak.',
        ],
        closingText:
          'Seluruh tarif tersebut terhitung sejak tanggal unit diserahkan/dicatat dan dibayarkan setiap 30 hari dari hari pertama berjalan.',
      },
      {
        num: '3.',
        text: 'Selama Pihak Peminjam tetap melakukan pembayaran biaya jasa penitipan sesuai jadwal, perjanjian penitipan dapat terus berjalan tanpa pembatasan jangka waktu maksimal 90 hari, dan pelunasan pokok pinjaman beserta tunggakan biaya yang berjalan wajib diselesaikan oleh Pihak Peminjam.',
      },
    ],
  },
  {
    code: 'C',
    title: 'Penyelesaian Jika Terjadi Keterlambatan / Wanprestasi',
    items: [
      {
        num: '1.',
        text: 'Apabila Pihak Peminjam tidak melakukan pembayaran biaya jasa penitipan dan tidak terdapat pemasukan/konfirmasi maupun itikad baik dalam waktu 5 (lima) hari kalender sejak jatuh tempo (atau mengalami tunggakan tanpa pembayaran jasa parkir selama 90 hari berturut-turut setelah penyampaian pemberitahuan/somasi), Pihak Peminjam sepakat dan memberikan kuasa kepada Pihak Pemberi Pinjaman untuk melakukan penjualan atas kendaraan tersebut pada harga pasar yang wajar guna melunasi kewajiban.',
      },
      {
        num: '2.',
        text: 'Terkait BPKB asli (maupun pengurusan/penyelesaian dokumen kepemilikan apabila BPKB hilang/belum ada), Pihak Peminjam sepakat untuk bernegosiasi dan menyelesaikannya secara langsung dengan pihak pembeli unit mengenai pembayaran/penyerahan BPKB tersebut tanpa campur tangan, perantaraan harga, maupun jaminan dari Pihak Pemberi Pinjaman; Pihak Pemberi Pinjaman hanya memberikan kontak Pihak Peminjam kepada pembeli unit untuk keperluan negosiasi BPKB tersebut.',
      },
      {
        num: '3.',
        text: 'Hasil penjualan unit oleh Pihak Pemberi Pinjaman diperhitungkan terlebih dahulu untuk melunasi seluruh pokok pinjaman dan tunggakan biaya penitipan/perawatan yang sah.',
      },
    ],
  },
];

export const PERJANJIAN_CLOSING =
  'Dengan menyetujui ketentuan ini, Peminjam bersedia menyerahkan identitas untuk keperluan pendataan dan administrasi lebih lanjut bersama bukti serah terima dana.';
