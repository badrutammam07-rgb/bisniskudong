import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import type { Request, Response } from 'express';
import { initializeApp, getApps } from 'firebase/app';
import { getFirestore, doc, getDoc, setDoc } from 'firebase/firestore';

interface ClaimedCredential {
  salt: string;
  hash: string;
  claimedAt: string;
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
