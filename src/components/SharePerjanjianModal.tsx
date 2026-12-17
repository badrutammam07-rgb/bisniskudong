import React, { useEffect, useState } from 'react';
import {
  X,
  Link2,
  Copy,
  Check,
  Send,
  Download,
  ExternalLink,
  FileText,
  Phone,
  ShieldCheck,
  EyeOff,
  RefreshCw,
  Globe,
  AlertTriangle,
} from 'lucide-react';
import {
  generatePerjanjianPdfBlob,
  generatePerjanjianShareWhatsAppUrl,
  getPublicPerjanjianUrl,
} from '../utils/perjanjianPdf';

interface RouteSecurityConfig {
  adminPath: string;
  publicPath: string;
  hideRootPortal: boolean;
  externalPdfUrl: string;
  updatedAt?: string;
}

interface SharePerjanjianModalProps {
  isOpen: boolean;
  onClose: () => void;
  authToken: string;
}

export const SharePerjanjianModal: React.FC<SharePerjanjianModalProps> = ({
  isOpen,
  onClose,
  authToken,
}) => {
  const [copiedPublic, setCopiedPublic] = useState(false);
  const [copiedAdmin, setCopiedAdmin] = useState(false);
  const [waNumber, setWaNumber] = useState('');
  const [downloaded, setDownloaded] = useState(false);

  const [routeConfig, setRouteConfig] = useState<RouteSecurityConfig | null>(null);
  const [loadingConfig, setLoadingConfig] = useState(false);
  const [savingConfig, setSavingConfig] = useState(false);
  const [externalInput, setExternalInput] = useState('');
  const [statusMessage, setStatusMessage] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    if (!isOpen || !authToken) return;
    let cancelled = false;
    setLoadingConfig(true);
    setStatusMessage(null);

    fetch('/api/security/routes', {
      headers: {
        Authorization: `Bearer ${authToken}`,
        Accept: 'application/json',
      },
    })
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error('Gagal memuat pengaturan link'))))
      .then((data: RouteSecurityConfig) => {
        if (cancelled) return;
        setRouteConfig(data);
        setExternalInput(data.externalPdfUrl || '');
      })
      .catch(() => {
        if (!cancelled) {
          setStatusMessage({ type: 'err', text: 'Gagal memuat konfigurasi keamanan link dari server.' });
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingConfig(false);
      });

    return () => {
      cancelled = true;
    };
  }, [isOpen, authToken]);

  if (!isOpen) return null;

  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  const publicUrl = getPublicPerjanjianUrl(routeConfig?.externalPdfUrl);
  const adminUrl = routeConfig ? `${origin}${routeConfig.adminPath}` : `${origin}/`;
  const waHref = generatePerjanjianShareWhatsAppUrl(waNumber, routeConfig?.externalPdfUrl);

  const updateServerSecurity = async (payload: {
    hideRootPortal?: boolean;
    regenerateAdminPath?: boolean;
    externalPdfUrl?: string;
  }) => {
    setSavingConfig(true);
    setStatusMessage(null);
    try {
      const res = await fetch('/api/security/routes', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
          Accept: 'application/json',
        },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setStatusMessage({ type: 'err', text: data?.error || 'Gagal menyimpan pengaturan link.' });
        return;
      }
      setRouteConfig(data);
      setExternalInput(data.externalPdfUrl || '');
      setStatusMessage({ type: 'ok', text: 'Pengaturan keamanan link berhasil diperbarui.' });
    } catch {
      setStatusMessage({ type: 'err', text: 'Terjadi gangguan koneksi saat menyimpan pengaturan.' });
    } finally {
      setSavingConfig(false);
    }
  };

  const copyText = async (value: string, target: 'public' | 'admin', inputId: string) => {
    try {
      await navigator.clipboard.writeText(value);
    } catch {
      const input = document.getElementById(inputId) as HTMLInputElement | null;
      if (input) {
        input.select();
        document.execCommand('copy');
      }
    }
    if (target === 'public') {
      setCopiedPublic(true);
      setTimeout(() => setCopiedPublic(false), 2500);
    } else {
      setCopiedAdmin(true);
      setTimeout(() => setCopiedAdmin(false), 2500);
    }
  };

  const handleDownloadPdf = () => {
    const { blob, fileName } = generatePerjanjianPdfBlob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 4000);
    setDownloaded(true);
    setTimeout(() => setDownloaded(false), 2500);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/80 backdrop-blur-md overflow-y-auto">
      <div className="luxury-card bg-[#0d1424] border border-amber-500/30 rounded-2xl shadow-2xl w-full max-w-xl overflow-hidden text-slate-100 my-auto">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-800 bg-slate-900/90">
          <div className="min-w-0 pr-3">
            <h2 className="text-sm sm:text-base font-bold text-white flex items-center gap-2">
              <FileText className="w-4 h-4 text-amber-400 shrink-0" />
              <span className="truncate">Link Surat Perjanjian &amp; Keamanan Akses</span>
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Link perjanjian dipisahkan dari link rahasia halaman utama admin
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-white hover:bg-slate-800 rounded-lg transition-colors cursor-pointer shrink-0"
            title="Tutup"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 space-y-5 max-h-[82vh] overflow-y-auto">
          {statusMessage && (
            <div
              className={`px-3 py-2 rounded-lg text-xs border ${
                statusMessage.type === 'ok'
                  ? 'bg-emerald-500/10 border-emerald-500/35 text-emerald-300'
                  : 'bg-rose-500/10 border-rose-500/35 text-rose-300'
              }`}
            >
              {statusMessage.text}
            </div>
          )}

          {/* BAGIAN 1: Link Khusus Calon Peminjam */}
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <label className="text-xs font-bold uppercase tracking-wider text-amber-300 flex items-center gap-1.5">
                <Link2 className="w-3.5 h-3.5" />
                <span>1. Link Surat Perjanjian (Calon Peminjam)</span>
              </label>
              <span className="text-[10px] px-2 py-0.5 rounded bg-emerald-500/15 border border-emerald-500/30 text-emerald-300">
                Terisolasi dari Aplikasi Utama
              </span>
            </div>

            <div className="flex items-center gap-2">
              <div className="relative flex-1 min-w-0">
                <input
                  id="perjanjian-public-link-input"
                  type="text"
                  readOnly
                  value={publicUrl}
                  onClick={(e) => (e.target as HTMLInputElement).select()}
                  className="w-full pl-8 pr-3 py-2 text-xs bg-slate-950 border border-slate-700 rounded-lg text-amber-200 font-mono truncate outline-hidden"
                />
                <Link2 className="w-3.5 h-3.5 text-amber-400 absolute left-2.5 top-2.5 pointer-events-none" />
              </div>
              <button
                type="button"
                onClick={() => copyText(publicUrl, 'public', 'perjanjian-public-link-input')}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-bold text-slate-950 bg-amber-400 hover:bg-amber-300 rounded-lg transition-colors cursor-pointer shrink-0 whitespace-nowrap"
              >
                {copiedPublic ? (
                  <>
                    <Check className="w-3.5 h-3.5" />
                    <span>Tersalin!</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    <span>Salin Link</span>
                  </>
                )}
              </button>
            </div>

            <p className="text-[11px] text-slate-400 leading-relaxed">
              Halaman link ini dibuat langsung dari server tanpa kode aplikasi utama maupun database, sehingga calon peminjam hanya melihat dokumen PDF 1 halaman penuh.
            </p>

            {/* Kirim WA + Preview + Unduh */}
            <div className="p-3 bg-slate-900/80 border border-slate-800 rounded-xl space-y-2.5">
              <label className="block text-xs font-semibold text-slate-200">
                Kirim Link Perjanjian ke WhatsApp Calon Peminjam
              </label>
              <div className="flex flex-col sm:flex-row gap-2">
                <div className="relative flex-1">
                  <input
                    type="tel"
                    value={waNumber}
                    onChange={(e) => setWaNumber(e.target.value)}
                    placeholder="Contoh: 081234567890 (opsional)"
                    className="w-full pl-8 pr-3 py-2 text-xs bg-slate-950 border border-slate-700 rounded-lg text-slate-100 focus:ring-2 focus:ring-emerald-400 outline-hidden font-mono-numbers"
                  />
                  <Phone className="w-3.5 h-3.5 text-emerald-400 absolute left-2.5 top-2.5 pointer-events-none" />
                </div>
                <a
                  href={waHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-bold text-slate-950 bg-gradient-to-r from-emerald-400 to-teal-400 hover:from-emerald-300 hover:to-teal-300 rounded-lg shadow-sm transition-all whitespace-nowrap shrink-0"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>Kirim ke WA</span>
                </a>
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-1">
                <a
                  href={publicUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-200 bg-slate-800 hover:bg-slate-700 border border-slate-700 rounded-lg transition-colors"
                >
                  <ExternalLink className="w-3.5 h-3.5 text-amber-400" />
                  <span>Buka Pratinjau</span>
                </a>

                <button
                  type="button"
                  onClick={handleDownloadPdf}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-200 bg-slate-800 hover:bg-slate-700 border border-slate-700 rounded-lg transition-colors cursor-pointer"
                >
                  {downloaded ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-400" />
                      <span className="text-emerald-300">PDF Terunduh</span>
                    </>
                  ) : (
                    <>
                      <Download className="w-3.5 h-3.5 text-rose-400" />
                      <span>Unduh PDF (1 Hal)</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>

          {/* BAGIAN 2: Keamanan Link Halaman Utama (Admin) */}
          <div className="p-4 rounded-xl bg-slate-900/90 border border-amber-500/30 space-y-3">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="text-xs font-bold uppercase tracking-wider text-amber-300 flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-amber-400" />
                <span>2. Link Rahasia Halaman Utama (Admin)</span>
              </div>
              {loadingConfig && <span className="text-[11px] text-slate-400">Memuat...</span>}
            </div>

            <p className="text-[11px] text-slate-300 leading-relaxed">
              Agar calon peminjam yang paham sistem tidak bisa menebak link utama dengan menghapus akhiran URL, gunakan <strong>Link Rahasia Admin</strong> di bawah untuk membuka halaman utama, lalu aktifkan penguncian URL dasar (<code className="text-amber-300">/</code>).
            </p>

            {/* Secret Admin Link Input */}
            <div className="flex items-center gap-2">
              <input
                id="admin-secret-link-input"
                type="text"
                readOnly
                value={adminUrl}
                onClick={(e) => (e.target as HTMLInputElement).select()}
                className="flex-1 min-w-0 px-3 py-2 text-xs bg-slate-950 border border-slate-700 rounded-lg text-emerald-300 font-mono truncate outline-hidden"
              />
              <button
                type="button"
                onClick={() => copyText(adminUrl, 'admin', 'admin-secret-link-input')}
                className="inline-flex items-center gap-1 px-2.5 py-2 text-xs font-semibold text-slate-200 bg-slate-800 hover:bg-slate-700 border border-slate-700 rounded-lg cursor-pointer shrink-0"
                title="Salin Link Rahasia Halaman Utama"
              >
                {copiedAdmin ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedAdmin ? 'Tersalin' : 'Salin'}</span>
              </button>
              <button
                type="button"
                disabled={savingConfig || !routeConfig}
                onClick={() => updateServerSecurity({ regenerateAdminPath: true })}
                className="inline-flex items-center gap-1 px-2.5 py-2 text-xs font-semibold text-amber-300 bg-slate-800 hover:bg-slate-700 border border-slate-700 rounded-lg cursor-pointer shrink-0 disabled:opacity-50"
                title="Acak ulang link rahasia halaman utama"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${savingConfig ? 'animate-spin' : ''}`} />
                <span className="hidden sm:inline">Acak</span>
              </button>
            </div>

            {/* Toggle Hide Root URL */}
            {routeConfig && (
              <div className="flex items-start justify-between gap-3 p-3 rounded-lg bg-slate-950/90 border border-slate-800">
                <div className="space-y-1">
                  <div className="text-xs font-semibold text-white flex items-center gap-1.5">
                    <EyeOff className="w-3.5 h-3.5 text-amber-400" />
                    <span>Sembunyikan Halaman Utama di Link Dasar (/)</span>
                  </div>
                  <p className="text-[11px] text-slate-400 leading-snug">
                    Jika aktif, membuka alamat dasar tanpa Link Rahasia Admin akan menampilkan halaman 404 (Tidak Tersedia).
                  </p>
                  {!routeConfig.hideRootPortal && (
                    <p className="text-[10.5px] text-amber-300/90 flex items-center gap-1 pt-0.5">
                      <AlertTriangle className="w-3 h-3 shrink-0" />
                      <span>Simpan/bookmark Link Rahasia Admin di atas sebelum mengaktifkan!</span>
                    </p>
                  )}
                </div>

                <button
                  type="button"
                  disabled={savingConfig}
                  onClick={() => updateServerSecurity({ hideRootPortal: !routeConfig.hideRootPortal })}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer shrink-0 ${
                    routeConfig.hideRootPortal
                      ? 'bg-emerald-500 text-slate-950 hover:bg-emerald-400'
                      : 'bg-slate-800 text-slate-200 hover:bg-slate-700 border border-slate-600'
                  }`}
                >
                  {routeConfig.hideRootPortal ? 'Aktif (Terkunci)' : 'Aktifkan'}
                </button>
              </div>
            )}
          </div>

          {/* BAGIAN 3: Opsional Domain Eksternal Berbeda Total (Google Drive, dll) */}
          <div className="p-3.5 rounded-xl bg-slate-900/60 border border-slate-800 space-y-2">
            <label className="text-xs font-semibold text-slate-200 flex items-center gap-1.5">
              <Globe className="w-3.5 h-3.5 text-cyan-400" />
              <span>Opsional: Gunakan Link PDF Domain Eksternal (Google Drive / Lainnya)</span>
            </label>
            <p className="text-[11px] text-slate-400 leading-snug">
              Jika Anda ingin domain link perjanjian 100% berbeda dari server ini, unduh PDF di atas, unggah ke Google Drive, lalu tempel link bagikannya di sini.
            </p>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="url"
                value={externalInput}
                onChange={(e) => setExternalInput(e.target.value)}
                placeholder="https://drive.google.com/file/d/..."
                className="flex-1 px-3 py-1.5 text-xs bg-slate-950 border border-slate-700 rounded-lg text-slate-100 outline-hidden focus:ring-2 focus:ring-cyan-400"
              />
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  disabled={savingConfig}
                  onClick={() => updateServerSecurity({ externalPdfUrl: externalInput })}
                  className="px-3 py-1.5 text-xs font-semibold text-slate-950 bg-cyan-400 hover:bg-cyan-300 rounded-lg cursor-pointer disabled:opacity-50"
                >
                  Simpan
                </button>
                {routeConfig?.externalPdfUrl && (
                  <button
                    type="button"
                    disabled={savingConfig}
                    onClick={() => updateServerSecurity({ externalPdfUrl: '' })}
                    className="px-2.5 py-1.5 text-xs font-semibold text-slate-300 bg-slate-800 hover:bg-slate-700 border border-slate-700 rounded-lg cursor-pointer"
                  >
                    Reset
                  </button>
                )}
              </div>
            </div>
          </div>

          <div className="flex justify-end pt-1">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-1.5 text-xs font-semibold text-slate-300 hover:text-white bg-slate-800 hover:bg-slate-700 rounded-lg cursor-pointer"
            >
              Tutup
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
