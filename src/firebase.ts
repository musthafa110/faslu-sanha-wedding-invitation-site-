import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider } from 'firebase/auth';
import {
  getFirestore,
  collection,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  runTransaction,
  serverTimestamp,
  Timestamp,
} from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';
import {
  ATTENDANCE_CONSTRAINTS,
  isValidResponseId,
  type AttendanceRecord,
  type SanitizedAttendanceInput,
} from './utils/attendanceLogic';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export const WEDDING_ATTENDANCE_COLLECTION = 'wedding_attendance';
export const WEDDING_REGISTRY_COLLECTION = 'wedding_attendance_registry';
export const WEDDING_REGISTRY_DOC_ID = 'reg_master_attendance_index';
export const PRESERVED_INITIAL_RESPONSE_IDS: string[] = [
  'att_c72c20edf7b7759e78d79f5253623dbe',
  'att_1cf02322a03ec647107103be02c4c95c',
];
export const BOOTSTRAPPED_ADMIN_EMAIL = 'kpabacker120@gmail.com';

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

void testConnection();

function toEpochMs(value: unknown): number {
  if (value instanceof Timestamp) return value.toMillis();
  if (
    value &&
    typeof value === 'object' &&
    'toMillis' in value &&
    typeof (value as { toMillis: () => number }).toMillis === 'function'
  ) {
    return (value as { toMillis: () => number }).toMillis();
  }
  return Date.now();
}

export function mapDocToAttendanceRecord(
  data: Record<string, unknown>,
  fallbackId: string
): AttendanceRecord {
  const count =
    typeof data.familyMemberCount === 'number' && Number.isFinite(data.familyMemberCount)
      ? Math.max(
          ATTENDANCE_CONSTRAINTS.MIN_FAMILY_MEMBERS,
          Math.min(ATTENDANCE_CONSTRAINTS.MAX_FAMILY_MEMBERS, Math.floor(data.familyMemberCount))
        )
      : ATTENDANCE_CONSTRAINTS.MIN_FAMILY_MEMBERS;
  return {
    responseId: typeof data.responseId === 'string' ? data.responseId : fallbackId,
    guestName: typeof data.guestName === 'string' ? data.guestName : '',
    familyMemberCount: count,
    createdAtMs: toEpochMs(data.createdAt),
    updatedAtMs: toEpochMs(data.updatedAt),
  };
}

