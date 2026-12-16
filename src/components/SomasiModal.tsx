import React, { useState, useEffect, useMemo } from 'react';
import { ComputedMotorUnit } from '../types/motor';
import { cleanWhatsAppNumber, formatDateIndo, formatRupiah } from '../utils/calculations';
import {
  SOMASI_SIGNATURE_PATH,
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
      const { blob, fileName } = await generateSomasiPdfBlob(unit, config, targetWaNumber);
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
        text: 'Nomor WhatsApp peminjam belum diisi. Mohon lengkapi nomor WhatsApp terlebih dahulu.',
      });
      return;
    }

    setIsSending(true);
    setFeedbackMsg(null);

    try {
      await handleSavePhoneIfNeeded();

      const { blob, fileName } = await generateSomasiPdfBlob(unit, config, targetWaNumber);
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
            text: `PDF Surat Somasi berhasil dibagikan ke WhatsApp peminjam (+${cleanPhone}).`,
          });
          return;
        } catch (shareErr: unknown) {
          if (shareErr instanceof Error && shareErr.name === 'AbortError') {
            setIsSending(false);
            return;
          }
        }
      }

      // Fallback Desktop / WhatsApp Web: Unduh file PDF + buka ruang chat peminjam dengan ringkasan resmi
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
        text: 'Nomor WhatsApp peminjam belum diisi.',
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
              {unit.nopol} &middot; {unit.jenis_motor} &middot; Peminjam:{' '}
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
              className="w-full max-w-[700px] bg-white text-slate-950 px-7 sm:px-12 py-8 sm:py-11 shadow-2xl border border-slate-300 font-serif text-[13px] leading-[1.68]"
            >
              {/* Kop Surat */}
              <div className="text-center pb-3.5 border-b-[3px] border-double border-slate-900">
                <div className="font-sans text-2xl font-black tracking-[0.18em] text-slate-950">
                  MOTORKU
                </div>
                <div className="font-sans text-[10.5px] font-bold tracking-[0.12em] text-slate-700 uppercase mt-1">
                  Unit Pengelolaan Penitipan, Parkir &amp; Pinjam Meminjam
                </div>
                <div className="text-[11px] text-slate-600 mt-0.5">
                  Administrasi &amp; Pembayaran Resmi: Bank BCA 2410037249 a/n Badru Tammam
                </div>
              </div>

              {/* Judul Somasi */}
              <div className="text-center my-5">
                <div className="inline-block font-sans text-[14.5px] font-extrabold text-red-800 tracking-wide uppercase border-b-2 border-red-800 pb-0.5">
                  {titleLabel}
                </div>
              </div>

              {/* Meta Surat & Tanggal */}
              <div className="flex flex-col sm:flex-row sm:justify-between sm:items-start gap-3 sm:gap-6 text-[12px] leading-snug mb-5">
                <div className="space-y-1 flex-1 min-w-0">
                  <div className="grid grid-cols-[72px_12px_1fr]">
                    <span>Nomor</span>
                    <span>:</span>
                    <span className="font-mono font-semibold break-all">{config.nomorSurat}</span>
                  </div>
                  <div className="grid grid-cols-[72px_12px_1fr]">
                    <span>Sifat</span>
                    <span>:</span>
                    <span className="font-bold">PENTING &amp; SEGERA</span>
                  </div>
                  <div className="grid grid-cols-[72px_12px_1fr]">
                    <span>Lampiran</span>
                    <span>:</span>
                    <span>1 (Satu) Berkas Rincian Kewajiban</span>
                  </div>
                  <div className="grid grid-cols-[72px_12px_1fr]">
                    <span>Perihal</span>
                    <span>:</span>
                    <span className="font-bold leading-snug">{perihalText}</span>
                  </div>
                </div>
                <div className="text-left sm:text-right shrink-0 whitespace-nowrap font-medium">
                  {config.kotaSurat || 'Jakarta'}, {tglSuratIndo}
                </div>
              </div>

              {/* Penerima */}
              <div className="mb-5 text-[12.5px] leading-snug space-y-0.5">
                <div>Kepada Yth.</div>
                <div className="font-bold uppercase tracking-wide text-slate-950">
                  Sdr./Sdri. {unit.nama_pemilik}
                </div>
                {unit.nik && <div className="font-mono text-[11.5px]">NIK : {unit.nik}</div>}
                {unit.alamat && <div className="max-w-lg">Alamat : {unit.alamat}</div>}
                <div>No. WhatsApp / Telepon : {waDisplay}</div>
                <div className="pt-1 font-bold">Di Tempat</div>
              </div>

              {/* Isi Pembukaan */}
              <p className="font-bold mb-2">Dengan hormat,</p>
              <p className="text-left sm:text-justify mb-4">
                Mengacu pada{' '}
                <span className="font-bold">SURAT PERJANJIAN PINJAM-MEMINJAM &amp; PENITIPAN KENDARAAN</span>{' '}
                (Nomor Struk/Berita Acara Serah Terima:{' '}
                <span className="font-mono font-semibold">{unit.no_struk || '-'}</span>) tertanggal{' '}
                {tglMasukIndo} yang telah dibuat dan disepakati secara sadar oleh Saudara/i selaku Pihak Peminjam dan Pengelola MOTORKU selaku Pihak Pemberi Pinjaman dengan melampirkan bukti serah terima dana, identitas diri, serta dokumentasi kendaraan, yang mengikat sah secara hukum sesuai{' '}
                <span className="font-semibold">Pasal 1338 KUHPerdata</span>,{' '}
                <span className="font-semibold">Pasal 1754 s.d. Pasal 1773 KUHPerdata</span> (Pinjam-Meminjam), serta{' '}
                <span className="font-semibold">Pasal 1792 s.d. Pasal 1819 KUHPerdata</span> (Pemberian Kuasa), bersama ini kami menyampaikan peringatan hukum resmi atas objek kendaraan bermotor:
              </p>

              {/* Tabel Rincian Unit & Kewajiban */}
              <div className="border border-slate-400 bg-slate-50 px-4 py-3 mb-5 font-sans text-[11.5px] break-inside-avoid">
                <div className="grid grid-cols-2 py-1.5 border-b border-slate-200 gap-3">
                  <span className="text-slate-600">Unit Kendaraan / Tahun</span>
                  <span className="text-right font-semibold text-slate-950">
                    {unit.jenis_motor} ({unit.tahun})
                  </span>
                </div>
                <div className="grid grid-cols-2 py-1.5 border-b border-slate-200 gap-3">
                  <span className="text-slate-600">Nomor Polisi (Nopol)</span>
                  <span className="text-right font-mono font-bold text-slate-950">{unit.nopol}</span>
                </div>
                <div className="grid grid-cols-2 py-1.5 border-b border-slate-200 gap-3">
                  <span className="text-slate-600">Tanggal Masuk / Durasi Berjalan</span>
                  <span className="text-right font-medium text-slate-900">
                    {tglMasukIndo} ({unit.jumlah_hari} Hari)
                  </span>
                </div>
                <div className="grid grid-cols-2 py-1.5 border-b border-slate-200 gap-3">
                  <span className="text-slate-600">
                    Biaya Jasa Penitipan/Pengelolaan ({formatRupiah(unit.jasa_parkir)}/hr)
                  </span>
                  <span className="text-right font-mono font-medium text-slate-900">
                    {formatRupiah(unit.total_jasa_parkir)}
                  </span>
                </div>
                <div className="grid grid-cols-2 py-1.5 border-b border-slate-200 gap-3">
                  <span className="text-slate-600">Total Pembayaran Masuk (Terbayar)</span>
                  <span className="text-right font-mono font-semibold text-emerald-800">
                    -{formatRupiah(unit.total_pemasukan)}
                  </span>
                </div>
                <div className="grid grid-cols-2 py-1.5 border-b border-slate-200 gap-3">
                  <span className="text-slate-700 font-semibold">
                    Tunggakan Jasa Penitipan Belum Bayar
                  </span>
                  <span className="text-right font-mono font-bold text-red-800">
                    {formatRupiah(unit.jasa_parkir_belum_bayar)} (Batas 90 hr:{' '}
                    {formatRupiah(unit.batas_nominal_lelang)})
                  </span>
                </div>
                <div className="grid grid-cols-2 py-1.5 border-b border-slate-200 gap-3">
                  <span className="text-slate-600">Pokok Pinjaman (0% Bunga &amp; Denda)</span>
                  <span className="text-right font-mono font-semibold text-slate-950">
                    {formatRupiah(unit.nominal_pokok)}
                  </span>
                </div>
                {unit.total_pengeluaran > 0 && (
                  <div className="grid grid-cols-2 py-1.5 border-b border-slate-200 gap-3">
                    <span className="text-slate-600">Biaya Pengeluaran (Bensin/Service)</span>
                    <span className="text-right font-mono font-semibold text-red-800">
                      +{formatRupiah(unit.total_pengeluaran)}
                    </span>
                  </div>
                )}
                <div className="grid grid-cols-2 pt-2.5 mt-0.5 border-t border-slate-300 gap-3 text-[12.5px]">
                  <span className="font-extrabold text-red-900">
                    TOTAL KEWAJIBAN PELUNASAN PENUH
                  </span>
                  <span className="text-right font-mono font-black text-red-900">
                    {formatRupiah(unit.total_penebusan)}
                  </span>
                </div>
              </div>

              <p className="text-left sm:text-justify mb-4">
                Bahwa hingga diterbitkannya Surat Somasi ini, Pihak Peminjam tercatat belum memenuhi jadwal pembayaran biaya jasa penitipan/pengelolaan dan/atau pelunasan pokok pinjaman. Sesuai ketentuan dalam{' '}
                <span className="font-bold">SURAT PERJANJIAN PINJAM-MEMINJAM &amp; PENITIPAN KENDARAAN</span> awal, kami menyampaikan{' '}
                <span className="font-bold">PERINGATAN TEGAS (SOMASI)</span> dengan rincian ketentuan sebagai berikut:
              </p>

              <div className="space-y-4 mb-5">
                <div className="grid grid-cols-[20px_1fr]">
                  <span className="font-bold">1.</span>
                  <div>
                    <div className="font-bold text-slate-950 mb-1 leading-snug">
                      Kewajiban Pinjam-Meminjam (0% Bunga &amp; Denda) dan Jasa Penitipan &amp; Perawatan Kendaraan (Acuan Huruf A.3 &amp; B)
                    </div>
                    <p className="text-left sm:text-justify">
                      Sesuai Huruf A angka 3 perjanjian awal, pinjaman pokok sebesar{' '}
                      <span className="font-bold">{formatRupiah(unit.nominal_pokok)}</span> diberikan{' '}
                      <span className="font-semibold">tanpa bunga dan tanpa denda keterlambatan (0%)</span>, sehingga Pihak Peminjam wajib mengembalikan pokok pinjaman sesuai nominal yang diterima. Adapun sesuai Huruf B angka 1, biaya jasa penitipan/pengelolaan ditetapkan dengan skema: (a) untuk kendaraan roda dua / motor sebesar Rp15.000/hari (nominal pinjaman di bawah Rp3.000.000) dan Rp20.000/hari (nominal pinjaman Rp3.000.000 ke atas); serta (b) untuk kendaraan roda empat / mobil sebesar Rp20.000/hari per kelipatan Rp4.000.000 dari nominal pinjaman (contoh: pinjaman Rp20.000.000 setara dengan Rp100.000/hari) sesuai perhitungan kelipatan yang disepakati para pihak &mdash; yang pada unit kendaraan ini disepakati sebesar{' '}
                      <span className="font-semibold">{formatRupiah(unit.jasa_parkir)}/hari</span>, terhitung sejak tanggal unit diserahkan/dicatat dan dibayarkan setiap 30 hari dari hari pertama berjalan. Sesuai Huruf B angka 3, selama Pihak Peminjam tetap melakukan pembayaran biaya jasa penitipan sesuai jadwal, perjanjian penitipan dapat terus berjalan tanpa pembatasan jangka waktu maksimal 90 hari, dan pelunasan pokok pinjaman beserta tunggakan biaya yang berjalan wajib diselesaikan oleh Pihak Peminjam. Melalui Somasi ini, Pihak Peminjam diperingatkan untuk segera melunasi total kewajiban sebesar{' '}
                      <span className="font-bold">{formatRupiah(unit.total_penebusan)}</span> atau membayar tunggakan jasa penitipan berjalan paling lambat{' '}
                      <span className="font-bold">{config.batasHari} hari kalender</span> sejak tanggal surat ini, yakni tanggal{' '}
                      <span className="font-bold underline">{tglBatasIndo}</span>.
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-[20px_1fr]">
                  <span className="font-bold">2.</span>
                  <div>
                    <div className="font-bold text-slate-950 mb-1 leading-snug">
                      Pemberian Kuasa Menjual kepada Pihak Pemberi Pinjaman jika Terjadi Keterlambatan / Wanprestasi (Acuan Huruf C.1)
                    </div>
                    <p className="text-left sm:text-justify">
                      Sesuai Huruf C angka 1 perjanjian awal, apabila Pihak Peminjam tidak melakukan pembayaran biaya jasa penitipan dan tidak terdapat pemasukan/konfirmasi maupun itikad baik dalam waktu{' '}
                      <span className="font-semibold">5 (lima) hari kalender sejak jatuh tempo</span> atau melewati batas waktu Somasi tanggal{' '}
                      <span className="font-bold">{tglBatasIndo}</span> (termasuk apabila mengalami tunggakan tanpa pembayaran jasa parkir selama{' '}
                      <span className="font-semibold">90 hari berturut-turut</span> setelah penyampaian pemberitahuan/somasi, senilai{' '}
                      {formatRupiah(unit.batas_nominal_lelang)}), maka berdasarkan{' '}
                      <span className="font-semibold">Pasal 1238 dan Pasal 1243 KUHPerdata</span> Pihak Peminjam dinyatakan lalai/wanprestasi. Dalam kondisi tersebut,{' '}
                      <span className="font-bold">
                        Pihak Peminjam telah sepakat dan secara sah menurut hukum perdata (Pasal 1792 KUHPerdata) memberikan kuasa penuh kepada Pihak Pemberi Pinjaman (Pengelola MOTORKU) untuk melakukan penjualan atas kendaraan yang terparkir tersebut pada harga pasar yang wajar guna melunasi kewajiban
                      </span>
                      . Tindakan penjualan tersebut murni pelaksanaan kuasa keperdataan sesuai perjanjian awal dari Pihak Peminjam sehingga tidak mengandung unsur tindak pidana apa pun bagi Pihak Pemberi Pinjaman.
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-[20px_1fr]">
                  <span className="font-bold">3.</span>
                  <div>
                    <div className="font-bold text-slate-950 mb-1 leading-snug">
                      Jaminan Kepemilikan, Kesesuaian STNK-KTP, serta Penyelesaian BPKB Langsung dengan Pembeli (Acuan Huruf A.1, A.2 &amp; C.2)
                    </div>
                    <p className="text-left sm:text-justify">
                      Mengacu pada Huruf A angka 1 dan 2 perjanjian awal, Pihak Peminjam telah menjamin bahwa kendaraan merupakan milik pribadi yang sah, bebas sengketa, bukan barang operan pihak lain, serta tidak sedang terikat perjanjian pembiayaan/kredit (leasing) atau blokir, dan telah memperlihatkan BPKB asli sebagai bukti kepemilikan saat transaksi sementara STNK asli tetap dipegang oleh Pihak Peminjam (dan apabila BPKB hilang atau tidak dapat ditampilkan, identitas pada STNK wajib segaris/sama dengan KTP asli Pihak Peminjam beserta keterangan pendukung yang sah). Sesuai Huruf C angka 2 perjanjian awal, terkait{' '}
                      <span className="italic">{config.catatanKelengkapanSurat}</span>,{' '}
                      <span className="font-bold">
                        Pihak Peminjam sepakat untuk bernegosiasi dan menyelesaikannya secara langsung dengan pihak pembeli unit mengenai pembayaran/penyerahan BPKB tersebut tanpa campur tangan, perantaraan harga, maupun jaminan dari Pihak Pemberi Pinjaman
                      </span>
                      ; Pihak Pemberi Pinjaman hanya memberikan kontak Pihak Peminjam kepada pembeli unit untuk keperluan negosiasi BPKB tersebut.
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-[20px_1fr]">
                  <span className="font-bold">4.</span>
                  <div>
                    <div className="font-bold text-slate-950 mb-1 leading-snug">
                      Perhitungan Hasil Penjualan Kendaraan: Pengembalian Kelebihan atau Kewajiban Kekurangan (Acuan Huruf C.3)
                    </div>
                    <p className="text-left sm:text-justify">
                      Sesuai Huruf C angka 3 perjanjian awal, hasil penjualan unit oleh Pihak Pemberi Pinjaman diperhitungkan terlebih dahulu untuk melunasi seluruh pokok pinjaman (0% bunga &amp; denda) dan tunggakan biaya penitipan/perawatan yang sah.{' '}
                      <span className="font-bold">
                        Apabila terdapat kelebihan dana dari hasil penjualan, sisa tersebut wajib dikembalikan kepada Pihak Peminjam; sebaliknya, apabila masih terdapat kekurangan, sisa kewajiban tersebut tetap menjadi tanggung jawab Pihak Peminjam sesuai kesepakatan.
                      </span>
                    </p>
                  </div>
                </div>
              </div>

              {/* Kotak Rekening */}
              <div className="border border-amber-500 bg-amber-50 px-4 py-3 mb-5 font-sans break-inside-avoid">
                <div className="text-[10.5px] font-bold text-amber-900 uppercase tracking-wide">
                  Pembayaran Resmi Pelunasan / Jasa Parkir Hanya Melalui Rekening:
                </div>
                <div className="text-[13.5px] font-black text-slate-950 font-mono mt-0.5">
                  BANK BCA 2410037249 &mdash; a/n Badru Tammam
                </div>
              </div>

              <p className="text-left sm:text-justify mb-7">
                Demikian Surat Somasi / Peringatan Hukum ini disampaikan secara resmi untuk dapat dilaksanakan sebagaimana mestinya dan guna menghindari konsekuensi hukum maupun pelaksanaan penjualan unit kendaraan berdasarkan kuasa sesuai perjanjian awal.
              </p>

              {/* Tanda Tangan */}
              <div className="flex justify-end break-inside-avoid">
                <div className="w-56 text-left leading-snug space-y-0.5">
                  <div>
                    {config.kotaSurat || 'Jakarta'}, {tglSuratIndo}
                  </div>
                  <div>Hormat kami,</div>
                  <div className="font-bold">{config.jabatanPengelola || 'Pengelola MOTORKU'}</div>
                  <div className="py-1.5">
                    <img
                      src={SOMASI_SIGNATURE_PATH}
                      alt={`Tanda tangan ${config.namaPengelola || 'Badru Tammam'}`}
                      referrerPolicy="no-referrer"
                      className="h-20 w-auto object-contain select-none pointer-events-none mix-blend-multiply"
                    />
                  </div>
                  <div className="font-bold pt-0.5">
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
                  placeholder="Nomor WhatsApp Peminjam (misal: 081234567890)"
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
