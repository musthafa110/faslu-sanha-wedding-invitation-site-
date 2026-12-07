import express, { type NextFunction, type Request, type Response } from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import {
  ATTENDANCE_CONSTRAINTS,
  isValidResponseId,
  validateAttendanceInput,
  type AttendanceRecord,
} from '../utils/attendanceLogic';
import { verifyEnvPasscode } from '../utils/adminPasscode';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Project root resolution (robust in local, AI Studio container, and Vercel serverless)
const ROOT_DIR = path.resolve(__dirname, '../../');
const DATA_DIR = path.resolve(ROOT_DIR, '.data');
const ATTENDANCE_STORE_FILE = path.join(DATA_DIR, 'attendance.json');

const COOKIE_NAME = 'wl_attendance_identity';
const ADMIN_SESSION_TTL_MS = 1000 * 60 * 60 * 4; // 4 hours

export const DEFAULT_ADMIN_PASSCODE = 'hello';
export const REGISTRY_DOC_ID = 'reg_master_attendance_index';
export const PRESERVED_INITIAL_RESPONSE_IDS: string[] = [
  'att_c72c20edf7b7759e78d79f5253623dbe',
  'att_1cf02322a03ec647107103be02c4c95c',
];

interface FirebasePublicConfig {
  projectId?: string;
  firestoreDatabaseId?: string;
  apiKey?: string;
  appId?: string;
}

function readFirebaseConfig(): FirebasePublicConfig {
  try {
    const primaryPath = path.resolve(ROOT_DIR, 'firebase-applet-config.json');
    if (fs.existsSync(primaryPath)) {
      return JSON.parse(fs.readFileSync(primaryPath, 'utf8')) as FirebasePublicConfig;
    }
    const altPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
    if (fs.existsSync(altPath)) {
      return JSON.parse(fs.readFileSync(altPath, 'utf8')) as FirebasePublicConfig;
    }
    return {
      projectId: 'pacific-codex-2jkjx',
      firestoreDatabaseId: 'ai-studio-0e801269-d2fb-4cda-a6a7-2c5732a03cbb',
      apiKey: 'AIzaSyCXDSv-Laz5Uw2qvlGZGQ5wMcWQfUvyL7g',
      appId: '1:934665843047:web:f4b310915cbf54839effc2',
    };
  } catch {
    return {
      projectId: 'pacific-codex-2jkjx',
      firestoreDatabaseId: 'ai-studio-0e801269-d2fb-4cda-a6a7-2c5732a03cbb',
      apiKey: 'AIzaSyCXDSv-Laz5Uw2qvlGZGQ5wMcWQfUvyL7g',
      appId: '1:934665843047:web:f4b310915cbf54839effc2',
    };
  }
}

export const FIREBASE_PUBLIC_CONFIG = readFirebaseConfig();

// Stable session secret across lambda cold starts on Vercel
const DETERMINISTIC_APP_SALT = 'faslu_sanha_wedding_2026_attendance_secret_salt_v1';
export const SESSION_SECRET =
  process.env.ATTENDANCE_SESSION_SECRET && process.env.ATTENDANCE_SESSION_SECRET.length >= 16
    ? process.env.ATTENDANCE_SESSION_SECRET
    : crypto
        .createHash('sha256')
        .update(
          `${FIREBASE_PUBLIC_CONFIG.projectId || 'pacific-codex-2jkjx'}:${FIREBASE_PUBLIC_CONFIG.appId || 'default'}:${DETERMINISTIC_APP_SALT}`
        )
        .digest('hex');

export function getAdminPasscode(): string {
  const env = process.env.ADMIN_PASSCODE?.trim();
  return env && env.length > 0 ? env : DEFAULT_ADMIN_PASSCODE;
}

export function getAdminAuthMode(): 'env' {
  // Always configured via env variable or default 'hello'
  return 'env';
}

interface AdminTokenPayload {
  role: 'admin';
  iat: number;
  exp: number;
}

export function issueAdminBearerToken(): string {
  const now = Date.now();
  const payload: AdminTokenPayload = {
    role: 'admin',
    iat: now,
    exp: now + ADMIN_SESSION_TTL_MS,
  };
  const data = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(data).digest('base64url');
  return `${data}.${sig}`;
}

