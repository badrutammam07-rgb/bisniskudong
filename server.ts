import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import type { Request, Response, NextFunction } from 'express';
import { jsPDF } from 'jspdf';
import { initializeApp, getApps } from 'firebase/app';
import { getFirestore, doc, getDoc, setDoc } from 'firebase/firestore';
import {
  PERJANJIAN_TITLE,
  PERJANJIAN_SECTIONS,
  PERJANJIAN_CLOSING,
  PUBLIC_PERJANJIAN_PATH,
  PUBLIC_PERJANJIAN_PDF_API,
} from './src/shared/perjanjianData.ts';

interface ClaimedCredential {
  salt: string;
  hash: string;
  claimedAt: string;
}

interface RouteSecurityConfig {
  adminPath: string;
  publicPath: string;
  hideRootPortal: boolean;
  externalPdfUrl: string;
  updatedAt: string;
}

interface RateBucket {
  count: number;
  resetAt: number;
}

const PORT = Number(process.env.PORT) || 3000;
const HOST = '0.0.0.0';
const SESSION_TTL_MS = 12 * 60 * 60 * 1000;
const SESSION_SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');

const firebaseConfigPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
const firebaseConfig = JSON.parse(fs.readFileSync(firebaseConfigPath, 'utf8')) as {
  projectId: string;
  appId: string;
  apiKey: string;
  authDomain: string;
  firestoreDatabaseId: string;
  storageBucket?: string;
  messagingSenderId?: string;
};

const firebaseApp = getApps().length > 0 ? getApps()[0] : initializeApp(firebaseConfig);
const db = getFirestore(firebaseApp, firebaseConfig.firestoreDatabaseId);

let cachedClaimedCredential: ClaimedCredential | null = null;
let cachedRouteSecurity: RouteSecurityConfig | null = null;
let isSetupInFlight = false;

const loginAttempts = new Map<string, RateBucket>();
const RATE_WINDOW_MS = 5 * 60 * 1000;
const MAX_FAILED_ATTEMPTS = 10;

function getClientIp(req: Request): string {
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.length > 0) {
    return forwarded.split(',')[0].trim();
  }
  return req.socket.remoteAddress || 'unknown';
}

function checkRateLimit(ip: string): { allowed: boolean; retryAfterSec?: number } {
  const now = Date.now();
  const bucket = loginAttempts.get(ip);
  if (!bucket || now >= bucket.resetAt) {
    return { allowed: true };
  }
  if (bucket.count >= MAX_FAILED_ATTEMPTS) {
    return { allowed: false, retryAfterSec: Math.ceil((bucket.resetAt - now) / 1000) };
  }
  return { allowed: true };
}

function recordFailedAttempt(ip: string): void {
  const now = Date.now();
  const bucket = loginAttempts.get(ip);
  if (!bucket || now >= bucket.resetAt) {
    loginAttempts.set(ip, { count: 1, resetAt: now + RATE_WINDOW_MS });
  } else {
    bucket.count += 1;
  }
}

function clearFailedAttempts(ip: string): void {
  loginAttempts.delete(ip);
}

function getEnvAccessPassword(): string {
  return (process.env.APP_ACCESS_PASSWORD || '').trim();
}

async function loadClaimedCredential(): Promise<ClaimedCredential | null> {
  if (cachedClaimedCredential) {
    return cachedClaimedCredential;
  }
  try {
    const snap = await getDoc(doc(db, 'metadata', 'access_lock'));
    if (snap.exists()) {
      const data = snap.data();
      if (
        data &&
        typeof data.salt === 'string' &&
        typeof data.hash === 'string' &&
        data.salt.length > 0 &&
        data.hash.length > 0
      ) {
        cachedClaimedCredential = {
          salt: data.salt,
          hash: data.hash,
          claimedAt: typeof data.claimedAt === 'string' ? data.claimedAt : new Date().toISOString(),
        };
        return cachedClaimedCredential;
      }
    }
  } catch (err) {
    console.warn('Tidak dapat membaca metadata/access_lock dari Firestore:', err);
  }
  return null;
}

async function saveClaimedCredential(salt: string, hash: string): Promise<ClaimedCredential> {
  const record: ClaimedCredential = {
    salt,
    hash,
    claimedAt: new Date().toISOString(),
  };
  cachedClaimedCredential = record;
  try {
    await setDoc(doc(db, 'metadata', 'access_lock'), record);
  } catch (err) {
    console.warn('Gagal menyimpan metadata/access_lock ke Firestore (menggunakan memori server):', err);
  }
  return record;
}

