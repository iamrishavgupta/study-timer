import {
  collection,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  runTransaction,
  setDoc,
  writeBatch,
} from 'firebase/firestore';

export const SESSION_STORAGE_VERSION = 2;
const BATCH_LIMIT = 400;

const idKey = (id) => `${typeof id}:${String(id)}`;

function hashText(value) {
  let hash = 2166136261;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(36);
}

function storageIdForSession(session, suffix = '') {
  const key = idKey(session?.id);
  const readable = encodeURIComponent(key).replaceAll('%', '_').slice(0, 80);
  return `s_${hashText(key)}_${readable}${suffix}`;
}

function withoutInternalFields(session) {
  const { __storageId, ...stored } = session;
  return stored;
}

function fromSnapshot(snapshot) {
  return { ...snapshot.data(), __storageId: snapshot.id };
}

const sessionsCollection = (db, uid) => collection(db, 'users', uid, 'sessions');
const userDocument = (db, uid) => doc(db, 'users', uid);
async function commitOperations(db, operations) {
  const commits = [];
  for (let offset = 0; offset < operations.length; offset += BATCH_LIMIT) {
    const batch = writeBatch(db);
    operations.slice(offset, offset + BATCH_LIMIT).forEach((operation) => {
      if (operation.type === 'delete') batch.delete(operation.ref);
      else if (operation.options) batch.set(operation.ref, operation.data, operation.options);
      else batch.set(operation.ref, operation.data);
    });
    commits.push(batch.commit());
  }
  await Promise.all(commits);
}

export async function getStoredSessions(db, uid) {
  const snapshot = await getDocs(sessionsCollection(db, uid));
  return snapshot.docs.map(fromSnapshot);
}

export function subscribeToStoredSessions(db, uid, onSessions, onError) {
  return onSnapshot(
    sessionsCollection(db, uid),
    { includeMetadataChanges: true },
    (snapshot) => onSessions(snapshot.docs.map(fromSnapshot), {
      fromCache: snapshot.metadata.fromCache,
      hasPendingWrites: snapshot.metadata.hasPendingWrites,
    }),
    onError
  );
}