export function verifyAdminBearerToken(token: string | undefined): boolean {
  if (!token || typeof token !== 'string') return false;
  const parts = token.split('.');
  if (parts.length !== 2) return false;
  const [data, sig] = parts;
  if (!data || !sig) return false;

  const expectedSig = crypto.createHmac('sha256', SESSION_SECRET).update(data).digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length) return false;
  if (!crypto.timingSafeEqual(sigBuf, expectedBuf)) return false;

  try {
    const payload = JSON.parse(
      Buffer.from(data, 'base64url').toString('utf8')
    ) as Partial<AdminTokenPayload>;
    if (payload.role !== 'admin') return false;
    if (typeof payload.exp !== 'number' || Date.now() > payload.exp) return false;
    return true;
  } catch {
    return false;
  }
}

export function requireAdminAuth(req: Request, res: Response, next: NextFunction): void {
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

export function parseCookies(cookieHeader: string | undefined): Record<string, string> {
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

export function signResponseId(responseId: string): string {
  const mac = crypto.createHmac('sha256', SESSION_SECRET).update(responseId).digest('hex');
  return `${responseId}.${mac}`;
}

export function verifySignedToken(token: string | undefined): string | null {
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

export function setAttendanceSessionCookie(res: Response, responseId: string): void {
  const signed = signResponseId(responseId);
  const maxAgeSeconds = 60 * 60 * 24 * 180; // 180 days
  res.setHeader(
    'Set-Cookie',
    `${COOKIE_NAME}=${encodeURIComponent(signed)}; Path=/; Max-Age=${maxAgeSeconds}; HttpOnly; Secure; SameSite=None; Partitioned`
  );
}

export function isSameOriginOrLocal(req: Request): boolean {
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

export function readAttendanceStore(): AttendanceRecord[] {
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

export function writeAttendanceStoreAll(records: AttendanceRecord[]): void {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    const tmpFile = `${ATTENDANCE_STORE_FILE}.${crypto.randomBytes(6).toString('hex')}.tmp`;
    fs.writeFileSync(tmpFile, JSON.stringify(records, null, 2), 'utf8');
    fs.renameSync(tmpFile, ATTENDANCE_STORE_FILE);
  } catch {
    // Non-blocking in serverless environments where root filesystem is read-only
  }
}

export function writeAttendanceRecordToStore(record: AttendanceRecord): void {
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

export async function fetchLiveFirestoreRecord(responseId: string): Promise<AttendanceRecord | null> {
  const { projectId, firestoreDatabaseId, apiKey } = FIREBASE_PUBLIC_CONFIG;
  if (!projectId || !apiKey || !isValidResponseId(responseId)) return null;
  const dbId = firestoreDatabaseId || '(default)';
  const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    projectId
  )}/databases/${encodeURIComponent(dbId)}/documents/wedding_attendance/${encodeURIComponent(
    responseId
  )}?key=${encodeURIComponent(apiKey)}`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 3500);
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
      guestName:
        typeof fields.guestName?.stringValue === 'string' ? fields.guestName.stringValue : '',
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

export async function fetchLiveFirestoreRegistryIds(): Promise<string[]> {
  const { projectId, firestoreDatabaseId, apiKey } = FIREBASE_PUBLIC_CONFIG;
  if (!projectId || !apiKey) return PRESERVED_INITIAL_RESPONSE_IDS;
  const dbId = firestoreDatabaseId || '(default)';
  const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    projectId
  )}/databases/${encodeURIComponent(dbId)}/documents/wedding_attendance_registry/${encodeURIComponent(
    REGISTRY_DOC_ID
  )}?key=${encodeURIComponent(apiKey)}`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 3500);
  try {
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) return PRESERVED_INITIAL_RESPONSE_IDS;
    const docData = (await res.json()) as {
      fields?: {
        responseIds?: {
          arrayValue?: {
            values?: Array<{ stringValue?: string }>;
          };
        };
      };
    };
    const values = docData.fields?.responseIds?.arrayValue?.values;
    if (!Array.isArray(values)) return PRESERVED_INITIAL_RESPONSE_IDS;

    const ids = new Set<string>(PRESERVED_INITIAL_RESPONSE_IDS);
    for (const v of values) {
      if (typeof v.stringValue === 'string' && isValidResponseId(v.stringValue)) {
        ids.add(v.stringValue);
      }
    }
    return Array.from(ids);
  } catch {
    return PRESERVED_INITIAL_RESPONSE_IDS;
  } finally {
    clearTimeout(timer);
  }
}

const app = express();
app.set('trust proxy', 1);
app.use(express.json({ limit: '16kb' }));

app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    timestamp: Date.now(),
    environment: process.env.NODE_ENV || 'production',
  });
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

