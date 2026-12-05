import Dexie, { type Table } from "dexie";
import type {
  Exam,
  FocusPreset,
  SoundMix,
  StudySession,
  StudyTask,
  Subject,
  Wallpaper,
} from "@/types/study";

export interface ScopedRecord<T> {
  key: string;
  uid: string;
  itemId: string;
  data: T;
  updatedAt: number;
}

export interface CustomAssetRecord {
  id: string;
  uid: string;
  kind: "wallpaper" | "audio";
  name: string;
  mimeType: string;
  blob: Blob;
  meta?: Wallpaper;
  createdAt: number;
}

class StudyWatchDexie extends Dexie {
  sessions!: Table<ScopedRecord<StudySession>, string>;
  tasks!: Table<ScopedRecord<StudyTask>, string>;
  subjects!: Table<ScopedRecord<Subject>, string>;
  exams!: Table<ScopedRecord<Exam>, string>;
  presets!: Table<ScopedRecord<FocusPreset>, string>;
  soundMixes!: Table<ScopedRecord<SoundMix>, string>;
  assets!: Table<CustomAssetRecord, string>;

  constructor() {
    super("study-watch-v2-db");
    this.version(1).stores({
      sessions: "key, uid, itemId, updatedAt",
      tasks: "key, uid, itemId, updatedAt",
      subjects: "key, uid, itemId, updatedAt",
      exams: "key, uid, itemId, updatedAt",
      presets: "key, uid, itemId, updatedAt",
      soundMixes: "key, uid, itemId, updatedAt",
      assets: "id, uid, kind, createdAt",
    });
  }
}

let dbInstance: StudyWatchDexie | null = null;

export function getDexieDb(): StudyWatchDexie | null {
  if (typeof window === "undefined" || typeof indexedDB === "undefined") {
    return null;
  }
  if (!dbInstance) {
    dbInstance = new StudyWatchDexie();
  }
  return dbInstance;
}

const makeScopedKey = (uid: string, itemId: string | number) => `${uid}::${String(itemId)}`;

export async function readScopedCollection<T>(
  tableName: "sessions" | "tasks" | "subjects" | "exams" | "presets" | "soundMixes",
  uid: string
): Promise<T[]> {
  const db = getDexieDb();
  if (!db) return [];
  try {
    const rows = await db[tableName].where("uid").equals(uid).toArray();
    return rows.map((row) => row.data as T);
  } catch {
    return [];
  }
}

export async function replaceScopedCollection<T extends { id: string | number }>(
  tableName: "sessions" | "tasks" | "subjects" | "exams" | "presets" | "soundMixes",
  uid: string,
  items: T[]
): Promise<void> {
  const db = getDexieDb();
  if (!db) return;
  try {
    const table = db[tableName] as unknown as Table<ScopedRecord<T>, string>;
    await db.transaction("rw", table, async () => {
      await table.where("uid").equals(uid).delete();
      const now = Date.now();
      if (items.length > 0) {
        await table.bulkPut(
          items.map((item) => ({
            key: makeScopedKey(uid, item.id),
            uid,
            itemId: String(item.id),
            data: item,
            updatedAt: now,
          }))
        );
      }
    });
  } catch {
    // Fallback gracefully if IndexedDB is restricted (e.g. private browsing).
  }
}

export async function clearAllScopedDataForUser(uid: string): Promise<void> {
  const db = getDexieDb();
  if (!db) return;
  try {
    await Promise.all([
      db.sessions.where("uid").equals(uid).delete(),
      db.tasks.where("uid").equals(uid).delete(),
      db.subjects.where("uid").equals(uid).delete(),
      db.exams.where("uid").equals(uid).delete(),
      db.presets.where("uid").equals(uid).delete(),
      db.soundMixes.where("uid").equals(uid).delete(),
      db.assets.where("uid").equals(uid).delete(),
    ]);
  } catch {
    // Ignore cleanup failures.
  }
}

export async function saveCustomWallpaperAsset(
  uid: string,
  asset: CustomAssetRecord
): Promise<void> {
  const db = getDexieDb();
  if (!db) return;
  await db.assets.put({ ...asset, uid });
}

export async function readCustomWallpaperAssets(uid: string): Promise<CustomAssetRecord[]> {
  const db = getDexieDb();
  if (!db) return [];
  try {
    return await db.assets.where("uid").equals(uid).and((a) => a.kind === "wallpaper").toArray();
  } catch {
    return [];
  }
}

export async function deleteCustomWallpaperAsset(id: string): Promise<void> {
  const db = getDexieDb();
  if (!db) return;
  await db.assets.delete(id);
}
