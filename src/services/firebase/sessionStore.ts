import {
  collection,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  runTransaction,
  setDoc,
  writeBatch,
  type DocumentData,
  type DocumentReference,
  type Firestore,
  type QueryDocumentSnapshot,
  type SetOptions,
} from "firebase/firestore";
import type { StudySession } from "@/types/study";

export const SESSION_STORAGE_VERSION = 2;
const BATCH_LIMIT = 400;

export const idKey = (id: string | number | undefined | null): string =>
  `${typeof id}:${String(id)}`;

function hashText(value: string): string {
  let hash = 2166136261;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(36);
}

function storageIdForSession(session: Partial<StudySession>, suffix = ""): string {
  const key = idKey(session?.id);
  const readable = encodeURIComponent(key).replaceAll("%", "_").slice(0, 80);
  return `s_${hashText(key)}_${readable}${suffix}`;
}

export function withoutInternalFields<T extends { __storageId?: string }>(
  session: T
): Omit<T, "__storageId"> {
  const copy = { ...session };
  delete copy.__storageId;
  return copy;
}

function fromSnapshot(snapshot: QueryDocumentSnapshot<DocumentData>): StudySession {
  return { ...(snapshot.data() as StudySession), __storageId: snapshot.id };
}

const sessionsCollection = (db: Firestore, uid: string) =>
  collection(db, "users", uid, "sessions");
const userDocument = (db: Firestore, uid: string) => doc(db, "users", uid);

interface BatchOperation {
  type: "set" | "delete";
  ref: DocumentReference<DocumentData>;
  data?: DocumentData;
  options?: SetOptions;
}

async function commitOperations(db: Firestore, operations: BatchOperation[]): Promise<void> {
  if (operations.length === 0) return;
  const commits: Promise<void>[] = [];
  for (let offset = 0; offset < operations.length; offset += BATCH_LIMIT) {
    const batch = writeBatch(db);
    operations.slice(offset, offset + BATCH_LIMIT).forEach((operation) => {
      if (operation.type === "delete") {
        batch.delete(operation.ref);
      } else if (operation.options) {
        batch.set(operation.ref, operation.data ?? {}, operation.options);
      } else {
        batch.set(operation.ref, operation.data ?? {});
      }
    });
    commits.push(batch.commit());
  }
  await Promise.all(commits);
}

export async function getStoredSessions(db: Firestore, uid: string): Promise<StudySession[]> {
  const snapshot = await getDocs(sessionsCollection(db, uid));
  return snapshot.docs.map(fromSnapshot);
}

export function subscribeToStoredSessions(
  db: Firestore,
  uid: string,
  onSessions: (
    sessions: StudySession[],
    meta: { fromCache: boolean; hasPendingWrites: boolean }
  ) => void,
  onError?: (error: Error) => void
) {
  return onSnapshot(
    sessionsCollection(db, uid),
    { includeMetadataChanges: true },
    (snapshot) =>
      onSessions(snapshot.docs.map(fromSnapshot), {
        fromCache: snapshot.metadata.fromCache,
        hasPendingWrites: snapshot.metadata.hasPendingWrites,
      }),
    onError
  );
}

export async function migrateLegacySessions(
  db: Firestore,
  uid: string,
  legacySessions: StudySession[]
): Promise<StudySession[]> {
  const userRef = userDocument(db, uid);
  const existing = await getStoredSessions(db, uid);
  const existingIdCounts = new Map<string, number>();
  existing.forEach((session) => {
    const key = idKey(session.id);
    existingIdCounts.set(key, (existingIdCounts.get(key) || 0) + 1);
  });
  const legacyIdCounts = new Map<string, number>();
  const operations: BatchOperation[] = [];

  legacySessions.forEach((session, index) => {
    if (!session || typeof session !== "object") return;
    const key = idKey(session.id);
    const occurrence = (legacyIdCounts.get(key) || 0) + 1;
    legacyIdCounts.set(key, occurrence);
    if ((existingIdCounts.get(key) || 0) >= occurrence) return;

    const storageId = storageIdForSession(session, `_legacy_${index}`);
    operations.push({
      type: "set",
      ref: doc(sessionsCollection(db, uid), storageId),
      data: { ...withoutInternalFields(session), storageVersion: SESSION_STORAGE_VERSION },
    });
  });

  await commitOperations(db, operations);
  const migrated = await getStoredSessions(db, uid);
  await setDoc(
    userRef,
    {
      sessionStorageVersion: SESSION_STORAGE_VERSION,
      sessionMigrationCompletedAt: Date.now(),
      sessionMigrationCount: migrated.length,
    },
    { merge: true }
  );
  return migrated;
}