// --- Admin Authentication & Overview Endpoints ---

app.get('/api/admin/auth-status', (_req: Request, res: Response) => {
  res.json({ mode: getAdminAuthMode() });
});

app.post('/api/admin/claim', (req: Request, res: Response) => {
  // Graceful support for claim route matching existing password logic
  const passcode = typeof req.body?.passcode === 'string' ? req.body.passcode.trim() : '';
  const expected = getAdminPasscode();
  if (verifyEnvPasscode(passcode, expected)) {
    const token = issueAdminBearerToken();
    res.json({ ok: true, token });
  } else {
    res.status(401).json({ ok: false, error: 'Incorrect password. Please try again.' });
  }
});

app.post('/api/admin/login', (req: Request, res: Response) => {
  if (!isSameOriginOrLocal(req)) {
    res.status(403).json({ ok: false, error: 'Cross-origin request rejected.' });
    return;
  }

  const passcode = typeof req.body?.passcode === 'string' ? req.body.passcode.trim() : '';
  if (!passcode) {
    res.status(400).json({ ok: false, error: 'Please enter the administrator password.' });
    return;
  }

  const expected = getAdminPasscode();
  if (!verifyEnvPasscode(passcode, expected)) {
    res.status(401).json({ ok: false, error: 'Incorrect password. Please try again.' });
    return;
  }

  const token = issueAdminBearerToken();
  res.json({ ok: true, token });
});

app.post('/api/admin/logout', (_req: Request, res: Response) => {
  res.json({ ok: true });
});

app.get('/api/admin/attendance', requireAdminAuth, async (_req: Request, res: Response) => {
  try {
    // 1. Gather all candidate response IDs from both Firestore registry and disk store
    const [registryIds, localStoreRecords] = await Promise.all([
      fetchLiveFirestoreRegistryIds(),
      Promise.resolve(readAttendanceStore()),
    ]);

    const allIds = new Set<string>([...PRESERVED_INITIAL_RESPONSE_IDS, ...registryIds]);
    for (const item of localStoreRecords) {
      if (isValidResponseId(item.responseId)) allIds.add(item.responseId);
    }

    // 2. Fetch live records from Firestore in parallel
    const settled = await Promise.allSettled(
      Array.from(allIds).map((id) => fetchLiveFirestoreRecord(id))
    );

    const liveRecordsMap = new Map<string, AttendanceRecord>();
    settled.forEach((outcome, idx) => {
      const id = Array.from(allIds)[idx];
      if (outcome.status === 'fulfilled' && outcome.value) {
        liveRecordsMap.set(id, outcome.value);
      }
    });

    // 3. Fallback to local store record only if Firestore network check failed for that specific ID
    for (const local of localStoreRecords) {
      if (!liveRecordsMap.has(local.responseId)) {
        liveRecordsMap.set(local.responseId, local);
      }
    }

    const records = Array.from(liveRecordsMap.values()).sort(
      (a, b) => b.createdAtMs - a.createdAtMs
    );

    // Write back combined list to local store when filesystem is available
    if (records.length > 0) {
      writeAttendanceStoreAll(records);
    }

    res.json({ ok: true, records });
  } catch (err) {
    console.error('Error serving admin attendance:', err);
    res.status(500).json({ ok: false, error: 'Unable to retrieve attendance records.' });
  }
});

export { app };
export default app;
