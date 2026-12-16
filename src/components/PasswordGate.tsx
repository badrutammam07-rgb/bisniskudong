import React, { useState, useEffect, useCallback } from 'react';
import { Lock, ShieldCheck, Eye, EyeOff, KeyRound, Loader2, AlertCircle } from 'lucide-react';

interface PasswordGateProps {
  onAuthenticated: (token: string) => void;
}

type GateMode = 'loading' | 'setup' | 'login';

export const PasswordGate: React.FC<PasswordGateProps> = ({ onAuthenticated }) => {
  const [mode, setMode] = useState<GateMode>('loading');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const fetchAuthStatus = useCallback(async () => {
    setErrorMessage(null);
    try {
      const res = await fetch('/api/auth/status', {
        method: 'GET',
        headers: { Accept: 'application/json' },
      });
      if (!res.ok) {
        throw new Error('Gagal memeriksa status keamanan server.');
      }
      const data = (await res.json()) as { configured?: boolean; mode?: 'env' | 'claimed' | 'setup' };
      if (data.mode === 'setup' || data.configured === false) {
        setMode('setup');
      } else {
        setMode('login');
      }
    } catch {
      setErrorMessage('Tidak dapat terhubung ke server autentikasi. Silakan muat ulang halaman.');
      setMode('login');
    }
  }, []);

  useEffect(() => {
    fetchAuthStatus();
  }, [fetchAuthStatus]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    const trimmedPassword = password.trim();
    if (!trimmedPassword) {
      setErrorMessage('Mohon masukkan password akses.');
      return;
    }

    if (mode === 'setup') {
      if (trimmedPassword.length < 4) {
        setErrorMessage('Password minimal terdiri dari 4 karakter.');
        return;
      }
      if (trimmedPassword !== confirmPassword.trim()) {
        setErrorMessage('Konfirmasi password tidak cocok.');
        return;
      }
    }

    setIsSubmitting(true);
    try {
      const endpoint = mode === 'setup' ? '/api/auth/setup' : '/api/auth/login';
      const payload =
        mode === 'setup'
          ? { password: trimmedPassword, confirmPassword: confirmPassword.trim() }
          : { password: trimmedPassword };

      const res = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify(payload),
      });

      const data = (await res.json().catch(() => ({}))) as { token?: string; error?: string };

      if (res.status === 409) {
        setPassword('');
        setConfirmPassword('');
        setErrorMessage(data.error || 'Status password telah diperbarui. Silakan masukkan password.');
        await fetchAuthStatus();
        return;
      }

      if (!res.ok || !data.token) {
        setErrorMessage(data.error || 'Password akses tidak sesuai. Silakan coba lagi.');
        return;
      }

      setPassword('');
      setConfirmPassword('');
      onAuthenticated(data.token);
    } catch {
      setErrorMessage('Terjadi gangguan koneksi ke server. Silakan coba lagi.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col items-center justify-center px-4 py-10 text-slate-100">
      <div className="w-full max-w-md luxury-card rounded-2xl p-6 sm:p-8 border border-amber-500/30 shadow-2xl shadow-black/60">
        {/* Brand Header */}
        <div className="flex flex-col items-center text-center mb-6">
          <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-amber-400 via-amber-500 to-amber-700 flex items-center justify-center text-slate-950 font-black text-2xl shadow-lg shadow-amber-500/25 mb-4">
            M
          </div>
          <h1 className="text-2xl font-bold tracking-tight">
            <span className="gold-gradient-text">MOTORKU</span>
          </h1>
          <p className="text-xs text-slate-400 mt-1">
            Sistem Manajemen Penitipan, Parkir &amp; Pembiayaan Gadai Motor
          </p>
        </div>

        {/* Status Banner */}
        <div className="flex items-center justify-center gap-2 px-3 py-2 rounded-xl bg-amber-500/10 border border-amber-500/25 text-amber-300 text-xs font-medium mb-6">
          {mode === 'setup' ? (
            <>
              <KeyRound className="w-4 h-4 text-amber-400 shrink-0" />
              <span>Aktivasi Awal &mdash; Buat Password Akses Aplikasi</span>
            </>
          ) : (
            <>
              <Lock className="w-4 h-4 text-amber-400 shrink-0" />
              <span>Akses Terkunci &mdash; Verifikasi Diperlukan</span>
            </>
          )}
        </div>

        {mode === 'loading' ? (
          <div className="flex flex-col items-center justify-center py-8 gap-3 text-slate-400 text-sm">
            <Loader2 className="w-7 h-7 text-amber-400 animate-spin" />
            <span>Memeriksa proteksi akses...</span>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === 'setup' && (
              <p className="text-xs text-slate-300 leading-relaxed bg-slate-900/70 border border-slate-800 rounded-xl p-3">
                Belum ada password akses yang terdaftar. Silakan buat password akses pertama kali untuk mengunci halaman utama aplikasi.
              </p>
            )}

            <div>
              <label
                htmlFor="gate-password"
                className="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-2"
              >
                {mode === 'setup' ? 'Password Akses Baru' : 'Masukkan Password Akses'}
              </label>
              <div className="relative">
                <input
                  id="gate-password"
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  autoFocus
                  autoComplete={mode === 'setup' ? 'new-password' : 'current-password'}
                  placeholder="Masukkan password..."
                  disabled={isSubmitting}
                  className="w-full px-4 py-3 pr-11 rounded-xl bg-slate-900/90 border border-slate-700/90 text-slate-100 placeholder-slate-500 text-sm focus:outline-none focus:border-amber-400 focus:ring-1 focus:ring-amber-400/50 transition-all disabled:opacity-60"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  title={showPassword ? 'Sembunyikan password' : 'Tampilkan password'}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-amber-300 transition-colors cursor-pointer"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {mode === 'setup' && (
              <div>
                <label
                  htmlFor="gate-confirm-password"
                  className="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-2"
                >
                  Konfirmasi Password
                </label>
                <input
                  id="gate-confirm-password"
                  type={showPassword ? 'text' : 'password'}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  autoComplete="new-password"
                  placeholder="Ulangi password..."
                  disabled={isSubmitting}
                  className="w-full px-4 py-3 rounded-xl bg-slate-900/90 border border-slate-700/90 text-slate-100 placeholder-slate-500 text-sm focus:outline-none focus:border-amber-400 focus:ring-1 focus:ring-amber-400/50 transition-all disabled:opacity-60"
                />
              </div>
            )}

            {errorMessage && (
              <div
                role="alert"
                className="flex items-start gap-2.5 p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs leading-relaxed"
              >
                <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                <span>{errorMessage}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full flex items-center justify-center gap-2 py-3 px-4 rounded-xl text-sm font-bold text-slate-950 bg-gradient-to-r from-amber-400 via-yellow-400 to-amber-500 hover:from-amber-300 hover:to-amber-400 shadow-lg shadow-amber-500/25 transition-all cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Memverifikasi...</span>
                </>
              ) : mode === 'setup' ? (
                <>
                  <ShieldCheck className="w-4 h-4" />
                  <span>Simpan &amp; Masuk ke Halaman Utama</span>
                </>
              ) : (
                <>
                  <ShieldCheck className="w-4 h-4" />
                  <span>Masuk ke Halaman Utama</span>
                </>
              )}
            </button>
          </form>
        )}

        <div className="mt-6 pt-4 border-t border-slate-800/80 text-center text-[11px] text-slate-500">
          Setiap akses ke halaman utama dilindungi verifikasi password server.
        </div>
      </div>
    </div>
  );
};
