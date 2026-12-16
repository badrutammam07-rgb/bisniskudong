import React, { useState, useEffect } from 'react';
import { Penggadai } from '../types/motor';
import { X, User, Phone, MapPin, CreditCard, Trash2, Check, Save } from 'lucide-react';

interface EditPenggadaiQuickModalProps {
  isOpen: boolean;
  penggadai: Penggadai | null;
  onClose: () => void;
  onSave: (updated: Partial<Penggadai> & { nama: string }) => Promise<void>;
  onDelete?: (id: string) => Promise<void>;
}

export const EditPenggadaiQuickModal: React.FC<EditPenggadaiQuickModalProps> = ({
  isOpen,
  penggadai,
  onClose,
  onSave,
  onDelete,
}) => {
  const [nama, setNama] = useState('');
  const [nik, setNik] = useState('');
  const [alamat, setAlamat] = useState('');
  const [noWhatsapp, setNoWhatsapp] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [savedSuccess, setSavedSuccess] = useState(false);

  useEffect(() => {
    if (penggadai) {
      setNama(penggadai.nama || '');
      setNik(penggadai.nik || '');
      setAlamat(penggadai.alamat || '');
      setNoWhatsapp(penggadai.no_whatsapp || '');
      setSavedSuccess(false);
    }
  }, [penggadai, isOpen]);

  if (!isOpen || !penggadai) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!nama.trim()) {
      alert('Nama penggadai wajib diisi.');
      return;
    }

    setIsSubmitting(true);
    try {
      await onSave({
        id: penggadai.id,
        nama: nama.trim().toUpperCase(),
        nik: nik.trim(),
        alamat: alamat.trim(),
        no_whatsapp: noWhatsapp.trim(),
        created_at: penggadai.created_at,
      });
      setSavedSuccess(true);
      setTimeout(() => {
        setSavedSuccess(false);
        onClose();
      }, 700);
    } catch (err) {
      console.error('Gagal menyimpan perubahan penggadai:', err);
      alert('Gagal menyimpan data penggadai ke database.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDelete = async () => {
    if (!onDelete) return;
    const confirmDelete = window.confirm(
      `Apakah Anda yakin ingin menghapus data penggadai "${penggadai.nama}" secara permanen dari database?`
    );
    if (!confirmDelete) return;

    setIsDeleting(true);
    try {
      await onDelete(penggadai.id);
      onClose();
    } catch (err) {
      console.error('Gagal menghapus penggadai:', err);
      alert('Gagal menghapus data penggadai dari database.');
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-60 flex items-center justify-center p-3 sm:p-4 bg-black/80 backdrop-blur-md">
      <div className="luxury-card bg-[#0d1424] border border-amber-500/40 rounded-2xl shadow-2xl w-full max-w-lg overflow-hidden text-slate-100 flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between px-4 sm:px-6 py-3.5 border-b border-slate-800 bg-slate-900/80">
          <div className="min-w-0 pr-2">
            <h3 className="text-sm sm:text-base font-bold text-white flex items-center gap-2">
              <User className="w-4 h-4 text-amber-400 shrink-0" />
              <span className="gold-gradient-text truncate">Edit Data Penggadai</span>
            </h3>
            <p className="text-[11px] text-slate-400 mt-0.5 truncate">
              Perbarui data identitas yang tersimpan di database
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-white hover:bg-slate-800 rounded-lg transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-4 sm:p-6 space-y-3.5">
          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1">
              Nama Penggadai <span className="text-amber-400">*</span>
            </label>
            <div className="relative">
              <input
                type="text"
                required
                value={nama}
                onChange={(e) => setNama(e.target.value.toUpperCase())}
                placeholder="NAMA LENGKAP PENGGADAI"
                className="w-full pl-9 pr-3 py-2 text-xs bg-slate-950 border border-slate-700 rounded-lg text-slate-100 uppercase font-semibold focus:ring-2 focus:ring-amber-400 outline-hidden"
              />
              <User className="w-4 h-4 text-slate-500 absolute left-3 top-2.5 pointer-events-none" />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1">
              Nomor Induk Kependudukan (NIK KTP)
            </label>
            <div className="relative">
              <input
                type="text"
                inputMode="numeric"
                maxLength={16}
                value={nik}
                onChange={(e) => setNik(e.target.value.replace(/\D/g, '').slice(0, 16))}
                placeholder="16 Digit NIK KTP"
                className="w-full pl-9 pr-3 py-2 text-xs bg-slate-950 border border-slate-700 rounded-lg text-slate-100 font-mono tracking-wider focus:ring-2 focus:ring-amber-400 outline-hidden"
              />
              <CreditCard className="w-4 h-4 text-slate-500 absolute left-3 top-2.5 pointer-events-none" />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1">
              Nomor WhatsApp
            </label>
            <div className="relative">
              <input
                type="tel"
                value={noWhatsapp}
                onChange={(e) => setNoWhatsapp(e.target.value)}
                placeholder="Contoh: 081234567890"
                className="w-full pl-9 pr-3 py-2 text-xs bg-slate-950 border border-slate-700 rounded-lg text-slate-100 font-mono-numbers focus:ring-2 focus:ring-amber-400 outline-hidden"
              />
              <Phone className="w-4 h-4 text-slate-500 absolute left-3 top-2.5 pointer-events-none" />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1">
              Alamat Lengkap
            </label>
            <div className="relative">
              <textarea
                rows={2}
                value={alamat}
                onChange={(e) => setAlamat(e.target.value)}
                placeholder="Alamat domisili penggadai..."
                className="w-full pl-9 pr-3 py-2 text-xs bg-slate-950 border border-slate-700 rounded-lg text-slate-100 focus:ring-2 focus:ring-amber-400 outline-hidden"
              />
              <MapPin className="w-4 h-4 text-slate-500 absolute left-3 top-2.5 pointer-events-none" />
            </div>
          </div>

          {/* Action buttons */}
          <div className="flex items-center justify-between pt-3 border-t border-slate-800 gap-2">
            {onDelete ? (
              <button
                type="button"
                onClick={handleDelete}
                disabled={isDeleting || isSubmitting}
                className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-rose-400 hover:text-white bg-rose-950/40 hover:bg-rose-900/60 border border-rose-500/30 rounded-lg transition-colors cursor-pointer disabled:opacity-50"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>{isDeleting ? 'Menghapus...' : 'Hapus Data'}</span>
              </button>
            ) : <div />}

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                disabled={isSubmitting || isDeleting}
                className="px-3.5 py-1.5 text-xs font-medium text-slate-400 hover:text-white bg-slate-800 hover:bg-slate-700 rounded-lg transition-colors cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={isSubmitting || isDeleting}
                className="flex items-center gap-1.5 px-4 py-1.5 text-xs font-bold text-slate-950 bg-gradient-to-r from-amber-400 to-amber-500 hover:from-amber-300 hover:to-amber-400 rounded-lg shadow-sm transition-all cursor-pointer disabled:opacity-50"
              >
                {savedSuccess ? (
                  <>
                    <Check className="w-3.5 h-3.5" />
                    <span>Tersimpan!</span>
                  </>
                ) : (
                  <>
                    <Save className="w-3.5 h-3.5" />
                    <span>{isSubmitting ? 'Menyimpan...' : 'Simpan Perubahan'}</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
