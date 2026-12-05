import express, { type NextFunction, type Request, type Response } from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { createServer as createViteServer } from 'vite';
import {
  ATTENDANCE_CONSTRAINTS,
  isValidResponseId,
  validateAttendanceInput,
  type AttendanceRecord,
} from './src/utils/attendanceLogic';
import {
  hashPasscode,
  verifyEnvPasscode,
  verifyPasscodeHash,
  type StoredPasscodeHash,
} from './src/utils/adminPasscode';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const COOKIE_NAME = 'wl_attendance_identity';

const DATA_DIR = path.resolve(__dirname, '.data');
const ADMIN_AUTH_FILE = path.join(DATA_DIR, 'admin-auth.json');
const ATTENDANCE_STORE_FILE = path.join(DATA_DIR, 'attendance.json');

const SESSION_SECRET =
  process.env.ATTENDANCE_SESSION_SECRET && process.env.ATTENDANCE_SESSION_SECRET.length >= 16
    ? process.env.ATTENDANCE_SESSION_SECRET
    : crypto.randomBytes(32).toString('hex');

// In-memory store for active admin Bearer tokens (token -> expiresAtMs)
const activeAdminSessions = new Map<string, number>();
const ADMIN_SESSION_TTL_MS = 1000 * 60 * 60 * 4; // 4 hours

function ensureDataDir(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

function readStoredAdminHash(): StoredPasscodeHash | null {
  try {
    if (!fs.existsSync(ADMIN_AUTH_FILE)) return null;
    const raw = fs.readFileSync(ADMIN_AUTH_FILE, 'utf8');
    const parsed = JSON.parse(raw) as Partial<StoredPasscodeHash>;
    if (typeof parsed.salt === 'string' && typeof parsed.hash === 'string') {
      return { salt: parsed.salt, hash: parsed.hash };
    }
    return null;
  } catch {
    return null;
  }
}

function getAdminAuthMode(): 'env' | 'claimed' | 'unclaimed' {
  const envPass = process.env.ADMIN_PASSCODE?.trim();
  if (envPass && envPass.length > 0) return 'env';
  if (readStoredAdminHash() !== null) return 'claimed';
  return 'unclaimed';
}

function readAttendanceStore(): AttendanceRecord[] {
  try {
    if (!fs.existsSync(ATTENDANCE_STORE_FILE)) return [];
    const raw = fs.readFileSync(ATTENDANCE_STORE_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is AttendanceRecord =>
        item &&
        typeof item === 'object' &&
        isValidResponseId(item.responseId) &&
        typeof item.guestName === 'string' &&
        typeof item.familyMemberCount === 'number' &&
        typeof item.createdAtMs === 'number' &&
        typeof item.updatedAtMs === 'number'
    );
  } catch {
    return [];
  }
}

interface FirebasePublicConfig {
  projectId?: string;
  firestoreDatabaseId?: string;
  apiKey?: string;
}

function readFirebaseConfig(): FirebasePublicConfig {
  try {
    const cfgPath = path.resolve(__dirname, 'firebase-applet-config.json');
    if (!fs.existsSync(cfgPath)) return {};
    return JSON.parse(fs.readFileSync(cfgPath, 'utf8')) as FirebasePublicConfig;
  } catch {
    return {};
  }
}

const FIREBASE_PUBLIC_CONFIG = readFirebaseConfig();

async function fetchLiveFirestoreRecord(responseId: string): Promise<AttendanceRecord | null> {
  const { projectId, firestoreDatabaseId, apiKey } = FIREBASE_PUBLIC_CONFIG;
  if (!projectId || !apiKey || !isValidResponseId(responseId)) return null;
  const dbId = firestoreDatabaseId || '(default)';
  const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    projectId
  )}/databases/${encodeURIComponent(dbId)}/documents/wedding_attendance/${encodeURIComponent(
    responseId
  )}?key=${encodeURIComponent(apiKey)}`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 2000);
  try {
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) return null;
    const docData = (await res.json()) as {
      fields?: {
        responseId?: { stringValue?: string };
        guestName?: { stringValue?: string };
        familyMemberCount?: { integerValue?: string | number };
        createdAt?: { timestampValue?: string };
        updatedAt?: { timestampValue?: string };
      };
    };
    const fields = docData.fields;
    if (!fields) return null;

    const rawCount = Number(fields.familyMemberCount?.integerValue);
    if (
      !Number.isInteger(rawCount) ||
      rawCount < ATTENDANCE_CONSTRAINTS.MIN_FAMILY_MEMBERS ||
      rawCount > ATTENDANCE_CONSTRAINTS.MAX_FAMILY_MEMBERS
    ) {
      return null;
    }

    const createdMs = fields.createdAt?.timestampValue
      ? Date.parse(fields.createdAt.timestampValue)
      : Date.now();
    const updatedMs = fields.updatedAt?.timestampValue
      ? Date.parse(fields.updatedAt.timestampValue)
      : createdMs;

    return {
      responseId:
        typeof fields.responseId?.stringValue === 'string' &&
        isValidResponseId(fields.responseId.stringValue)
          ? fields.responseId.stringValue
          : responseId,
      guestName: typeof fields.guestName?.stringValue === 'string' ? fields.guestName.stringValue : '',
      familyMemberCount: rawCount,
      createdAtMs: Number.isFinite(createdMs) ? createdMs : Date.now(),
      updatedAtMs: Number.isFinite(updatedMs) ? updatedMs : Date.now(),
    };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

function writeAttendanceStoreAll(records: AttendanceRecord[]): void {
  ensureDataDir();
  const tmpFile = `${ATTENDANCE_STORE_FILE}.${crypto.randomBytes(6).toString('hex')}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(records, null, 2), 'utf8');
  fs.renameSync(tmpFile, ATTENDANCE_STORE_FILE);
}

