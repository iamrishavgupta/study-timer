import { create } from "zustand";
import {
  doc,
  getDoc,
  onSnapshot,
  runTransaction,
  setDoc,
  waitForPendingWrites,
  type DocumentData,
  type Unsubscribe,
} from "firebase/firestore";
import { ref as storageRef, uploadBytes, getDownloadURL } from "firebase/storage";
import { db, isCloudStorageEnabled, storage } from "@/services/firebase/config";
import {
  deleteAllStoredSessions,
  getStoredSessions,
  idKey,
  migrateLegacySessions,
  queueSessionTransform,
  restoreStoredSessions,
  sessionsForExport,
  sessionsToCsv,
  subscribeToStoredSessions,
} from "@/services/firebase/sessionStore";
import {
  loadWorkspaceCollectionsFromCloud,
  syncCollectionToCloud,
} from "@/services/firebase/workspaceSync";
import {
  clearAllScopedDataForUser,
  deleteCustomWallpaperAsset,
  readCustomWallpaperAssets,
  readScopedCollection,
  replaceScopedCollection,
  saveCustomWallpaperAsset,
} from "@/services/storage/dexieDb";
import {
  DEFAULT_PREFERENCES,
  clearPreferences,
  loadPreferences,
  mapLegacyModeToV2,
  mapV2ModeToLegacy,
  savePreferences,
} from "@/lib/preferences";
import { DEFAULT_FOCUS_PRESETS, loadLocalPresets, saveLocalPresets } from "@/lib/presets";
import {
  clearTimerDraft,
  loadTimerDraft,
  saveTimerDraft,
} from "@/lib/timerRecovery";
import {
  addDurationToDailyTotals,
  dateKey,
  sanitizeDailyDurations,
  sumAllSessions,
} from "@/lib/stats";
import {
  WALLPAPERS,
  clearWallpaperPreference,
  getWallpaper,
  readFavoriteWallpapers,
  readRecentWallpapers,
  readWallpaperPreference,
  recordRecentWallpaper,
  writeFavoriteWallpapers,
  writeWallpaperPreference,
} from "@/lib/wallpapers";
import { clamp, createId } from "@/lib/utils";
import {
  deduplicateMergeArrays,
  deriveSubjectsFromHistory,
  migrateLegacyLocalTasks,
  normalizeSessionForDisplay,
  sessionFingerprint,
} from "@/features/migrations/dataMigrations";
import {
  addStudySlices,
  advancePomodoro,
  sanitizePomodoroConfig,
} from "@/features/timer/timerMath";
import type {
  Exam,
  FocusPreset,
  PomodoroConfig,
  StudySession,
  StudyTask,
  Subject,
  SyllabusTopic,
  SyncStatus,
  TimerMode,
  UserPreferences,
  Wallpaper,
} from "@/types/study";

const MAX_TIMER_ELAPSED_SECONDS = 10 * 365 * 24 * 3600;
const TIMER_LEASE_MS = 45 * 1000;
const TAB_ID_STORAGE_KEY = "study-stopwatch-tab-id";