function timingSafeCompareSha256(a: string, b: string): boolean {
  const digestA = crypto.createHash('sha256').update(a, 'utf8').digest();
  const digestB = crypto.createHash('sha256').update(b, 'utf8').digest();
  return crypto.timingSafeEqual(digestA, digestB);
}

function verifyScryptPassword(password: string, salt: string, storedHashHex: string): boolean {
  const derived = crypto.scryptSync(password, salt, 64);
  const storedBuf = Buffer.from(storedHashHex, 'hex');
  if (derived.length !== storedBuf.length) {
    return false;
  }
  return crypto.timingSafeEqual(derived, storedBuf);
}

function issueSessionToken(): { token: string; expiresAt: number } {
  const now = Date.now();
  const expiresAt = now + SESSION_TTL_MS;
  const payload = {
    sub: 'motorku-access',
    iat: now,
    exp: expiresAt,
    jti: crypto.randomBytes(12).toString('hex'),
  };
  const payloadB64 = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sigB64 = crypto.createHmac('sha256', SESSION_SECRET).update(payloadB64).digest('base64url');
  return {
    token: `${payloadB64}.${sigB64}`,
    expiresAt,
  };
}

function verifySessionToken(token: string): boolean {
  const parts = token.split('.');
  if (parts.length !== 2) return false;
  const [payloadB64, sigB64] = parts;
  if (!payloadB64 || !sigB64) return false;

  const expectedSigB64 = crypto.createHmac('sha256', SESSION_SECRET).update(payloadB64).digest('base64url');
  const sigBuf = Buffer.from(sigB64, 'utf8');
  const expectedBuf = Buffer.from(expectedSigB64, 'utf8');
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return false;
  }

  try {
    const parsed = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8')) as {
      sub?: string;
      exp?: number;
    };
    return parsed.sub === 'motorku-access' && typeof parsed.exp === 'number' && parsed.exp > Date.now();
  } catch {
    return false;
  }
}

function generateAdminPath(): string {
  return `/portal-${crypto.randomBytes(4).toString('hex')}`;
}

function isValidAdminPath(p: string): boolean {
  return /^\/portal-[a-f0-9]{6,16}$/.test(p);
}

async function loadRouteSecurityConfig(): Promise<RouteSecurityConfig> {
  if (cachedRouteSecurity) {
    return cachedRouteSecurity;
  }
  try {
    const snap = await getDoc(doc(db, 'metadata', 'route_security'));
    if (snap.exists()) {
      const data = snap.data();
      if (data && typeof data.adminPath === 'string' && isValidAdminPath(data.adminPath)) {
        cachedRouteSecurity = {
          adminPath: data.adminPath,
          publicPath: PUBLIC_PERJANJIAN_PATH,
          hideRootPortal: Boolean(data.hideRootPortal),
          externalPdfUrl: typeof data.externalPdfUrl === 'string' ? data.externalPdfUrl : '',
          updatedAt: typeof data.updatedAt === 'string' ? data.updatedAt : new Date().toISOString(),
        };
        return cachedRouteSecurity;
      }
    }
  } catch (err) {
    console.warn('Tidak dapat membaca metadata/route_security dari Firestore:', err);
  }

  const initial: RouteSecurityConfig = {
    adminPath: generateAdminPath(),
    publicPath: PUBLIC_PERJANJIAN_PATH,
    hideRootPortal: false,
    externalPdfUrl: '',
    updatedAt: new Date().toISOString(),
  };
  cachedRouteSecurity = initial;
  try {
    await setDoc(doc(db, 'metadata', 'route_security'), initial);
  } catch (err) {
    console.warn('Gagal menyimpan metadata/route_security awal ke Firestore:', err);
  }
  return initial;
}

async function saveRouteSecurityConfig(config: RouteSecurityConfig): Promise<RouteSecurityConfig> {
  cachedRouteSecurity = config;
  try {
    await setDoc(doc(db, 'metadata', 'route_security'), config);
  } catch (err) {
    console.warn('Gagal menyimpan metadata/route_security ke Firestore:', err);
  }
  return config;
}