export async function migrateLegacySessions(db, uid, legacySessions) {
  const userRef = userDocument(db, uid);
  const existing = await getStoredSessions(db, uid);
  const existingIdCounts = new Map();
  existing.forEach((session) => {
    const key = idKey(session.id);
    existingIdCounts.set(key, (existingIdCounts.get(key) || 0) + 1);
  });
  const legacyIdCounts = new Map();
  const operations = [];

  legacySessions.forEach((session, index) => {
    if (!session || typeof session !== 'object') return;
    const key = idKey(session.id);
    const occurrence = (legacyIdCounts.get(key) || 0) + 1;
    legacyIdCounts.set(key, occurrence);
    if ((existingIdCounts.get(key) || 0) >= occurrence) return;

    const storageId = storageIdForSession(session, `_legacy_${index}`);
    operations.push({
      type: 'set',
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
export async function applySessionTransform(db, uid, transform, extraFields = {}) {
  const [storedSessions, userSnapshot] = await Promise.all([
    getStoredSessions(db, uid),
    getDoc(userDocument(db, uid)),
  ]);
  const userData = userSnapshot.exists() ? userSnapshot.data() : {};
  const transformed = transform(storedSessions, userData);
  if (!Array.isArray(transformed)) throw new Error('Session mutation returned invalid data.');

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
  const operations = [];

  storedSessions.forEach((session) => {
    if (!afterStorageIds.has(session.__storageId)) {
      operations.push({
        type: 'delete',
        ref: doc(sessionsCollection(db, uid), session.__storageId),
      });
    }
  });

  prepared.forEach((session) => {
    const previous = beforeByStorageId.get(session.__storageId);
    const stored = withoutInternalFields(session);
    if (!previous || JSON.stringify(withoutInternalFields(previous)) !== JSON.stringify(stored)) {
      operations.push({
        type: 'set',
        ref: doc(sessionsCollection(db, uid), session.__storageId),
        data: stored,
      });
    }
  });

  const resolvedExtra = typeof extraFields === 'function' ? extraFields(userData) : extraFields;
  if (resolvedExtra && Object.keys(resolvedExtra).length > 0) {
    operations.push({
      type: 'set',
      ref: userDocument(db, uid),
      data: resolvedExtra,
      options: { merge: true },
    });
  }

  await commitOperations(db, operations);
  return prepared;
}

export function queueSessionTransform(
  db,
  uid,
  currentSessions,
  transform,
  extraFields = {},
  currentUserData = {}
) {
  const storedSessions = Array.isArray(currentSessions) ? currentSessions : [];
  const transformed = transform(storedSessions, currentUserData);
  if (!Array.isArray(transformed)) throw new Error('Session mutation returned invalid data.');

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
  const operations = [];

  storedSessions.forEach((session) => {
    if (session.__storageId && !afterStorageIds.has(session.__storageId)) {
      operations.push({
        type: 'delete',
        ref: doc(sessionsCollection(db, uid), session.__storageId),
      });
    }
  });

  prepared.forEach((session) => {
    const previous = beforeByStorageId.get(session.__storageId);
    const stored = withoutInternalFields(session);
    if (!previous || JSON.stringify(withoutInternalFields(previous)) !== JSON.stringify(stored)) {
      operations.push({
        type: 'set',
        ref: doc(sessionsCollection(db, uid), session.__storageId),
        data: stored,
      });
    }
  });

  const resolvedExtra =
    typeof extraFields === 'function' ? extraFields(currentUserData) : extraFields;
  if (resolvedExtra && Object.keys(resolvedExtra).length > 0) {
    operations.push({
      type: 'set',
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
export async function updateStoredSessionFields(db, uid, storageId, fields) {
  if (typeof storageId !== 'string' || storageId.length === 0) {
    throw new Error('A valid stored session ID is required.');
  }
  const sessionRef = doc(sessionsCollection(db, uid), storageId);
  return runTransaction(db, async (transaction) => {
    const snapshot = await transaction.get(sessionRef);
    if (!snapshot.exists()) throw new Error('SESSION_NOT_FOUND');
    const current = snapshot.data();
    const updates = typeof fields === 'function' ? fields(current) : fields;
    const next = { ...current, ...updates };
    transaction.set(sessionRef, next);
    return { ...next, __storageId: storageId };
  });
}

export async function deleteStoredSessionsByStorageIds(
  db,
  uid,
  storageIds,
  extraFields = {}
) {
  const uniqueIds = [
    ...new Set(
      storageIds.filter(
        (storageId) => typeof storageId === 'string' && storageId.length > 0
      )
    ),
  ];
  const operations = uniqueIds.map((storageId) => ({
    type: 'delete',
    ref: doc(sessionsCollection(db, uid), storageId),
  }));

  if (extraFields && Object.keys(extraFields).length > 0) {
    operations.push({
      type: 'set',
      ref: userDocument(db, uid),
      data: extraFields,
      options: { merge: true },
    });
  }

  await commitOperations(db, operations);
  return uniqueIds.length;
}

export async function deleteAllStoredSessions(db, uid) {
  const sessions = await getStoredSessions(db, uid);
  try {
    await commitOperations(
      db,
      sessions.map((session) => ({
        type: 'delete',
        ref: doc(sessionsCollection(db, uid), session.__storageId),
      }))
    );
    return sessions;
  } catch (error) {
    error.sessionBackup = sessions;
    throw error;
  }
}

export async function restoreStoredSessions(db, uid, sessions) {
  await commitOperations(
    db,
    sessions.map((session, index) => ({
      type: 'set',
      ref: doc(
        sessionsCollection(db, uid),
        session.__storageId || storageIdForSession(session, `_restore_${index}`)
      ),
      data: withoutInternalFields(session),
    }))
  );
}

export function sessionsForExport(
  storedSessions,
  legacySessions,
  normalizeLegacy,
  migrationComplete = false
) {
  const stored = storedSessions.map(withoutInternalFields);
  const storedIds = new Set(stored.map((session) => idKey(session.id)));
  const preservedLegacy = legacySessions.filter((session) => {
    const normalized = normalizeLegacy(session);
    // Once migration completed, a valid missing legacy record was deliberately
    // removed from v2 storage and must not be resurrected through an export.
    if (migrationComplete) return !normalized;
    return !normalized || !storedIds.has(idKey(normalized.id));
  });
  return [...stored, ...preservedLegacy];
}

const csvCell = (value) => `"${String(value ?? '').replaceAll('"', '""')}"`;

export function sessionsToCsv(sessions) {
  const header = [
    'Name',
    'Subject',
    'Duration seconds',
    'Started at',
    'Ended at',
    'Saved at',
    'Timezone',
  ];
  const rows = (Array.isArray(sessions) ? sessions : []).map((session) => [
    session?.name || 'Study Session',
    session?.subject || '',
    Number.isFinite(session?.duration) ? session.duration : 0,
    session?.startedAt || '',
    session?.endedAt || '',
    session?.timestamp || '',
    session?.timezone || '',
  ]);
  return `\uFEFF${[header, ...rows].map((row) => row.map(csvCell).join(',')).join('\r\n')}`;
}