export async function fetchAttendanceById(responseId: string): Promise<AttendanceRecord | null> {
  if (!isValidResponseId(responseId)) return null;
  const docRef = doc(db, WEDDING_ATTENDANCE_COLLECTION, responseId);
  const path = `${WEDDING_ATTENDANCE_COLLECTION}/${responseId}`;
  try {
    let snap;
    try {
      snap = await getDocFromServer(docRef);
    } catch (serverErr) {
      if (serverErr instanceof Error && serverErr.message.includes('the client is offline')) {
        snap = await getDoc(docRef);
      } else {
        throw serverErr;
      }
    }
    if (!snap.exists()) return null;
    return mapDocToAttendanceRecord(snap.data() as Record<string, unknown>, snap.id);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function saveGuestAttendance(
  responseId: string,
  payload: SanitizedAttendanceInput
): Promise<AttendanceRecord> {
  if (!isValidResponseId(responseId)) {
    throw new Error('Invalid attendance reference token.');
  }
  const docRef = doc(db, WEDDING_ATTENDANCE_COLLECTION, responseId);
  const regRef = doc(db, WEDDING_REGISTRY_COLLECTION, WEDDING_REGISTRY_DOC_ID);
  const path = `${WEDDING_ATTENDANCE_COLLECTION}/${responseId}`;

  let operationType: OperationType = OperationType.CREATE;
  let existingCreatedAtMs: number | null = null;
  let timedOut = false;

  const FIRESTORE_WRITE_TIMEOUT_MS = 10000;
  let timeoutId: ReturnType<typeof setTimeout> | undefined;

  try {
    const txPromise = runTransaction(db, async (transaction) => {
      // Execute all reads BEFORE any writes (required by Firestore transactions)
      const [snap, regSnap] = await Promise.all([
        transaction.get(docRef),
        transaction.get(regRef),
      ]);

      if (snap.exists()) {
        operationType = OperationType.UPDATE;
        const data = snap.data() as Record<string, unknown>;
        existingCreatedAtMs = toEpochMs(data.createdAt);
        transaction.update(docRef, {
          guestName: payload.guestName,
          familyMemberCount: payload.familyMemberCount,
          updatedAt: serverTimestamp(),
        });
      } else {
        operationType = OperationType.CREATE;
        existingCreatedAtMs = null;
        transaction.set(docRef, {
          responseId,
          guestName: payload.guestName,
          familyMemberCount: payload.familyMemberCount,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      // Synchronize registry document atomically after all reads
      if (regSnap.exists()) {
        const regData = regSnap.data() as Record<string, unknown>;
        const existingIds: string[] = Array.isArray(regData.responseIds)
          ? Array.from(
              new Set(
                (regData.responseIds as unknown[]).filter(
                  (x): x is string => typeof x === 'string' && isValidResponseId(x)
                )
              )
            )
          : [];
        if (!existingIds.includes(responseId) && existingIds.length < 2000) {
          transaction.update(regRef, {
            responseIds: [...existingIds, responseId],
            updatedAt: serverTimestamp(),
          });
        }
      } else {
        const combinedIds = Array.from(new Set([...PRESERVED_INITIAL_RESPONSE_IDS, responseId]));
        transaction.set(regRef, {
          registryId: WEDDING_REGISTRY_DOC_ID,
          responseIds: combinedIds,
          updatedAt: serverTimestamp(),
        });
      }
    });

    const timeoutPromise = new Promise<never>((_, reject) => {
      timeoutId = setTimeout(() => {
        timedOut = true;
        reject(new Error('Firestore attendance transaction timed out.'));
      }, FIRESTORE_WRITE_TIMEOUT_MS);
    });

    await Promise.race([txPromise, timeoutPromise]);
  } catch (error) {
    if (timedOut) {
      throw error;
    }
    handleFirestoreError(error, operationType, path);
  } finally {
    if (timeoutId !== undefined) {
      clearTimeout(timeoutId);
    }
  }

  try {
    const saved = await fetchAttendanceById(responseId);
    if (saved) return saved;
  } catch {
    // Transaction already committed on server; return deterministic confirmation payload
  }

  const now = Date.now();
  return {
    responseId,
    guestName: payload.guestName,
    familyMemberCount: payload.familyMemberCount,
    createdAtMs: existingCreatedAtMs ?? now,
    updatedAtMs: now,
  };
}

export async function fetchAllAttendanceForAdmin(): Promise<AttendanceRecord[]> {
  try {
    const snapshot = await getDocs(collection(db, WEDDING_ATTENDANCE_COLLECTION));
    return snapshot.docs.map((item) =>
      mapDocToAttendanceRecord(item.data() as Record<string, unknown>, item.id)
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, WEDDING_ATTENDANCE_COLLECTION);
  }
}

export async function checkIsAuthorizedAdmin(
  uid: string,
  email: string | null,
  emailVerified: boolean
): Promise<boolean> {
  if (!emailVerified) return false;
  if (email === BOOTSTRAPPED_ADMIN_EMAIL) return true;
  try {
    const snap = await getDoc(doc(db, 'admins', uid));
    return snap.exists();
  } catch {
    return false;
  }
}

export async function fetchRegisteredAttendanceRecords(): Promise<AttendanceRecord[]> {
  try {
    const regDocRef = doc(db, WEDDING_REGISTRY_COLLECTION, WEDDING_REGISTRY_DOC_ID);
    let regSnap;
    try {
      regSnap = await getDocFromServer(regDocRef);
    } catch {
      regSnap = await getDoc(regDocRef);
    }
    const ids = new Set<string>(PRESERVED_INITIAL_RESPONSE_IDS);
    if (regSnap.exists()) {
      const data = regSnap.data() as Record<string, unknown>;
      if (Array.isArray(data.responseIds)) {
        for (const item of data.responseIds) {
          if (isValidResponseId(item)) ids.add(item);
        }
      }
    }
    const recordPromises = Array.from(ids).map((id) => fetchAttendanceById(id));
    const settled = await Promise.all(recordPromises);
    return settled.filter((r): r is AttendanceRecord => r !== null);
  } catch (err) {
    console.error('Error fetching registered attendance records:', err);
    return [];
  }
}

