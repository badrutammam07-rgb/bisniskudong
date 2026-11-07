import React, { useState, useEffect } from 'react';
import { ComputedMotorUnit, PaymentEntry, ExpenseEntry, ExpenseCategory } from '../types/motor';
import { formatDateIndo, formatRupiah, formatNominalInput, parseNominalInput } from '../utils/calculations';
import {
  X,
  Plus,
  Trash2,
  Calendar,
  DollarSign,
  Receipt,
  CheckCircle,
  Fuel,
  Wrench,
  AlertCircle,
  TrendingDown,
  TrendingUp,
  Tag,
} from 'lucide-react';

interface PaymentModalProps {
  unit: ComputedMotorUnit | null;
  isOpen: boolean;
  onClose: () => void;
  onUpdatePayments: (unitId: string, payments: PaymentEntry[]) => void;
  onUpdateExpenses: (unitId: string, expenses: ExpenseEntry[]) => void;
  initialTab?: 'pemasukan' | 'pengeluaran';
}

export const PaymentModal: React.FC<PaymentModalProps> = ({
  unit,
  isOpen,
  onClose,
  onUpdatePayments,
  onUpdateExpenses,
  initialTab = 'pemasukan',
}) => {
  const todayStr = new Date().toISOString().slice(0, 10);
  const [activeTab, setActiveTab] = useState<'pemasukan' | 'pengeluaran'>('pemasukan');

  // State untuk Pemasukan / Angsuran
  const [tanggalBayar, setTanggalBayar] = useState(todayStr);
  const [jumlahBayarText, setJumlahBayarText] = useState('50.000');
  const [catatanBayar, setCatatanBayar] = useState('');

  // State untuk Pengeluaran (Mode Dropdown: Bensin, Service)
  const [kategoriPengeluaran, setKategoriPengeluaran] = useState<ExpenseCategory>('Bensin');
  const [tanggalPengeluaran, setTanggalPengeluaran] = useState(todayStr);
  const [nominalPengeluaranText, setNominalPengeluaranText] = useState('30.000');
  const [catatanPengeluaran, setCatatanPengeluaran] = useState('');

  useEffect(() => {
    if (isOpen) {
      setActiveTab(initialTab);
      setTanggalBayar(todayStr);
      setTanggalPengeluaran(todayStr);
    }
  }, [isOpen, initialTab, todayStr]);

  if (!isOpen || !unit) return null;

  // Handler Tambah Pemasukan
  const handleAddPayment = (e: React.FormEvent) => {
    e.preventDefault();
    const parsedJumlah = parseNominalInput(jumlahBayarText);
    if (parsedJumlah <= 0) {
      alert('Masukkan nominal pemasukan yang valid.');
      return;
    }

    const newPayment: PaymentEntry = {
      id: 'pay-' + Date.now(),
      tanggal: tanggalBayar || todayStr,
      jumlah: parsedJumlah,
      catatan: catatanBayar.trim() || 'Pembayaran jasa parkir',
    };

    const currentList = unit.pemasukan_detail || [];
    const updated = [...currentList, newPayment];
    onUpdatePayments(unit.id, updated);

    setJumlahBayarText('');
    setCatatanBayar('');
  };

  // Handler Hapus Pemasukan
  const handleDeletePayment = (paymentId: string) => {
    if (!confirm('Hapus catatan pembayaran ini?')) return;
    const currentList = unit.pemasukan_detail || [];
    const updated = currentList.filter((p) => p.id !== paymentId);
    onUpdatePayments(unit.id, updated);
  };

  // Handler Tambah Pengeluaran (Bensin, Service)
  const handleAddExpense = (e: React.FormEvent) => {
    e.preventDefault();
    const parsedNominal = parseNominalInput(nominalPengeluaranText);
    if (parsedNominal <= 0) {
      alert('Masukkan nominal pengeluaran yang valid.');
      return;
    }

    const newExpense: ExpenseEntry = {
      id: 'exp-' + Date.now(),
      kategori: kategoriPengeluaran,
      tanggal: tanggalPengeluaran || todayStr,
      nominal: parsedNominal,
      catatan: catatanPengeluaran.trim() || `Pengeluaran ${kategoriPengeluaran}`,
    };

    const currentList = unit.pengeluaran_detail || [];
    const updated = [...currentList, newExpense];
    onUpdateExpenses(unit.id, updated);

    setNominalPengeluaranText('');
    setCatatanPengeluaran('');
  };

  // Handler Hapus Pengeluaran
  const handleDeleteExpense = (expenseId: string) => {
    if (!confirm('Hapus catatan pengeluaran ini? Nominal penebusan akan otomatis disesuaikan kembali.')) return;
    const currentList = unit.pengeluaran_detail || [];
    const updated = currentList.filter((exp) => exp.id !== expenseId);
    onUpdateExpenses(unit.id, updated);
  };

  const paymentsSorted = [...(unit.pemasukan_detail || [])].sort(
    (a, b) => new Date(b.tanggal).getTime() - new Date(a.tanggal).getTime()
  );

  const expensesSorted = [...(unit.pengeluaran_detail || [])].sort(
    (a, b) => new Date(b.tanggal).getTime() - new Date(a.tanggal).getTime()
  );

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/80 backdrop-blur-md overflow-y-auto">
      <div className="luxury-card bg-[#0d1424] border border-amber-500/30 rounded-2xl shadow-2xl w-full max-w-2xl my-6 sm:my-8 overflow-hidden text-slate-100 flex flex-col max-h-[94vh]">
        {/* Modal Header */}
        <div className="flex items-center justify-between px-5 sm:px-6 py-3.5 border-b border-slate-800 bg-slate-900/80 shrink-0">
          <div>
            <h2 className="text-sm sm:text-base font-bold text-white flex items-center gap-2">
              <Receipt className="w-4 h-4 text-amber-400" />
              <span className="gold-gradient-text">Keuangan Unit (Pemasukan &amp; Pengeluaran)</span>
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              <strong className="text-slate-200">{unit.nopol}</strong> &middot; {unit.jenis_motor} &mdash; <span className="text-amber-300 font-semibold">{unit.nama_pemilik}</span>
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-white hover:bg-slate-800 rounded-lg transition-colors cursor-pointer shrink-0"
            title="Tutup Modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Financial Progress Cards (4 Ringkasan Angka Utama) */}
        <div className="p-4 sm:p-5 pb-2 grid grid-cols-2 sm:grid-cols-4 gap-2.5 shrink-0 bg-slate-950/40 border-b border-slate-800/80">
          <div className="bg-slate-900/80 border border-slate-800 rounded-xl p-2.5 text-center">
            <span className="text-[10px] font-semibold text-slate-400 uppercase block tracking-wider">Total Jasa</span>
            <span className="text-xs sm:text-sm font-bold text-white font-mono-numbers block mt-0.5">
              {formatRupiah(unit.total_jasa_parkir)}
            </span>
            <span className="text-[10px] text-slate-500">({unit.jumlah_hari} hr)</span>
          </div>

          <div className="bg-emerald-950/40 border border-emerald-500/30 rounded-xl p-2.5 text-center">
            <span className="text-[10px] font-semibold text-emerald-300 uppercase block tracking-wider">Terbayar</span>
            <span className="text-xs sm:text-sm font-bold text-emerald-400 font-mono-numbers block mt-0.5">
              {formatRupiah(unit.total_pemasukan)}
            </span>
            <span className="text-[10px] text-emerald-500/80">({paymentsSorted.length}x bayar)</span>
          </div>

          <div className="bg-rose-950/30 border border-rose-500/30 rounded-xl p-2.5 text-center">
            <span className="text-[10px] font-semibold text-rose-300 uppercase block tracking-wider">Pengeluaran Unit</span>
            <span className="text-xs sm:text-sm font-bold text-rose-400 font-mono-numbers block mt-0.5">
              {formatRupiah(unit.total_pengeluaran)}
            </span>
            <span className="text-[10px] text-rose-400/80">({expensesSorted.length}x bensin/srv)</span>
          </div>

          <div className="bg-amber-950/35 border border-amber-500/40 rounded-xl p-2.5 text-center shadow-xs">
            <span className="text-[10px] font-bold text-amber-300 uppercase block tracking-wider">Total Penebusan</span>
            <span className="text-xs sm:text-sm font-black gold-gradient-text font-mono-numbers block mt-0.5">
              {formatRupiah(unit.total_penebusan)}
            </span>
            <span className="text-[10px] text-amber-400/80">(Pokok+Sisa+Pengeluaran)</span>
          </div>
        </div>

        {/* Tab Selector */}
        <div className="px-5 pt-3 border-b border-slate-800 bg-slate-900/40 flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setActiveTab('pemasukan')}
            className={`flex items-center gap-2 px-4 py-2 text-xs font-bold rounded-t-lg transition-all border-b-2 cursor-pointer ${
              activeTab === 'pemasukan'
                ? 'border-emerald-400 text-emerald-300 bg-emerald-950/30'
                : 'border-transparent text-slate-400 hover:text-slate-200 hover:bg-slate-800/40'
            }`}
          >
            <TrendingDown className="w-3.5 h-3.5 text-emerald-400" />
            <span>Pemasukan / Angsuran ({paymentsSorted.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('pengeluaran')}
            className={`flex items-center gap-2 px-4 py-2 text-xs font-bold rounded-t-lg transition-all border-b-2 cursor-pointer ${
              activeTab === 'pengeluaran'
                ? 'border-rose-400 text-rose-300 bg-rose-950/30'
                : 'border-transparent text-slate-400 hover:text-slate-200 hover:bg-slate-800/40'
            }`}
          >
            <TrendingUp className="w-3.5 h-3.5 text-rose-400" />
            <span>List Pengeluaran (Bensin, Service) ({expensesSorted.length})</span>
            {unit.total_pengeluaran > 0 && (
              <span className="ml-1 px-1.5 py-0.2 bg-rose-500/30 text-rose-300 rounded text-[10px] font-mono-numbers">
                {formatRupiah(unit.total_pengeluaran)}
              </span>
            )}
          </button>
        </div>

        {/* Modal Scrollable Body */}
        <div className="p-4 sm:p-6 overflow-y-auto space-y-4">
          {/* TAB 1: PEMASUKAN / ANGSURAN */}
          {activeTab === 'pemasukan' && (
            <div className="space-y-4 animate-fadeIn">
              {/* Form Input Pemasukan */}
              <form onSubmit={handleAddPayment} className="bg-slate-900/90 border border-emerald-500/20 rounded-xl p-4 space-y-3">
                <div className="text-xs font-bold text-slate-200 flex items-center justify-between">
                  <span className="flex items-center gap-1.5 text-emerald-300">
                    <Plus className="w-3.5 h-3.5" />
                    <span>Catat Pemasukan / Cicilan Jasa Parkir</span>
                  </span>
                  <span className="text-[11px] text-slate-400">
                    Sisa Jasa Belum Bayar: <strong className="text-amber-400 font-mono-numbers">{formatRupiah(unit.jasa_parkir_belum_bayar)}</strong>
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-medium text-slate-400 mb-1">
                      Tanggal Pembayaran
                    </label>
                    <div className="relative">
                      <input
                        type="date"
                        required
                        value={tanggalBayar}
                        onChange={(e) => setTanggalBayar(e.target.value)}
                        className="w-full pl-8 pr-2.5 py-2 text-xs bg-slate-950 border border-slate-700 rounded-lg text-slate-100 focus:ring-1 focus:ring-emerald-400 outline-hidden font-mono-numbers"
                      />
                      <Calendar className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 top-2.5 pointer-events-none" />
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] font-medium text-slate-400 mb-1">
                      Nominal Diterima (Rp)
                    </label>
                    <div className="relative">
                      <input
                        type="text"
                        inputMode="numeric"
                        required
                        value={jumlahBayarText}
                        onChange={(e) => setJumlahBayarText(formatNominalInput(e.target.value))}
                        placeholder="Contoh: 50.000"
                        className="w-full pl-8 pr-2.5 py-2 text-xs bg-slate-950 border border-slate-700 rounded-lg text-emerald-300 font-bold focus:ring-1 focus:ring-emerald-400 outline-hidden font-mono-numbers"
                      />
                      <DollarSign className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 top-2.5 pointer-events-none" />
                    </div>
                  </div>
                </div>

                <div className="flex gap-2">
                  <input
                    type="text"
                    value={catatanBayar}
                    onChange={(e) => setCatatanBayar(e.target.value)}
                    placeholder="Catatan / Metode (Contoh: Transfer BCA, Titip Cash)"
                    className="flex-1 px-3 py-2 text-xs bg-slate-950 border border-slate-700 rounded-lg text-slate-100 focus:ring-1 focus:ring-emerald-400 outline-hidden"
                  />
                  <button
                    type="submit"
                    className="flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-slate-950 bg-gradient-to-r from-emerald-400 to-teal-400 hover:from-emerald-300 hover:to-teal-300 rounded-lg shadow-sm transition-colors shrink-0 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Simpan Bayar</span>
                  </button>
                </div>
              </form>

              {/* Riwayat Pemasukan */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <h3 className="text-xs font-bold text-slate-300 uppercase tracking-wider">
                    Riwayat Pembayaran Pemasukan
                  </h3>
                  <span className="text-xs font-mono-numbers text-slate-400">
                    {paymentsSorted.length} Catatan
                  </span>
                </div>

                {paymentsSorted.length === 0 ? (
                  <div className="py-8 text-center bg-slate-900/40 rounded-xl border border-dashed border-slate-800">
                    <Receipt className="w-8 h-8 text-slate-600 mx-auto mb-1.5" />
                    <p className="text-xs text-slate-400 font-medium">Belum ada catatan pemasukan</p>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      Gunakan formulir di atas untuk mencatat pembayaran pertama
                    </p>
                  </div>
                ) : (
                  <div className="border border-slate-800 rounded-xl overflow-hidden divide-y divide-slate-800/80 max-h-56 overflow-y-auto">
                    {paymentsSorted.map((payment) => (
                      <div
                        key={payment.id}
                        className="p-3 flex items-center justify-between hover:bg-slate-800/40 transition-colors"
                      >
                        <div className="flex items-center gap-3">
                          <div className="w-7 h-7 rounded-md bg-emerald-950/60 text-emerald-400 flex items-center justify-center shrink-0 border border-emerald-500/20">
                            <CheckCircle className="w-4 h-4" />
                          </div>
                          <div>
                            <div className="text-xs font-bold text-white font-mono-numbers">
                              {formatRupiah(payment.jumlah)}
                            </div>
                            <div className="text-[11px] text-slate-400 flex items-center gap-2">
                              <span>{formatDateIndo(payment.tanggal)}</span>
                              {payment.catatan && (
                                <>
                                  <span aria-hidden="true">&middot;</span>
                                  <span className="truncate max-w-[220px] text-slate-300">{payment.catatan}</span>
                                </>
                              )}
                            </div>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => handleDeletePayment(payment.id)}
                          title="Hapus catatan pembayaran"
                          className="p-1.5 text-slate-500 hover:text-rose-400 rounded transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 2: PENGELUARAN (MODE DROPDOWN: BENSIN, SERVICE) */}
          {activeTab === 'pengeluaran' && (
            <div className="space-y-4 animate-fadeIn">
              {/* Callout Info Penggabungan Nominal Penebusan */}
              <div className="p-3 bg-amber-500/10 border border-amber-500/25 rounded-xl text-xs flex items-start gap-2.5 text-amber-200">
                <AlertCircle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                <div className="leading-relaxed">
                  <strong>Digabungkan ke Nominal Penebusan:</strong> Setiap penginputan nominal pengeluaran (Bensin, Service) pada unit ini otomatis ditambahkan ke total penebusan agar diganti oleh pemilik unit saat kendaraan diambil.
                </div>
              </div>

              {/* Form Input Pengeluaran Baru */}
              <form onSubmit={handleAddExpense} className="bg-slate-900/90 border border-rose-500/30 rounded-xl p-4 space-y-3">
                <div className="text-xs font-bold text-slate-200 flex items-center justify-between">
                  <span className="flex items-center gap-1.5 text-rose-300">
                    <Plus className="w-3.5 h-3.5" />
                    <span>Catat Pengeluaran Unit Baru</span>
                  </span>
                  <span className="text-[11px] text-slate-400">
                    Penebusan saat ini: <strong className="text-amber-400 font-mono-numbers">{formatRupiah(unit.total_penebusan)}</strong>
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  {/* Mode Dropdown: Bensin & Service */}
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                      Kategori (Dropdown)
                    </label>
                    <div className="relative">
                      <select
                        value={kategoriPengeluaran}
                        onChange={(e) => setKategoriPengeluaran(e.target.value as ExpenseCategory)}
                        className="w-full pl-8 pr-3 py-2 text-xs bg-slate-950 border border-slate-700 rounded-lg text-slate-100 font-semibold focus:ring-1 focus:ring-rose-400 outline-hidden cursor-pointer"
                      >
                        <option value="Bensin">⛽ Bensin</option>
                        <option value="Service">🔧 Service</option>
                      </select>
                      {kategoriPengeluaran === 'Bensin' ? (
                        <Fuel className="w-3.5 h-3.5 text-amber-400 absolute left-2.5 top-2.5 pointer-events-none" />
                      ) : (
                        <Wrench className="w-3.5 h-3.5 text-cyan-400 absolute left-2.5 top-2.5 pointer-events-none" />
                      )}
                    </div>
                  </div>

                  {/* Tanggal Pengeluaran */}
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                      Tanggal Pengeluaran
                    </label>
                    <div className="relative">
                      <input
                        type="date"
                        required
                        value={tanggalPengeluaran}
                        onChange={(e) => setTanggalPengeluaran(e.target.value)}
                        className="w-full pl-8 pr-2.5 py-2 text-xs bg-slate-950 border border-slate-700 rounded-lg text-slate-100 focus:ring-1 focus:ring-rose-400 outline-hidden font-mono-numbers"
                      />
                      <Calendar className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 top-2.5 pointer-events-none" />
                    </div>
                  </div>

                  {/* Nominal Pengeluaran (Rp) */}
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                      Nominal Pengeluaran (Rp)
                    </label>
                    <div className="relative">
                      <input
                        type="text"
                        inputMode="numeric"
                        required
                        value={nominalPengeluaranText}
                        onChange={(e) => setNominalPengeluaranText(formatNominalInput(e.target.value))}
                        placeholder="Contoh: 30.000"
                        className="w-full pl-8 pr-2.5 py-2 text-xs bg-slate-950 border border-slate-700 rounded-lg text-rose-300 font-bold focus:ring-1 focus:ring-rose-400 outline-hidden font-mono-numbers"
                      />
                      <DollarSign className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 top-2.5 pointer-events-none" />
                    </div>
                  </div>
                </div>

                {/* Catatan / Keterangan Pengeluaran */}
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={catatanPengeluaran}
                    onChange={(e) => setCatatanPengeluaran(e.target.value)}
                    placeholder={`Keterangan ${kategoriPengeluaran} (Contoh: Pertalite 3 liter, Ganti oli mesin, Servis CVT)`}
                    className="flex-1 px-3 py-2 text-xs bg-slate-950 border border-slate-700 rounded-lg text-slate-100 focus:ring-1 focus:ring-rose-400 outline-hidden"
                  />
                  <button
                    type="submit"
                    className="flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-white bg-gradient-to-r from-rose-600 to-amber-600 hover:from-rose-500 hover:to-amber-500 rounded-lg shadow-sm transition-colors shrink-0 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>+ Simpan Pengeluaran</span>
                  </button>
                </div>
              </form>

              {/* List Pengeluaran Tiap Tanggal */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <h3 className="text-xs font-bold text-slate-300 uppercase tracking-wider flex items-center gap-1.5">
                    <span>List Pengeluaran Unit (Tiap Tanggal)</span>
                  </h3>
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-mono-numbers text-slate-400">
                      {expensesSorted.length} Catatan
                    </span>
                    <span className="text-xs font-bold font-mono-numbers text-rose-400">
                      Total: {formatRupiah(unit.total_pengeluaran)}
                    </span>
                  </div>
                </div>

                {expensesSorted.length === 0 ? (
                  <div className="py-8 text-center bg-slate-900/40 rounded-xl border border-dashed border-slate-800">
                    <Fuel className="w-8 h-8 text-slate-600 mx-auto mb-1.5" />
                    <p className="text-xs text-slate-400 font-medium">Belum ada catatan pengeluaran unit</p>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      Pilih kategori (Bensin/Service) lalu isi nominal untuk mencatat pengeluaran yang diganti pemilik.
                    </p>
                  </div>
                ) : (
                  <div className="border border-slate-800 rounded-xl overflow-hidden divide-y divide-slate-800/80 max-h-56 overflow-y-auto">
                    {expensesSorted.map((expense) => {
                      const isBensin = expense.kategori.toLowerCase() === 'bensin';
                      return (
                        <div
                          key={expense.id}
                          className="p-3 flex items-center justify-between hover:bg-slate-800/40 transition-colors"
                        >
                          <div className="flex items-center gap-3">
                            <div
                              className={`w-7 h-7 rounded-md flex items-center justify-center shrink-0 border ${
                                isBensin
                                  ? 'bg-amber-950/60 text-amber-400 border-amber-500/30'
                                  : 'bg-cyan-950/60 text-cyan-400 border-cyan-500/30'
                              }`}
                            >
                              {isBensin ? <Fuel className="w-4 h-4" /> : <Wrench className="w-4 h-4" />}
                            </div>
                            <div>
                              <div className="flex items-center gap-2">
                                <span
                                  className={`px-1.5 py-0.5 text-[10px] font-bold rounded uppercase ${
                                    isBensin
                                      ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                                      : 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40'
                                  }`}
                                >
                                  {expense.kategori}
                                </span>
                                <span className="text-xs font-bold text-white font-mono-numbers">
                                  {formatRupiah(expense.nominal)}
                                </span>
                              </div>
                              <div className="text-[11px] text-slate-400 flex items-center gap-2 mt-0.5">
                                <span className="font-medium text-slate-300">{formatDateIndo(expense.tanggal)}</span>
                                {expense.catatan && (
                                  <>
                                    <span aria-hidden="true">&middot;</span>
                                    <span className="truncate max-w-[240px] text-slate-400">{expense.catatan}</span>
                                  </>
                                )}
                              </div>
                            </div>
                          </div>

                          <button
                            type="button"
                            onClick={() => handleDeleteExpense(expense.id)}
                            title="Hapus pengeluaran ini"
                            className="p-1.5 text-slate-500 hover:text-rose-400 rounded transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div className="flex items-center justify-between px-5 sm:px-6 py-3 border-t border-slate-800 bg-slate-900/70 shrink-0">
          <div className="text-xs text-slate-400">
            Total Penebusan Akhir:{' '}
            <strong className="text-amber-400 font-bold font-mono-numbers text-sm">
              {formatRupiah(unit.total_penebusan)}
            </strong>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-semibold text-slate-300 bg-slate-800 hover:bg-slate-700 rounded-lg transition-colors cursor-pointer"
          >
            Tutup
          </button>
        </div>
      </div>
    </div>
  );
};
