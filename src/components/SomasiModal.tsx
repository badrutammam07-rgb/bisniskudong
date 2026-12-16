import React, { useState, useEffect, useMemo } from 'react';
import { ComputedMotorUnit } from '../types/motor';
import { cleanWhatsAppNumber, formatDateIndo, formatRupiah } from '../utils/calculations';
import {
  SomasiConfig,
  SomasiLevel,
  computeDeadlineDateStr,
  generateDefaultNomorSurat,
  generateSomasiPdfBlob,
  generateSomasiWhatsAppText,
  getDefaultSomasiConfig,
  getSomasiPerihal,
  getSomasiTitleLabel,
} from '../utils/somasiPdf';
import {
  X,
  Scale,
  Send,
  Download,
  Copy,
  Check,
  Printer,
  Phone,
  Loader2,
  CheckCircle2,
  AlertCircle,
  ExternalLink,
  SlidersHorizontal,
} from 'lucide-react';

interface SomasiModalProps {
  unit: ComputedMotorUnit | null;
  isOpen: boolean;
  onClose: () => void;
  onUpdatePhone?: (unitId: string, newPhone: string) => Promise<void> | void;
}

export const SomasiModal: React.FC<SomasiModalProps> = ({
  unit,
  isOpen,
  onClose,
  onUpdatePhone,
}) => {
  const [config, setConfig] = useState<SomasiConfig | null>(null);
  const [customNomorSurat, setCustomNomorSurat] = useState(false);
  const [targetWaNumber, setTargetWaNumber] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [isDownloading, setIsDownloading] = useState(false);
  const [copiedText, setCopiedText] = useState(false);
  const [showSettingsMobile, setShowSettingsMobile] = useState(false);
  const [feedbackMsg, setFeedbackMsg] = useState<{
    type: 'success' | 'info' | 'error';
    text: string;
    waLink?: string;
  } | null>(null);

  useEffect(() => {
    if (unit && isOpen) {
      setConfig(getDefaultSomasiConfig(unit));
      setCustomNomorSurat(false);
      setTargetWaNumber(unit.no_whatsapp || '');
      setFeedbackMsg(null);
      setCopiedText(false);
    }
  }, [unit, isOpen]);

  const cleanPhone = cleanWhatsAppNumber(targetWaNumber);

  const deadlineStr = useMemo(() => {
    if (!config) return '';
    return computeDeadlineDateStr(config.tanggalSurat, config.batasHari);
  }, [config]);

  if (!isOpen || !unit || !config) return null;

  const titleLabel = getSomasiTitleLabel(config.level);
  const perihalText = getSomasiPerihal(config.level);
  const tglSuratIndo = formatDateIndo(config.tanggalSurat);
  const tglBatasIndo = formatDateIndo(deadlineStr);
  const tglMasukIndo = formatDateIndo(unit.tanggal_masuk);
  const waDisplay = cleanPhone ? `+${cleanPhone}` : targetWaNumber || '-';

  const handleLevelChange = (level: SomasiLevel) => {
    setConfig((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        level,
        batasHari: level === 'TERAKHIR' ? 3 : prev.batasHari,
        nomorSurat: customNomorSurat
          ? prev.nomorSurat
          : generateDefaultNomorSurat(unit, level, prev.tanggalSurat),
      };
    });
  };

  const openWhatsAppViaAnchor = (waUrl: string) => {
    const link = document.createElement('a');
    link.href = waUrl;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleSavePhoneIfNeeded = async () => {
    if (onUpdatePhone && targetWaNumber.trim() !== (unit.no_whatsapp || '').trim() && cleanPhone) {
      await onUpdatePhone(unit.id, targetWaNumber.trim());
    }
  };

  const handleDownloadPdf = async () => {
    setIsDownloading(true);
    setFeedbackMsg(null);
    try {
      const { blob, fileName } = generateSomasiPdfBlob(unit, config, targetWaNumber);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 4000);

      setFeedbackMsg({
        type: 'success',
        text: `File PDF "${fileName}" berhasil diunduh.`,
      });
    } catch (err) {
      console.error('Gagal mengunduh PDF Somasi:', err);
      setFeedbackMsg({
        type: 'error',
        text: 'Gagal membuat file PDF Somasi. Silakan coba lagi.',
      });
    } finally {
      setIsDownloading(false);
    }
  };

  const handleSendPdfToWhatsApp = async () => {
    if (!cleanPhone) {
      setFeedbackMsg({
        type: 'error',
        text: 'Nomor WhatsApp penggadai belum diisi. Mohon lengkapi nomor WhatsApp terlebih dahulu.',
      });
      return;
    }

    setIsSending(true);
    setFeedbackMsg(null);

    try {
      await handleSavePhoneIfNeeded();

      const { blob, fileName } = generateSomasiPdfBlob(unit, config, targetWaNumber);
      const pdfFile = new File([blob], fileName, { type: 'application/pdf' });
      const waText = generateSomasiWhatsAppText(unit, config, targetWaNumber);
      const waUrl = `https://api.whatsapp.com/send?phone=${cleanPhone}&text=${encodeURIComponent(waText)}`;

      // Mobile / browser dengan dukungan Web Share API file mengirim lampiran PDF langsung ke WhatsApp
      if (navigator.canShare && navigator.canShare({ files: [pdfFile] })) {
        try {
          await navigator.share({
            files: [pdfFile],
            title: `Surat Somasi ${config.level} - ${unit.nopol}`,
            text: waText,
          });
          setFeedbackMsg({
            type: 'success',
            text: `PDF Surat Somasi berhasil dibagikan ke WhatsApp penggadai (+${cleanPhone}).`,
          });
          return;
        } catch (shareErr: unknown) {
          if (shareErr instanceof Error && shareErr.name === 'AbortError') {
            setIsSending(false);
            return;
          }
        }
      }

      // Fallback Desktop / WhatsApp Web: Unduh file PDF + buka ruang chat penggadai dengan ringkasan resmi
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 4000);

      openWhatsAppViaAnchor(waUrl);

      setFeedbackMsg({
        type: 'info',
        text: `PDF "${fileName}" telah diunduh otomatis dan WhatsApp ke +${cleanPhone} dibuka. Lampirkan file PDF tersebut di kolom chat WhatsApp sebelum mengirim.`,
        waLink: waUrl,
      });
    } catch (err) {
      console.error('Error sending Somasi PDF:', err);
      setFeedbackMsg({
        type: 'error',
        text: 'Terjadi kendala saat menyiapkan file PDF Somasi. Silakan gunakan tombol Unduh PDF.',
      });
    } finally {
      setIsSending(false);
    }
  };

  const handleOpenWhatsAppOnly = async () => {
    if (!cleanPhone) {
      setFeedbackMsg({
        type: 'error',
        text: 'Nomor WhatsApp penggadai belum diisi.',
      });
      return;
    }
    await handleSavePhoneIfNeeded();
    const waText = generateSomasiWhatsAppText(unit, config, targetWaNumber);
    const waUrl = `https://api.whatsapp.com/send?phone=${cleanPhone}&text=${encodeURIComponent(waText)}`;
    openWhatsAppViaAnchor(waUrl);
  };

  const handleCopyText = async () => {
    try {
      const waText = generateSomasiWhatsAppText(unit, config, targetWaNumber);
      await navigator.clipboard.writeText(waText);
      setCopiedText(true);
      setTimeout(() => setCopiedText(false), 2500);
    } catch {
      setFeedbackMsg({
        type: 'error',
        text: 'Gagal menyalin teks ke clipboard.',
      });
    }
  };

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-black/85 backdrop-blur-md overflow-y-auto">
      <div className="luxury-card bg-[#0d1424] border border-rose-500/30 rounded-2xl shadow-2xl w-full max-w-5xl my-2 sm:my-4 overflow-hidden text-slate-100 flex flex-col max-h-[95vh]">
        {/* Header Modal */}
        <div className="flex items-center justify-between px-4 sm:px-6 py-3.5 border-b border-slate-800 bg-slate-900/90 shrink-0">
          <div className="min-w-0 pr-3">
            <h2 className="text-sm sm:text-base font-bold text-white flex items-center gap-2">
              <Scale className="w-4 h-4 text-rose-400 shrink-0" />
              <span className="truncate">Surat Somasi Resmi (PDF)</span>
            </h2>
            <p className="text-xs text-slate-400 mt-0.5 truncate">
              {unit.nopol} &middot; {unit.jenis_motor} &middot; Penggadai:{' '}
              <span className="text-slate-200 font-semibold">{unit.nama_pemilik}</span>
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setShowSettingsMobile((prev) => !prev)}
              className="lg:hidden flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-200 bg-slate-800 border border-slate-700 rounded-lg cursor-pointer whitespace-nowrap"
            >
              <SlidersHorizontal className="w-3.5 h-3.5 text-amber-400" />
              <span>{showSettingsMobile ? 'Tutup Pengaturan' : 'Atur Surat'}</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 text-slate-400 hover:text-white hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
              title="Tutup Modal"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Feedback Banner */}
        {feedbackMsg && (
          <div
            role="status"
            className={`px-4 sm:px-6 py-2.5 border-b text-xs flex flex-wrap items-center justify-between gap-2 shrink-0 ${
              feedbackMsg.type === 'success'
                ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300'
                : feedbackMsg.type === 'error'
                ? 'bg-rose-500/15 border-rose-500/30 text-rose-300'
                : 'bg-amber-500/15 border-amber-500/30 text-amber-200'
            }`}
          >
            <div className="flex items-center gap-2">
              {feedbackMsg.type === 'error' ? (
                <AlertCircle className="w-4 h-4 shrink-0" />
              ) : (
                <CheckCircle2 className="w-4 h-4 shrink-0" />
              )}
              <span className="font-medium leading-relaxed">{feedbackMsg.text}</span>
            </div>
            {feedbackMsg.waLink && (
              <a
                href={feedbackMsg.waLink}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 px-2.5 py-1 bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/40 rounded-md text-emerald-200 font-semibold whitespace-nowrap shrink-0"
              >
                <ExternalLink className="w-3 h-3" />
                <span>Buka Ulang WhatsApp</span>
              </a>
            )}
          </div>
        )}

        {/* Body Content: Settings Panel + A4 Legal Preview */}
        <div className="flex-1 overflow-y-auto grid grid-cols-1 lg:grid-cols-12 min-h-0">
          {/* Left Settings Column */}
          <div
            className={`lg:col-span-4 border-b lg:border-b-0 lg:border-r border-slate-800 bg-slate-950/70 p-4 sm:p-5 space-y-4 overflow-y-auto ${
              showSettingsMobile ? 'block' : 'hidden lg:block'
            }`}
          >
            <div>
              <span className="block text-xs font-semibold text-slate-300 mb-2">
                Tingkat Surat Somasi
              </span>
              <div className="grid grid-cols-3 gap-1.5 p-1 bg-slate-900 border border-slate-800 rounded-xl">
                {(
                  [
                    { id: 'I', label: 'Somasi I' },
                    { id: 'II', label: 'Somasi II' },
                    { id: 'TERAKHIR', label: 'Terakhir' },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleLevelChange(item.id)}
                    className={`py-1.5 px-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                      config.level === item.id
                        ? 'bg-rose-600 text-white shadow-sm'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                Nomor Surat Resmi
              </label>
              <input
                type="text"
                value={config.nomorSurat}
                onChange={(e) => {
                  setCustomNomorSurat(true);
                  setConfig({ ...config, nomorSurat: e.target.value });
                }}
                className="w-full px-3 py-2 text-xs bg-slate-900 border border-slate-700 rounded-lg text-slate-100 font-mono-numbers focus:ring-2 focus:ring-amber-400 outline-hidden"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                  Tanggal Surat
                </label>
                <input
                  type="date"
                  value={config.tanggalSurat}
                  onChange={(e) => {
                    const nextDate = e.target.value;
                    setConfig({
                      ...config,
                      tanggalSurat: nextDate,
                      nomorSurat: customNomorSurat
                        ? config.nomorSurat
                        : generateDefaultNomorSurat(unit, config.level, nextDate),
                    });
                  }}
                  className="w-full px-2.5 py-2 text-xs bg-slate-900 border border-slate-700 rounded-lg text-slate-100 font-mono-numbers focus:ring-2 focus:ring-amber-400 outline-hidden"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                  Kota Surat
                </label>
                <input
                  type="text"
                  value={config.kotaSurat}
                  onChange={(e) => setConfig({ ...config, kotaSurat: e.target.value })}
                  placeholder="Contoh: Jakarta"
                  className="w-full px-3 py-2 text-xs bg-slate-900 border border-slate-700 rounded-lg text-slate-100 focus:ring-2 focus:ring-amber-400 outline-hidden"
                />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-xs font-semibold text-slate-300">
                  Batas Waktu Pelunasan
                </label>
                <span className="text-[11px] font-mono-numbers text-amber-300">
                  s/d {tglBatasIndo}
                </span>
              </div>
              <div className="grid grid-cols-4 gap-1.5">
                {[3, 5, 7, 14].map((days) => (
                  <button
                    key={days}
                    type="button"
                    onClick={() => setConfig({ ...config, batasHari: days })}
                    className={`py-1.5 text-xs font-semibold rounded-lg border transition-colors cursor-pointer whitespace-nowrap ${
                      config.batasHari === days
                        ? 'bg-amber-400 text-slate-950 border-amber-400'
                        : 'bg-slate-900 text-slate-300 border-slate-700 hover:border-slate-600'
                    }`}
                  >
                    {days} Hr
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                Keterangan BPKB / Surat yang Kurang
              </label>
              <textarea
                rows={3}
                value={config.catatanKelengkapanSurat}
                onChange={(e) =>
                  setConfig({ ...config, catatanKelengkapanSurat: e.target.value })
                }
                className="w-full px-3 py-2 text-xs bg-slate-900 border border-slate-700 rounded-lg text-slate-100 leading-relaxed focus:ring-2 focus:ring-amber-400 outline-hidden resize-none"
              />
            </div>

            <div className="grid grid-cols-1 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                  Nama Penandatangan
                </label>
                <input
                  type="text"
                  value={config.namaPengelola}
                  onChange={(e) => setConfig({ ...config, namaPengelola: e.target.value })}
                  className="w-full px-3 py-2 text-xs bg-slate-900 border border-slate-700 rounded-lg text-slate-100 focus:ring-2 focus:ring-amber-400 outline-hidden"
                />
              </div>
            </div>
          </div>

          {/* Right Preview Column: Formal A4 Paper */}
          <div className="lg:col-span-8 bg-[#060a12] p-3 sm:p-6 overflow-y-auto flex justify-center items-start">
            <div
              id="printable-somasi"
              className="w-full max-w-[680px] bg-white text-slate-950 px-6 sm:px-10 py-8 shadow-2xl border border-slate-300 font-serif text-[12.5px] leading-relaxed"
            >
              {/* Kop Surat */}
              <div className="text-center pb-3 border-b-[3px] border-double border-slate-900">
                <div className="font-sans text-xl font-black tracking-widest text-slate-950">
                  MOTORKU
                </div>
                <div className="font-sans text-[10px] font-bold tracking-wider text-slate-700 uppercase mt-0.5">
                  Unit Pengelolaan Penitipan, Parkir &amp; Pembiayaan Gadai Kendaraan Bermotor
                </div>
                <div className="text-[10px] text-slate-600 mt-0.5">
                  Administrasi &amp; Pembayaran Resmi: Bank BCA 2410037249 a/n Badru Tammam
                </div>
              </div>

              {/* Judul Somasi */}
              <div className="text-center my-4">
                <div className="font-sans text-sm font-extrabold text-red-800 tracking-wide uppercase underline underline-offset-4">
                  {titleLabel}
                </div>
              </div>

              {/* Meta Surat & Tanggal */}
              <div className="flex flex-col sm:flex-row sm:justify-between gap-2 text-[11.5px] mb-4">
                <div className="space-y-0.5 flex-1">
                  <div className="grid grid-cols-[74px_1fr]">
                    <span>Nomor</span>
                    <span className="font-mono font-semibold">: {config.nomorSurat}</span>
                  </div>
                  <div className="grid grid-cols-[74px_1fr]">
                    <span>Sifat</span>
                    <span className="font-bold">: PENTING &amp; SEGERA</span>
                  </div>
                  <div className="grid grid-cols-[74px_1fr]">
                    <span>Lampiran</span>
                    <span>: 1 (Satu) Berkas Rincian Kewajiban</span>
                  </div>
                  <div className="grid grid-cols-[74px_1fr]">
                    <span>Perihal</span>
                    <span className="font-bold">: {perihalText}</span>
                  </div>
                </div>
                <div className="text-left sm:text-right shrink-0 whitespace-nowrap">
                  {config.kotaSurat || 'Jakarta'}, {tglSuratIndo}
                </div>
              </div>

              {/* Penerima */}
              <div className="mb-4 text-[12px]">
                <div>Kepada Yth.</div>
                <div className="font-bold uppercase">Sdr./Sdri. {unit.nama_pemilik}</div>
                {unit.nik && <div className="font-mono text-[11px]">NIK: {unit.nik}</div>}
                {unit.alamat && <div>Alamat: {unit.alamat}</div>}
                <div>No. WhatsApp / Telepon: {waDisplay}</div>
                <div>Di Tempat</div>
              </div>

              {/* Isi Pembukaan */}
              <p className="font-bold mb-2">Dengan hormat,</p>
              <p className="text-justify mb-3">
                Berdasarkan perjanjian penitipan, jasa parkir, dan pembiayaan gadai kendaraan bermotor yang telah disepakati antara Pengelola MOTORKU dengan Saudara/i (Nomor Struk/Registrasi:{' '}
                <span className="font-mono font-semibold">{unit.no_struk || '-'}</span>) tertanggal{' '}
                {tglMasukIndo}, yang mengikat secara hukum bagi para pihak sesuai{' '}
                <span className="font-semibold">Pasal 1338 KUHPerdata</span> juncto ketentuan hukum jaminan gadai (<span className="font-semibold">Pasal 1150 s.d. Pasal 1156 KUHPerdata</span>), bersama ini kami menyampaikan peringatan hukum resmi atas objek kendaraan bermotor:
              </p>

              {/* Tabel Rincian Unit & Kewajiban */}
              <div className="border border-slate-400 bg-slate-50 p-3 mb-4 font-sans text-[11px]">
                <div className="grid grid-cols-2 py-1 border-b border-slate-200 gap-2">
                  <span className="text-slate-600">Unit Kendaraan / Tahun</span>
                  <span className="text-right font-semibold text-slate-950">
                    {unit.jenis_motor} ({unit.tahun})
                  </span>
                </div>
                <div className="grid grid-cols-2 py-1 border-b border-slate-200 gap-2">
                  <span className="text-slate-600">Nomor Polisi (Nopol)</span>
                  <span className="text-right font-mono font-bold text-slate-950">{unit.nopol}</span>
                </div>
                <div className="grid grid-cols-2 py-1 border-b border-slate-200 gap-2">
                  <span className="text-slate-600">Tanggal Masuk / Durasi</span>
                  <span className="text-right font-medium text-slate-900">
                    {tglMasukIndo} ({unit.jumlah_hari} Hari)
                  </span>
                </div>
                <div className="grid grid-cols-2 py-1 border-b border-slate-200 gap-2">
                  <span className="text-slate-600">
                    Jasa Parkir ({formatRupiah(unit.jasa_parkir)}/hr)
                  </span>
                  <span className="text-right font-mono font-medium text-slate-900">
                    {formatRupiah(unit.total_jasa_parkir)}
                  </span>
                </div>
                <div className="grid grid-cols-2 py-1 border-b border-slate-200 gap-2">
                  <span className="text-slate-600">Total Pembayaran Masuk</span>
                  <span className="text-right font-mono font-semibold text-emerald-800">
                    -{formatRupiah(unit.total_pemasukan)}
                  </span>
                </div>
                <div className="grid grid-cols-2 py-1 border-b border-slate-200 gap-2">
                  <span className="text-slate-700 font-semibold">
                    Tunggakan Jasa Parkir Belum Bayar
                  </span>
                  <span className="text-right font-mono font-bold text-red-800">
                    {formatRupiah(unit.jasa_parkir_belum_bayar)} (Batas 90 hr:{' '}
                    {formatRupiah(unit.batas_nominal_lelang)})
                  </span>
                </div>
                <div className="grid grid-cols-2 py-1 border-b border-slate-200 gap-2">
                  <span className="text-slate-600">Pinjaman Pokok</span>
                  <span className="text-right font-mono font-semibold text-slate-950">
                    {formatRupiah(unit.nominal_pokok)}
                  </span>
                </div>
                {unit.total_pengeluaran > 0 && (
                  <div className="grid grid-cols-2 py-1 border-b border-slate-200 gap-2">
                    <span className="text-slate-600">Biaya Pengeluaran (Bensin/Service)</span>
                    <span className="text-right font-mono font-semibold text-red-800">
                      +{formatRupiah(unit.total_pengeluaran)}
                    </span>
                  </div>
                )}
                <div className="grid grid-cols-2 pt-2 gap-2 text-[12px]">
                  <span className="font-extrabold text-red-900">
                    TOTAL KEWAJIBAN PENEBUSAN PENUH
                  </span>
                  <span className="text-right font-mono font-black text-red-900">
                    {formatRupiah(unit.total_penebusan)}
                  </span>
                </div>
              </div>

              <p className="text-justify mb-2.5">
                Bahwa hingga diterbitkannya Surat Somasi ini, Saudara/i tercatat memiliki tunggakan kewajiban jasa parkir dan/atau belum menyelesaikan pelunasan unit kendaraan tersebut. Oleh karena itu, kami memberikan <span className="font-bold">PERINGATAN TEGAS (SOMASI)</span> dengan ketentuan sebagai berikut:
              </p>

              <ol className="list-decimal pl-5 space-y-2.5 text-justify mb-4">
                <li>
                  <span className="font-bold">
                    Batas Waktu Pelunasan atau Pembayaran Jasa Parkir:
                  </span>{' '}
                  Saudara/i diperingatkan untuk segera melunasi seluruh total kewajiban penebusan sebesar{' '}
                  <span className="font-bold">{formatRupiah(unit.total_penebusan)}</span> atau sekurang-kurangnya melakukan pembayaran tunggakan jasa parkir berjalan selambat-lambatnya dalam waktu{' '}
                  <span className="font-bold">{config.batasHari} hari kalender</span> sejak tanggal surat ini, yakni paling lambat tanggal{' '}
                  <span className="font-bold underline">{tglBatasIndo}</span>.
                </li>
                <li>
                  <span className="font-bold">
                    Pernyataan Wanprestasi &amp; Hak Eksekusi Lelang Unit:
                  </span>{' '}
                  Apabila hingga tanggal <span className="font-bold">{tglBatasIndo}</span> Saudara/i tidak memenuhi kewajiban pembayaran atau tidak menunjukkan itikad baik penyelesaian, maka berdasarkan{' '}
                  <span className="font-semibold">Pasal 1238 dan Pasal 1243 KUHPerdata</span> Saudara/i dinyatakan sah berada dalam keadaan lalai/wanprestasi. Sesuai ketentuan perjanjian penitipan/gadai (khususnya apabila tunggakan jasa parkir melampaui batas 90 hari sebesar{' '}
                  {formatRupiah(unit.batas_nominal_lelang)}), Pengelola MOTORKU berhak penuh melaksanakan eksekusi penjualan atau lelang unit kendaraan dimaksud guna menutup kewajiban pokok, tunggakan jasa parkir, dan biaya operasional yang timbul tanpa memerlukan persetujuan tambahan dari Saudara/i.
                </li>
                <li>
                  <span className="font-bold">
                    Kewajiban Hukum Penyerahan BPKB &amp; Kelengkapan Surat kepada Pembeli Lelang:
                  </span>{' '}
                  Apabila unit kendaraan dimaksud memasuki tahap lelang atau telah terjual kepada Pembeli lelang, sedangkan{' '}
                  <span className="italic">{config.catatanKelengkapanSurat}</span>, maka Saudara/i selaku Penggadai{' '}
                  <span className="font-bold">
                    tetap berkewajiban secara hukum untuk menyerahkan BPKB asli dan seluruh surat kendaraan yang kurang tersebut secara langsung kepada Pembeli unit lelang
                  </span>
                  . Penyerahan BPKB maupun kelengkapan surat tersebut dilaksanakan melalui mekanisme{' '}
                  <span className="font-bold">
                    negosiasi harga yang wajar dan disepakati secara langsung antara Saudara/i (Penggadai) dengan Pembeli unit lelang tersebut
                  </span>
                  , tanpa membebankan klaim kepada Pengelola MOTORKU. Menolak atau menahan penyerahan dokumen sah kendaraan atas unit yang telah dieksekusi lelang dapat ditindaklanjuti sesuai ketentuan hukum perdata maupun pidana yang berlaku.
                </li>
              </ol>

              {/* Kotak Rekening */}
              <div className="border border-amber-500 bg-amber-50 px-3.5 py-2.5 mb-4 font-sans">
                <div className="text-[10px] font-bold text-amber-900 uppercase tracking-wide">
                  Pembayaran Resmi Pelunasan / Jasa Parkir Hanya Melalui Rekening:
                </div>
                <div className="text-[13px] font-black text-slate-950 font-mono mt-0.5">
                  BANK BCA 2410037249 &mdash; a/n Badru Tammam
                </div>
              </div>

              <p className="text-justify mb-6">
                Demikian Surat Somasi / Peringatan Hukum ini disampaikan secara resmi untuk menjadi perhatian serius dan dilaksanakan sebagaimana mestinya.
              </p>

              {/* Tanda Tangan */}
              <div className="flex justify-end">
                <div className="w-56 text-left">
                  <div>
                    {config.kotaSurat || 'Jakarta'}, {tglSuratIndo}
                  </div>
                  <div>Hormat kami,</div>
                  <div className="font-bold">{config.jabatanPengelola || 'Pengelola MOTORKU'}</div>
                  <div className="h-14" />
                  <div className="font-bold underline underline-offset-4">
                    {config.namaPengelola || 'Badru Tammam'}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Footer Controls: WhatsApp Number & Action Buttons */}
        <div className="p-4 sm:p-5 bg-slate-900/95 border-t border-slate-800 space-y-3 shrink-0">
          <div className="flex flex-col sm:flex-row sm:items-center gap-3">
            <div className="flex-1 flex items-center gap-2">
              <div className="relative flex-1">
                <input
                  type="tel"
                  value={targetWaNumber}
                  onChange={(e) => setTargetWaNumber(e.target.value)}
                  placeholder="Nomor WhatsApp Penggadai (misal: 081234567890)"
                  className="w-full pl-9 pr-3 py-2 text-xs bg-slate-950 border border-slate-700 rounded-lg text-slate-100 focus:ring-2 focus:ring-emerald-400 outline-hidden font-mono-numbers"
                />
                <Phone className="w-3.5 h-3.5 text-emerald-400 absolute left-3 top-2.5 pointer-events-none" />
              </div>
              {onUpdatePhone &&
                targetWaNumber.trim() !== (unit.no_whatsapp || '').trim() &&
                cleanPhone && (
                  <button
                    type="button"
                    onClick={() => onUpdatePhone(unit.id, targetWaNumber.trim())}
                    className="px-3 py-2 text-xs font-bold text-amber-300 bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/40 rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
                  >
                    Simpan No WA
                  </button>
                )}
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleSendPdfToWhatsApp}
                disabled={isSending || !cleanPhone}
                className={`flex items-center justify-center gap-2 px-4 py-2 text-xs font-bold rounded-xl shadow-md transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap shrink-0 ${
                  cleanPhone
                    ? 'text-slate-950 bg-gradient-to-r from-emerald-400 via-emerald-400 to-teal-400 hover:from-emerald-300 hover:to-teal-300 shadow-emerald-500/25'
                    : 'text-slate-400 bg-slate-800 border border-slate-700'
                }`}
              >
                {isSending ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin text-slate-950" />
                    <span>Menyiapkan PDF...</span>
                  </>
                ) : (
                  <>
                    <Send className="w-4 h-4 stroke-[2.5]" />
                    <span>
                      {cleanPhone
                        ? `Kirim PDF Somasi ke WA (+${cleanPhone})`
                        : 'Kirim PDF Somasi ke WhatsApp'}
                    </span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={handleDownloadPdf}
                disabled={isDownloading}
                className="flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-100 bg-rose-600/90 hover:bg-rose-500 rounded-xl transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                {isDownloading ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Download className="w-4 h-4" />
                )}
                <span>Unduh PDF</span>
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-800/80 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              {cleanPhone && (
                <button
                  type="button"
                  onClick={handleOpenWhatsAppOnly}
                  className="flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-medium text-emerald-300 bg-emerald-500/10 hover:bg-emerald-500/20 border border-emerald-500/30 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>Buka Chat WA</span>
                </button>
              )}

              <button
                type="button"
                onClick={handleCopyText}
                className="flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-medium text-slate-300 bg-slate-800/80 hover:bg-slate-700 border border-slate-700 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
              >
                {copiedText ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-400" />
                    <span className="text-emerald-300">Teks Somasi Tersalin</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5 text-slate-400" />
                    <span>Salin Teks Somasi</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={handlePrint}
                className="flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-medium text-slate-400 hover:text-white transition-colors cursor-pointer whitespace-nowrap"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Cetak Fisik</span>
              </button>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="text-slate-400 hover:text-white transition-colors cursor-pointer text-xs px-2 py-1"
            >
              Tutup
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
