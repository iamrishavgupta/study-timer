import { createId } from "@/lib/utils";
import { dateKey } from "@/lib/stats";
import { loadLocalPresets } from "@/lib/presets";
import type {
  AudioPreferences,
  Exam,
  FocusPreset,
  SoundChannelId,
  StudySession,
  StudyTask,
  Subject,
} from "@/types/study";

const isPlainObject = (v: unknown): v is Record<string, unknown> =>
  v !== null && typeof v === "object" && !Array.isArray(v);
const isFiniteNumber = (v: unknown): v is number =>
  typeof v === "number" && Number.isFinite(v);
const numberInRange = (v: unknown, min: number, max: number): v is number =>
  isFiniteNumber(v) && v >= min && v <= max;

export function normalizeSessionForDisplay(
  value: unknown,
  options: { preserveDuration?: boolean } = {}
): StudySession | null {
  if (!isPlainObject(value)) return null;
  const validId =
    (typeof value.id === "string" && value.id.length > 0) ||
    (isFiniteNumber(value.id) && Number.isSafeInteger(value.id));
  if (!validId || !numberInRange(value.duration, 0, 10 * 365 * 24 * 3600)) return null;
  if (value.name != null && (typeof value.name !== "string" || value.name.length > 200)) {
    return null;
  }
  if (
    value.subject != null &&
    (typeof value.subject !== "string" || value.subject.length > 100)
  ) {
    return null;
  }

  let timestamp = value.timestamp as unknown;
  if (
    timestamp &&
    typeof timestamp === "object" &&
    "toDate" in timestamp &&
    typeof (timestamp as { toDate: () => Date }).toDate === "function"
  ) {
    timestamp = (timestamp as { toDate: () => Date }).toDate();
  }
  const date = new Date(timestamp as string | number | Date);
  if (!timestamp || Number.isNaN(date.getTime())) return null;

  return {
    ...(value as unknown as StudySession),
    id: value.id as string | number,
    name: (typeof value.name === "string" && value.name) || "Study Session",
    subject: typeof value.subject === "string" ? value.subject : "",
    duration: options.preserveDuration ? (value.duration as number) : Math.round(value.duration as number),
    timestamp: date.toISOString(),
  };
}

export function canonicalizeForFingerprint(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(canonicalizeForFingerprint);
  if (!isPlainObject(value)) return value;
  return Object.fromEntries(
    Object.keys(value)
      .filter((key) => key !== "__storageId" && key !== "storageVersion")
      .sort()
      .map((key) => [key, canonicalizeForFingerprint(value[key])])
  );
}

export const sessionFingerprint = (session: unknown): string =>
  JSON.stringify(canonicalizeForFingerprint(session));

/**
 * Migrates v1 `study-focus-tasks:{uid}` entries into full Study Watch 2.0 StudyTask records.
 */