export function queueSessionTransform(
  db: Firestore,
  uid: string,
  currentSessions: StudySession[],
  transform: (sessions: StudySession[], userData: DocumentData) => StudySession[],
  extraFields: DocumentData | ((userData: DocumentData) => DocumentData) = {},
  currentUserData: DocumentData = {}
) {
  const storedSessions = Array.isArray(currentSessions) ? currentSessions : [];
  const transformed = transform(storedSessions, currentUserData);
  if (!Array.isArray(transformed)) throw new Error("Session mutation returned invalid data.");

  const prepared = transformed.map((session, index) => {
    if (session.__storageId) return session;
    const uniqueSuffix =
      globalThis.crypto?.randomUUID?.() ?? `${Date.now()}_${Math.random()}_${index}`;
    return {
      ...session,
      __storageId: storageIdForSession(session, `_new_${uniqueSuffix}`),
    };
  });

  const beforeByStorageId = new Map(
    storedSessions.map((session) => [session.__storageId, session])
  );
  const afterStorageIds = new Set(prepared.map((session) => session.__storageId));
  const operations: BatchOperation[] = [];

  storedSessions.forEach((session) => {
    if (session.__storageId && !afterStorageIds.has(session.__storageId)) {
      operations.push({
        type: "delete",
        ref: doc(sessionsCollection(db, uid), session.__storageId),
      });
    }
  });

  prepared.forEach((session) => {
    const previous = beforeByStorageId.get(session.__storageId);
    const stored = withoutInternalFields(session);
    if (!previous || JSON.stringify(withoutInternalFields(previous)) !== JSON.stringify(stored)) {
      operations.push({
        type: "set",
        ref: doc(sessionsCollection(db, uid), session.__storageId!),
        data: stored,
      });
    }
  });

  const resolvedExtra =
    typeof extraFields === "function" ? extraFields(currentUserData) : extraFields;
  if (resolvedExtra && Object.keys(resolvedExtra).length > 0) {
    operations.push({
      type: "set",
      ref: userDocument(db, uid),
      data: resolvedExtra,
      options: { merge: true },
    });
  }

  return {
    sessions: prepared,
    completion: commitOperations(db, operations),
  };
}

export async function updateStoredSessionFields(
  db: Firestore,
  uid: string,
  storageId: string,
  fields: Partial<StudySession> | ((current: StudySession) => Partial<StudySession>)
): Promise<StudySession> {
  if (typeof storageId !== "string" || storageId.length === 0) {
    throw new Error("A valid stored session ID is required.");
  }
  const sessionRef = doc(sessionsCollection(db, uid), storageId);
  return runTransaction(db, async (transaction) => {
    const snapshot = await transaction.get(sessionRef);
    if (!snapshot.exists()) throw new Error("SESSION_NOT_FOUND");
    const current = snapshot.data() as StudySession;
    const updates = typeof fields === "function" ? fields(current) : fields;
    const next = { ...current, ...updates };
    transaction.set(sessionRef, next);
    return { ...next, __storageId: storageId };
  });
}

export async function deleteAllStoredSessions(db: Firestore, uid: string): Promise<StudySession[]> {
  const sessions = await getStoredSessions(db, uid);
  try {
    await commitOperations(
      db,
      sessions
        .filter((session) => typeof session.__storageId === "string" && session.__storageId.length > 0)
        .map((session) => ({
          type: "delete" as const,
          ref: doc(sessionsCollection(db, uid), session.__storageId!),
        }))
    );
    return sessions;
  } catch (error) {
    const tagged = error as Error & { sessionBackup?: StudySession[] };
    tagged.sessionBackup = sessions;
    throw tagged;
  }
}

export async function restoreStoredSessions(
  db: Firestore,
  uid: string,
  sessions: StudySession[]
): Promise<void> {
  await commitOperations(
    db,
    sessions.map((session, index) => ({
      type: "set" as const,
      ref: doc(
        sessionsCollection(db, uid),
        session.__storageId || storageIdForSession(session, `_restore_${index}`)
      ),
      data: withoutInternalFields(session),
    }))
  );
}

export function sessionsForExport<T extends { id?: string | number; __storageId?: string }>(
  storedSessions: T[],
  legacySessions: unknown[],
  normalizeLegacy: (session: unknown) => T | null,
  migrationComplete = false
): Array<Omit<T, "__storageId"> | unknown> {
  const stored = storedSessions.map(withoutInternalFields);
  const storedIds = new Set(stored.map((session) => idKey(session.id)));
  const preservedLegacy = legacySessions.filter((session) => {
    const normalized = normalizeLegacy(session);
    if (migrationComplete) return !normalized;
    return !normalized || !storedIds.has(idKey(normalized.id));
  });
  return [...stored, ...preservedLegacy];
}

const csvCell = (value: unknown) => `"${String(value ?? "").replaceAll('"', '""')}"`;

export function sessionsToCsv(sessions: StudySession[]): string {
  const header = [
    "Name",
    "Subject",
    "Duration seconds",
    "Started at",
    "Ended at",
    "Saved at",
    "Timezone",
    "Task ID",
    "Notes",
  ];
  const rows = (Array.isArray(sessions) ? sessions : []).map((session) => [
    session?.name || "Study Session",
    session?.subject || "",
    Number.isFinite(session?.duration) ? session.duration : 0,
    session?.startedAt || "",
    session?.endedAt || "",
    session?.timestamp || "",
    session?.timezone || "",
    session?.taskId || "",
    session?.notes || "",
  ]);
  return `\uFEFF${[header, ...rows].map((row) => row.map(csvCell).join(",")).join("\r\n")}`;
}

export async function getUserSnapshot(db: Firestore, uid: string) {
  return getDoc(userDocument(db, uid));
}