function requireAuth(req: Request, res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Akses ditolak. Silakan login terlebih dahulu.' });
    return;
  }
  const token = authHeader.slice('Bearer '.length).trim();
  if (!verifySessionToken(token)) {
    res.status(401).json({ error: 'Sesi login tidak valid atau telah berakhir.' });
    return;
  }
  next();
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function buildPerjanjianPdfBuffer(): Buffer {
  const docPdf = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
    compress: true,
  });

  const pageWidth = docPdf.internal.pageSize.getWidth();
  const marginX = 18;
  const contentWidth = pageWidth - marginX * 2;
  let y = 14;

  const writeJustified = (
    text: string,
    opts?: { fontSize?: number; lineHeight?: number; indent?: number; bold?: boolean; justify?: boolean }
  ) => {
    const fontSize = opts?.fontSize ?? 9.2;
    const lineHeight = opts?.lineHeight ?? 4.25;
    const indent = opts?.indent ?? 0;
    const justify = opts?.justify ?? true;
    const availWidth = contentWidth - indent;
    const startX = marginX + indent;

    docPdf.setFont('times', opts?.bold ? 'bold' : 'normal');
    docPdf.setFontSize(fontSize);
    docPdf.setTextColor(15, 23, 42);

    const lines = docPdf.splitTextToSize(text, availWidth) as string[];
    lines.forEach((line, idx) => {
      const isLastLine = idx === lines.length - 1;
      const trimmed = line.trim();
      if (justify && !isLastLine && trimmed.includes(' ')) {
        const words = trimmed.split(/\s+/);
        if (words.length > 1) {
          const wordsWidth = words.reduce((sum, w) => sum + docPdf.getTextWidth(w), 0);
          const totalGap = availWidth - wordsWidth;
          if (totalGap > 0 && totalGap < availWidth * 0.35) {
            const spaceWidth = totalGap / (words.length - 1);
            let curX = startX;
            words.forEach((w) => {
              docPdf.text(w, curX, y);
              curX += docPdf.getTextWidth(w) + spaceWidth;
            });
          } else {
            docPdf.text(trimmed, startX, y);
          }
        } else {
          docPdf.text(trimmed, startX, y);
        }
      } else {
        docPdf.text(trimmed, startX, y);
      }
      y += lineHeight;
    });
  };

  docPdf.setFont('helvetica', 'bold');
  docPdf.setFontSize(14.5);
  docPdf.setTextColor(15, 23, 42);
  docPdf.text('MOTORKU', pageWidth / 2, y, { align: 'center' });
  y += 4.6;

  docPdf.setFont('helvetica', 'bold');
  docPdf.setFontSize(8.8);
  docPdf.setTextColor(51, 65, 85);
  docPdf.text('UNIT PENGELOLAAN PENITIPAN, PARKIR & PINJAM-MEMINJAM KENDARAAN', pageWidth / 2, y, {
    align: 'center',
  });
  y += 3.8;

  docPdf.setDrawColor(15, 23, 42);
  docPdf.setLineWidth(0.85);
  docPdf.line(marginX, y, pageWidth - marginX, y);
  y += 1.0;
  docPdf.setLineWidth(0.3);
  docPdf.line(marginX, y, pageWidth - marginX, y);
  y += 6.2;

  docPdf.setFont('helvetica', 'bold');
  docPdf.setFontSize(10.8);
  docPdf.setTextColor(15, 23, 42);
  docPdf.text(PERJANJIAN_TITLE, pageWidth / 2, y, { align: 'center' });
  const titleW = docPdf.getTextWidth(PERJANJIAN_TITLE);
  docPdf.setDrawColor(15, 23, 42);
  docPdf.setLineWidth(0.35);
  docPdf.line((pageWidth - titleW) / 2, y + 1.1, (pageWidth + titleW) / 2, y + 1.1);
  y += 7;

  for (const section of PERJANJIAN_SECTIONS) {
    docPdf.setFont('times', 'bold');
    docPdf.setFontSize(9.8);
    docPdf.setTextColor(15, 23, 42);
    docPdf.text(`${section.code}. ${section.title}`, marginX, y);
    y += 4.6;

    for (const item of section.items) {
      docPdf.setFont('times', 'bold');
      docPdf.setFontSize(9.1);
      docPdf.setTextColor(15, 23, 42);
      docPdf.text(item.num, marginX + 1.5, y);

      writeJustified(item.text, { fontSize: 9.1, lineHeight: 4.15, indent: 6.5, justify: true });

      if (item.subItems && item.subItems.length > 0) {
        y += 0.6;
        for (const sub of item.subItems) {
          docPdf.setFont('times', 'normal');
          docPdf.setFontSize(9.0);
          docPdf.text('•', marginX + 8.0, y);
          writeJustified(sub, { fontSize: 9.0, lineHeight: 4.1, indent: 11.5, justify: true });
          y += 0.5;
        }
      }

      if (item.closingText) {
        y += 0.4;
        writeJustified(item.closingText, { fontSize: 9.0, lineHeight: 4.1, indent: 6.5, justify: true });
      }

      y += 1.6;
    }

    y += 1.8;
  }

  y += 1.0;
  docPdf.setDrawColor(203, 213, 225);
  docPdf.setLineWidth(0.3);
  docPdf.line(marginX, y, pageWidth - marginX, y);
  y += 4.5;

  writeJustified(PERJANJIAN_CLOSING, {
    fontSize: 9.2,
    lineHeight: 4.3,
    indent: 0,
    bold: true,
    justify: true,
  });

  docPdf.setFont('times', 'italic');
  docPdf.setFontSize(8);
  docPdf.setTextColor(100, 116, 139);
  docPdf.text('Dokumen Resmi MOTORKU — Halaman 1 dari 1', pageWidth / 2, 287, { align: 'center' });

  return Buffer.from(docPdf.output('arraybuffer'));
}