function writeAttendanceRecordToStore(record: AttendanceRecord): void {
  const existing = readAttendanceStore();
  const idx = existing.findIndex((item) => item.responseId === record.responseId);
  if (idx >= 0) {
    existing[idx] = {
      ...existing[idx],
      guestName: record.guestName,
      familyMemberCount: record.familyMemberCount,
      createdAtMs: Math.min(existing[idx].createdAtMs, record.createdAtMs),
      updatedAtMs: Math.max(existing[idx].updatedAtMs, record.updatedAtMs),
    };
  } else {
    existing.push(record);
  }
  writeAttendanceStoreAll(existing);
}

function issueAdminBearerToken(): string {
  const token = crypto.randomBytes(32).toString('hex');
  activeAdminSessions.set(token, Date.now() + ADMIN_SESSION_TTL_MS);
  return token;
}

function verifyAdminBearerToken(token: string | undefined): boolean {
  if (!token) return false;
  const expiresAt = activeAdminSessions.get(token);
  if (!expiresAt) return false;
  if (Date.now() > expiresAt) {
    activeAdminSessions.delete(token);
    return false;
  }
  return true;
}

function requireAdminAuth(req: Request, res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ ok: false, error: 'Administrator authentication required.' });
    return;
  }
  const token = authHeader.slice('Bearer '.length).trim();
  if (!verifyAdminBearerToken(token)) {
    res.status(401).json({ ok: false, error: 'Session expired or invalid. Please log in again.' });
    return;
  }
  next();
}

function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  const cookies: Record<string, string> = {};
  if (!cookieHeader) return cookies;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key) cookies[key] = decodeURIComponent(val);
  }
  return cookies;
}

function signResponseId(responseId: string): string {
  const mac = crypto.createHmac('sha256', SESSION_SECRET).update(responseId).digest('hex');
  return `${responseId}.${mac}`;
}

function verifySignedToken(token: string | undefined): string | null {
  if (!token || typeof token !== 'string') return null;
  const dotIdx = token.indexOf('.');
  if (dotIdx === -1) return null;
  const responseId = token.slice(0, dotIdx);
  const sig = token.slice(dotIdx + 1);
  if (!isValidResponseId(responseId) || !/^[a-f0-9]{64}$/.test(sig)) return null;

  const expected = crypto.createHmac('sha256', SESSION_SECRET).update(responseId).digest('hex');
  const sigBuf = Buffer.from(sig, 'hex');
  const expectedBuf = Buffer.from(expected, 'hex');
  if (sigBuf.length !== expectedBuf.length) return null;
  if (!crypto.timingSafeEqual(sigBuf, expectedBuf)) return null;
  return responseId;
}

