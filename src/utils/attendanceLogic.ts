export interface AttendanceFormInput {
  guestName?: string;
  familyMemberCount: number;
}

export interface SanitizedAttendanceInput {
  guestName: string;
  familyMemberCount: number;
}

export interface AttendanceFormErrors {
  guestName?: string;
  familyMemberCount?: string;
}

export interface AttendanceRecord {
  responseId: string;
  guestName: string;
  familyMemberCount: number;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface AttendanceDashboardStats {
  totalResponses: number;
  totalConfirmedGuests: number;
}

// Matches firebase-blueprint.json WeddingAttendance constraints verbatim
export const ATTENDANCE_CONSTRAINTS = {
  RESPONSE_ID_PATTERN: /^att_[a-f0-9]+$/,
  RESPONSE_ID_MIN_LENGTH: 28,
  RESPONSE_ID_MAX_LENGTH: 64,
  GUEST_NAME_MAX_LENGTH: 100,
  MIN_FAMILY_MEMBERS: 1,
  MAX_FAMILY_MEMBERS: 10,
} as const;

export function isValidResponseId(id: unknown): id is string {
  if (typeof id !== 'string') return false;
  return (
    id.length >= ATTENDANCE_CONSTRAINTS.RESPONSE_ID_MIN_LENGTH &&
    id.length <= ATTENDANCE_CONSTRAINTS.RESPONSE_ID_MAX_LENGTH &&
    ATTENDANCE_CONSTRAINTS.RESPONSE_ID_PATTERN.test(id)
  );
}

export function formatGuestDisplayName(guestName: string): string {
  const trimmed = typeof guestName === 'string' ? guestName.trim() : '';
  return trimmed.length > 0 ? trimmed : 'Anonymous Guest';
}

export function validateAttendanceInput(input: AttendanceFormInput): {
  valid: boolean;
  errors: AttendanceFormErrors;
  sanitized: SanitizedAttendanceInput | null;
} {
  const errors: AttendanceFormErrors = {};

  const guestName =
    typeof input.guestName === 'string'
      ? input.guestName.trim().replace(/\s+/g, ' ')
      : '';

  if (guestName.length > ATTENDANCE_CONSTRAINTS.GUEST_NAME_MAX_LENGTH) {
    errors.guestName = `Name must be ${ATTENDANCE_CONSTRAINTS.GUEST_NAME_MAX_LENGTH} characters or fewer.`;
  }

  const count = Number(input.familyMemberCount);
  if (
    !Number.isInteger(count) ||
    count < ATTENDANCE_CONSTRAINTS.MIN_FAMILY_MEMBERS ||
    count > ATTENDANCE_CONSTRAINTS.MAX_FAMILY_MEMBERS
  ) {
    errors.familyMemberCount = `Please choose between ${ATTENDANCE_CONSTRAINTS.MIN_FAMILY_MEMBERS} and ${ATTENDANCE_CONSTRAINTS.MAX_FAMILY_MEMBERS} family members.`;
  }

  const valid = Object.keys(errors).length === 0;

  return {
    valid,
    errors,
    sanitized: valid
      ? {
          guestName,
          familyMemberCount: count,
        }
      : null,
  };
}

export function computeAttendanceStats(records: AttendanceRecord[]): AttendanceDashboardStats {
  let totalConfirmedGuests = 0;

  for (const record of records) {
    const safeCount = Number.isFinite(record.familyMemberCount)
      ? Math.max(
          ATTENDANCE_CONSTRAINTS.MIN_FAMILY_MEMBERS,
          Math.min(ATTENDANCE_CONSTRAINTS.MAX_FAMILY_MEMBERS, Math.floor(record.familyMemberCount))
        )
      : 0;
    totalConfirmedGuests += safeCount;
  }

  return {
    totalResponses: records.length,
    totalConfirmedGuests,
  };
}

export function filterAndSortAttendance(
  records: AttendanceRecord[],
  searchQuery: string
): AttendanceRecord[] {
  const normalizedSearch = searchQuery.trim().toLowerCase();

  const filtered = records.filter((item) => {
    if (normalizedSearch.length === 0) return true;
    const displayName = formatGuestDisplayName(item.guestName).toLowerCase();
    return displayName.includes(normalizedSearch);
  });

  return [...filtered].sort((a, b) => b.createdAtMs - a.createdAtMs);
}

export function sanitizeExternalUrl(rawUrl: string): string {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return '#';
  } catch {
    return '#';
  }
}

export function generateClientResponseId(): string {
  const bytes = new Uint8Array(16);
  if (typeof globalThis.crypto !== 'undefined' && typeof globalThis.crypto.getRandomValues === 'function') {
    globalThis.crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i += 1) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `att_${hex}`;
}

export function resolveDeviceResponseId(options: {
  cookieId?: unknown;
  storedId?: unknown;
  inMemoryId?: unknown;
}): { responseId: string; isExisting: boolean } {
  if (isValidResponseId(options.inMemoryId)) {
    return { responseId: options.inMemoryId, isExisting: true };
  }
  if (isValidResponseId(options.cookieId)) {
    return { responseId: options.cookieId, isExisting: true };
  }
  if (isValidResponseId(options.storedId)) {
    return { responseId: options.storedId, isExisting: true };
  }
  return { responseId: generateClientResponseId(), isExisting: false };
}

export function mergeAttendanceRecords(
  primary: AttendanceRecord[],
  secondary: AttendanceRecord[]
): AttendanceRecord[] {
  const map = new Map<string, AttendanceRecord>();

  const upsert = (record: AttendanceRecord) => {
    if (!isValidResponseId(record.responseId)) return;
    const prev = map.get(record.responseId);
    if (!prev) {
      map.set(record.responseId, record);
      return;
    }
    const useIncoming = record.updatedAtMs >= prev.updatedAtMs;
    const winner = useIncoming ? record : prev;
    map.set(record.responseId, {
      responseId: record.responseId,
      guestName: winner.guestName,
      familyMemberCount: winner.familyMemberCount,
      createdAtMs: Math.min(prev.createdAtMs, record.createdAtMs),
      updatedAtMs: Math.max(prev.updatedAtMs, record.updatedAtMs),
    });
  };

  for (const r of primary) upsert(r);
  for (const r of secondary) upsert(r);

  return Array.from(map.values());
}

export async function parseJsonResponseSafely<T>(res: Response): Promise<T | null> {
  try {
    const text = await res.text();
    const trimmed = text.trimStart();
    if (!trimmed || (!trimmed.startsWith('{') && !trimmed.startsWith('['))) {
      return null;
    }
    return JSON.parse(text) as T;
  } catch {
    return null;
  }
}
