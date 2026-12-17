import React, { useEffect, useState } from 'react';
import { Download, Printer, FileText, Check } from 'lucide-react';
import {
  PERJANJIAN_CLOSING,
  PERJANJIAN_SECTIONS,
  PERJANJIAN_TITLE,
  generatePerjanjianPdfBlob,
} from '../utils/perjanjianPdf';

/**
 * Halaman publik khusus calon peminjam.
 * Hanya menampilkan dokumen PDF 1 halaman penuh Surat Perjanjian tanpa akses ke halaman utama.
 */
export const PublicPerjanjianPage: React.FC = () => {
  const [downloaded, setDownloaded] = useState(false);

  useEffect(() => {
    document.title = 'Surat Perjanjian Pinjam-Meminjam & Penitipan Kendaraan — MOTORKU';
  }, []);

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

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="min-h-screen w-full bg-[#2b2f33] text-slate-900 flex flex-col">
      {/* Slim Top PDF Viewer Bar (tanpa navigasi ke halaman utama) */}
      <header className="sticky top-0 z-20 bg-[#1e2124] border-b border-white/10 text-slate-100 px-3 sm:px-6 h-12 flex items-center justify-between gap-3 print:hidden shadow-md">
        <div className="flex items-center gap-2.5 min-w-0">
          <FileText className="w-4 h-4 text-rose-400 shrink-0" />
          <span className="text-xs sm:text-sm font-semibold truncate">
            Surat_Perjanjian_MOTORKU.pdf
          </span>
          <span className="hidden xs:inline-block text-[11px] font-mono-numbers px-2 py-0.5 rounded bg-white/10 text-slate-300 shrink-0">
            1 / 1 Halaman
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handlePrint}
            className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-200 bg-white/10 hover:bg-white/15 rounded-md transition-colors cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Cetak</span>
          </button>

          <button
            type="button"
            onClick={handleDownloadPdf}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-950 bg-amber-400 hover:bg-amber-300 rounded-md transition-colors cursor-pointer"
          >
            {downloaded ? (
              <>
                <Check className="w-3.5 h-3.5" />
                <span>PDF Terunduh</span>
              </>
            ) : (
              <>
                <Download className="w-3.5 h-3.5" />
                <span>Unduh PDF</span>
              </>
            )}
          </button>
        </div>
      </header>

      {/* Full-Page Single A4 Document Canvas */}
      <main className="flex-1 w-full py-4 sm:py-8 px-2 sm:px-6 flex justify-center items-start overflow-y-auto">
        <article
          id="printable-perjanjian"
          className="w-full max-w-[794px] bg-white text-slate-950 shadow-2xl border border-slate-300 px-5 sm:px-12 py-6 sm:py-10 font-serif text-[12.5px] sm:text-[13px] leading-[1.6]"
        >
          {/* Kop Surat */}
          <div className="text-center pb-3 border-b-[3px] border-double border-slate-900 mb-5">
            <h1 className="font-sans text-xl sm:text-2xl font-black tracking-[0.18em] text-slate-950">
              MOTORKU
            </h1>
            <p className="font-sans text-[10px] sm:text-[10.5px] font-bold tracking-[0.12em] text-slate-700 uppercase mt-0.5">
              Unit Pengelolaan Penitipan, Parkir &amp; Pinjam-Meminjam Kendaraan
            </p>
          </div>

          {/* Judul Dokumen */}
          <div className="text-center mb-5">
            <h2 className="inline-block font-sans text-[13px] sm:text-[15px] font-extrabold text-slate-950 tracking-wide uppercase border-b-2 border-slate-900 pb-0.5">
              {PERJANJIAN_TITLE}
            </h2>
          </div>

          {/* Bagian A, B, C */}
          <div className="space-y-4">
            {PERJANJIAN_SECTIONS.map((section) => (
              <section key={section.code} className="space-y-2">
                <h3 className="font-bold text-[13px] sm:text-[13.5px] text-slate-950">
                  {section.code}. {section.title}
                </h3>

                <div className="space-y-2 pl-1">
                  {section.items.map((item) => (
                    <div key={item.num} className="grid grid-cols-[20px_1fr] gap-1">
                      <span className="font-bold text-slate-950">{item.num}</span>
                      <div className="space-y-1.5">
                        <p className="text-left sm:text-justify text-slate-900">
                          {item.text}
                        </p>

                        {item.subItems && item.subItems.length > 0 && (
                          <ul className="list-disc pl-5 space-y-1 text-left sm:text-justify text-slate-900">
                            {item.subItems.map((sub, idx) => (
                              <li key={idx}>{sub}</li>
                            ))}
                          </ul>
                        )}

                        {item.closingText && (
                          <p className="text-left sm:text-justify text-slate-900">
                            {item.closingText}
                          </p>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            ))}
          </div>

          {/* Penutup */}
          <div className="mt-5 pt-4 border-t border-slate-300">
            <p className="font-bold text-left sm:text-justify text-slate-950">
              {PERJANJIAN_CLOSING}
            </p>
          </div>

          <div className="mt-6 text-center text-[10.5px] italic text-slate-500">
            Dokumen Resmi MOTORKU &mdash; Halaman 1 dari 1
          </div>
        </article>
      </main>
    </div>
  );
};