export function migrateLegacyLocalTasks(uid: string): StudyTask[] {
  if (typeof window === "undefined") return [];
  const legacyKey = `study-focus-tasks:${uid}`;
  try {
    const raw = localStorage.getItem(legacyKey);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const today = dateKey(new Date());

    return parsed
      .filter((item) => item && typeof item === "object" && typeof item.title === "string")
      .map((item, idx) => {
        const estimated = Number.isFinite(item.estimatedMinutes)
          ? Math.max(1, Math.min(1440, Math.round(item.estimatedMinutes)))
          : Number.isFinite(item.targetSeconds)
            ? Math.max(1, Math.min(1440, Math.round(item.targetSeconds / 60)))
            : 25;
        const dueDate =
          typeof item.dueDate === "string"
            ? item.dueDate
            : typeof item.dateKey === "string"
              ? item.dateKey
              : today;
        return {
          id: typeof item.id === "string" && item.id ? item.id : createId("task"),
          title: String(item.title).trim().slice(0, 240) || "Untitled task",
          description: typeof item.description === "string" ? item.description : "",
          notes: typeof item.notes === "string" ? item.notes : "",
          subject: typeof item.subject === "string" ? item.subject.trim().slice(0, 100) : "",
          subjectId: typeof item.subjectId === "string" ? item.subjectId : null,
          priority:
            item.priority === "low" ||
            item.priority === "high" ||
            item.priority === "urgent"
              ? item.priority
              : "medium",
          estimatedMinutes: estimated,
          actualSeconds: Number.isFinite(item.actualSeconds) ? Math.max(0, item.actualSeconds) : 0,
          dueDate,
          scheduledDate: typeof item.scheduledDate === "string" ? item.scheduledDate : dueDate,
          scheduledStartTime:
            typeof item.scheduledStartTime === "string" ? item.scheduledStartTime : null,
          scheduledDurationMinutes: Number.isFinite(item.scheduledDurationMinutes)
            ? item.scheduledDurationMinutes
            : null,
          subtasks: Array.isArray(item.subtasks) ? item.subtasks : [],
          completed: Boolean(item.completed),
          completedAt: Number.isFinite(item.completedAt)
            ? item.completedAt
            : item.completed
              ? Date.now()
              : null,
          recurrence:
            item.recurrence === "daily" ||
            item.recurrence === "weekdays" ||
            item.recurrence === "weekly" ||
            item.recurrence === "monthly"
              ? item.recurrence
              : "none",
          order: Number.isFinite(item.order) ? item.order : idx,
          dateKey: typeof item.dateKey === "string" ? item.dateKey : dueDate || today,
          targetSeconds: estimated * 60,
          carryAllowed: item.carryAllowed === true,
          createdAt: Number.isFinite(item.createdAt) ? item.createdAt : Date.now(),
          updatedAt: Number.isFinite(item.updatedAt) ? item.updatedAt : Date.now(),
        } satisfies StudyTask;
      });
  } catch {
    return [];
  }
}

export const SUBJECT_COLOR_POOL = [
  "#C8E6D5",
  "#E7C5A4",
  "#B8ADE3",
  "#A5C4D4",
  "#E8BC82",
  "#D8948E",
  "#9AD1B8",
  "#C7B6E6",
];

/**
 * Ensures any subject name already present on historical sessions or tasks
 * exists as a first-class Subject record without overwriting user customizations.
 */