function getTabInstanceId(): string {
  if (typeof window === "undefined") return "server";
  const generated = globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random()}`;
  try {
    const existing = sessionStorage.getItem(TAB_ID_STORAGE_KEY);
    if (existing) return existing;
    sessionStorage.setItem(TAB_ID_STORAGE_KEY, generated);
  } catch {
    // Fallback to ephemeral per-page ID.
  }
  return generated;
}

const TAB_INSTANCE_ID = getTabInstanceId();
const DEFAULT_POMODORO: PomodoroConfig = {
  work: 25,
  shortBreak: 5,
  longBreak: 15,
  cyclesBeforeLongBreak: 4,
  autoTransitionBreaks: true,
  autoTransitionFocus: true,
};

const isPlainObject = (v: unknown): v is Record<string, unknown> =>
  v !== null && typeof v === "object" && !Array.isArray(v);
const isFiniteNumber = (v: unknown): v is number =>
  typeof v === "number" && Number.isFinite(v);
const numberInRange = (v: unknown, min: number, max: number): v is number =>
  isFiniteNumber(v) && v >= min && v <= max;

export interface SessionSummary {
  session: StudySession;
  taskTitle?: string;
}

export interface StoreAlert {
  type: "success" | "warning" | "error" | "info";
  message: string;
  undoSessionId?: string | number;
}

interface InternalRefs {
  rawSessions: StudySession[];
  legacySessions: unknown[];
  legacyMigrationComplete: boolean;
  timerDailyDurations: Record<string, number>;
  ownsTimerLease: boolean;
  remoteTimerLease: { tabId: string; expiresAt: number } | null;
  cloudDataLoaded: boolean;
  accountDeletionInFlight: boolean;
  sessionMutationInFlight: boolean;
  saveInFlight: boolean;
  lastTickEpochMs: number | null;
  unsubUser: Unsubscribe | null;
  unsubSessions: Unsubscribe | null;
}

const refs: InternalRefs = {
  rawSessions: [],
  legacySessions: [],
  legacyMigrationComplete: false,
  timerDailyDurations: {},
  ownsTimerLease: false,
  remoteTimerLease: null,
  cloudDataLoaded: false,
  accountDeletionInFlight: false,
  sessionMutationInFlight: false,
  saveInFlight: false,
  lastTickEpochMs: null,
  unsubUser: null,
  unsubSessions: null,
};

interface StudyStoreState {
  // Identity & sync
  uid: string;
  isGuest: boolean;
  userEmail: string | null;
  dataLoaded: boolean;
  loadedUserId: string | null;
  dataLoadError: string;
  syncStatus: SyncStatus;
  localSaveStatus: "saved" | "error";
  isOnline: boolean;
  subcollectionsAvailable: boolean;
  showOnboarding: boolean;
  guestMergePromptOpen: boolean;
  guestMergeCounts: { sessions: number; tasks: number; subjects: number; exams: number };
  lastAlert: StoreAlert | null;

  // Data collections
  sessions: StudySession[];
  baselineTotal: number;
  tasks: StudyTask[];
  subjects: Subject[];
  exams: Exam[];
  presets: FocusPreset[];
  preferences: UserPreferences;
  customWallpapers: Wallpaper[];
  favoriteWallpapers: string[];
  recentWallpapers: string[];

  // Goals
  dailyGoal: number;
  weeklyGoal: number;
  monthlyGoal: number;

  // Timer state
  mode: TimerMode;
  time: number;
  isRunning: boolean;
  isPomodoroMode: boolean;
  pomodoroConfig: PomodoroConfig;
  pomodoroLoop: boolean;
  pomodoroTime: number;
  pomodoroCount: number;
  pomodoroFocusElapsed: number;
  isBreak: boolean;
  isLongBreak: boolean;
  countdownDurationSeconds: number;
  countdownRemainingSeconds: number;

  // Active session context
  activeTaskId: string | null;
  activePresetId: string | null;
  sessionName: string;
  sessionSubject: string;
  isSavingSession: boolean;
  lastSavedSession: StudySession | null;
  lastDeletedSession: StudySession | null;
  lastCompletedSummary: SessionSummary | null;

  // Lifecycle & Hydration
  setOnline: (online: boolean) => void;
  dismissOnboarding: () => void;
  clearAlert: () => void;
  dismissCompletedSummary: () => void;
  hydrateForGuest: () => Promise<void>;
  hydrateForUser: (uid: string, email: string | null) => Promise<void>;
  cleanupSubscriptions: () => void;
  checkGuestMergeEligibility: () => Promise<void>;
  mergeGuestIntoAccount: () => Promise<void>;
  dismissGuestMerge: () => void;

  // Timer Actions
  startTimer: () => Promise<boolean>;
  pauseTimer: () => void;
  resetTimer: () => Promise<void>;
  tickTimer: () => void;
  setMode: (mode: TimerMode) => void;
  skipBreak: () => void;
  setCountdownMinutes: (minutes: number) => void;
  updatePomodoroConfig: (patch: Partial<PomodoroConfig>) => void;
  togglePomodoroLoop: () => void;
  setSessionName: (name: string) => void;
  setSessionSubject: (subject: string) => void;
  selectTaskForTimer: (task: StudyTask) => void;
  clearActiveTask: () => void;
  applyPreset: (preset: FocusPreset) => void;
  savePreset: (preset: Omit<FocusPreset, "id"> & { id?: string }) => void;
  deletePreset: (presetId: string) => void;

  // Sessions CRUD + Export/Import
  saveCurrentSession: (overrides?: { name?: string; subject?: string; notes?: string }) => Promise<StudySession | null>;
  undoLastSavedSession: () => Promise<boolean>;
  addManualSession: (input: {
    name: string;
    subject: string;
    durationMinutes: number;
    dateIso: string;
    notes?: string;
    taskId?: string | null;
  }) => Promise<StudySession | null>;
  updateSession: (
    session: StudySession,
    updates: { name: string; subject: string; notes?: string; duration?: number; timestamp?: string }
  ) => Promise<boolean>;
  deleteSession: (session: StudySession) => Promise<boolean>;
  undoLastDeletedSession: () => Promise<boolean>;
  resetPeriodSessions: (period: "today" | "week" | "month" | "all") => Promise<number>;
  importSessionsJson: (jsonText: string) => Promise<{ added: number; skipped: number }>;
  exportBackupJson: () => string;
  exportSessionsCsv: () => string;

  // Tasks CRUD
  addTask: (input: Partial<StudyTask> & { title: string }) => StudyTask;
  updateTask: (taskId: string, patch: Partial<StudyTask>) => void;
  toggleTaskComplete: (taskId: string) => void;
  duplicateTask: (taskId: string) => void;
  deleteTask: (taskId: string) => void;
  reorderTasks: (orderedIds: string[]) => void;
  carryOverdueTasks: () => void;

  // Subjects CRUD
  addSubject: (input: Omit<Subject, "id" | "createdAt" | "updatedAt">) => Subject;
  updateSubject: (subjectId: string, patch: Partial<Subject>) => void;
  deleteSubject: (subjectId: string) => void;

  // Exams CRUD
  addExam: (input: Omit<Exam, "id" | "createdAt" | "updatedAt">) => Exam;
  updateExam: (examId: string, patch: Partial<Exam>) => void;
  deleteExam: (examId: string) => void;
  toggleExamTopic: (examId: string, topicId: string) => void;
  recordTopicRevision: (examId: string, topicId: string) => void;
  generateExamStudyTasks: (examId: string, dailyHours: number) => number;

  // Preferences, Goals, Wallpapers
  setPreference: <K extends keyof UserPreferences>(key: K, value: UserPreferences[K]) => void;
  setPreferencesBatch: (patch: Partial<UserPreferences>) => void;
  setWallpaper: (wallpaperId: string) => void;
  toggleFavoriteWallpaper: (wallpaperId: string) => void;
  uploadCustomWallpaper: (file: File) => Promise<Wallpaper | null>;
  deleteCustomWallpaper: (wallpaperId: string) => Promise<void>;
  setGoals: (goals: { dailyGoal?: number; weeklyGoal?: number; monthlyGoal?: number }) => void;
  persistTimerNow: (overrides?: Record<string, unknown>) => Promise<boolean>;

  // Account deletion cleanup
  wipeCloudAndLocalForAccountDeletion: (
    reauthAndDeleteAuthUser: () => Promise<void>
  ) => Promise<boolean>;
}

function saveDraftForState(state: StudyStoreState) {
  const saved = saveTimerDraft(state.uid, {
    mode: state.mode,
    time: state.time,
    isRunning: state.isRunning,
    pomodoroConfig: state.pomodoroConfig,
    pomodoroLoop: state.pomodoroLoop,
    isPomodoroMode: state.isPomodoroMode,
    pomodoroTime: state.pomodoroTime,
    countdownDurationSeconds: state.countdownDurationSeconds,
    countdownRemainingSeconds: state.countdownRemainingSeconds,
    isBreak: state.isBreak,
    isLongBreak: state.isLongBreak,
    pomodoroCount: state.pomodoroCount,
    pomodoroFocusElapsed: state.pomodoroFocusElapsed,
    timerDailyDurations: refs.timerDailyDurations,
    activeTaskId: state.activeTaskId,
    activeSubject: state.sessionSubject,
    activeSessionName: state.sessionName,
    activePresetId: state.activePresetId,
    startedEpochMs: refs.lastTickEpochMs,
  });
  useStudyStore.setState({ localSaveStatus: saved ? "saved" : "error" });
}

async function persistCollection<T extends { id: string }>(
  table: "tasks" | "subjects" | "exams" | "presets",
  uid: string,
  isGuest: boolean,
  items: T[]
) {
  await replaceScopedCollection(table, uid, items);
  if (table === "tasks" && typeof window !== "undefined") {
    try {
      localStorage.setItem(`study-focus-tasks:${uid}`, JSON.stringify(items));
    } catch {
      // Ignore quota errors.
    }
  }
  if (table === "presets") {
    saveLocalPresets(uid, items as unknown as FocusPreset[]);
  }
  if (!isGuest && refs.cloudDataLoaded && !refs.accountDeletionInFlight) {
    useStudyStore.setState({ syncStatus: "saving" });
    try {
      const res = await syncCollectionToCloud(db, uid, table, items);
      useStudyStore.setState({
        syncStatus: navigator.onLine ? "saved" : "local",
        subcollectionsAvailable: !res.usedFallback,
      });
    } catch (error) {
      console.error(`Failed syncing ${table}:`, error);
      useStudyStore.setState({ syncStatus: navigator.onLine ? "error" : "local" });
    }
  }
}

export const useStudyStore = create<StudyStoreState>((set, get) => ({
  uid: "guest",
  isGuest: true,
  userEmail: null,
  dataLoaded: false,
  loadedUserId: null,
  dataLoadError: "",
  syncStatus: "local",
  localSaveStatus: "saved",
  isOnline: true,
  subcollectionsAvailable: true,
  showOnboarding: false,
  guestMergePromptOpen: false,
  guestMergeCounts: { sessions: 0, tasks: 0, subjects: 0, exams: 0 },
  lastAlert: null,

  sessions: [],
  baselineTotal: 0,
  tasks: [],
  subjects: [],
  exams: [],
  presets: DEFAULT_FOCUS_PRESETS,
  preferences: DEFAULT_PREFERENCES,
  customWallpapers: [],
  favoriteWallpapers: [],
  recentWallpapers: [],

  dailyGoal: 4 * 3600,
  weeklyGoal: 20 * 3600,
  monthlyGoal: 80 * 3600,

  mode: "stopwatch",
  time: 0,
  isRunning: false,
  isPomodoroMode: false,
  pomodoroConfig: DEFAULT_POMODORO,
  pomodoroLoop: true,
  pomodoroTime: 25 * 60,
  pomodoroCount: 0,
  pomodoroFocusElapsed: 0,
  isBreak: false,
  isLongBreak: false,
  countdownDurationSeconds: 25 * 60,
  countdownRemainingSeconds: 25 * 60,

  activeTaskId: null,
  activePresetId: null,
  sessionName: "",
  sessionSubject: "",
  isSavingSession: false,
  lastSavedSession: null,
  lastDeletedSession: null,
  lastCompletedSummary: null,

  setOnline: (isOnline) => set({ isOnline }),
  dismissOnboarding: () => set({ showOnboarding: false }),
  clearAlert: () => set({ lastAlert: null }),
  dismissCompletedSummary: () => set({ lastCompletedSummary: null }),
  dismissGuestMerge: () => set({ guestMergePromptOpen: false }),

  cleanupSubscriptions: () => {
    refs.unsubUser?.();
    refs.unsubSessions?.();
    refs.unsubUser = null;
    refs.unsubSessions = null;
  },

  hydrateForGuest: async () => {
    get().cleanupSubscriptions();
    refs.cloudDataLoaded = false;
    refs.legacySessions = [];
    refs.legacyMigrationComplete = false;
    refs.ownsTimerLease = true;
    refs.remoteTimerLease = null;

    const legacyWallpaper = readWallpaperPreference("guest");
    const prefs = loadPreferences("guest", { wallpaperId: legacyWallpaper });
    const [storedSessions, dexieTasks, dexieSubjects, dexieExams, dexiePresets, customAssets] =
      await Promise.all([
        readScopedCollection<StudySession>("sessions", "guest"),
        readScopedCollection<StudyTask>("tasks", "guest"),
        readScopedCollection<Subject>("subjects", "guest"),
        readScopedCollection<Exam>("exams", "guest"),
        readScopedCollection<FocusPreset>("presets", "guest"),
        readCustomWallpaperAssets("guest"),
      ]);

    const normalizedSessions = storedSessions
      .map((s) => normalizeSessionForDisplay(s))
      .filter((s): s is StudySession => Boolean(s));
    refs.rawSessions = normalizedSessions;

    const legacyTasks = migrateLegacyLocalTasks("guest");
    const mergedTasks = deduplicateMergeArrays(dexieTasks, legacyTasks);
    const derivedSubjects = deriveSubjectsFromHistory(dexieSubjects, normalizedSessions, mergedTasks);
    const localPresets = dexiePresets.length > 0 ? dexiePresets : loadLocalPresets("guest");

    const customWallpapers: Wallpaper[] = customAssets.map((a) => ({
      ...(a.meta || {
        id: a.id,
        name: a.name,
        category: "Custom",
        tags: ["Custom"],
        src: "",
        accentHex: "#C8E6D5",
        secondaryHex: "#E7C5A4",
        accentToken: "sage",
        isNight: true,
        defaultEffect: "none",
        isCustom: true,
      }),
      src: URL.createObjectURL(a.blob),
      isCustom: true,
    }));

    // Recover draft if any
    const draft = loadTimerDraft("guest");
    let mode: TimerMode = prefs.lastModeV2 || mapLegacyModeToV2(prefs.lastMode);
    let time = 0;
    let isRunning = false;
    let pConfig = DEFAULT_POMODORO;
    let pLoop = true;
    let pTime = pConfig.work * 60;
    let pCount = 0;
    let pFocusElapsed = 0;
    let isBreak = false;
    let isLongBreak = false;
    let countdownDur = prefs.lastDurationMinutes * 60;
    let countdownRem = countdownDur;

    if (draft) {
      const gap =
        draft.isRunning && typeof draft.updatedAt === "number"
          ? Math.max(0, Math.floor((Date.now() - draft.updatedAt) / 1000))
          : 0;
      pConfig = sanitizePomodoroConfig(draft.pomodoroConfig);
      pLoop = draft.pomodoroLoop !== false;
      mode = draft.mode || (draft.isPomodoroMode ? (draft.isBreak ? "short-break" : "pomodoro") : "stopwatch");
      time = (draft.time ?? 0) + (draft.isRunning ? gap : 0);
      pTime = draft.pomodoroTime ?? pConfig.work * 60;
      isBreak = draft.isBreak === true;
      isLongBreak = draft.isLongBreak === true;
      pCount = draft.pomodoroCount ?? 0;
      pFocusElapsed = draft.pomodoroFocusElapsed ?? 0;
      countdownDur = draft.countdownDurationSeconds ?? prefs.lastDurationMinutes * 60;
      countdownRem = draft.countdownRemainingSeconds ?? countdownDur;
      refs.timerDailyDurations = sanitizeDailyDurations(draft.timerDailyDurations);
      isRunning = draft.isRunning === true;

      if (isRunning && gap > 0) {
        if (mode === "pomodoro" || mode === "short-break" || mode === "long-break") {
          const adv = advancePomodoro(
            { pomodoroTime: pTime, isBreak, isLongBreak, pomodoroCount: pCount },
            gap,
            pConfig,
            pLoop
          );
          pTime = adv.pomodoroTime;
          isBreak = adv.isBreak;
          isLongBreak = adv.isLongBreak;
          pCount = adv.pomodoroCount;
          pFocusElapsed += adv.focusSecondsConsumed;
          refs.timerDailyDurations = addStudySlices(
            refs.timerDailyDurations,
            Date.now(),
            gap,
            adv.focusSlices
          );
          isRunning = adv.running;
          mode = isBreak ? (isLongBreak ? "long-break" : "short-break") : "pomodoro";
        } else if (mode === "countdown") {
          const consumed = Math.min(countdownRem, gap);
          countdownRem = Math.max(0, countdownRem - gap);
          refs.timerDailyDurations = addDurationToDailyTotals(
            refs.timerDailyDurations,
            Date.now() - consumed * 1000,
            Date.now(),
            consumed
          );
          if (countdownRem === 0) isRunning = false;
        } else {
          refs.timerDailyDurations = addDurationToDailyTotals(
            refs.timerDailyDurations,
            Date.now() - gap * 1000,
            Date.now(),
            gap
          );
        }
      }
      refs.lastTickEpochMs = isRunning ? Date.now() : null;
    }

    set({
      uid: "guest",
      isGuest: true,
      userEmail: null,
      dataLoaded: true,
      loadedUserId: "guest",
      dataLoadError: "",
      syncStatus: "local",
      showOnboarding: false,
      sessions: normalizedSessions,
      baselineTotal: 0,
      tasks: mergedTasks,
      subjects: derivedSubjects,
      exams: dexieExams,
      presets: localPresets,
      preferences: prefs,
      customWallpapers,
      favoriteWallpapers: readFavoriteWallpapers("guest"),
      recentWallpapers: readRecentWallpapers("guest"),
      dailyGoal: 4 * 3600,
      weeklyGoal: 20 * 3600,
      monthlyGoal: prefs.monthlyGoalSeconds || 80 * 3600,
      mode,
      time,
      isRunning,
      isPomodoroMode: mode === "pomodoro" || mode === "short-break" || mode === "long-break",
      pomodoroConfig: pConfig,
      pomodoroLoop: pLoop,
      pomodoroTime: pTime,
      pomodoroCount: pCount,
      pomodoroFocusElapsed: pFocusElapsed,
      isBreak,
      isLongBreak,
      countdownDurationSeconds: countdownDur,
      countdownRemainingSeconds: countdownRem,
      activeTaskId: draft?.activeTaskId ?? null,
      activePresetId: draft?.activePresetId ?? null,
      sessionName: draft?.activeSessionName ?? "",
      sessionSubject: draft?.activeSubject ?? prefs.lastSubject,
    });
  },

  checkGuestMergeEligibility: async () => {
    const [guestSessions, guestTasks, guestSubjects, guestExams] = await Promise.all([
      readScopedCollection<StudySession>("sessions", "guest"),
      readScopedCollection<StudyTask>("tasks", "guest"),
      readScopedCollection<Subject>("subjects", "guest"),
      readScopedCollection<Exam>("exams", "guest"),
    ]);
    const counts = {
      sessions: guestSessions.length,
      tasks: guestTasks.length,
      subjects: guestSubjects.length,
      exams: guestExams.length,
    };
    const total = counts.sessions + counts.tasks + counts.subjects + counts.exams;
    set({
      guestMergeCounts: counts,
      guestMergePromptOpen: total > 0,
    });
  },

  mergeGuestIntoAccount: async () => {
    const { uid, isGuest, tasks, subjects, exams } = get();
    if (isGuest || !uid || uid === "guest") return;

    const [guestSessions, guestTasks, guestSubjects, guestExams] = await Promise.all([
      readScopedCollection<StudySession>("sessions", "guest"),
      readScopedCollection<StudyTask>("tasks", "guest"),
      readScopedCollection<Subject>("subjects", "guest"),
      readScopedCollection<Exam>("exams", "guest"),
    ]);

    if (guestSessions.length > 0) {
      const existingCounts = new Map<string, number>();
      refs.rawSessions.forEach((s) => {
        const fp = sessionFingerprint(s);
        existingCounts.set(fp, (existingCounts.get(fp) || 0) + 1);
      });
      const additions = guestSessions.filter((s) => {
        const fp = sessionFingerprint(s);
        const count = existingCounts.get(fp) || 0;
        if (count > 0) {
          existingCounts.set(fp, count - 1);
          return false;
        }
        return true;
      });
      if (additions.length > 0) {
        const { sessions: updated, completion } = queueSessionTransform(
          db,
          uid,
          refs.rawSessions,
          (current) => [...additions, ...current]
        );
        refs.rawSessions = updated;
        set({
          sessions: updated
            .map((s) => normalizeSessionForDisplay(s))
            .filter((s): s is StudySession => Boolean(s)),
        });
        await completion;
      }
    }

    const mergedTasks = deduplicateMergeArrays(tasks, guestTasks);
    const mergedSubjects = deduplicateMergeArrays(subjects, guestSubjects);
    const mergedExams = deduplicateMergeArrays(exams, guestExams);

    set({
      tasks: mergedTasks,
      subjects: mergedSubjects,
      exams: mergedExams,
      guestMergePromptOpen: false,
      guestMergeCounts: { sessions: 0, tasks: 0, subjects: 0, exams: 0 },
      lastAlert: {
        type: "success",
        message: "Guest study sessions and plan data merged safely into your account.",
      },
    });

    await Promise.all([
      persistCollection("tasks", uid, false, mergedTasks),
      persistCollection("subjects", uid, false, mergedSubjects),
      persistCollection("exams", uid, false, mergedExams),
      clearAllScopedDataForUser("guest"),
    ]);
  },

  hydrateForUser: async (uid, email) => {
    get().cleanupSubscriptions();
    refs.cloudDataLoaded = false;
    set({
      uid,
      isGuest: false,
      userEmail: email,
      dataLoaded: false,
      dataLoadError: "",
      syncStatus: "saving",
    });

    const legacyWallpaperId = readWallpaperPreference(uid);
    const prefs = loadPreferences(uid, { wallpaperId: legacyWallpaperId });
    const nowMs = Date.now();

    try {
      const snap = await getDoc(doc(db, "users", uid));
      let displaySessions: StudySession[] = [];
      let baselineTotal = 0;
      let dailyGoal = 4 * 3600;
      let weeklyGoal = 20 * 3600;
      let monthlyGoal = prefs.monthlyGoalSeconds || 80 * 3600;
      let cfg = DEFAULT_POMODORO;
      let loop = true;
      let restoredElapsed = 0;
      let resumeRunning = false;
      let wasPomodoro = false;
      let restoredMode: TimerMode = prefs.lastModeV2 || mapLegacyModeToV2(prefs.lastMode);
      let pTime = cfg.work * 60;
      let breakState = false;
      let longState = false;
      let count = 0;
      let focusElapsed = 0;
      let countdownDur = prefs.lastDurationMinutes * 60;
      let countdownRem = countdownDur;
      let showOnboarding = false;

      if (snap.exists()) {
        const d = snap.data() as DocumentData;
        const legacySessions = Array.isArray(d.sessions) ? d.sessions : [];
        refs.legacySessions = legacySessions;
        const validLegacySessions = legacySessions
          .map((s) => normalizeSessionForDisplay(s))
          .filter((s): s is StudySession => Boolean(s));
        let storedSessions: StudySession[] = [];
        refs.legacyMigrationComplete = (d.sessionStorageVersion ?? 0) >= 2;

        if (refs.legacyMigrationComplete) {
          storedSessions = await getStoredSessions(db, uid);
        } else {
          try {
            storedSessions = await migrateLegacySessions(db, uid, validLegacySessions);
            refs.legacyMigrationComplete = true;
          } catch (err) {
            console.error("Session migration failed; preserving legacy data:", err);
          }
        }

        const source = refs.legacyMigrationComplete
          ? storedSessions
          : (legacySessions as StudySession[]);
        refs.rawSessions = source;
        displaySessions = source
          .map((s) => normalizeSessionForDisplay(s))
          .filter((s): s is StudySession => Boolean(s));

        if (numberInRange(d.baselineTotal, 0, 100 * 365 * 24 * 3600)) {
          baselineTotal = d.baselineTotal;
        } else if (numberInRange(d.totalTime, 0, 100 * 365 * 24 * 3600)) {
          baselineTotal = Math.max(0, d.totalTime - sumAllSessions(displaySessions));
        }

        cfg = sanitizePomodoroConfig(d.pomodoroConfig);
        loop = typeof d.pomodoroLoop === "boolean" ? d.pomodoroLoop : true;
        dailyGoal = numberInRange(d.dailyGoal, 60, 24 * 3600) ? d.dailyGoal : 4 * 3600;
        weeklyGoal = numberInRange(d.weeklyGoal, 60, 7 * 24 * 3600) ? d.weeklyGoal : 20 * 3600;
        if (numberInRange(d.monthlyGoal, 60, 31 * 24 * 3600)) monthlyGoal = d.monthlyGoal;

        const savedElapsed = numberInRange(d.timerElapsed, 0, MAX_TIMER_ELAPSED_SECONDS)
          ? d.timerElapsed
          : 0;
        const lease = isPlainObject(d.activeTimerLease)
          ? (d.activeTimerLease as { tabId: string; expiresAt: number })
          : null;
        refs.remoteTimerLease = lease;
        const anotherTabHasLease = Boolean(
          lease &&
            lease.tabId !== TAB_INSTANCE_ID &&
            isFiniteNumber(lease.expiresAt) &&
            lease.expiresAt > nowMs
        );

        let gap = 0;
        if (!anotherTabHasLease && d.timerRunning === true && isFiniteNumber(d.timerUpdatedAt)) {
          gap = Math.max(0, Math.floor((nowMs - d.timerUpdatedAt) / 1000));
          resumeRunning = true;
        }
        restoredElapsed = savedElapsed + gap;
        refs.ownsTimerLease = resumeRunning && !anotherTabHasLease;

        wasPomodoro = d.isPomodoroMode === true;
        const workSecs = cfg.work * 60;
        const maxPhaseSeconds = Math.max(workSecs, cfg.shortBreak * 60, cfg.longBreak * 60);
        pTime = numberInRange(d.pomodoroTime, 0, maxPhaseSeconds) ? d.pomodoroTime : workSecs;
        breakState = d.isBreak === true;
        longState = d.isLongBreak === true;
        count = numberInRange(d.pomodoroCount, 0, 100000) ? Math.floor(d.pomodoroCount) : 0;
        focusElapsed = numberInRange(d.pomodoroFocusElapsed, 0, MAX_TIMER_ELAPSED_SECONDS)
          ? d.pomodoroFocusElapsed
          : count * workSecs + (!breakState ? Math.max(0, workSecs - pTime) : 0);

        let timerDailyDurations = sanitizeDailyDurations(d.timerDailyDurations);
        if (wasPomodoro && gap > 0) {
          const adv = advancePomodoro(
            { pomodoroTime: pTime, isBreak: breakState, isLongBreak: longState, pomodoroCount: count },
            gap,
            cfg,
            loop
          );
          pTime = adv.pomodoroTime;
          breakState = adv.isBreak;
          longState = adv.isLongBreak;
          count = adv.pomodoroCount;
          focusElapsed += adv.focusSecondsConsumed;
          timerDailyDurations = addStudySlices(timerDailyDurations, nowMs, gap, adv.focusSlices);
          resumeRunning = resumeRunning && adv.running;
        } else if (gap > 0) {
          timerDailyDurations = addDurationToDailyTotals(
            timerDailyDurations,
            nowMs - gap * 1000,
            nowMs,
            gap
          );
        }

        const localDraft = loadTimerDraft(uid);
        if (
          localDraft &&
          typeof localDraft.updatedAt === "number" &&
          localDraft.updatedAt > (isFiniteNumber(d.timerUpdatedAt) ? d.timerUpdatedAt : 0)
        ) {
          const draftRunning = localDraft.isRunning === true && !anotherTabHasLease;
          const draftGap = draftRunning
            ? Math.max(0, Math.floor((nowMs - localDraft.updatedAt) / 1000))
            : 0;
          resumeRunning = draftRunning;
          restoredElapsed = numberInRange(localDraft.time, 0, MAX_TIMER_ELAPSED_SECONDS)
            ? localDraft.time + draftGap
            : restoredElapsed;
          wasPomodoro = localDraft.isPomodoroMode === true;
          pTime = numberInRange(localDraft.pomodoroTime, 0, maxPhaseSeconds)
            ? localDraft.pomodoroTime
            : pTime;
          breakState = localDraft.isBreak === true;
          longState = localDraft.isLongBreak === true;
          count = numberInRange(localDraft.pomodoroCount, 0, 100000)
            ? Math.floor(localDraft.pomodoroCount)
            : count;
          focusElapsed = numberInRange(localDraft.pomodoroFocusElapsed, 0, MAX_TIMER_ELAPSED_SECONDS)
            ? localDraft.pomodoroFocusElapsed
            : focusElapsed;
          timerDailyDurations = sanitizeDailyDurations(localDraft.timerDailyDurations);
          if (localDraft.mode === "countdown") {
            countdownDur = localDraft.countdownDurationSeconds ?? countdownDur;
            countdownRem = Math.max(0, (localDraft.countdownRemainingSeconds ?? countdownDur) - draftGap);
            if (countdownRem === 0) resumeRunning = false;
          } else if (wasPomodoro && draftGap > 0) {
            const adv = advancePomodoro(
              { pomodoroTime: pTime, isBreak: breakState, isLongBreak: longState, pomodoroCount: count },
              draftGap,
              cfg,
              loop
            );
            pTime = adv.pomodoroTime;
            breakState = adv.isBreak;
            longState = adv.isLongBreak;
            count = adv.pomodoroCount;
            focusElapsed += adv.focusSecondsConsumed;
            timerDailyDurations = addStudySlices(timerDailyDurations, nowMs, draftGap, adv.focusSlices);
            resumeRunning = resumeRunning && adv.running;
          } else if (draftGap > 0) {
            timerDailyDurations = addDurationToDailyTotals(
              timerDailyDurations,
              nowMs - draftGap * 1000,
              nowMs,
              draftGap
            );
          }
          refs.ownsTimerLease = !anotherTabHasLease;
        }

        refs.timerDailyDurations = timerDailyDurations;

        if (wasPomodoro) {
          restoredMode = breakState ? (longState ? "long-break" : "short-break") : "pomodoro";
        } else if (restoredElapsed > 0 || resumeRunning) {
          restoredMode = "stopwatch";
        } else {
          restoredMode = prefs.lastModeV2 || mapLegacyModeToV2(prefs.lastMode);
          wasPomodoro =
            restoredMode === "pomodoro" ||
            restoredMode === "short-break" ||
            restoredMode === "long-break";
        }
      } else {
        // First time user doc
        refs.legacySessions = [];
        refs.legacyMigrationComplete = false;
        const storedSessions = await migrateLegacySessions(db, uid, []);
        refs.legacyMigrationComplete = true;
        refs.rawSessions = storedSessions;
        displaySessions = storedSessions
          .map((s) => normalizeSessionForDisplay(s))
          .filter((s): s is StudySession => Boolean(s));
        showOnboarding = displaySessions.length === 0;
      }

      // Load v2 workspace collections (cloud + Dexie + legacy local tasks)
      const [cloudWorkspace, dexieTasks, dexieSubjects, dexieExams, dexiePresets, customAssets] =
        await Promise.all([
          loadWorkspaceCollectionsFromCloud(db, uid),
          readScopedCollection<StudyTask>("tasks", uid),
          readScopedCollection<Subject>("subjects", uid),
          readScopedCollection<Exam>("exams", uid),
          readScopedCollection<FocusPreset>("presets", uid),
          readCustomWallpaperAssets(uid),
        ]);

      const legacyTasks = migrateLegacyLocalTasks(uid);
      const mergedTasks = deduplicateMergeArrays(
        deduplicateMergeArrays(cloudWorkspace.tasks, dexieTasks),
        legacyTasks
      );
      const mergedSubjects = deriveSubjectsFromHistory(
        deduplicateMergeArrays(cloudWorkspace.subjects, dexieSubjects),
        displaySessions,
        mergedTasks
      );
      const mergedExams = deduplicateMergeArrays(cloudWorkspace.exams, dexieExams);
      const mergedPresets =
        cloudWorkspace.presets.length > 0
          ? cloudWorkspace.presets
          : dexiePresets.length > 0
            ? dexiePresets
            : loadLocalPresets(uid);

      const customWallpapers: Wallpaper[] = customAssets.map((a) => ({
        ...(a.meta || {
          id: a.id,
          name: a.name,
          category: "Custom",
          tags: ["Custom"],
          src: "",
          accentHex: "#C8E6D5",
          secondaryHex: "#E7C5A4",
          accentToken: "sage",
          isNight: true,
          defaultEffect: "none",
          isCustom: true,
        }),
        src:
          a.meta?.src && a.meta.src.startsWith("https://")
            ? a.meta.src
            : URL.createObjectURL(a.blob),
        isCustom: true,
      }));

      refs.cloudDataLoaded = true;
      refs.lastTickEpochMs = resumeRunning ? Date.now() : null;

      await Promise.all([
        replaceScopedCollection("sessions", uid, displaySessions),
        replaceScopedCollection("tasks", uid, mergedTasks),
        replaceScopedCollection("subjects", uid, mergedSubjects),
        replaceScopedCollection("exams", uid, mergedExams),
        replaceScopedCollection("presets", uid, mergedPresets),
      ]);

      set({
        uid,
        isGuest: false,
        userEmail: email,
        dataLoaded: true,
        loadedUserId: uid,
        dataLoadError: "",
        syncStatus: "saved",
        subcollectionsAvailable: cloudWorkspace.subcollectionsAvailable,
        showOnboarding,
        sessions: displaySessions,
        baselineTotal,
        tasks: mergedTasks,
        subjects: mergedSubjects,
        exams: mergedExams,
        presets: mergedPresets,
        preferences: prefs,
        customWallpapers,
        favoriteWallpapers: readFavoriteWallpapers(uid),
        recentWallpapers: readRecentWallpapers(uid),
        dailyGoal,
        weeklyGoal,
        monthlyGoal,
        mode: restoredMode,
        time: restoredElapsed,
        isRunning: resumeRunning,
        isPomodoroMode: wasPomodoro,
        pomodoroConfig: cfg,
        pomodoroLoop: loop,
        pomodoroTime: pTime,
        pomodoroCount: count,
        pomodoroFocusElapsed: focusElapsed,
        isBreak: breakState,
        isLongBreak: longState,
        countdownDurationSeconds: countdownDur,
        countdownRemainingSeconds: countdownRem,
        sessionSubject: prefs.lastSubject,
      });

      // Setup realtime Firestore listeners
      refs.unsubUser = onSnapshot(doc(db, "users", uid), (snapshot) => {
        if (snapshot.metadata.hasPendingWrites) return;
        const d = snapshot.data();
        if (!d) return;
        const cur = get();
        const remoteLease = isPlainObject(d.activeTimerLease)
          ? (d.activeTimerLease as { tabId: string; expiresAt: number })
          : null;
        refs.remoteTimerLease = remoteLease;
        if (
          cur.isRunning &&
          refs.ownsTimerLease &&
          remoteLease &&
          remoteLease.tabId !== TAB_INSTANCE_ID &&
          isFiniteNumber(remoteLease.expiresAt) &&
          remoteLease.expiresAt > Date.now()
        ) {
          refs.ownsTimerLease = false;
          set({
            isRunning: false,
            lastAlert: {
              type: "warning",
              message: "This timer was paused because it was started in another tab or device.",
            },
          });
        }
        const updates: Partial<StudyStoreState> = {};
        if (numberInRange(d.dailyGoal, 60, 24 * 3600) && d.dailyGoal !== cur.dailyGoal) {
          updates.dailyGoal = d.dailyGoal;
        }
        if (numberInRange(d.weeklyGoal, 60, 7 * 24 * 3600) && d.weeklyGoal !== cur.weeklyGoal) {
          updates.weeklyGoal = d.weeklyGoal;
        }
        if (Object.keys(updates).length > 0) set(updates);
      });

      refs.unsubSessions = subscribeToStoredSessions(
        db,
        uid,
        (remoteSessions, meta) => {
          refs.rawSessions = remoteSessions;
          const normalized = remoteSessions
            .map((s) => normalizeSessionForDisplay(s))
            .filter((s): s is StudySession => Boolean(s));
          replaceScopedCollection("sessions", uid, normalized);
          set({
            sessions: normalized,
            syncStatus: meta.hasPendingWrites ? "local" : !meta.fromCache ? "saved" : get().syncStatus,
          });
        },
        (error) => console.error("Realtime session synchronization failed:", error)
      );

      await get().checkGuestMergeEligibility();
    } catch (error) {
      console.error("Failed to load study data from Firestore:", error);
      // Fallback gracefully to offline Dexie / draft data
      const [offlineSessions, offlineTasks, offlineSubjects, offlineExams] = await Promise.all([
        readScopedCollection<StudySession>("sessions", uid),
        readScopedCollection<StudyTask>("tasks", uid),
        readScopedCollection<Subject>("subjects", uid),
        readScopedCollection<Exam>("exams", uid),
      ]);
      const draft = loadTimerDraft(uid);
      if (offlineSessions.length > 0 || draft) {
        set({
          uid,
          isGuest: false,
          userEmail: email,
          dataLoaded: true,
          loadedUserId: uid,
          dataLoadError: "",
          syncStatus: "offline",
          sessions: offlineSessions,
          tasks: offlineTasks,
          subjects: offlineSubjects,
          exams: offlineExams,
          preferences: prefs,
          time: draft?.time ?? 0,
        });
      } else {
        set({
          uid,
          isGuest: false,
          userEmail: email,
          dataLoaded: false,
          dataLoadError:
            "Could not load your saved study data. Check your connection and try again.",
          syncStatus: "error",
        });
      }
    }
  },

  persistTimerNow: async (overrides = {}) => {
    const s = get();
    saveDraftForState(s);
    if (s.isGuest || !s.dataLoaded || !refs.cloudDataLoaded || refs.accountDeletionInFlight || !refs.ownsTimerLease) {
      return true;
    }
    const running = typeof overrides.isRunning === "boolean" ? overrides.isRunning : s.isRunning;
    set({ syncStatus: "saving" });
    try {
      await setDoc(
        doc(db, "users", s.uid),
        {
          timerElapsed: s.time,
          timerRunning: running,
          timerUpdatedAt: Date.now(),
          isPomodoroMode: s.isPomodoroMode,
          pomodoroTime: s.pomodoroTime,
          isBreak: s.isBreak,
          isLongBreak: s.isLongBreak,
          pomodoroCount: s.pomodoroCount,
          pomodoroFocusElapsed: s.pomodoroFocusElapsed,
          timerDailyDurations: refs.timerDailyDurations,
          activeTimerLease: running
            ? { tabId: TAB_INSTANCE_ID, expiresAt: Date.now() + TIMER_LEASE_MS }
            : null,
          ...overrides,
        },
        { merge: true }
      );
      if (!running) {
        refs.ownsTimerLease = false;
        refs.remoteTimerLease = null;
      }
      set({ syncStatus: "saved" });
      return true;
    } catch (error) {
      console.error("Failed to save timer to Firestore:", error);
      set({ syncStatus: "local" });
      return false;
    }
  },

  startTimer: async () => {
    const s = get();
    if (s.mode === "clock") {
      set({ mode: "stopwatch", isPomodoroMode: false });
    }

    if (!s.isGuest && refs.cloudDataLoaded && navigator.onLine) {
      const userRef = doc(db, "users", s.uid);
      const now = Date.now();
      const lease = { tabId: TAB_INSTANCE_ID, expiresAt: now + TIMER_LEASE_MS };
      try {
        await runTransaction(db, async (transaction) => {
          const snapshot = await transaction.get(userRef);
          const current = snapshot.exists() ? snapshot.data().activeTimerLease : null;
          const heldByAnotherTab =
            isPlainObject(current) &&
            current.tabId !== TAB_INSTANCE_ID &&
            isFiniteNumber(current.expiresAt) &&
            current.expiresAt > now;
          if (heldByAnotherTab) throw new Error("TIMER_LEASE_HELD");
          transaction.set(userRef, { activeTimerLease: lease }, { merge: true });
        });
        refs.ownsTimerLease = true;
        refs.remoteTimerLease = lease;
      } catch (err) {
        if ((err as Error).message === "TIMER_LEASE_HELD") {
          set({
            lastAlert: {
              type: "warning",
              message: "A timer is already active in another tab or device.",
            },
          });
          return false;
        }
        refs.ownsTimerLease = true;
      }
    } else {
      refs.ownsTimerLease = true;
    }

    refs.lastTickEpochMs = Date.now();
    set({ isRunning: true });
    saveDraftForState(get());
    return true;
  },

  pauseTimer: () => {
    get().tickTimer();
    refs.lastTickEpochMs = null;
    set({ isRunning: false });
    get().persistTimerNow({ isRunning: false });
  },

  resetTimer: async () => {
    const s = get();
    const lease = refs.remoteTimerLease;
    if (
      !s.isGuest &&
      lease &&
      lease.tabId !== TAB_INSTANCE_ID &&
      isFiniteNumber(lease.expiresAt) &&
      lease.expiresAt > Date.now()
    ) {
      set({
        lastAlert: {
          type: "warning",
          message: "The timer is active in another tab or device and cannot be reset here.",
        },
      });
      return;
    }

    refs.lastTickEpochMs = null;
    refs.timerDailyDurations = {};
    const nextPomodoroTime =
      s.mode === "short-break"
        ? s.pomodoroConfig.shortBreak * 60
        : s.mode === "long-break"
          ? s.pomodoroConfig.longBreak * 60
          : s.pomodoroConfig.work * 60;

    set({
      isRunning: false,
      time: 0,
      pomodoroTime: nextPomodoroTime,
      pomodoroCount: 0,
      pomodoroFocusElapsed: 0,
      isBreak: s.mode === "short-break" || s.mode === "long-break",
      isLongBreak: s.mode === "long-break",
      countdownRemainingSeconds: s.countdownDurationSeconds,
    });
    clearTimerDraft(s.uid);
    await get().persistTimerNow({ isRunning: false, timerElapsed: 0 });
  },

  tickTimer: () => {
    const s = get();
    if (!s.isRunning) return;
    const now = Date.now();
    if (!refs.lastTickEpochMs) {
      refs.lastTickEpochMs = now;
      return;
    }
    const deltaSecs = Math.floor((now - refs.lastTickEpochMs) / 1000);
    if (deltaSecs < 1) return;
    refs.lastTickEpochMs += deltaSecs * 1000;

    const nextTime = s.time + deltaSecs;
    let didAutoSave = false;

    if (s.mode === "pomodoro" || s.mode === "short-break" || s.mode === "long-break") {
      const adv = advancePomodoro(
        {
          pomodoroTime: s.pomodoroTime,
          isBreak: s.isBreak,
          isLongBreak: s.isLongBreak,
          pomodoroCount: s.pomodoroCount,
        },
        deltaSecs,
        s.pomodoroConfig,
        s.pomodoroLoop
      );
      refs.timerDailyDurations = addStudySlices(
        refs.timerDailyDurations,
        now,
        deltaSecs,
        adv.focusSlices
      );
      const nextMode: TimerMode = adv.isBreak
        ? adv.isLongBreak
          ? "long-break"
          : "short-break"
        : "pomodoro";

      set({
        time: nextTime,
        mode: nextMode,
        pomodoroTime: adv.pomodoroTime,
        isBreak: adv.isBreak,
        isLongBreak: adv.isLongBreak,
        pomodoroCount: adv.pomodoroCount,
        pomodoroFocusElapsed: s.pomodoroFocusElapsed + adv.focusSecondsConsumed,
        isRunning: adv.running,
      });

      if (!adv.running) {
        refs.lastTickEpochMs = null;
        get().persistTimerNow({ isRunning: false });
      }
      if (adv.phaseChanged) {
        if (s.preferences.vibrationEnabled && typeof navigator !== "undefined" && navigator.vibrate) {
          navigator.vibrate([120, 80, 120]);
        }
        if (
          s.preferences.timerNotificationsEnabled &&
          typeof window !== "undefined" &&
          "Notification" in window &&
          Notification.permission === "granted"
        ) {
          new Notification(adv.isBreak ? "Break time" : "Ready to focus", {
            body: adv.isBreak
              ? "Your focus interval is complete."
              : "Your break is complete.",
            tag: "study-timer-phase",
          });
        }
        // Auto-save when completing a focus phase if configured and auto-loop paused
        if (adv.completedFocusPhase && s.preferences.autoSaveSessions && !adv.running) {
          didAutoSave = true;
          void get().saveCurrentSession();
        }
      }
    } else if (s.mode === "countdown") {
      const consumed = Math.min(s.countdownRemainingSeconds, deltaSecs);
      const nextRemaining = Math.max(0, s.countdownRemainingSeconds - deltaSecs);
      refs.timerDailyDurations = addDurationToDailyTotals(
        refs.timerDailyDurations,
        now - consumed * 1000,
        now,
        consumed
      );
      const finished = nextRemaining === 0;
      set({
        time: nextTime,
        countdownRemainingSeconds: nextRemaining,
        isRunning: !finished,
      });
      if (finished) {
        refs.lastTickEpochMs = null;
        get().persistTimerNow({ isRunning: false });
        if (
          s.preferences.timerNotificationsEnabled &&
          typeof window !== "undefined" &&
          "Notification" in window &&
          Notification.permission === "granted"
        ) {
          new Notification("Countdown complete", {
            body: "Your scheduled study block is finished.",
            tag: "study-timer-countdown",
          });
        }
        if (s.preferences.autoSaveSessions) {
          didAutoSave = true;
          void get().saveCurrentSession();
        }
      }
    } else if (s.mode === "stopwatch") {
      refs.timerDailyDurations = addDurationToDailyTotals(
        refs.timerDailyDurations,
        now - deltaSecs * 1000,
        now,
        deltaSecs
      );
      set({ time: nextTime });
    }

    if (!didAutoSave) {
      saveDraftForState(get());
    }
  },

  setMode: (nextMode) => {
    const s = get();
    if (nextMode === s.mode) return;
    if (nextMode === "clock") {
      set({ mode: "clock" });
      get().setPreferencesBatch({ lastModeV2: "clock", lastMode: "clock" });
      return;
    }

    if (s.isRunning) {
      set({
        lastAlert: {
          type: "warning",
          message: "Pause the timer before switching modes.",
        },
      });
      return;
    }

    const activeUnsaved = s.isPomodoroMode ? s.pomodoroFocusElapsed : s.time;
    const targetIsPomodoro =
      nextMode === "pomodoro" || nextMode === "short-break" || nextMode === "long-break";
    if (activeUnsaved > 0 && s.isPomodoroMode !== targetIsPomodoro) {
      set({
        lastAlert: {
          type: "warning",
          message: "Save or reset your current unsaved timer progress before changing modes.",
        },
      });
      return;
    }

    const cfg = s.pomodoroConfig;
    const isBreak = nextMode === "short-break" || nextMode === "long-break";
    const isLongBreak = nextMode === "long-break";
    const pTime =
      nextMode === "long-break"
        ? cfg.longBreak * 60
        : nextMode === "short-break"
          ? cfg.shortBreak * 60
          : cfg.work * 60;

    set({
      mode: nextMode,
      isPomodoroMode: targetIsPomodoro,
      isBreak,
      isLongBreak,
      pomodoroTime: pTime,
      countdownRemainingSeconds:
        nextMode === "countdown" ? s.countdownDurationSeconds : s.countdownRemainingSeconds,
    });
    get().setPreferencesBatch({
      lastModeV2: nextMode,
      lastMode: mapV2ModeToLegacy(nextMode),
    });
  },

  skipBreak: () => {
    const s = get();
    if (!s.isBreak) return;
    refs.lastTickEpochMs = s.isRunning ? Date.now() : null;
    set({
      mode: "pomodoro",
      isBreak: false,
      isLongBreak: false,
      pomodoroTime: s.pomodoroConfig.work * 60,
    });
    saveDraftForState(get());
  },

  setCountdownMinutes: (minutes) => {
    const clamped = clamp(Math.round(minutes), 1, 240);
    const secs = clamped * 60;
    set({
      countdownDurationSeconds: secs,
      countdownRemainingSeconds: secs,
    });
    get().setPreference("lastDurationMinutes", clamp(clamped, 1, 180));
  },

  updatePomodoroConfig: (patch) => {
    const s = get();
    const next = sanitizePomodoroConfig({ ...s.pomodoroConfig, ...patch });
    const shouldResetUntouched = !s.isRunning && !s.isBreak && s.pomodoroFocusElapsed === 0;
    set({
      pomodoroConfig: next,
      pomodoroTime: shouldResetUntouched ? next.work * 60 : s.pomodoroTime,
    });
    get().setPreference("lastDurationMinutes", clamp(next.work, 1, 180));
    if (!s.isGuest && refs.cloudDataLoaded) {
      setDoc(doc(db, "users", s.uid), { pomodoroConfig: next }, { merge: true }).catch(() => {});
    }
  },

  togglePomodoroLoop: () => {
    const s = get();
    const nextLoop = !s.pomodoroLoop;
    set({ pomodoroLoop: nextLoop });
    if (!s.isGuest && refs.cloudDataLoaded) {
      setDoc(doc(db, "users", s.uid), { pomodoroLoop: nextLoop }, { merge: true }).catch(() => {});
    }
  },

  setSessionName: (sessionName) => set({ sessionName }),

  setSessionSubject: (sessionSubject) => {
    set({ sessionSubject });
    get().setPreference("lastSubject", sessionSubject);
  },

  selectTaskForTimer: (task) => {
    const s = get();
    if (s.isRunning) {
      set({
        lastAlert: {
          type: "warning",
          message: "Pause the current timer before switching tasks.",
        },
      });
      return;
    }
    const targetMinutes = clamp(task.estimatedMinutes || 25, 1, 180);
    set({
      activeTaskId: task.id,
      sessionName: task.title,
      sessionSubject: task.subject || "",
      countdownDurationSeconds: targetMinutes * 60,
      countdownRemainingSeconds: targetMinutes * 60,
    });
    get().setPreferencesBatch({
      lastTaskId: task.id,
      lastSubject: task.subject || "",
    });
  },

  clearActiveTask: () => {
    set({ activeTaskId: null });
    get().setPreference("lastTaskId", null);
  },

  applyPreset: (preset) => {
    const s = get();
    const activeUnsaved = s.isPomodoroMode ? s.pomodoroFocusElapsed : s.time;
    if (s.isRunning || activeUnsaved > 0) {
      set({
        lastAlert: {
          type: "warning",
          message: "Save or reset the current timer before switching presets.",
        },
      });
      return;
    }
    const nextCfg = sanitizePomodoroConfig({
      ...s.pomodoroConfig,
      work: preset.focusMinutes,
      shortBreak: preset.shortBreakMinutes,
      longBreak: preset.longBreakMinutes,
      cyclesBeforeLongBreak: preset.cyclesBeforeLongBreak,
    });
    const isPomo = preset.mode === "pomodoro";
    set({
      mode: preset.mode,
      isPomodoroMode: isPomo,
      isBreak: false,
      isLongBreak: false,
      pomodoroConfig: nextCfg,
      pomodoroTime: nextCfg.work * 60,
      countdownDurationSeconds: preset.focusMinutes * 60,
      countdownRemainingSeconds: preset.focusMinutes * 60,
      activePresetId: preset.id,
      sessionSubject: preset.subject ?? s.sessionSubject,
      lastAlert: { type: "success", message: `${preset.name} preset ready.` },
    });
    get().setPreferencesBatch({
      lastModeV2: preset.mode,
      lastMode: mapV2ModeToLegacy(preset.mode),
      lastDurationMinutes: preset.focusMinutes,
      lastSubject: preset.subject ?? s.sessionSubject,
    });
  },

  savePreset: (input) => {
    const s = get();
    const id = input.id || createId("preset");
    const nextPreset: FocusPreset = { ...input, id };
    const exists = s.presets.some((p) => p.id === id);
    const nextPresets = exists
      ? s.presets.map((p) => (p.id === id ? nextPreset : p))
      : [...s.presets, nextPreset];
    set({ presets: nextPresets });
    persistCollection("presets", s.uid, s.isGuest, nextPresets);
  },

  deletePreset: (presetId) => {
    const s = get();
    const nextPresets = s.presets.filter((p) => p.id !== presetId);
    set({ presets: nextPresets });
    persistCollection("presets", s.uid, s.isGuest, nextPresets);
  },

  saveCurrentSession: async (overrides = {}) => {
    const s = get();
    if (refs.saveInFlight || refs.sessionMutationInFlight) return null;

    const sessionTime = s.isPomodoroMode
      ? s.pomodoroFocusElapsed
      : s.mode === "countdown"
        ? Math.max(s.time, s.countdownDurationSeconds - s.countdownRemainingSeconds)
        : s.time;

    if (sessionTime <= 0) {
      set({
        lastAlert: {
          type: "warning",
          message: "Start the timer before saving a study session.",
        },
      });
      return null;
    }

    const name = (overrides.name ?? s.sessionName).trim().slice(0, 200);
    const subject = (overrides.subject ?? s.sessionSubject).trim().slice(0, 100);
    const notes = (overrides.notes ?? "").trim().slice(0, 2000);
    const matchingSubject = s.subjects.find(
      (subj) => subj.name.trim().toLowerCase() === subject.toLowerCase()
    );

    if (s.isRunning) {
      refs.lastTickEpochMs = null;
      set({ isRunning: false });
    }

    const endedAt = new Date();
    const elapsedWallSeconds = Math.max(s.time, sessionTime);
    const startedAt = new Date(endedAt.getTime() - elapsedWallSeconds * 1000);
    let dailyDurations = sanitizeDailyDurations(refs.timerDailyDurations);
    const trackedDuration = Object.values(dailyDurations).reduce((sum, d) => sum + d, 0);
    if (trackedDuration < sessionTime) {
      const untracked = sessionTime - trackedDuration;
      dailyDurations = addDurationToDailyTotals(
        dailyDurations,
        endedAt.getTime() - untracked * 1000,
        endedAt,
        untracked
      );
    }

    const newSession: StudySession = {
      id: globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random()}`,
      name: name || `Study Session ${s.sessions.length + 1}`,
      subject,
      duration: sessionTime,
      startedAt: startedAt.toISOString(),
      endedAt: endedAt.toISOString(),
      timestamp: endedAt.toISOString(),
      timezone: s.preferences.timezone || Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC",
      dailyDurations,
      taskId: s.activeTaskId,
      subjectId: matchingSubject?.id ?? null,
      notes,
      mode: s.mode,
      presetId: s.activePresetId,
    };

    refs.saveInFlight = true;
    set({ isSavingSession: true });

    try {
      const linkedTask = s.activeTaskId
        ? s.tasks.find((t) => t.id === s.activeTaskId)
        : undefined;

      if (s.isGuest) {
        const nextSessions = [newSession, ...s.sessions];
        refs.rawSessions = nextSessions;
        await replaceScopedCollection("sessions", "guest", nextSessions);
        set({ sessions: nextSessions });
      } else {
        const newKey = idKey(newSession.id);
        const { sessions: queued, completion } = queueSessionTransform(
          db,
          s.uid,
          refs.rawSessions,
          (remote) => [
            newSession,
            ...remote.filter((item) => !isPlainObject(item) || idKey(item.id) !== newKey),
          ]
        );
        refs.rawSessions = queued;
        const normalized = queued
          .map((item) => normalizeSessionForDisplay(item))
          .filter((item): item is StudySession => Boolean(item));
        await replaceScopedCollection("sessions", s.uid, normalized);
        set({
          sessions: normalized,
          syncStatus: navigator.onLine ? "saving" : "local",
        });
        completion.then(
          () => set({ syncStatus: navigator.onLine ? "saved" : "local" }),
          () => set({ syncStatus: "error" })
        );
      }

      // Update task-specific study duration if linked
      if (linkedTask) {
        get().updateTask(linkedTask.id, {
          actualSeconds: (linkedTask.actualSeconds || 0) + sessionTime,
        });
      }

      // Ensure subject exists if entered
      if (subject && !matchingSubject) {
        const nextSubjects = deriveSubjectsFromHistory(s.subjects, [newSession], s.tasks);
        set({ subjects: nextSubjects });
        persistCollection("subjects", s.uid, s.isGuest, nextSubjects);
      }

      refs.timerDailyDurations = {};
      refs.lastTickEpochMs = null;
      clearTimerDraft(s.uid);

      set({
        time: 0,
        sessionName: "",
        isRunning: false,
        pomodoroTime: s.pomodoroConfig.work * 60,
        isBreak: false,
        isLongBreak: false,
        pomodoroCount: 0,
        pomodoroFocusElapsed: 0,
        countdownRemainingSeconds: s.countdownDurationSeconds,
        lastSavedSession: newSession,
        lastCompletedSummary: { session: newSession, taskTitle: linkedTask?.title },
        lastAlert: {
          type: "success",
          message: `Saved “${newSession.name}” (${Math.round(sessionTime / 60)}m).`,
          undoSessionId: newSession.id,
        },
      });

      await get().persistTimerNow({ isRunning: false, timerElapsed: 0 });
      return newSession;
    } catch (err) {
      console.error("Failed to save study session:", err);
      set({
        lastAlert: {
          type: "error",
          message: "Could not save study session. Check your connection and try again.",
        },
      });
      return null;
    } finally {
      refs.saveInFlight = false;
      set({ isSavingSession: false });
    }
  },

  undoLastSavedSession: async () => {
    const s = get();
    const target = s.lastSavedSession;
    if (!target) return false;
    const fullRecord =
      s.sessions.find((item) => idKey(item.id) === idKey(target.id)) || target;
    const deleted = await get().deleteSession(fullRecord);
    if (deleted) {
      if (target.taskId) {
        const linked = get().tasks.find((t) => t.id === target.taskId);
        if (linked) {
          get().updateTask(linked.id, {
            actualSeconds: Math.max(0, (linked.actualSeconds || 0) - target.duration),
          });
        }
      }
      set({
        lastSavedSession: null,
        lastCompletedSummary: null,
        lastAlert: { type: "info", message: "Recent session save was undone." },
      });
    }
    return deleted;
  },

  addManualSession: async ({ name, subject, durationMinutes, dateIso, notes = "", taskId = null }) => {
    const s = get();
    const durSeconds = Math.max(60, Math.round(durationMinutes * 60));
    const parsedDate = new Date(dateIso);
    const endedAt = Number.isNaN(parsedDate.getTime()) ? new Date() : parsedDate;
    const startedAt = new Date(endedAt.getTime() - durSeconds * 1000);
    const cleanSubject = subject.trim().slice(0, 100);
    const matchingSubject = s.subjects.find(
      (subj) => subj.name.trim().toLowerCase() === cleanSubject.toLowerCase()
    );

    const newSession: StudySession = {
      id: createId("manual"),
      name: name.trim().slice(0, 200) || "Manual Study Session",
      subject: cleanSubject,
      duration: durSeconds,
      startedAt: startedAt.toISOString(),
      endedAt: endedAt.toISOString(),
      timestamp: endedAt.toISOString(),
      timezone: s.preferences.timezone || "UTC",
      dailyDurations: addDurationToDailyTotals({}, startedAt, endedAt, durSeconds),
      notes: notes.trim().slice(0, 2000),
      taskId,
      subjectId: matchingSubject?.id ?? null,
      isManual: true,
    };

    if (s.isGuest) {
      const next = [newSession, ...s.sessions];
      refs.rawSessions = next;
      await replaceScopedCollection("sessions", "guest", next);
      set({ sessions: next });
    } else {
      const { sessions: queued, completion } = queueSessionTransform(
        db,
        s.uid,
        refs.rawSessions,
        (remote) => [newSession, ...remote]
      );
      refs.rawSessions = queued;
      const normalized = queued
        .map((item) => normalizeSessionForDisplay(item))
        .filter((item): item is StudySession => Boolean(item));
      await replaceScopedCollection("sessions", s.uid, normalized);
      set({ sessions: normalized });
      await completion;
    }

    if (taskId) {
      const linked = s.tasks.find((t) => t.id === taskId);
      if (linked) {
        get().updateTask(linked.id, {
          actualSeconds: (linked.actualSeconds || 0) + durSeconds,
        });
      }
    }

    if (cleanSubject && !matchingSubject) {
      const nextSubjects = deriveSubjectsFromHistory(s.subjects, [newSession], s.tasks);
      set({ subjects: nextSubjects });
      persistCollection("subjects", s.uid, s.isGuest, nextSubjects);
    }

    return newSession;
  },

  updateSession: async (session, updates) => {
    const s = get();
    const cleanName = updates.name.trim().slice(0, 200) || session.name || "Study Session";
    const cleanSubject = updates.subject.trim().slice(0, 100);
    const cleanNotes = updates.notes !== undefined ? updates.notes.trim().slice(0, 2000) : session.notes;
    const nextDuration =
      updates.duration !== undefined ? Math.max(0, Math.round(updates.duration)) : session.duration;
    const nextTimestamp = updates.timestamp ?? session.timestamp;
    const targetKey = idKey(session.id);

    const applyUpdate = (item: StudySession): StudySession => ({
      ...item,
      name: cleanName,
      subject: cleanSubject,
      notes: cleanNotes,
      duration: nextDuration,
      timestamp: nextTimestamp,
    });

    if (s.isGuest) {
      const next = s.sessions.map((item) =>
        idKey(item.id) === targetKey ? applyUpdate(item) : item
      );
      refs.rawSessions = next;
      await replaceScopedCollection("sessions", "guest", next);
      set({ sessions: next });
      return true;
    }

    const { sessions: queued, completion } = queueSessionTransform(
      db,
      s.uid,
      refs.rawSessions,
      (remote) =>
        remote.map((item) => {
          const matchesStorage =
            session.__storageId && item.__storageId === session.__storageId;
          const matchesId = idKey(item.id) === targetKey;
          return matchesStorage || matchesId ? applyUpdate(item) : item;
        })
    );
    refs.rawSessions = queued;
    const normalized = queued
      .map((item) => normalizeSessionForDisplay(item))
      .filter((item): item is StudySession => Boolean(item));
    await replaceScopedCollection("sessions", s.uid, normalized);
    set({ sessions: normalized });
    await completion;
    return true;
  },

  deleteSession: async (session) => {
    const s = get();
    const targetKey = idKey(session.id);
    if (s.isGuest) {
      const next = s.sessions.filter((item) => idKey(item.id) !== targetKey);
      refs.rawSessions = next;
      await replaceScopedCollection("sessions", "guest", next);
      set({ sessions: next, lastDeletedSession: session });
      return true;
    }

    const { sessions: queued, completion } = queueSessionTransform(
      db,
      s.uid,
      refs.rawSessions,
      (remote) =>
        remote.filter((item) => {
          if (session.__storageId && item.__storageId) {
            return item.__storageId !== session.__storageId;
          }
          return idKey(item.id) !== targetKey;
        })
    );
    refs.rawSessions = queued;
    const normalized = queued
      .map((item) => normalizeSessionForDisplay(item))
      .filter((item): item is StudySession => Boolean(item));
    await replaceScopedCollection("sessions", s.uid, normalized);
    set({ sessions: normalized, lastDeletedSession: session });
    await completion;
    return true;
  },

  undoLastDeletedSession: async () => {
    const s = get();
    const deleted = s.lastDeletedSession;
    if (!deleted) return false;
    const restored: StudySession = { ...deleted };
    delete restored.__storageId;

    if (s.isGuest) {
      const next = [restored, ...s.sessions];
      refs.rawSessions = next;
      await replaceScopedCollection("sessions", "guest", next);
      set({ sessions: next, lastDeletedSession: null });
      return true;
    }

    const { sessions: queued, completion } = queueSessionTransform(
      db,
      s.uid,
      refs.rawSessions,
      (remote) => [restored, ...remote]
    );
    refs.rawSessions = queued;
    const normalized = queued
      .map((item) => normalizeSessionForDisplay(item))
      .filter((item): item is StudySession => Boolean(item));
    await replaceScopedCollection("sessions", s.uid, normalized);
    set({ sessions: normalized, lastDeletedSession: null });
    await completion;
    return true;
  },

  resetPeriodSessions: async (period) => {
    const s = get();
    const now = new Date();
    const { sumTodaySessions, sumWeekSessions, sumMonthSessions } = await import("@/lib/stats");
    const affected =
      period === "all"
        ? s.sessions
        : s.sessions.filter((item) => {
            if (period === "today") return sumTodaySessions([item], now) > 0;
            if (period === "week") return sumWeekSessions([item], now) > 0;
            return sumMonthSessions([item], now) > 0;
          });

    if (affected.length === 0 && !(period === "all" && s.baselineTotal > 0)) {
      return 0;
    }

    const affectedKeys = new Set(affected.map((item) => idKey(item.id)));
    if (s.isGuest) {
      const next =
        period === "all" ? [] : s.sessions.filter((item) => !affectedKeys.has(idKey(item.id)));
      refs.rawSessions = next;
      await replaceScopedCollection("sessions", "guest", next);
      set({
        sessions: next,
        baselineTotal: period === "all" ? 0 : s.baselineTotal,
      });
      return affected.length;
    }

    const storageIds = new Set(
      affected
        .map((item) => item.__storageId)
        .filter((id): id is string => typeof id === "string" && id.length > 0)
    );

    const { sessions: queued, completion } = queueSessionTransform(
      db,
      s.uid,
      refs.rawSessions,
      (remote) =>
        period === "all"
          ? []
          : remote.filter((item) =>
              item.__storageId ? !storageIds.has(item.__storageId) : !affectedKeys.has(idKey(item.id))
            ),
      period === "all" ? { baselineTotal: 0 } : {}
    );
    refs.rawSessions = queued;
    const normalized = queued
      .map((item) => normalizeSessionForDisplay(item))
      .filter((item): item is StudySession => Boolean(item));
    await replaceScopedCollection("sessions", s.uid, normalized);
    set({
      sessions: normalized,
      baselineTotal: period === "all" ? 0 : s.baselineTotal,
    });
    await completion;
    return affected.length;
  },

  importSessionsJson: async (jsonText) => {
    const s = get();
    const data = JSON.parse(jsonText);
    const incoming = Array.isArray(data?.sessions) ? data.sessions : null;
    if (!incoming || incoming.length > 5000) {
      throw new Error("The backup file has an invalid sessions list.");
    }

    const valid = incoming.map((session: unknown, index: number) => {
      const normalized = normalizeSessionForDisplay(session, { preserveDuration: true });
      if (!normalized) throw new Error(`Session ${index + 1} is invalid.`);
      return normalized;
    });

    const existingCounts = new Map<string, number>();
    s.sessions.forEach((session) => {
      const fp = sessionFingerprint(session);
      existingCounts.set(fp, (existingCounts.get(fp) || 0) + 1);
    });

    const additions = valid.filter((session: StudySession) => {
      const fp = sessionFingerprint(session);
      const count = existingCounts.get(fp) || 0;
      if (count > 0) {
        existingCounts.set(fp, count - 1);
        return false;
      }
      return true;
    });

    if (s.isGuest) {
      const next = [...additions, ...s.sessions];
      refs.rawSessions = next;
      await replaceScopedCollection("sessions", "guest", next);
      set({ sessions: next });
    } else {
      const { sessions: queued, completion } = queueSessionTransform(
        db,
        s.uid,
        refs.rawSessions,
        (remote) => [...additions, ...remote]
      );
      refs.rawSessions = queued;
      const normalized = queued
        .map((item) => normalizeSessionForDisplay(item))
        .filter((item): item is StudySession => Boolean(item));
      await replaceScopedCollection("sessions", s.uid, normalized);
      set({ sessions: normalized });
      await completion;
    }

    return { added: additions.length, skipped: valid.length - additions.length };
  },

  exportBackupJson: () => {
    const s = get();
    const exportedSessions = sessionsForExport(
      refs.rawSessions,
      refs.legacySessions,
      normalizeSessionForDisplay,
      refs.legacyMigrationComplete
    );
    return JSON.stringify(
      {
        app: "study-watch",
        version: 2,
        exportedAt: new Date().toISOString(),
        email: s.userEmail,
        sessions: exportedSessions,
        baselineTotal: s.baselineTotal,
        dailyGoal: s.dailyGoal,
        weeklyGoal: s.weeklyGoal,
        monthlyGoal: s.monthlyGoal,
        pomodoroLoop: s.pomodoroLoop,
        pomodoroConfig: s.pomodoroConfig,
        tasks: s.tasks,
        subjects: s.subjects,
        exams: s.exams,
        presets: s.presets,
        localDevice: {
          preferences: s.preferences,
          timerRecovery: loadTimerDraft(s.uid),
        },
      },
      null,
      2
    );
  },

  exportSessionsCsv: () => {
    const exportedSessions = sessionsForExport(
      refs.rawSessions,
      refs.legacySessions,
      normalizeSessionForDisplay,
      refs.legacyMigrationComplete
    ) as StudySession[];
    return sessionsToCsv(exportedSessions);
  },

  // Tasks CRUD
  addTask: (input) => {
    const s = get();
    const today = dateKey(new Date());
    const estimated = clamp(Math.round(input.estimatedMinutes ?? 25), 1, 1440);
    const subjectName = (input.subject ?? "").trim().slice(0, 100);
    const matchingSubject = s.subjects.find(
      (subj) => subj.name.trim().toLowerCase() === subjectName.toLowerCase()
    );
    const newTask: StudyTask = {
      id: createId("task"),
      title: input.title.trim().slice(0, 240),
      description: (input.description ?? "").trim().slice(0, 2000),
      notes: (input.notes ?? "").trim().slice(0, 5000),
      subject: subjectName,
      subjectId: input.subjectId ?? matchingSubject?.id ?? null,
      priority: input.priority ?? "medium",
      estimatedMinutes: estimated,
      actualSeconds: input.actualSeconds ?? 0,
      dueDate: input.dueDate !== undefined ? input.dueDate : today,
      scheduledDate: input.scheduledDate !== undefined ? input.scheduledDate : null,
      scheduledStartTime: input.scheduledStartTime ?? null,
      scheduledDurationMinutes: input.scheduledDurationMinutes ?? null,
      subtasks: input.subtasks ?? [],
      completed: false,
      completedAt: null,
      recurrence: input.recurrence ?? "none",
      order: s.tasks.length,
      dateKey: input.dueDate || today,
      targetSeconds: estimated * 60,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
    const nextTasks = [newTask, ...s.tasks];
    let nextSubjects = s.subjects;
    if (subjectName && !matchingSubject) {
      nextSubjects = deriveSubjectsFromHistory(s.subjects, s.sessions, nextTasks);
      set({ subjects: nextSubjects });
      persistCollection("subjects", s.uid, s.isGuest, nextSubjects);
    }
    set({ tasks: nextTasks });
    persistCollection("tasks", s.uid, s.isGuest, nextTasks);
    return newTask;
  },

  updateTask: (taskId, patch) => {
    const s = get();
    const nextTasks = s.tasks.map((task) =>
      task.id === taskId
        ? {
            ...task,
            ...patch,
            targetSeconds:
              patch.estimatedMinutes !== undefined
                ? patch.estimatedMinutes * 60
                : task.targetSeconds,
            dateKey: patch.dueDate !== undefined ? (patch.dueDate || undefined) : task.dateKey,
            updatedAt: Date.now(),
          }
        : task
    );
    set({ tasks: nextTasks });
    persistCollection("tasks", s.uid, s.isGuest, nextTasks);
  },

  toggleTaskComplete: (taskId) => {
    const s = get();
    const target = s.tasks.find((t) => t.id === taskId);
    if (!target) return;
    const completing = !target.completed;
    let nextTasks = s.tasks.map((task) =>
      task.id === taskId
        ? {
            ...task,
            completed: completing,
            completedAt: completing ? Date.now() : null,
            updatedAt: Date.now(),
          }
        : task
    );

    // Spawn next recurring occurrence if completing a recurring task
    if (completing && target.recurrence !== "none") {
      const base = target.dueDate ? new Date(`${target.dueDate}T12:00:00`) : new Date();
      const nextDate = new Date(base);
      if (target.recurrence === "daily") nextDate.setDate(base.getDate() + 1);
      else if (target.recurrence === "weekdays") {
        const day = base.getDay();
        const add = day === 5 ? 3 : day === 6 ? 2 : 1;
        nextDate.setDate(base.getDate() + add);
      } else if (target.recurrence === "weekly") {
        nextDate.setDate(base.getDate() + 7);
      } else if (target.recurrence === "monthly") {
        nextDate.setMonth(base.getMonth() + 1);
      }
      const nextDateKey = dateKey(nextDate);
      const clone: StudyTask = {
        ...target,
        id: createId("task"),
        completed: false,
        completedAt: null,
        actualSeconds: 0,
        dueDate: nextDateKey,
        scheduledDate: target.scheduledDate ? nextDateKey : null,
        dateKey: nextDateKey,
        subtasks: target.subtasks.map((st) => ({ ...st, completed: false })),
        createdAt: Date.now(),
        updatedAt: Date.now(),
      };
      nextTasks = [clone, ...nextTasks];
    }

    set({ tasks: nextTasks });
    persistCollection("tasks", s.uid, s.isGuest, nextTasks);
  },

  duplicateTask: (taskId) => {
    const s = get();
    const source = s.tasks.find((t) => t.id === taskId);
    if (!source) return;
    const copy: StudyTask = {
      ...source,
      id: createId("task"),
      title: `${source.title} (Copy)`.slice(0, 240),
      completed: false,
      completedAt: null,
      actualSeconds: 0,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
    const nextTasks = [copy, ...s.tasks];
    set({ tasks: nextTasks });
    persistCollection("tasks", s.uid, s.isGuest, nextTasks);
  },

  deleteTask: (taskId) => {
    const s = get();
    const nextTasks = s.tasks.filter((t) => t.id !== taskId);
    set({
      tasks: nextTasks,
      activeTaskId: s.activeTaskId === taskId ? null : s.activeTaskId,
    });
    persistCollection("tasks", s.uid, s.isGuest, nextTasks);
  },

  reorderTasks: (orderedIds) => {
    const s = get();
    const rank = new Map(orderedIds.map((id, idx) => [id, idx]));
    const nextTasks = [...s.tasks]
      .map((t) => ({
        ...t,
        order: rank.has(t.id) ? rank.get(t.id)! : t.order + orderedIds.length,
      }))
      .sort((a, b) => a.order - b.order);
    set({ tasks: nextTasks });
    persistCollection("tasks", s.uid, s.isGuest, nextTasks);
  },

  carryOverdueTasks: () => {
    const s = get();
    const today = dateKey(new Date());
    const nextTasks = s.tasks.map((t) =>
      t.dueDate && t.dueDate < today && !t.completed
        ? { ...t, dueDate: today, dateKey: today, carryAllowed: true, updatedAt: Date.now() }
        : t
    );
    set({ tasks: nextTasks });
    persistCollection("tasks", s.uid, s.isGuest, nextTasks);
  },

  // Subjects CRUD
  addSubject: (input) => {
    const s = get();
    const subject: Subject = {
      ...input,
      id: createId("subj"),
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
    const nextSubjects = [...s.subjects, subject];
    set({ subjects: nextSubjects });
    persistCollection("subjects", s.uid, s.isGuest, nextSubjects);
    return subject;
  },

  updateSubject: (subjectId, patch) => {
    const s = get();
    const nextSubjects = s.subjects.map((subj) =>
      subj.id === subjectId ? { ...subj, ...patch, updatedAt: Date.now() } : subj
    );
    set({ subjects: nextSubjects });
    persistCollection("subjects", s.uid, s.isGuest, nextSubjects);
  },

  deleteSubject: (subjectId) => {
    const s = get();
    const nextSubjects = s.subjects.filter((subj) => subj.id !== subjectId);
    set({ subjects: nextSubjects });
    persistCollection("subjects", s.uid, s.isGuest, nextSubjects);
  },

  // Exams CRUD
  addExam: (input) => {
    const s = get();
    const exam: Exam = {
      ...input,
      id: createId("exam"),
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
    const nextExams = [...s.exams, exam];
    set({ exams: nextExams });
    persistCollection("exams", s.uid, s.isGuest, nextExams);
    return exam;
  },

  updateExam: (examId, patch) => {
    const s = get();
    const nextExams = s.exams.map((exam) =>
      exam.id === examId ? { ...exam, ...patch, updatedAt: Date.now() } : exam
    );
    set({ exams: nextExams });
    persistCollection("exams", s.uid, s.isGuest, nextExams);
  },

  deleteExam: (examId) => {
    const s = get();
    const nextExams = s.exams.filter((e) => e.id !== examId);
    set({ exams: nextExams });
    persistCollection("exams", s.uid, s.isGuest, nextExams);
  },

  toggleExamTopic: (examId, topicId) => {
    const s = get();
    const nextExams = s.exams.map((exam) =>
      exam.id !== examId
        ? exam
        : {
            ...exam,
            updatedAt: Date.now(),
            topics: exam.topics.map((topic) =>
              topic.id === topicId ? { ...topic, completed: !topic.completed } : topic
            ),
          }
    );
    set({ exams: nextExams });
    persistCollection("exams", s.uid, s.isGuest, nextExams);
  },

  recordTopicRevision: (examId, topicId) => {
    const s = get();
    const today = dateKey(new Date());
    const nextExams = s.exams.map((exam) => {
      if (exam.id !== examId) return exam;
      return {
        ...exam,
        updatedAt: Date.now(),
        topics: exam.topics.map((topic: SyllabusTopic) => {
          if (topic.id !== topicId) return topic;
          // Rule-based spaced repetition interval progression (1 -> 3 -> 7 -> 14 -> 30 days)
          const nextInterval =
            topic.intervalDays <= 1
              ? 3
              : topic.intervalDays <= 3
                ? 7
                : topic.intervalDays <= 7
                  ? 14
                  : 30;
          const nextRev = new Date();
          nextRev.setDate(nextRev.getDate() + nextInterval);
          const nextRevKey = dateKey(nextRev);
          const boundedRevKey = nextRevKey > exam.examDate ? exam.examDate : nextRevKey;
          return {
            ...topic,
            lastReviewedAt: today,
            intervalDays: nextInterval,
            revisionDates: [...new Set([...topic.revisionDates, boundedRevKey])],
          };
        }),
      };
    });
    set({ exams: nextExams });
    persistCollection("exams", s.uid, s.isGuest, nextExams);
  },

  generateExamStudyTasks: (examId, dailyHours) => {
    const s = get();
    const exam = s.exams.find((e) => e.id === examId);
    if (!exam) return 0;

    const remainingTopics = exam.topics.filter((t) => !t.completed);
    if (remainingTopics.length === 0) return 0;

    const today = new Date();
    const examDay = new Date(`${exam.examDate}T23:59:59`);
    const daysRemaining = Math.max(
      1,
      Math.floor((examDay.getTime() - today.getTime()) / 86400000)
    );
    const weight = { hard: 3, medium: 2, easy: 1 };
    const sortedTopics = [...remainingTopics].sort(
      (a, b) => weight[b.difficulty] - weight[a.difficulty]
    );

    const newTasks: StudyTask[] = [];
    const primarySubject = exam.subjectNames[0] || exam.name;
    sortedTopics.forEach((topic, idx) => {
      const offsetDays = Math.min(
        daysRemaining - 1,
        Math.floor((idx / sortedTopics.length) * Math.max(1, daysRemaining - 1))
      );
      const targetDate = new Date(today);
      targetDate.setDate(today.getDate() + offsetDays);
      const dueKey = dateKey(targetDate);
      const minutes = clamp(
        Math.round(Math.min(dailyHours, topic.estimatedHours) * 60),
        20,
        180
      );

      newTasks.push({
        id: createId("task"),
        title: `${exam.name}: ${topic.title}`.slice(0, 240),
        description: `Difficulty: ${topic.difficulty} · Generated study plan block`,
        notes: "",
        subject: primarySubject,
        subjectId: topic.subjectId ?? exam.subjectIds[0] ?? null,
        priority: topic.difficulty === "hard" ? "high" : "medium",
        estimatedMinutes: minutes,
        actualSeconds: 0,
        dueDate: dueKey,
        scheduledDate: dueKey,
        scheduledStartTime: "09:00",
        scheduledDurationMinutes: minutes,
        subtasks: [],
        completed: false,
        completedAt: null,
        recurrence: "none",
        order: idx,
        dateKey: dueKey,
        targetSeconds: minutes * 60,
        createdAt: Date.now(),
        updatedAt: Date.now(),
      });
    });

    const nextTasks = [...newTasks, ...s.tasks];
    set({ tasks: nextTasks });
    persistCollection("tasks", s.uid, s.isGuest, nextTasks);
    return newTasks.length;
  },

  // Preferences, Wallpapers & Goals
  setPreference: (key, value) => {
    get().setPreferencesBatch({ [key]: value } as Partial<UserPreferences>);
  },

  setPreferencesBatch: (patch) => {
    const s = get();
    const next = { ...s.preferences, ...patch };
    savePreferences(s.uid, next);
    set({ preferences: next });
  },

  setWallpaper: (wallpaperId) => {
    const s = get();
    const resolved = getWallpaper(wallpaperId, s.customWallpapers);
    writeWallpaperPreference(s.uid, resolved.id);
    const recent = recordRecentWallpaper(s.uid, resolved.id);
    get().setPreferencesBatch({ wallpaperId: resolved.id });
    set({ recentWallpapers: recent });
  },

  toggleFavoriteWallpaper: (wallpaperId) => {
    const s = get();
    const exists = s.favoriteWallpapers.includes(wallpaperId);
    const next = exists
      ? s.favoriteWallpapers.filter((id) => id !== wallpaperId)
      : [...s.favoriteWallpapers, wallpaperId];
    writeFavoriteWallpapers(s.uid, next);
    set({ favoriteWallpapers: next });
  },

  uploadCustomWallpaper: async (file) => {
    const s = get();
    const allowed = new Set(["image/jpeg", "image/png", "image/webp", "image/avif"]);
    if (!allowed.has(file.type)) {
      set({
        lastAlert: {
          type: "error",
          message: "Unsupported file type. Upload JPEG, PNG, WebP, or AVIF images.",
        },
      });
      return null;
    }
    if (file.size > 5 * 1024 * 1024) {
      set({
        lastAlert: {
          type: "error",
          message: "Wallpaper image must be smaller than 5 MB.",
        },
      });
      return null;
    }

    const id = createId("custom_wp");
    const cleanName = file.name.replace(/\.[^/.]+$/, "").slice(0, 60) || "Custom Atmosphere";
    let srcUrl = URL.createObjectURL(file);
    let persistedRemoteUrl = "";

    // Skip Firebase Storage on Spark ($0) plans unless NEXT_PUBLIC_FIREBASE_STORAGE_ENABLED="true".
    if (isCloudStorageEnabled && storage && !s.isGuest && navigator.onLine) {
      try {
        const pathRef = storageRef(storage, `users/${s.uid}/wallpapers/${id}`);
        await uploadBytes(pathRef, file, { contentType: file.type });
        srcUrl = await getDownloadURL(pathRef);
        persistedRemoteUrl = srcUrl;
      } catch (err) {
        console.warn("Firebase Storage upload unavailable; falling back to local IndexedDB.", err);
      }
    }

    const wp: Wallpaper = {
      id,
      name: cleanName,
      category: "Custom",
      tags: ["Custom"],
      src: srcUrl,
      accentHex: "#C8E6D5",
      secondaryHex: "#E7C5A4",
      accentToken: "sage",
      isNight: true,
      defaultEffect: "none",
      isCustom: true,
      createdAt: Date.now(),
    };

    await saveCustomWallpaperAsset(s.uid, {
      id,
      uid: s.uid,
      kind: "wallpaper",
      name: cleanName,
      mimeType: file.type,
      blob: file,
      meta: { ...wp, src: persistedRemoteUrl },
      createdAt: Date.now(),
    });

    set({ customWallpapers: [wp, ...s.customWallpapers] });
    get().setWallpaper(wp.id);
    return wp;
  },

  deleteCustomWallpaper: async (wallpaperId) => {
    const s = get();
    const removed = s.customWallpapers.find((w) => w.id === wallpaperId);
    if (removed?.src.startsWith("blob:")) {
      URL.revokeObjectURL(removed.src);
    }
    await deleteCustomWallpaperAsset(wallpaperId);
    const nextCustom = s.customWallpapers.filter((w) => w.id !== wallpaperId);
    set({ customWallpapers: nextCustom });
    if (s.preferences.wallpaperId === wallpaperId) {
      get().setWallpaper(WALLPAPERS[0].id);
    }
  },

  setGoals: ({ dailyGoal, weeklyGoal, monthlyGoal }) => {
    const s = get();
    const nextDaily = dailyGoal !== undefined ? clamp(dailyGoal, 900, 24 * 3600) : s.dailyGoal;
    const nextWeekly =
      weeklyGoal !== undefined ? clamp(weeklyGoal, 1800, 7 * 24 * 3600) : s.weeklyGoal;
    const nextMonthly =
      monthlyGoal !== undefined ? clamp(monthlyGoal, 3600, 31 * 24 * 3600) : s.monthlyGoal;

    set({ dailyGoal: nextDaily, weeklyGoal: nextWeekly, monthlyGoal: nextMonthly });
    get().setPreference("monthlyGoalSeconds", nextMonthly);

    if (!s.isGuest && refs.cloudDataLoaded) {
      setDoc(
        doc(db, "users", s.uid),
        { dailyGoal: nextDaily, weeklyGoal: nextWeekly, monthlyGoal: nextMonthly },
        { merge: true }
      ).catch(() => {});
    }
  },

  wipeCloudAndLocalForAccountDeletion: async (reauthAndDeleteAuthUser) => {
    const s = get();
    if (s.isGuest) return false;
    const userRef = doc(db, "users", s.uid);
    let backup = null;
    let sessionBackup: StudySession[] = [];
    let dataDeleted = false;
    refs.accountDeletionInFlight = true;
    set({ isRunning: false });

    try {
      await waitForPendingWrites(db);
      backup = await getDoc(userRef);
      sessionBackup = await deleteAllStoredSessions(db, s.uid);
      const { deleteDoc } = await import("firebase/firestore");
      await deleteDoc(userRef);
      dataDeleted = true;
      await reauthAndDeleteAuthUser();

      clearTimerDraft(s.uid);
      clearPreferences(s.uid);
      clearWallpaperPreference(s.uid);
      await clearAllScopedDataForUser(s.uid);
      if (typeof window !== "undefined") {
        localStorage.removeItem(`study-focus-tasks:${s.uid}`);
        localStorage.removeItem(`study-stopwatch:daily-reminder:${s.uid}`);
      }
      refs.accountDeletionInFlight = false;
      return true;
    } catch (error) {
      console.error("Account deletion failed:", error);
      const errWithBackup = error as { sessionBackup?: StudySession[] };
      sessionBackup = errWithBackup.sessionBackup || sessionBackup;
      if (dataDeleted && backup?.exists()) {
        await setDoc(userRef, backup.data()).catch(() => {});
      }
      if (sessionBackup.length > 0) {
        await restoreStoredSessions(db, s.uid, sessionBackup).catch(() => {});
      }
      refs.accountDeletionInFlight = false;
      return false;
    }
  },
}));