function renderStandalonePerjanjianHtml(): string {
  const sectionsHtml = PERJANJIAN_SECTIONS.map((section) => {
    const itemsHtml = section.items
      .map((item) => {
        const subHtml =
          item.subItems && item.subItems.length > 0
            ? `<ul>${item.subItems.map((s) => `<li>${escapeHtml(s)}</li>`).join('')}</ul>`
            : '';
        const closingHtml = item.closingText ? `<p>${escapeHtml(item.closingText)}</p>` : '';
        return `
          <div class="item-row">
            <span class="item-num">${escapeHtml(item.num)}</span>
            <div class="item-body">
              <p>${escapeHtml(item.text)}</p>
              ${subHtml}
              ${closingHtml}
            </div>
          </div>`;
      })
      .join('');

    return `
      <section class="section">
        <h3>${escapeHtml(section.code)}. ${escapeHtml(section.title)}</h3>
        <div class="items">${itemsHtml}</div>
      </section>`;
  }).join('');

  return `<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Surat Perjanjian Pinjam-Meminjam &amp; Penitipan Kendaraan — MOTORKU</title>
  <style>
    *, *::before, *::after { box-sizing: border-box; }
    body {
      margin: 0;
      background: #2b2f33;
      color: #0f172a;
      font-family: Georgia, "Times New Roman", serif;
      min-height: 100vh;
      display: flex;
      flex-direction: column;
    }
    .topbar {
      position: sticky;
      top: 0;
      z-index: 20;
      height: 48px;
      background: #1e2124;
      border-bottom: 1px solid rgba(255,255,255,0.1);
      color: #f1f5f9;
      padding: 0 16px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      box-shadow: 0 2px 10px rgba(0,0,0,0.35);
    }
    .topbar-left {
      display: flex;
      align-items: center;
      gap: 8px;
      min-width: 0;
    }
    .doc-name {
      font-size: 13px;
      font-weight: 600;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .page-badge {
      font-size: 11px;
      padding: 2px 8px;
      border-radius: 4px;
      background: rgba(255,255,255,0.1);
      color: #cbd5e1;
      white-space: nowrap;
    }
    .topbar-actions {
      display: flex;
      align-items: center;
      gap: 8px;
      flex-shrink: 0;
    }
    .btn {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 6px 12px;
      border-radius: 6px;
      font-size: 12px;
      font-weight: 600;
      text-decoration: none;
      border: none;
      cursor: pointer;
    }
    .btn-print {
      background: rgba(255,255,255,0.1);
      color: #e2e8f0;
    }
    .btn-print:hover { background: rgba(255,255,255,0.18); }
    .btn-pdf {
      background: #fbbf24;
      color: #020617;
    }
    .btn-pdf:hover { background: #fcd34d; }
    .canvas {
      flex: 1;
      padding: 24px 12px 40px;
      display: flex;
      justify-content: center;
      align-items: flex-start;
    }
    .sheet {
      width: 100%;
      max-width: 794px;
      background: #ffffff;
      border: 1px solid #cbd5e1;
      box-shadow: 0 20px 50px rgba(0,0,0,0.45);
      padding: 36px 44px;
      font-size: 13px;
      line-height: 1.6;
    }
    .kop {
      text-align: center;
      padding-bottom: 12px;
      border-bottom: 3px double #0f172a;
      margin-bottom: 18px;
    }
    .kop h1 {
      margin: 0;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      font-size: 22px;
      font-weight: 900;
      letter-spacing: 0.18em;
      color: #020617;
    }
    .kop p {
      margin: 4px 0 0;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      font-size: 10.5px;
      font-weight: 700;
      letter-spacing: 0.12em;
      color: #334155;
      text-transform: uppercase;
    }
    .doc-title-wrap {
      text-align: center;
      margin-bottom: 18px;
    }
    .doc-title {
      display: inline-block;
      margin: 0;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      font-size: 14.5px;
      font-weight: 800;
      letter-spacing: 0.04em;
      text-transform: uppercase;
      border-bottom: 2px solid #0f172a;
      padding-bottom: 2px;
      color: #020617;
    }
    .section { margin-bottom: 14px; }
    .section h3 {
      margin: 0 0 6px;
      font-size: 13.5px;
      font-weight: 700;
      color: #020617;
    }
    .items { padding-left: 4px; }
    .item-row {
      display: grid;
      grid-template-columns: 20px 1fr;
      gap: 4px;
      margin-bottom: 7px;
    }
    .item-num { font-weight: 700; color: #020617; }
    .item-body p {
      margin: 0 0 6px;
      text-align: justify;
      color: #0f172a;
    }
    .item-body p:last-child { margin-bottom: 0; }
    .item-body ul {
      margin: 4px 0 6px;
      padding-left: 20px;
      text-align: justify;
    }
    .item-body li { margin-bottom: 4px; }
    .closing {
      margin-top: 18px;
      padding-top: 14px;
      border-top: 1px solid #cbd5e1;
      font-weight: 700;
      text-align: justify;
      color: #020617;
    }
    .footer-note {
      margin-top: 22px;
      text-align: center;
      font-size: 10.5px;
      font-style: italic;
      color: #64748b;
    }
    @media (max-width: 640px) {
      .sheet { padding: 22px 18px; font-size: 12.5px; }
      .item-body p, .item-body ul, .closing { text-align: left; }
      .btn-print, .page-badge { display: none; }
    }
    @media print {
      body { background: #fff; }
      .topbar { display: none !important; }
      .canvas { padding: 0; }
      .sheet {
        box-shadow: none;
        border: none;
        padding: 16px 24px;
        max-width: 794px;
      }
    }
  </style>
</head>
<body>
  <header class="topbar">
    <div class="topbar-left">
      <span class="doc-name">Surat_Perjanjian_MOTORKU.pdf</span>
      <span class="page-badge">1 / 1 Halaman</span>
    </div>
    <div class="topbar-actions">
      <button type="button" class="btn btn-print" onclick="window.print()">Cetak</button>
      <a class="btn btn-pdf" href="${PUBLIC_PERJANJIAN_PDF_API}" download="Surat_Perjanjian_MOTORKU.pdf">Unduh PDF</a>
    </div>
  </header>
  <main class="canvas">
    <article class="sheet">
      <div class="kop">
        <h1>MOTORKU</h1>
        <p>Unit Pengelolaan Penitipan, Parkir &amp; Pinjam-Meminjam Kendaraan</p>
      </div>
      <div class="doc-title-wrap">
        <h2 class="doc-title">${escapeHtml(PERJANJIAN_TITLE)}</h2>
      </div>
      ${sectionsHtml}
      <div class="closing">${escapeHtml(PERJANJIAN_CLOSING)}</div>
      <div class="footer-note">Dokumen Resmi MOTORKU &mdash; Halaman 1 dari 1</div>
    </article>
  </main>
</body>
</html>`;
}