export function deriveSubjectsFromHistory(
  existingSubjects: Subject[],
  sessions: StudySession[],
  tasks: StudyTask[]
): Subject[] {
  const byLowerName = new Map(
    existingSubjects.map((s) => [s.name.trim().toLowerCase(), s])
  );
  const next = [...existingSubjects];
  const candidateNames = new Set<string>();

  sessions.forEach((s) => {
    const name = typeof s.subject === "string" ? s.subject.trim() : "";
    if (name) candidateNames.add(name);
  });
  tasks.forEach((t) => {
    const name = typeof t.subject === "string" ? t.subject.trim() : "";
    if (name) candidateNames.add(name);
  });

  let idx = next.length;
  candidateNames.forEach((name) => {
    if (byLowerName.has(name.toLowerCase())) return;
    const subject: Subject = {
      id: createId("subj"),
      name,
      color: SUBJECT_COLOR_POOL[idx % SUBJECT_COLOR_POOL.length],
      icon: "BookOpen",
      description: "",
      weeklyGoalHours: 4,
      archived: false,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
    idx += 1;
    byLowerName.set(name.toLowerCase(), subject);
    next.push(subject);
  });

  return next;
}

export const DEFAULT_AUDIO_PREFS: AudioPreferences = {
  tracks: {},
  masterVolume: 0.65,
  muted: false,
  favorites: ["rain", "cafe", "brown-noise"],
  savedMixes: [
    {
      id: "mix-rainy-library",
      name: "Rainy Library",
      tracks: { rain: 0.6, fireplace: 0.35 },
      masterVolume: 0.7,
      createdAt: 1,
    },
    {
      id: "mix-deep-brown",
      name: "Deep Study Tunnel",
      tracks: { "brown-noise": 0.55, rain: 0.25 },
      masterVolume: 0.75,
      createdAt: 2,
    },
    {
      id: "mix-morning-cafe",
      name: "Morning Espresso",
      tracks: { cafe: 0.5, keyboard: 0.2 },
      masterVolume: 0.65,
      createdAt: 3,
    },
  ],
  autoPlayOnFocus: false,
  fadeOnSessionEnd: true,
  youtubeUrl: "",
};

const VALID_CHANNELS = new Set<SoundChannelId>([
  "rain",
  "thunder",
  "ocean",
  "forest",
  "fireplace",
  "cafe",
  "wind",
  "brown-noise",
  "white-noise",
  "pink-noise",
  "keyboard",
  "night",
]);

export function readAudioPreferences(uid: string): AudioPreferences {
  if (typeof window === "undefined") return DEFAULT_AUDIO_PREFS;
  const legacyKey = `study-focus-audio:${uid}`;
  const v2Key = `study-watch:audio-v2:${uid}`;
  try {
    const v2Raw = localStorage.getItem(v2Key);
    if (v2Raw) {
      const parsed = JSON.parse(v2Raw) as Partial<AudioPreferences>;
      return {
        ...DEFAULT_AUDIO_PREFS,
        ...parsed,
        tracks: isPlainObject(parsed.tracks) ? (parsed.tracks as AudioPreferences["tracks"]) : {},
        masterVolume: numberInRange(parsed.masterVolume, 0, 1) ? parsed.masterVolume : 0.65,
        muted: parsed.muted === true,
        favorites: Array.isArray(parsed.favorites)
          ? parsed.favorites.filter((id): id is SoundChannelId => VALID_CHANNELS.has(id))
          : DEFAULT_AUDIO_PREFS.favorites,
        savedMixes: Array.isArray(parsed.savedMixes)
          ? parsed.savedMixes
          : DEFAULT_AUDIO_PREFS.savedMixes,
      };
    }

    const legacyRaw = localStorage.getItem(legacyKey);
    if (legacyRaw) {
      const legacy = JSON.parse(legacyRaw);
      const sound = legacy?.sound === "nature" ? "forest" : legacy?.sound;
      const validSound = VALID_CHANNELS.has(sound) ? (sound as SoundChannelId) : "rain";
      const volume = numberInRange(legacy?.volume, 0, 1) ? legacy.volume : 0.45;
      return {
        ...DEFAULT_AUDIO_PREFS,
        tracks: { [validSound]: 0 }, // Do not auto-play unexpectedly on load!
        masterVolume: volume,
        youtubeUrl: typeof legacy?.youtubeUrl === "string" ? legacy.youtubeUrl : "",
      };
    }
  } catch {
    // Fallback to defaults.
  }
  return DEFAULT_AUDIO_PREFS;
}

export function saveAudioPreferences(uid: string, prefs: AudioPreferences): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(`study-watch:audio-v2:${uid}`, JSON.stringify(prefs));
  } catch {
    // Ignore storage issues.
  }
}

export function deduplicateMergeArrays<T extends { id: string }>(
  primary: T[],
  incoming: T[]
): T[] {
  const byId = new Map<string, T>();
  primary.forEach((item) => byId.set(item.id, item));
  incoming.forEach((item) => {
    if (!byId.has(item.id)) byId.set(item.id, item);
  });
  return [...byId.values()];
}

export interface WorkspaceSnapshotData {
  tasks: StudyTask[];
  subjects: Subject[];
  exams: Exam[];
  presets: FocusPreset[];
}

export function getInitialGuestWorkspace(): WorkspaceSnapshotData {
  return {
    tasks: migrateLegacyLocalTasks("guest"),
    subjects: [],
    exams: [],
    presets: loadLocalPresets("guest"),
  };
}
