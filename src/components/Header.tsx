import { Plus, Bell, Volume2, Cloud, RefreshCw, CloudOff, User, Lock, Link2 } from 'lucide-react';
import { playLuxuryChime } from '../utils/sound';
import { SyncStatus } from '../firebase/units';

interface HeaderProps {
  onOpenAddModal: () => void;
  onOpenPenggadaiModal?: () => void;
  onOpenPerjanjianModal?: () => void;
  totalPenggadai?: number;
  totalActiveUnits: number;
  totalDueAlerts: number;
  soundEnabled: boolean;
  onToggleSound: () => void;
  syncStatus: SyncStatus;
  isRefreshing: boolean;
  onRefresh: () => void;
  onLockApp?: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  onOpenAddModal,
  onOpenPenggadaiModal,
  onOpenPerjanjianModal,
  totalPenggadai = 0,
  totalActiveUnits,
  totalDueAlerts,
  soundEnabled,
  onToggleSound,
  syncStatus,
  isRefreshing,
  onRefresh,
  onLockApp,
}) => {
  const handleTestChime = () => {
    playLuxuryChime();
  };

  return (
    <header className="sticky top-0 z-30 bg-[#0b101b]/95 backdrop-blur-md border-b border-amber-500/20 shadow-lg shadow-black/40">
      {/* Baris Utama: Brand, Status Sinkron & Aksi Utama */}
      <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-14 sm:h-16 gap-3">
          {/* Brand & Live Sync Status */}
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-lg sm:rounded-xl bg-gradient-to-br from-amber-400 via-amber-500 to-amber-700 flex items-center justify-center text-slate-950 font-black text-base sm:text-lg shadow-lg shadow-amber-500/20 shrink-0">
              M
            </div>
            <div className="flex items-center gap-2 min-w-0">
              <a href="/" className="text-base sm:text-xl font-bold tracking-tight text-white shrink-0">
                <span className="gold-gradient-text">MOTORKU</span>
              </a>

              {/* Live Realtime Cloud Sync Badge */}
              {syncStatus === 'connected' && (
                <span
                  title="Data tersinkronisasi otomatis secara realtime antar seluruh perangkat"
                  className="inline-flex items-center gap-1.5 text-[10px] sm:text-[11px] font-medium px-2 py-0.5 bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 rounded-md whitespace-nowrap shrink-0"
                >
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                  <Cloud className="w-3 h-3 text-emerald-400 hidden sm:inline" />
                  <span className="sm:hidden">Sinkron</span>
                  <span className="hidden sm:inline">Sinkron Realtime</span>
                </span>
              )}

              {(syncStatus === 'syncing' || isRefreshing) && (
                <span
                  title="Sedang menyinkronkan data terbaru..."
                  className="inline-flex items-center gap-1.5 text-[10px] sm:text-[11px] font-medium px-2 py-0.5 bg-cyan-500/10 border border-cyan-500/30 text-cyan-300 rounded-md whitespace-nowrap shrink-0"
                >
                  <RefreshCw className="w-3 h-3 text-cyan-400 animate-spin" />
                  <span>Sinkronisasi...</span>
                </span>
              )}

              {syncStatus === 'connecting' && !isRefreshing && (
                <span
                  title="Menghubungkan ke database cloud..."
                  className="inline-flex items-center gap-1.5 text-[10px] sm:text-[11px] font-medium px-2 py-0.5 bg-amber-500/10 border border-amber-500/30 text-amber-300 rounded-md whitespace-nowrap shrink-0"
                >
                  <RefreshCw className="w-3 h-3 text-amber-400 animate-spin" />
                  <span className="hidden sm:inline">Menghubungkan...</span>
                </span>
              )}

              {syncStatus === 'error' && (
                <span
                  title="Mode offline, menggunakan data lokal tersimpan"
                  className="inline-flex items-center gap-1.5 text-[10px] sm:text-[11px] font-medium px-2 py-0.5 bg-rose-500/10 border border-rose-500/30 text-rose-300 rounded-md whitespace-nowrap shrink-0"
                >
                  <CloudOff className="w-3 h-3 text-rose-400" />
                  <span>Offline</span>
                </span>
              )}
            </div>
          </div>

          {/* Right Controls (Desktop Utilities + Primary CTA) */}
          <div className="flex items-center gap-2 shrink-0">
            <div className="hidden md:flex items-center gap-2 text-xs font-medium text-slate-300">
              <button
                onClick={onRefresh}
                disabled={isRefreshing}
                title="Segarkan data langsung dari database cloud"
                className="flex items-center gap-1.5 px-2.5 py-1.5 bg-slate-900/80 hover:bg-slate-800 border border-slate-700/80 hover:border-amber-500/40 rounded-lg text-slate-200 transition-all cursor-pointer disabled:opacity-50 whitespace-nowrap"
              >
                <RefreshCw className={`w-3.5 h-3.5 text-amber-400 ${isRefreshing ? 'animate-spin' : ''}`} />
                <span className="hidden lg:inline">{isRefreshing ? 'Memperbarui...' : 'Segarkan'}</span>
              </button>

              <button
                onClick={handleTestChime}
                title="Klik untuk menguji bunyi notifikasi bel di perangkat"
                className="flex items-center gap-1.5 px-2.5 py-1.5 bg-slate-900/80 hover:bg-slate-800 border border-slate-700/80 hover:border-amber-500/40 rounded-lg text-slate-200 transition-all cursor-pointer whitespace-nowrap"
              >
                <Bell className="w-3.5 h-3.5 text-amber-400" />
                <span className="hidden lg:inline">Tes Bel</span>
              </button>

              <button
                onClick={onToggleSound}
                title="Aktifkan / Matikan suara notifikasi otomatis"
                className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border transition-all cursor-pointer whitespace-nowrap ${
                  soundEnabled
                    ? 'bg-amber-500/10 border-amber-500/40 text-amber-300'
                    : 'bg-slate-900/60 border-slate-800 text-slate-400 hover:text-slate-200'
                }`}
              >
                <Volume2 className="w-3.5 h-3.5" />
                <span className="hidden lg:inline">{soundEnabled ? 'Suara' : 'Mute'}</span>
              </button>

              {onLockApp && (
                <button
                  onClick={onLockApp}
                  title="Kunci aplikasi dan kembali ke layar password"
                  className="flex items-center gap-1.5 px-2.5 py-1.5 bg-slate-900/80 hover:bg-rose-950/60 border border-slate-700/80 hover:border-rose-500/40 rounded-lg text-slate-300 hover:text-rose-300 transition-all cursor-pointer whitespace-nowrap"
                >
                  <Lock className="w-3.5 h-3.5 text-amber-400" />
                  <span className="hidden lg:inline">Kunci</span>
                </button>
              )}
            </div>

            <button
              onClick={onOpenAddModal}
              title="Input Data Unit Motor Baru"
              className="flex items-center gap-1.5 px-3 sm:px-4 py-1.5 sm:py-2 text-xs sm:text-sm font-bold text-slate-950 bg-gradient-to-r from-amber-400 via-yellow-400 to-amber-500 hover:from-amber-300 hover:to-amber-400 rounded-lg shadow-md shadow-amber-500/25 transition-all shrink-0 cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5 sm:w-4 sm:h-4 stroke-[2.5] shrink-0" />
              <span className="hidden sm:inline">Input Data Baru</span>
              <span className="sm:hidden">Input Baru</span>
            </button>
          </div>
        </div>
      </div>

      {/* Baris Kedua: Navigasi Menu & Link Perjanjian (Terpisah rapi, tidak menumpuk) */}
      <div className="border-t border-slate-800/80 bg-[#080d17]/90">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 py-2 flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-2 flex-wrap">
            {onOpenPerjanjianModal && (
              <button
                onClick={onOpenPerjanjianModal}
                title="Bagikan link khusus PDF surat perjanjian untuk calon peminjam"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/45 text-amber-200 rounded-lg transition-all cursor-pointer whitespace-nowrap shadow-sm"
              >
                <Link2 className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                <span>Link Perjanjian</span>
              </button>
            )}

            <button
              onClick={onOpenPenggadaiModal}
              title="Buka direktori data master peminjam terdaftar"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-slate-900/90 hover:bg-slate-800 border border-slate-700/80 hover:border-amber-500/40 rounded-lg text-slate-200 transition-all cursor-pointer whitespace-nowrap"
            >
              <User className="w-3.5 h-3.5 text-amber-400 shrink-0" />
              <span>Data Peminjam ({totalPenggadai})</span>
            </button>
          </div>

          {/* Info Ringkas Desktop */}
          <div className="hidden md:flex items-center gap-2">
            <span className="inline-flex items-center text-[11px] font-mono-numbers px-2.5 py-1 bg-amber-500/10 border border-amber-500/30 text-amber-300 rounded-md whitespace-nowrap">
              {totalActiveUnits} Unit Aktif
            </span>

            {totalDueAlerts > 0 && (
              <span className="inline-flex items-center gap-1 text-[11px] font-mono-numbers px-2.5 py-1 bg-blue-500/20 border border-blue-500/40 text-blue-300 rounded-md whitespace-nowrap">
                <Bell className="w-3 h-3 text-blue-400" />
                {totalDueAlerts} Unit H-2
              </span>
            )}
          </div>

          {/* Kontrol Utilitas Mobile (tidak bertabrakan dengan baris atas) */}
          <div className="flex md:hidden items-center gap-1.5 ml-auto">
            <button
              onClick={onRefresh}
              disabled={isRefreshing}
              title="Segarkan Data Cloud"
              className="p-1.5 text-slate-200 bg-slate-900 border border-slate-700 hover:border-amber-500/40 rounded-lg cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 text-amber-400 ${isRefreshing ? 'animate-spin' : ''}`} />
            </button>

            <button
              onClick={handleTestChime}
              title="Uji Bunyi Bel"
              className="p-1.5 text-amber-400 bg-slate-900 border border-slate-700 hover:border-amber-500/40 rounded-lg cursor-pointer"
            >
              <Bell className="w-3.5 h-3.5" />
            </button>

            <button
              onClick={onToggleSound}
              title="Aktifkan / Matikan Suara"
              className={`p-1.5 rounded-lg border cursor-pointer ${
                soundEnabled
                  ? 'bg-amber-500/10 border-amber-500/40 text-amber-300'
                  : 'bg-slate-900 border-slate-700 text-slate-400'
              }`}
            >
              <Volume2 className="w-3.5 h-3.5" />
            </button>

            {onLockApp && (
              <button
                onClick={onLockApp}
                title="Kunci Aplikasi"
                className="p-1.5 text-slate-200 bg-slate-900 border border-slate-700 hover:border-rose-500/40 hover:text-rose-300 rounded-lg cursor-pointer"
              >
                <Lock className="w-3.5 h-3.5 text-amber-400" />
              </button>
            )}
          </div>
        </div>
      </div>
    </header>
  );
};