function setAttendanceSessionCookie(res: Response, responseId: string): void {
  const signed = signResponseId(responseId);
  const maxAgeSeconds = 60 * 60 * 24 * 180; // 180 days
  res.setHeader(
    'Set-Cookie',
    `${COOKIE_NAME}=${encodeURIComponent(signed)}; Path=/; Max-Age=${maxAgeSeconds}; HttpOnly; Secure; SameSite=None; Partitioned`
  );
}

function isSameOriginOrLocal(req: Request): boolean {
  const origin = req.headers.origin;
  if (!origin) return true;
  try {
    const originHost = new URL(origin).host;
    const hostHeader = (req.headers['x-forwarded-host'] as string | undefined) || req.headers.host;
    if (!hostHeader) return true;
    const expectedHost = hostHeader.split(',')[0].trim();
    return originHost === expectedHost;
  } catch {
    return false;
  }
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '16kb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  // --- Guest Attendance Endpoints ---

  app.get('/api/attendance/session', (req: Request, res: Response) => {
    const cookies = parseCookies(req.headers.cookie);
    const verifiedResponseId = verifySignedToken(cookies[COOKIE_NAME]);
    res.json({ responseId: verifiedResponseId });
  });

  app.post('/api/attendance/validate', (req: Request, res: Response) => {
    if (!isSameOriginOrLocal(req)) {
      res.status(403).json({ ok: false, error: 'Cross-origin request rejected.' });
      return;
    }

    const body = req.body;
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      res.status(400).json({ ok: false, error: 'Invalid request payload.' });
      return;
    }

    for (const key of ['guestName', 'existingResponseId']) {
      const val = (body as Record<string, unknown>)[key];
      if (val !== undefined && val !== null && typeof val !== 'string') {
        res.status(400).json({ ok: false, error: `Invalid field type for ${key}.` });
        return;
      }
    }

    const validation = validateAttendanceInput({
      guestName: typeof body.guestName === 'string' ? body.guestName : '',
      familyMemberCount: Number(body.familyMemberCount ?? 0),
    });

    if (!validation.valid || !validation.sanitized) {
      res.status(400).json({
        ok: false,
        errors: validation.errors,
        error: `Please select between ${ATTENDANCE_CONSTRAINTS.MIN_FAMILY_MEMBERS} and ${ATTENDANCE_CONSTRAINTS.MAX_FAMILY_MEMBERS} family members.`,
      });
      return;
    }

    const cookies = parseCookies(req.headers.cookie);
    const cookieResponseId = verifySignedToken(cookies[COOKIE_NAME]);
    const requestedExisting =
      typeof body.existingResponseId === 'string' && isValidResponseId(body.existingResponseId)
        ? body.existingResponseId
        : null;

    const responseId =
      cookieResponseId || requestedExisting || `att_${crypto.randomBytes(16).toString('hex')}`;
    const isExistingIdentity = Boolean(cookieResponseId || requestedExisting);

    setAttendanceSessionCookie(res, responseId);

    res.json({
      ok: true,
      responseId,
      isExistingIdentity,
      sanitized: validation.sanitized,
    });
  });

  // Sync confirmed Firestore attendance record to server-side read-only admin store
  app.post('/api/attendance/sync', (req: Request, res: Response) => {
    if (!isSameOriginOrLocal(req)) {
      res.status(403).json({ ok: false, error: 'Cross-origin request rejected.' });
      return;
    }

    const body = req.body;
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      res.status(400).json({ ok: false, error: 'Invalid payload.' });
      return;
    }

    const cookies = parseCookies(req.headers.cookie);
    const cookieResponseId = verifySignedToken(cookies[COOKIE_NAME]);
    const claimedId = typeof body.responseId === 'string' ? body.responseId : '';
    const targetId = cookieResponseId || (isValidResponseId(claimedId) ? claimedId : null);

    if (!targetId) {
      res.status(401).json({ ok: false, error: 'Valid visitor identity required.' });
      return;
    }

    const validation = validateAttendanceInput({
      guestName: typeof body.guestName === 'string' ? body.guestName : '',
      familyMemberCount: Number(body.familyMemberCount ?? 0),
    });

    if (!validation.valid || !validation.sanitized) {
      res.status(400).json({ ok: false, error: 'Invalid attendance payload.' });
      return;
    }

    const now = Date.now();
    const createdAtMs =
      typeof body.createdAtMs === 'number' && Number.isFinite(body.createdAtMs)
        ? body.createdAtMs
        : now;
    const updatedAtMs =
      typeof body.updatedAtMs === 'number' && Number.isFinite(body.updatedAtMs)
        ? body.updatedAtMs
        : now;

    writeAttendanceRecordToStore({
      responseId: targetId,
      guestName: validation.sanitized.guestName,
      familyMemberCount: validation.sanitized.familyMemberCount,
      createdAtMs,
      updatedAtMs,
    });

    res.json({ ok: true });
  });

  // --- Password-Only Read-Only Admin Endpoints ---

  app.get('/api/admin/auth-status', (_req: Request, res: Response) => {
    res.json({ mode: getAdminAuthMode() });
  });

  // One-time first-run setup/claim route when ADMIN_PASSCODE env is unset and no hash exists yet
  app.post('/api/admin/claim', (req: Request, res: Response) => {
    if (!isSameOriginOrLocal(req)) {
      res.status(403).json({ ok: false, error: 'Cross-origin request rejected.' });
      return;
    }

    if (getAdminAuthMode() !== 'unclaimed') {
      res.status(409).json({
        ok: false,
        error: 'Admin password is already configured. Please sign in.',
      });
      return;
    }

    const passcode = typeof req.body?.passcode === 'string' ? req.body.passcode : '';
    if (passcode.length < 4 || passcode.length > 128) {
      res.status(400).json({
        ok: false,
        error: 'Password must be between 4 and 128 characters.',
      });
      return;
    }

    ensureDataDir();
    const hashed = hashPasscode(passcode);
    // Atomic exclusive creation prevents concurrent first-run claim races
    try {
      fs.writeFileSync(ADMIN_AUTH_FILE, JSON.stringify(hashed, null, 2), {
        encoding: 'utf8',
        flag: 'wx',
      });
    } catch {
      res.status(409).json({
        ok: false,
        error: 'Admin password has already been claimed. Please sign in.',
      });
      return;
    }

    const token = issueAdminBearerToken();
    res.json({ ok: true, token });
  });

  app.post('/api/admin/login', (req: Request, res: Response) => {
    if (!isSameOriginOrLocal(req)) {
      res.status(403).json({ ok: false, error: 'Cross-origin request rejected.' });
      return;
    }

    const passcode = typeof req.body?.passcode === 'string' ? req.body.passcode : '';
    if (!passcode) {
      res.status(400).json({ ok: false, error: 'Please enter the administrator password.' });
      return;
    }

    const mode = getAdminAuthMode();
    if (mode === 'unclaimed') {
      res.status(400).json({
        ok: false,
        error: 'Administrator password has not been set yet.',
      });
      return;
    }

    let valid = false;
    if (mode === 'env') {
      valid = verifyEnvPasscode(passcode, process.env.ADMIN_PASSCODE!.trim());
    } else {
      const stored = readStoredAdminHash();
      valid = stored ? verifyPasscodeHash(passcode, stored) : false;
    }

    if (!valid) {
      res.status(401).json({ ok: false, error: 'Incorrect password. Please try again.' });
      return;
    }

    const token = issueAdminBearerToken();
    res.json({ ok: true, token });
  });

  app.post('/api/admin/logout', (req: Request, res: Response) => {
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      const token = authHeader.slice('Bearer '.length).trim();
      activeAdminSessions.delete(token);
    }
    res.json({ ok: true });
  });

  // Strictly read-only attendance listing for authenticated admin (reconciled with live Firestore)
  app.get('/api/admin/attendance', requireAdminAuth, async (_req: Request, res: Response) => {
    const records = readAttendanceStore();
    if (records.length === 0) {
      res.json({ ok: true, records });
      return;
    }

    let changed = false;
    const settled = await Promise.allSettled(
      records.map((record) => fetchLiveFirestoreRecord(record.responseId))
    );

    const reconciled = records.map((record, index) => {
      const outcome = settled[index];
      if (outcome.status !== 'fulfilled' || !outcome.value) {
        return record;
      }
      const live = outcome.value;
      if (
        live.guestName !== record.guestName ||
        live.familyMemberCount !== record.familyMemberCount ||
        live.createdAtMs !== record.createdAtMs ||
        live.updatedAtMs !== record.updatedAtMs
      ) {
        changed = true;
      }
      return live;
    });

    if (changed) {
      writeAttendanceStoreAll(reconciled);
    }

    res.json({ ok: true, records: reconciled });
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      const indexHtml = path.join(distPath, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(404).send('Build not found.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