function renderNeutralNotFoundHtml(): string {
  return `<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>404 — Halaman Tidak Tersedia</title>
  <style>
    body {
      margin: 0;
      min-height: 100vh;
      display: flex;
      align-items: center;
      justify-content: center;
      background: #0f172a;
      color: #cbd5e1;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      padding: 24px;
      text-align: center;
    }
    .box {
      max-width: 420px;
      padding: 28px 24px;
      border: 1px solid #1e293b;
      border-radius: 14px;
      background: #0b1120;
    }
    h1 { margin: 0 0 8px; font-size: 20px; color: #f8fafc; }
    p { margin: 0; font-size: 13px; color: #94a3b8; line-height: 1.6; }
  </style>
</head>
<body>
  <div class="box">
    <h1>Halaman Tidak Tersedia</h1>
    <p>Alamat yang Anda buka tidak tersedia atau memerlukan tautan akses khusus.</p>
  </div>
</body>
</html>`;
}

async function startServer(): Promise<void> {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '16kb' }));

  app.get('/api/auth/status', async (_req: Request, res: Response) => {
    const envPass = getEnvAccessPassword();
    if (envPass.length > 0) {
      res.json({ configured: true, mode: 'env' });
      return;
    }
    const claimed = await loadClaimedCredential();
    if (claimed) {
      res.json({ configured: true, mode: 'claimed' });
      return;
    }
    res.json({ configured: false, mode: 'setup' });
  });

  app.post('/api/auth/setup', async (req: Request, res: Response) => {
    const ip = getClientIp(req);
    const rate = checkRateLimit(ip);
    if (!rate.allowed) {
      res.status(429).json({
        error: `Terlalu banyak percobaan. Silakan coba lagi dalam ${rate.retryAfterSec} detik.`,
      });
      return;
    }

    if (isSetupInFlight) {
      res.status(409).json({ error: 'Proses aktivasi sedang berjalan, silakan tunggu sebentar.' });
      return;
    }

    isSetupInFlight = true;
    try {
      const envPass = getEnvAccessPassword();
      if (envPass.length > 0) {
        res.status(409).json({ error: 'Password akses sudah diatur di server.' });
        return;
      }

      const existing = await loadClaimedCredential();
      if (existing) {
        res.status(409).json({ error: 'Password akses sudah pernah diatur sebelumnya.' });
        return;
      }

      const body = req.body as { password?: unknown; confirmPassword?: unknown } | undefined;
      const password = typeof body?.password === 'string' ? body.password.trim() : '';
      const confirmPassword = typeof body?.confirmPassword === 'string' ? body.confirmPassword.trim() : '';

      if (password.length < 4 || password.length > 128) {
        res.status(400).json({ error: 'Password harus terdiri dari 4 hingga 128 karakter.' });
        return;
      }

      if (password !== confirmPassword) {
        res.status(400).json({ error: 'Konfirmasi password tidak cocok.' });
        return;
      }

      const salt = crypto.randomBytes(16).toString('hex');
      const hash = crypto.scryptSync(password, salt, 64).toString('hex');
      await saveClaimedCredential(salt, hash);

      clearFailedAttempts(ip);
      const session = issueSessionToken();
      res.status(201).json(session);
    } finally {
      isSetupInFlight = false;
    }
  });

  app.post('/api/auth/login', async (req: Request, res: Response) => {
    const ip = getClientIp(req);
    const rate = checkRateLimit(ip);
    if (!rate.allowed) {
      res.status(429).json({
        error: `Terlalu banyak percobaan login salah. Coba lagi dalam ${rate.retryAfterSec} detik.`,
      });
      return;
    }

    const body = req.body as { password?: unknown } | undefined;
    const password = typeof body?.password === 'string' ? body.password.trim() : '';

    if (password.length === 0 || password.length > 128) {
      res.status(400).json({ error: 'Mohon masukkan password akses terlebih dahulu.' });
      return;
    }

    const envPass = getEnvAccessPassword();
    if (envPass.length > 0) {
      if (timingSafeCompareSha256(password, envPass)) {
        clearFailedAttempts(ip);
        res.json(issueSessionToken());
        return;
      }
      recordFailedAttempt(ip);
      res.status(401).json({ error: 'Password salah. Silakan masukkan password akses yang benar.' });
      return;
    }

    const claimed = await loadClaimedCredential();
    if (!claimed) {
      res.status(409).json({ error: 'Password akses belum diatur. Silakan buat password terlebih dahulu.' });
      return;
    }

    if (verifyScryptPassword(password, claimed.salt, claimed.hash)) {
      clearFailedAttempts(ip);
      res.json(issueSessionToken());
      return;
    }

    recordFailedAttempt(ip);
    res.status(401).json({ error: 'Password salah. Silakan masukkan password akses yang benar.' });
  });

  app.get('/api/auth/verify', (req: Request, res: Response) => {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      res.status(401).json({ authenticated: false });
      return;
    }
    const token = authHeader.slice('Bearer '.length).trim();
    if (!verifySessionToken(token)) {
      res.status(401).json({ authenticated: false });
      return;
    }
    res.json({ authenticated: true });
  });

  // ===== ROUTE SECURITY & ISOLATED PUBLIC DOCUMENT ENDPOINTS =====
  app.get('/api/security/routes', requireAuth, async (_req: Request, res: Response) => {
    const cfg = await loadRouteSecurityConfig();
    res.json(cfg);
  });

  app.put('/api/security/routes', requireAuth, async (req: Request, res: Response) => {
    const current = await loadRouteSecurityConfig();
    const body = req.body as {
      hideRootPortal?: unknown;
      regenerateAdminPath?: unknown;
      externalPdfUrl?: unknown;
    } | undefined;

    let nextAdminPath = current.adminPath;
    if (body?.regenerateAdminPath === true) {
      nextAdminPath = generateAdminPath();
    }

    let nextHideRoot = current.hideRootPortal;
    if (typeof body?.hideRootPortal === 'boolean') {
      nextHideRoot = body.hideRootPortal;
    }

    let nextExternalUrl = current.externalPdfUrl;
    if (typeof body?.externalPdfUrl === 'string') {
      const candidate = body.externalPdfUrl.trim();
      if (candidate === '') {
        nextExternalUrl = '';
      } else {
        try {
          const parsed = new URL(candidate);
          if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
            res.status(400).json({ error: 'Link eksternal harus menggunakan http:// atau https://' });
            return;
          }
          nextExternalUrl = parsed.toString();
        } catch {
          res.status(400).json({ error: 'Format link eksternal tidak valid.' });
          return;
        }
      }
    }

    const updated = await saveRouteSecurityConfig({
      adminPath: nextAdminPath,
      publicPath: PUBLIC_PERJANJIAN_PATH,
      hideRootPortal: nextHideRoot,
      externalPdfUrl: nextExternalUrl,
      updatedAt: new Date().toISOString(),
    });
    res.json(updated);
  });

  app.get(PUBLIC_PERJANJIAN_PDF_API, (req: Request, res: Response) => {
    const pdfBuf = buildPerjanjianPdfBuffer();
    const isInline = req.query.inline === '1';
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader(
      'Content-Disposition',
      `${isInline ? 'inline' : 'attachment'}; filename="Surat_Perjanjian_MOTORKU.pdf"`
    );
    res.setHeader('Cache-Control', 'no-store');
    res.send(pdfBuf);
  });

  app.get(
    [PUBLIC_PERJANJIAN_PATH, '/surat-perjanjian', '/perjanjian', '/dokumen-perjanjian'],
    (_req: Request, res: Response) => {
      res.setHeader('Cache-Control', 'no-store');
      res.type('html').send(renderStandalonePerjanjianHtml());
    }
  );

  // Guard halaman utama ('/') & route tak dikenal saat mode sembunyikan halaman utama diaktifkan
  app.use(async (req: Request, res: Response, next: NextFunction) => {
    if (req.method !== 'GET') {
      next();
      return;
    }
    const normPath = req.path.replace(/\/+$/, '') || '/';
    if (
      normPath.startsWith('/api/') ||
      normPath.startsWith('/@') ||
      normPath.startsWith('/src/') ||
      normPath.startsWith('/node_modules/') ||
      normPath.startsWith('/assets/') ||
      /\.[a-zA-Z0-9]{1,8}$/.test(normPath)
    ) {
      next();
      return;
    }

    const cfg = await loadRouteSecurityConfig();
    if (!cfg.hideRootPortal) {
      next();
      return;
    }

    if (normPath === cfg.adminPath) {
      next();
      return;
    }

    res.status(404).setHeader('Cache-Control', 'no-store').type('html').send(renderNeutralNotFoundHtml());
  });

  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, HOST, () => {
    console.log(`Motorku server running on http://${HOST}:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
