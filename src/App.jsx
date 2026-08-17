import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  doc,
  getDoc,
  setDoc,
  onSnapshot,
  deleteDoc,
  runTransaction,
} from 'firebase/firestore';
import {
  Play,
  Pause,
  RotateCcw,
  Save,
  Maximize2,
  Minimize2,
  LogOut,
  Timer,
  Trash2,
  Settings2,
  Coffee,
  Target,
  Check,
  Loader2,
  Flame,
  Tag,
  ChevronDown,
  Pencil,
  X,
  Search,
  Download,
  Upload,
  FileText,
  Trash2 as TrashIcon,
  Menu,
} from 'lucide-react';

import { db } from './firebase';
import { useAuth } from './AuthContext';
import Login from './Login';
import {
  applySessionTransform,
  deleteAllStoredSessions,
  deleteStoredSessionsByStorageIds,
  getStoredSessions,
  migrateLegacySessions,
  restoreStoredSessions,
  sessionsForExport,
  subscribeToStoredSessions,
  updateStoredSessionFields,
} from '@/lib/sessionStore';
import {
  clearTimerDraft,
  loadTimerDraft,
  saveTimerDraft,
} from '@/lib/timerRecovery';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent } from '@/components/ui/card';
import { StopwatchDevice, formatDeviceTime, STOPWATCH_CYAN } from '@/components/StopwatchDevice';
import { ModeToggle } from '@/components/mode-toggle';
import { SevenSegmentDisplay } from '@/components/SevenSegmentDisplay';
import { WeeklyChart } from '@/components/WeeklyChart';
import { SubjectBreakdown } from '@/components/SubjectBreakdown';
import { CalendarHeatmap } from '@/components/CalendarHeatmap';
import { useFeedback } from '@/components/feedback/FeedbackProvider';
import { OnboardingDialog } from '@/components/onboarding/OnboardingDialog';
import {
  StopwatchLogo,
  TrendingUpLogo,
  SparklesLogo,
  CalendarLogo,
  MonthLogo,
  YearLogo,
} from '@/components/Icons';
import {
  formatDuration,
  getWeeklyData,
  getStreak,
  getSubjectBreakdown,
  getUniqueSubjects,
  dateKey,
  sumTodaySessions,
  sumWeekSessions,
  sumMonthSessions,
  sumAllSessions,
} from '@/lib/stats';

const GOAL_PRESETS = [1, 2, 4, 6, 8, 12];
const WEEKLY_GOAL_PRESETS = [5, 10, 15, 20, 30, 40];
const SESSIONS_PREVIEW = 5;
// Auto-recover only plausible offline gaps; persisted elapsed values may be
// much larger and are validated independently so long study timers survive.
const MAX_RECOVERY_GAP_SECONDS = 8 * 3600;
const MAX_TIMER_ELAPSED_SECONDS = 10 * 365 * 24 * 3600;
const TIMER_LEASE_MS = 45 * 1000;
const TAB_ID_STORAGE_KEY = 'study-stopwatch-tab-id';

function getTabInstanceId() {
  const generated = globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random()}`;
  try {
    const existing = sessionStorage.getItem(TAB_ID_STORAGE_KEY);
    if (existing) return existing;
    sessionStorage.setItem(TAB_ID_STORAGE_KEY, generated);
  } catch {
    // A per-page ID still provides isolation when session storage is blocked.
  }
  return generated;
}

const TAB_INSTANCE_ID = getTabInstanceId();

// Default Pomodoro settings (minutes, and how many work sessions before a long break)
const DEFAULT_POMODORO = { work: 25, shortBreak: 5, longBreak: 15, longBreakEvery: 4 };

const clamp = (n, min, max) =>
  Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : min;
const isPlainObject = (value) =>
  value !== null && typeof value === 'object' && !Array.isArray(value);
const isFiniteNumber = (value) => typeof value === 'number' && Number.isFinite(value);
const numberInRange = (value, min, max) =>
  isFiniteNumber(value) && value >= min && value <= max;
const sessionIdKey = (id) => `${typeof id}:${String(id)}`;

function canonicalizeForFingerprint(value) {
  if (Array.isArray(value)) return value.map(canonicalizeForFingerprint);
  if (!isPlainObject(value)) return value;
  return Object.fromEntries(
    Object.keys(value)
      .filter((key) => key !== '__storageId' && key !== 'storageVersion')
      .sort()
      .map((key) => [key, canonicalizeForFingerprint(value[key])])
  );
}

const sessionFingerprint = (session) =>
  JSON.stringify(canonicalizeForFingerprint(session));

function sanitizePomodoroConfig(value) {
  const source = isPlainObject(value) ? value : {};
  return {
    work: numberInRange(source.work, 1, 180) ? source.work : DEFAULT_POMODORO.work,
    shortBreak: numberInRange(source.shortBreak, 1, 60)
      ? source.shortBreak
      : DEFAULT_POMODORO.shortBreak,
    longBreak: numberInRange(source.longBreak, 1, 120)
      ? source.longBreak
      : DEFAULT_POMODORO.longBreak,
    longBreakEvery: numberInRange(source.longBreakEvery, 2, 12)
      ? Math.floor(source.longBreakEvery)
      : DEFAULT_POMODORO.longBreakEvery,
  };
}

function normalizeSessionForDisplay(value, options = {}) {
  if (!isPlainObject(value)) return null;
  const validId =
    (typeof value.id === 'string' && value.id.length > 0) ||
    (isFiniteNumber(value.id) && Number.isSafeInteger(value.id));
  if (!validId || !numberInRange(value.duration, 0, 10 * 365 * 24 * 3600)) return null;
  if (value.name != null && (typeof value.name !== 'string' || value.name.length > 200)) {
    return null;
  }
  if (
    value.subject != null &&
    (typeof value.subject !== 'string' || value.subject.length > 100)
  ) {
    return null;
  }

  let timestamp = value.timestamp;
  if (timestamp && typeof timestamp.toDate === 'function') timestamp = timestamp.toDate();
  const date = new Date(timestamp);
  if (!timestamp || Number.isNaN(date.getTime())) return null;

  return {
    ...value,
    name: value.name || 'Study Session',
    subject: value.subject || '',
    duration: options?.preserveDuration ? value.duration : Math.round(value.duration),
    timestamp: date.toISOString(),
  };
}

const escapeHtml = (str) =>
  String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

// Advance Pomodoro phase state by `delta` seconds. Pure (no side effects) so it
// can be used both by the live timer and to catch up after a reload/crash.
function advancePomodoro({ pomodoroTime, isBreak, isLongBreak, pomodoroCount }, delta, cfg, loop) {
  const workSecs = cfg.work * 60;
  const shortSecs = cfg.shortBreak * 60;
  const longSecs = cfg.longBreak * 60;
  const every = Math.max(1, cfg.longBreakEvery);

  let pTime = pomodoroTime;
  let breakState = isBreak;
  let longState = isLongBreak;
  let count = pomodoroCount;
  let remaining = Math.max(0, delta);
  let focusSecondsConsumed = 0;
  let running = true;
  let phaseChanged = false;

  if (!Number.isFinite(pTime) || pTime <= 0) {
    return {
      pomodoroTime: 0,
      isBreak: breakState,
      isLongBreak: longState,
      pomodoroCount: count,
      focusSecondsConsumed,
      phaseChanged,
      running: false,
    };
  }

  while (remaining > 0) {
    const consumed = Math.min(remaining, pTime);
    if (!breakState) focusSecondsConsumed += consumed;
    remaining -= consumed;
    pTime -= consumed;

    if (pTime > 0) break;
    phaseChanged = true;

    if (!breakState) {
      count += 1;
      if (loop) {
        breakState = true;
        longState = count % every === 0;
        pTime = longState ? longSecs : shortSecs;
      } else {
        running = false;
        break;
      }
    } else {
      breakState = false;
      longState = false;
      if (loop) {
        pTime = workSecs;
      } else {
        running = false;
        break;
      }
    }
  }

  return {
    pomodoroTime: pTime,
    isBreak: breakState,
    isLongBreak: longState,
    pomodoroCount: count,
    focusSecondsConsumed,
    phaseChanged,
    running,
  };
}

function App() {
  const {
    user,
    loading: authLoading,
    logout,
    reauthenticateAccount,
    deleteAccount,
  } = useAuth();
  const {
    confirm: confirmAction,
    prompt: promptAction,
    error: alert,
    success: showSuccess,
    warning: showWarning,
  } = useFeedback();
  const [dataLoaded, setDataLoaded] = useState(false);
  const [showOnboarding, setShowOnboarding] = useState(false);
  const [loadedUserId, setLoadedUserId] = useState(null);
  const [dataLoadError, setDataLoadError] = useState('');
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [syncStatus, setSyncStatus] = useState('saved');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [time, setTime] = useState(0);
  const [isRunning, setIsRunning] = useState(false);
  const [isPomodoroMode, setIsPomodoroMode] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [sessions, setSessions] = useState([]);
  // Keep both storage generations in memory. The legacy array is retained as
  // rollback data and is never deleted by the client migration.
  const rawSessionsRef = useRef([]);
  const legacySessionsRef = useRef([]);
  const legacyMigrationCompleteRef = useRef(false);
  const [sessionMutationPending, setSessionMutationPending] = useState(false);
  const sessionMutationRef = useRef(false);
  const accountDeletionRef = useRef(false);
  // One-time carry-over of lifetime study time that predates session tracking,
  // so migrating to session-derived stats never lowers a user's total.
  const [baselineTotal, setBaselineTotal] = useState(0);
  // Forces a re-render on a timer so derived period stats (today/week/month)
  // stay current and roll over even while the app sits idle.
  const [clockTick, setClockTick] = useState(0);
  const [sessionName, setSessionName] = useState('');
  const [sessionSubject, setSessionSubject] = useState('');
  const [showNameInput, setShowNameInput] = useState(false);
  const [isSavingSession, setIsSavingSession] = useState(false);
  const saveInFlightRef = useRef(false);
  const [editingId, setEditingId] = useState(null);
  const [editName, setEditName] = useState('');
  const [editSubject, setEditSubject] = useState('');
  const [sessionsCollapsed, setSessionsCollapsed] = useState(false);
  const [showAllSessions, setShowAllSessions] = useState(false);
  const [sessionQuery, setSessionQuery] = useState('');
  const [sessionSubjectFilter, setSessionSubjectFilter] = useState('all');
  const [sessionSort, setSessionSort] = useState('newest');
  const [dailyGoal, setDailyGoal] = useState(4 * 3600);
  const [showGoalSettings, setShowGoalSettings] = useState(false);
  const [weeklyGoal, setWeeklyGoal] = useState(20 * 3600);
  const [showWeekGoalSettings, setShowWeekGoalSettings] = useState(false);

  const [pomodoroTime, setPomodoroTime] = useState(25 * 60);
  const [isBreak, setIsBreak] = useState(false);
  const [isLongBreak, setIsLongBreak] = useState(false);
  const [pomodoroLoop, setPomodoroLoop] = useState(true);
  const [showPomodoroSettings, setShowPomodoroSettings] = useState(false);
  const [pomodoroConfig, setPomodoroConfig] = useState(DEFAULT_POMODORO);
  const [pomodoroCount, setPomodoroCount] = useState(0);
  const [pomodoroFocusElapsed, setPomodoroFocusElapsed] = useState(0);
  const pomodoroCountRef = useRef(0);

  const lastTickRef = useRef(null);
  const intervalRef = useRef(null);
  const tabIdRef = useRef(TAB_INSTANCE_ID);
  const ownsTimerLeaseRef = useRef(false);
  const remoteTimerLeaseRef = useRef(null);
  const importInputRef = useRef(null);
  const mobileMenuRef = useRef(null);
  const audioRef = useRef(new Audio('data:audio/wav;base64,UklGRnoGAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQoGAACBhYqFbF1fdJivrJBhNjVgodDbq2EcBj+a2/LDciUFLIHO8tiJNwgZaLvt559NEAxQp+PwtmMcBjiR1/LMeSwFJHfH8N2QQAoUXrTp66hVFApGn+DyvmwhBSyBzvLYiTcIGWi77eefTRAMUKfj8LZjHAY4ktfyzHksBSR3x/DdkEAKFF606+uoVRQKRp/g8r5sIQUsgc7y2Ik3CBlou+3nn00QDFA='));

  useEffect(() => {
    if (!mobileMenuOpen) return undefined;

    const closeOnOutsideClick = (event) => {
      if (mobileMenuRef.current && !mobileMenuRef.current.contains(event.target)) {
        setMobileMenuOpen(false);
      }
    };
    const closeOnEscape = (event) => {
      if (event.key === 'Escape') setMobileMenuOpen(false);
    };

    document.addEventListener('pointerdown', closeOnOutsideClick);
    document.addEventListener('keydown', closeOnEscape);
    return () => {
      document.removeEventListener('pointerdown', closeOnOutsideClick);
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, [mobileMenuOpen]);

  const syncSessionsFromRemote = useCallback((rawSessions) => {
    const raw = Array.isArray(rawSessions) ? rawSessions : [];
    const displaySessions = raw.map(normalizeSessionForDisplay).filter(Boolean);
    rawSessionsRef.current = raw;
    setSessions(displaySessions);
    const hiddenCount = raw.length - displaySessions.length;
    if (hiddenCount > 0) {
      console.warn(
        `${hiddenCount} legacy session record(s) were preserved but hidden because they are invalid.`
      );
    }
    return displaySessions;
  }, []);

  // Load this user's data from Firestore whenever they log in
  useEffect(() => {
    if (!user) {
      setDataLoaded(false);
      setShowOnboarding(false);
      setLoadedUserId(null);
      setDataLoadError('');
      legacyMigrationCompleteRef.current = false;
      return;
    }

    let cancelled = false;
    setDataLoaded(false);
    setDataLoadError('');

    (async () => {
      const now = new Date();
      try {
        const snap = await getDoc(doc(db, 'users', user.uid));
        if (cancelled) return;

        if (snap.exists()) {
          setShowOnboarding(false);
          const d = snap.data();
          const legacySessions = Array.isArray(d.sessions) ? d.sessions : [];
          legacySessionsRef.current = legacySessions;
          const validLegacySessions = legacySessions
            .map(normalizeSessionForDisplay)
            .filter(Boolean);
          let storedSessions = [];
          legacyMigrationCompleteRef.current = d.sessionStorageVersion >= 2;

          if (legacyMigrationCompleteRef.current) {
            // The retained legacy array is rollback-only after migration. Never
            // replay it, otherwise intentionally deleted v2 sessions reappear.
            storedSessions = await getStoredSessions(db, user.uid);
          } else {
            try {
              storedSessions = await migrateLegacySessions(
                db,
                user.uid,
                validLegacySessions
              );
              legacyMigrationCompleteRef.current = true;
            } catch (migrationError) {
              console.error('Session migration failed; using untouched legacy data:', migrationError);
            }
          }
          if (cancelled) return;
          const sessionSource = legacyMigrationCompleteRef.current
            ? storedSessions
            : legacySessions;
          const displaySessions = syncSessionsFromRemote(sessionSource);

          // Preserve lifetime total across the move to session-derived stats.
          // Use the stored baseline if migration already ran; otherwise derive
          // it once from the old totalTime counter (anything it counted beyond
          // saved sessions is carried over).
          if (numberInRange(d.baselineTotal, 0, 100 * 365 * 24 * 3600)) {
            setBaselineTotal(d.baselineTotal);
          } else if (numberInRange(d.totalTime, 0, 100 * 365 * 24 * 3600)) {
            setBaselineTotal(Math.max(0, d.totalTime - sumAllSessions(displaySessions)));
          } else {
            setBaselineTotal(0);
          }

          const cfg = sanitizePomodoroConfig(d.pomodoroConfig);
          setPomodoroLoop(typeof d.pomodoroLoop === 'boolean' ? d.pomodoroLoop : true);
          setPomodoroConfig(cfg);
          setDailyGoal(numberInRange(d.dailyGoal, 60, 24 * 3600) ? d.dailyGoal : 4 * 3600);
          setWeeklyGoal(
            numberInRange(d.weeklyGoal, 60, 7 * 24 * 3600) ? d.weeklyGoal : 20 * 3600
          );

          // Persisted elapsed time and offline recovery gaps have different
          // limits: a legitimate long timer must never be discarded merely
          // because automatic offline catch-up is capped at eight hours.
          const savedElapsed = numberInRange(
            d.timerElapsed,
            0,
            MAX_TIMER_ELAPSED_SECONDS
          )
            ? d.timerElapsed
            : 0;
          const lease = isPlainObject(d.activeTimerLease) ? d.activeTimerLease : null;
          remoteTimerLeaseRef.current = lease;
          const anotherTabHasLease =
            lease &&
            lease.tabId !== tabIdRef.current &&
            isFiniteNumber(lease.expiresAt) &&
            lease.expiresAt > now.getTime();
          let gap = 0;
          let resumeRunning = false;
          if (
            !anotherTabHasLease &&
            d.timerRunning === true &&
            isFiniteNumber(d.timerUpdatedAt)
          ) {
            const candidateGap = Math.max(
              0,
              Math.floor((now.getTime() - d.timerUpdatedAt) / 1000)
            );
            if (candidateGap <= MAX_RECOVERY_GAP_SECONDS) {
              gap = candidateGap;
              resumeRunning = true;
            }
          }
          let restoredElapsed = savedElapsed + gap;
          ownsTimerLeaseRef.current =
            resumeRunning && (!lease || lease.tabId === tabIdRef.current);

          // Restore the Pomodoro phase, advancing it across the offline gap so
          // it lands in the correct focus/break block after a reload.
          let wasPomodoro = d.isPomodoroMode === true;
          const workSecs = cfg.work * 60;
          const maxPhaseSeconds = Math.max(
            workSecs,
            cfg.shortBreak * 60,
            cfg.longBreak * 60
          );
          const loopEnabled =
            typeof d.pomodoroLoop === 'boolean' ? d.pomodoroLoop : true;
          let pTime = numberInRange(d.pomodoroTime, 0, maxPhaseSeconds)
            ? d.pomodoroTime
            : workSecs;
          let breakState = d.isBreak === true;
          let longState = d.isLongBreak === true;
          let count = numberInRange(d.pomodoroCount, 0, 100000)
            ? Math.floor(d.pomodoroCount)
            : 0;
          let focusElapsed = numberInRange(
            d.pomodoroFocusElapsed,
            0,
            MAX_TIMER_ELAPSED_SECONDS
          )
            ? d.pomodoroFocusElapsed
            : count * workSecs + (!breakState ? Math.max(0, workSecs - pTime) : 0);
          let finalRunning = resumeRunning;

          if (wasPomodoro && gap > 0) {
            const advanced = advancePomodoro(
              {
                pomodoroTime: pTime,
                isBreak: breakState,
                isLongBreak: longState,
                pomodoroCount: count,
              },
              gap,
              cfg,
              loopEnabled
            );
            pTime = advanced.pomodoroTime;
            breakState = advanced.isBreak;
            longState = advanced.isLongBreak;
            count = advanced.pomodoroCount;
            focusElapsed += advanced.focusSecondsConsumed;
            finalRunning = finalRunning && advanced.running;
          }

          const localDraft = loadTimerDraft(user.uid);
          if (
            localDraft &&
            localDraft.updatedAt > (isFiniteNumber(d.timerUpdatedAt) ? d.timerUpdatedAt : 0)
          ) {
            const draftWasRunning = localDraft.isRunning === true && !anotherTabHasLease;
            const candidateDraftGap = draftWasRunning
              ? Math.max(0, Math.floor((now.getTime() - localDraft.updatedAt) / 1000))
              : 0;
            const draftGap =
              candidateDraftGap <= MAX_RECOVERY_GAP_SECONDS ? candidateDraftGap : 0;
            finalRunning = draftWasRunning && candidateDraftGap <= MAX_RECOVERY_GAP_SECONDS;
            restoredElapsed = numberInRange(
              localDraft.time,
              0,
              MAX_TIMER_ELAPSED_SECONDS
            )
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
            focusElapsed = numberInRange(
              localDraft.pomodoroFocusElapsed,
              0,
              MAX_TIMER_ELAPSED_SECONDS
            )
              ? localDraft.pomodoroFocusElapsed
              : focusElapsed;

            if (wasPomodoro && draftGap > 0) {
              const advanced = advancePomodoro(
                {
                  pomodoroTime: pTime,
                  isBreak: breakState,
                  isLongBreak: longState,
                  pomodoroCount: count,
                },
                draftGap,
                cfg,
                loopEnabled
              );
              pTime = advanced.pomodoroTime;
              breakState = advanced.isBreak;
              longState = advanced.isLongBreak;
              count = advanced.pomodoroCount;
              focusElapsed += advanced.focusSecondsConsumed;
              finalRunning = finalRunning && advanced.running;
            }

            ownsTimerLeaseRef.current =
              finalRunning && (!lease || lease.tabId === tabIdRef.current);
          }

          setTime(restoredElapsed);
          setIsPomodoroMode(wasPomodoro);
          setPomodoroTime(pTime);
          setIsBreak(breakState);
          setIsLongBreak(longState);
          setPomodoroCount(count);
          setPomodoroFocusElapsed(focusElapsed);
          pomodoroCountRef.current = count;
          setIsRunning(finalRunning);
        } else {
          setTime(0);
          legacySessionsRef.current = [];
          legacyMigrationCompleteRef.current = false;
          try {
            const storedSessions = await migrateLegacySessions(db, user.uid, []);
            legacyMigrationCompleteRef.current = true;
            if (cancelled) return;
            syncSessionsFromRemote(storedSessions);
            setShowOnboarding(storedSessions.length === 0);
          } catch (migrationError) {
            console.error('Could not initialize session storage:', migrationError);
            syncSessionsFromRemote([]);
          }
          setBaselineTotal(0);
          setPomodoroLoop(true);
          setPomodoroConfig(DEFAULT_POMODORO);
          setDailyGoal(4 * 3600);
          setWeeklyGoal(20 * 3600);
          setIsPomodoroMode(false);
          setPomodoroTime(DEFAULT_POMODORO.work * 60);
          setIsBreak(false);
          setIsLongBreak(false);
          setPomodoroCount(0);
          setPomodoroFocusElapsed(0);
          pomodoroCountRef.current = 0;
          setIsRunning(false);
        }

        setLoadedUserId(user.uid);
        setDataLoaded(true);
      } catch (err) {
        console.error('Failed to load data from Firestore:', err);
        if (!cancelled) {
          setDataLoadError('Could not load your saved study data. Check your connection and try again.');
          setDataLoaded(false);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [user, loadAttempt, syncSessionsFromRemote]);

  // Always-current snapshot of state so the persisters never read stale values
  const stateRef = useRef({});
  stateRef.current = {
    time,
    sessions,
    baselineTotal,
    pomodoroLoop,
    pomodoroConfig,
    dailyGoal,
    weeklyGoal,
    isRunning,
    isPomodoroMode,
    pomodoroTime,
    isBreak,
    isLongBreak,
    pomodoroCount,
    pomodoroFocusElapsed,
  };

  useEffect(() => {
    if (!user || !dataLoaded) return;
    saveTimerDraft(user.uid, {
      time,
      isRunning,
      isPomodoroMode,
      pomodoroTime,
      isBreak,
      isLongBreak,
      pomodoroCount,
      pomodoroFocusElapsed,
    });
  }, [
    user,
    dataLoaded,
    time,
    isRunning,
    isPomodoroMode,
    pomodoroTime,
    isBreak,
    isLongBreak,
    pomodoroCount,
    pomodoroFocusElapsed,
  ]);

  // Persist only the shared fields that actually changed. Keeping these writes
  // narrow prevents a stale tab changing a setting from overwriting sessions.
  const persistShared = useCallback(async (fields) => {
    if (!user || !dataLoaded || accountDeletionRef.current) return;
    setSyncStatus('saving');
    try {
      await setDoc(doc(db, 'users', user.uid), fields, { merge: true });
      setSyncStatus('saved');
    } catch (err) {
      setSyncStatus('error');
      console.error('Failed to save data to Firestore:', err);
    }
  }, [user, dataLoaded]);

  const mutateSessionsTransaction = useCallback(
    async (transform, extraFields = {}) => {
      if (!user || !dataLoaded || loadedUserId !== user.uid) {
        throw new Error('Saved data is not ready.');
      }
      if (accountDeletionRef.current || sessionMutationRef.current) {
        throw new Error('Another data operation is already in progress.');
      }

      sessionMutationRef.current = true;
      setSessionMutationPending(true);
      setSyncStatus('saving');

      try {
        const committedSessions = await applySessionTransform(
          db,
          user.uid,
          transform,
          extraFields
        );
        syncSessionsFromRemote(committedSessions);
        setSyncStatus('saved');
        return committedSessions;
      } catch (error) {
        setSyncStatus('error');
        throw error;
      } finally {
        sessionMutationRef.current = false;
        setSessionMutationPending(false);
      }
    },
    [user, dataLoaded, loadedUserId, syncSessionsFromRemote]
  );

  const acquireTimerLease = useCallback(async () => {
    if (!user || !dataLoaded) throw new Error('Timer data is not ready.');
    const userRef = doc(db, 'users', user.uid);
    const now = Date.now();
    const lease = { tabId: tabIdRef.current, expiresAt: now + TIMER_LEASE_MS };

    await runTransaction(db, async (transaction) => {
      const snapshot = await transaction.get(userRef);
      const current = snapshot.exists() ? snapshot.data().activeTimerLease : null;
      const heldByAnotherTab =
        isPlainObject(current) &&
        current.tabId !== tabIdRef.current &&
        isFiniteNumber(current.expiresAt) &&
        current.expiresAt > now;
      if (heldByAnotherTab) throw new Error('TIMER_LEASE_HELD');
      transaction.set(userRef, { activeTimerLease: lease }, { merge: true });
    });

    ownsTimerLeaseRef.current = true;
    remoteTimerLeaseRef.current = lease;
  }, [user, dataLoaded]);

  // Timer/phase fields are written only by the tab holding the active lease.
  const persistTimer = useCallback(async () => {
    if (
      !user ||
      !dataLoaded ||
      accountDeletionRef.current ||
      !ownsTimerLeaseRef.current
    ) {
      return;
    }
    const s = stateRef.current;
    try {
      await setDoc(
        doc(db, 'users', user.uid),
        {
          timerElapsed: s.time,
          timerRunning: s.isRunning,
          timerUpdatedAt: Date.now(),
          isPomodoroMode: s.isPomodoroMode,
          pomodoroTime: s.pomodoroTime,
          isBreak: s.isBreak,
          isLongBreak: s.isLongBreak,
          pomodoroCount: s.pomodoroCount,
          pomodoroFocusElapsed: s.pomodoroFocusElapsed,
          activeTimerLease: s.isRunning
            ? { tabId: tabIdRef.current, expiresAt: Date.now() + TIMER_LEASE_MS }
            : null,
        },
        { merge: true }
      );
      if (!s.isRunning) {
        ownsTimerLeaseRef.current = false;
        remoteTimerLeaseRef.current = null;
      }
    } catch (err) {
      console.error('Failed to save timer to Firestore:', err);
    }
  }, [user, dataLoaded]);

  useEffect(() => {
    if (!dataLoaded || !ownsTimerLeaseRef.current || !isRunning) return;
    const id = setInterval(persistTimer, 15000);
    return () => clearInterval(id);
  }, [isRunning, dataLoaded, persistTimer]);

  useEffect(() => {
    if (dataLoaded && !isRunning) persistTimer();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isRunning]);

  useEffect(() => {
    if (dataLoaded) persistShared({ dailyGoal, weeklyGoal });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dailyGoal, weeklyGoal]);

  // Persist the migrated baseline once it's computed on load.
  useEffect(() => {
    if (dataLoaded) persistShared({ baselineTotal });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [baselineTotal]);

  useEffect(() => {
    if (dataLoaded) persistShared({ pomodoroConfig, pomodoroLoop });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pomodoroConfig, pomodoroLoop]);

  useEffect(() => {
    const handler = () => persistTimer();
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [persistTimer]);

  // Live reconciliation from other tabs/devices. Only the shared source-of-truth
  // fields are pulled in (per-field, so we don't clobber local unsaved edits or
  // the local timer). Confirmed remote changes update this tab in near-real-time.
  useEffect(() => {
    if (!user || !dataLoaded) return;
    const unsub = onSnapshot(doc(db, 'users', user.uid), (snap) => {
      if (snap.metadata.hasPendingWrites) return; // ignore our own in-flight writes
      const d = snap.data();
      if (!d) return;
      const cur = stateRef.current;
      const remoteLease = isPlainObject(d.activeTimerLease) ? d.activeTimerLease : null;
      remoteTimerLeaseRef.current = remoteLease;
      if (
        cur.isRunning &&
        ownsTimerLeaseRef.current &&
        remoteLease &&
        remoteLease.tabId !== tabIdRef.current &&
        isFiniteNumber(remoteLease.expiresAt) &&
        remoteLease.expiresAt > Date.now()
      ) {
        ownsTimerLeaseRef.current = false;
        setIsRunning(false);
        showWarning('This timer was paused because it was started in another tab or device.');
      }

      if (
        numberInRange(d.baselineTotal, 0, 100 * 365 * 24 * 3600) &&
        d.baselineTotal !== cur.baselineTotal
      ) {
        setBaselineTotal(d.baselineTotal);
      }
      if (numberInRange(d.dailyGoal, 60, 24 * 3600) && d.dailyGoal !== cur.dailyGoal) {
        setDailyGoal(d.dailyGoal);
      }
      if (
        numberInRange(d.weeklyGoal, 60, 7 * 24 * 3600) &&
        d.weeklyGoal !== cur.weeklyGoal
      ) {
        setWeeklyGoal(d.weeklyGoal);
      }
      if (typeof d.pomodoroLoop === 'boolean' && d.pomodoroLoop !== cur.pomodoroLoop) {
        setPomodoroLoop(d.pomodoroLoop);
      }
      const remoteCfg = sanitizePomodoroConfig(d.pomodoroConfig);
      if (JSON.stringify(remoteCfg) !== JSON.stringify(cur.pomodoroConfig)) {
        setPomodoroConfig(remoteCfg);
      }
    });
    return () => unsub();
  }, [user, dataLoaded, showWarning]);

  useEffect(() => {
    if (!user || !dataLoaded) return;
    return subscribeToStoredSessions(
      db,
      user.uid,
      syncSessionsFromRemote,
      (error) => console.error('Realtime session synchronization failed:', error)
    );
  }, [user, dataLoaded, syncSessionsFromRemote]);

  // Tick the clock every 30s (and on focus/visibility) so derived period
  // stats recompute and roll over at midnight even while the app sits idle.
  useEffect(() => {
    if (!user) return;
    const bump = () => setClockTick((t) => t + 1);
    const id = setInterval(bump, 30000);
    const onVisible = () => {
      if (document.visibilityState === 'visible' || document.hasFocus()) bump();
    };
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('focus', onVisible);
    return () => {
      clearInterval(id);
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('focus', onVisible);
    };
  }, [user]);

  const processDelta = useCallback(
    (deltaSecs) => {
      if (deltaSecs <= 0) return;

      setTime((prev) => prev + deltaSecs);

      if (isPomodoroMode) {
        const advanced = advancePomodoro(
          {
            pomodoroTime,
            isBreak,
            isLongBreak,
            pomodoroCount: pomodoroCountRef.current,
          },
          deltaSecs,
          pomodoroConfig,
          pomodoroLoop
        );

        setPomodoroTime(advanced.pomodoroTime);
        setIsBreak(advanced.isBreak);
        setIsLongBreak(advanced.isLongBreak);
        setPomodoroFocusElapsed((previous) => previous + advanced.focusSecondsConsumed);
        if (advanced.pomodoroCount !== pomodoroCountRef.current) {
          pomodoroCountRef.current = advanced.pomodoroCount;
          setPomodoroCount(advanced.pomodoroCount);
        }
        if (!advanced.running) setIsRunning(false);
        if (advanced.phaseChanged) {
          try {
            audioRef.current.play().catch(() => {});
          } catch {
            // Audio is optional; browsers may block playback without interaction.
          }
        }
      }
    },
    [
      isPomodoroMode,
      pomodoroTime,
      isBreak,
      isLongBreak,
      pomodoroLoop,
      pomodoroConfig,
    ]
  );

  useEffect(() => {
    if (!isRunning) {
      lastTickRef.current = null;
      return;
    }

    if (!lastTickRef.current) {
      lastTickRef.current = performance.now();
    }

    const tick = () => {
      const now = performance.now();
      const elapsedMs = now - (lastTickRef.current || now);
      const deltaSecs = Math.floor(elapsedMs / 1000);
      if (deltaSecs >= 1) {
        lastTickRef.current += deltaSecs * 1000;
        processDelta(deltaSecs);
      }
    };

    intervalRef.current = setInterval(tick, 250);

    const handleVisibilityOrFocus = () => {
      if (document.visibilityState === 'visible' || document.hasFocus()) {
        tick();
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityOrFocus);
    window.addEventListener('focus', handleVisibilityOrFocus);

    return () => {
      clearInterval(intervalRef.current);
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
      window.removeEventListener('focus', handleVisibilityOrFocus);
    };
  }, [isRunning, processDelta]);

  const formatTime = (seconds) => {
    const totalSeconds = Number.isFinite(seconds)
      ? Math.max(0, Math.round(seconds))
      : 0;
    const hrs = Math.floor(totalSeconds / 3600);
    const mins = Math.floor((totalSeconds % 3600) / 60);
    const secs = totalSeconds % 60;
    return `${hrs.toString().padStart(2, '0')}:${mins
      .toString()
      .padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  const handleStart = async () => {
    try {
      await acquireTimerLease();
      setIsRunning(true);
    } catch (err) {
      console.error('Could not acquire timer lease:', err);
      alert(
        err.message === 'TIMER_LEASE_HELD'
          ? 'A timer is already running in another tab or device.'
          : 'The timer could not start. Check your connection and try again.'
      );
    }
  };

  const handlePause = () => {
    if (ownsTimerLeaseRef.current) setIsRunning(false);
  };

  const handleReset = async () => {
    const lease = remoteTimerLeaseRef.current;
    if (
      lease &&
      lease.tabId !== tabIdRef.current &&
      isFiniteNumber(lease.expiresAt) &&
      lease.expiresAt > Date.now()
    ) {
      alert('The timer is active in another tab or device and cannot be reset here.');
      return;
    }
    try {
      if (!ownsTimerLeaseRef.current) await acquireTimerLease();
    } catch (err) {
      console.error('Could not acquire timer lease for reset:', err);
      alert('The timer could not be reset because another device may be using it.');
      return;
    }

    setIsRunning(false);
    setTime(0);
    setPomodoroTime(pomodoroConfig.work * 60);
    setIsBreak(false);
    setIsLongBreak(false);
    setPomodoroCount(0);
    setPomodoroFocusElapsed(0);
    pomodoroCountRef.current = 0;
    clearTimerDraft(user?.uid);
    // Persist the cleared timer so a reload doesn't resume a stale value.
    setTimeout(() => persistTimer(), 0);
  };

  const deleteCapturedSessions = async (storageIds, errorMessage, extraFields = {}) => {
    const capturedStorageIds = [
      ...new Set(
        storageIds.filter(
          (storageId) => typeof storageId === 'string' && storageId.length > 0
        )
      ),
    ];
    if (!user || !dataLoaded || loadedUserId !== user.uid) {
      alert('Saved data is not ready. Refresh and try again; no data was deleted.');
      return false;
    }
    if (accountDeletionRef.current || sessionMutationRef.current) {
      showWarning('Another data operation is already in progress.');
      return false;
    }

    sessionMutationRef.current = true;
    setSessionMutationPending(true);
    setSyncStatus('saving');
    try {
      await deleteStoredSessionsByStorageIds(
        db,
        user.uid,
        capturedStorageIds,
        extraFields
      );
      setSyncStatus('saved');
      return true;
    } catch (err) {
      setSyncStatus('error');
      console.error(errorMessage, err);
      alert(
        'The operation may be partially complete if it contained hundreds of sessions. Server data will refresh automatically, and retrying is safe.'
      );
      return false;
    } finally {
      sessionMutationRef.current = false;
      setSessionMutationPending(false);
    }
  };

  const activeTimerSeconds = () => (isPomodoroMode ? pomodoroFocusElapsed : time);

  const explainEmptyPeriodReset = (label) => {
    if (activeTimerSeconds() > 0) {
      showWarning(
        `There are no saved sessions to delete for ${label}. The displayed time is unsaved timer progress; use the timer Reset button to clear it.`
      );
    } else {
      showWarning(`There are no saved sessions to delete for ${label}.`);
    }
  };

  const storageIdsForReset = (affectedSessions) =>
    affectedSessions
      .map((session) => session.__storageId)
      .filter((storageId) => typeof storageId === 'string' && storageId.length > 0);

  // Period totals split sessions across the local days they touch. Reset uses
  // those same calculations, then deletes only the exact captured documents.
  const handleResetToday = async () => {
    if (sessionMutationPending) return;
    const now = new Date();
    const affectedSessions = sessions.filter(
      (session) => sumTodaySessions([session], now) > 0
    );
    if (affectedSessions.length === 0) {
      explainEmptyPeriodReset('today');
      return;
    }
    const storageIds = storageIdsForReset(affectedSessions);
    if (storageIds.length !== affectedSessions.length) {
      alert('Some sessions are still being synchronized. Refresh and retry; no data was deleted.');
      return;
    }
    const confirmed = await confirmAction({
      title: "Delete today's saved sessions?",
      message: `Delete ${affectedSessions.length} saved session(s) contributing to today? Sessions spanning midnight are removed in full. Unsaved timer progress stays until you reset the timer.`,
      confirmLabel: 'Delete sessions',
      destructive: true,
    });
    if (confirmed) {
      const deleted = await deleteCapturedSessions(
        storageIds,
        'Failed to delete today sessions:'
      );
      if (deleted) {
        showSuccess(`Deleted ${affectedSessions.length} saved session(s) from today.`);
        if (activeTimerSeconds() > 0) {
          showWarning('Unsaved timer progress is still included until you save or reset the timer.');
        }
      }
    }
  };

  const handleResetWeek = async () => {
    if (sessionMutationPending) return;
    const now = new Date();
    const affectedSessions = sessions.filter(
      (session) => sumWeekSessions([session], now) > 0
    );
    if (affectedSessions.length === 0) {
      explainEmptyPeriodReset('this week');
      return;
    }
    const storageIds = storageIdsForReset(affectedSessions);
    if (storageIds.length !== affectedSessions.length) {
      alert('Some sessions are still being synchronized. Refresh and retry; no data was deleted.');
      return;
    }
    const confirmed = await confirmAction({
      title: "Delete this week's saved sessions?",
      message: `Delete ${affectedSessions.length} saved session(s) contributing to this week? Sessions spanning a week boundary are removed in full. Unsaved timer progress stays until you reset the timer.`,
      confirmLabel: 'Delete sessions',
      destructive: true,
    });
    if (confirmed) {
      const deleted = await deleteCapturedSessions(
        storageIds,
        'Failed to delete week sessions:'
      );
      if (deleted) {
        showSuccess(`Deleted ${affectedSessions.length} saved session(s) from this week.`);
        if (activeTimerSeconds() > 0) {
          showWarning('Unsaved timer progress is still included until you save or reset the timer.');
        }
      }
    }
  };

  const handleResetMonth = async () => {
    if (sessionMutationPending) return;
    const now = new Date();
    const affectedSessions = sessions.filter(
      (session) => sumMonthSessions([session], now) > 0
    );
    if (affectedSessions.length === 0) {
      explainEmptyPeriodReset('this month');
      return;
    }
    const storageIds = storageIdsForReset(affectedSessions);
    if (storageIds.length !== affectedSessions.length) {
      alert('Some sessions are still being synchronized. Refresh and retry; no data was deleted.');
      return;
    }
    const confirmed = await confirmAction({
      title: "Delete this month's saved sessions?",
      message: `Delete ${affectedSessions.length} saved session(s) contributing to this month? Sessions spanning a month boundary are removed in full. Unsaved timer progress stays until you reset the timer.`,
      confirmLabel: 'Delete sessions',
      destructive: true,
    });
    if (confirmed) {
      const deleted = await deleteCapturedSessions(
        storageIds,
        'Failed to delete month sessions:'
      );
      if (deleted) {
        showSuccess(`Deleted ${affectedSessions.length} saved session(s) from this month.`);
        if (activeTimerSeconds() > 0) {
          showWarning('Unsaved timer progress is still included until you save or reset the timer.');
        }
      }
    }
  };

  const handleResetTotal = async () => {
    if (sessionMutationPending) return;
    const allStoredSessions = rawSessionsRef.current.filter(
      (session) =>
        isPlainObject(session) &&
        typeof session.__storageId === 'string' &&
        session.__storageId.length > 0
    );
    if (allStoredSessions.length === 0 && baselineTotal === 0) {
      explainEmptyPeriodReset('all time');
      return;
    }
    const storageIds = allStoredSessions.map((session) => session.__storageId);
    const confirmed = await confirmAction({
      title: 'Delete all study history?',
      message: `Delete all ${allStoredSessions.length} stored session(s), including hidden invalid legacy-format records, and reset your lifetime total? Unsaved timer progress stays until you reset the timer. This cannot be undone.`,
      confirmLabel: 'Delete everything',
      destructive: true,
    });
    if (confirmed) {
      const deleted = await deleteCapturedSessions(
        storageIds,
        'Failed to clear study history:',
        { baselineTotal: 0 }
      );
      if (deleted) {
        setBaselineTotal(0);
        showSuccess('Saved study history was deleted.');
        if (activeTimerSeconds() > 0) {
          showWarning('Unsaved timer progress is still included until you save or reset the timer.');
        }
      }
    }
  };

  // --- Backup / restore / account ---

  const handleExportJSON = () => {
    const data = {
      app: 'study-stopwatch',
      version: 1,
      exportedAt: new Date().toISOString(),
      email: user?.email ?? null,
      sessions: sessionsForExport(
        rawSessionsRef.current,
        legacySessionsRef.current,
        normalizeSessionForDisplay,
        legacyMigrationCompleteRef.current
      ),
      baselineTotal,
      dailyGoal,
      weeklyGoal,
      pomodoroLoop,
      pomodoroConfig,
    };
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `study-stopwatch-backup-${dateKey(new Date())}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportFile = (e) => {
    const file = e.target.files?.[0];
    e.target.value = ''; // allow re-importing the same file later
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      alert('Could not import: backup files must be smaller than 5 MB.');
      return;
    }

    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const data = JSON.parse(reader.result);
        const incoming = Array.isArray(data?.sessions) ? data.sessions : null;
        if (!incoming || incoming.length > 5000) {
          throw new Error('the backup has an invalid sessions list');
        }

        const valid = incoming.map((session, index) => {
          // Validate imported data for display without changing its stored duration.
          const normalized = normalizeSessionForDisplay(session, {
            preserveDuration: true,
          });
          if (!normalized) throw new Error(`session ${index + 1} is invalid`);
          return normalized;
        });

        if (data.dailyGoal !== undefined && !numberInRange(data.dailyGoal, 60, 24 * 3600)) {
          throw new Error('the daily goal is invalid');
        }
        if (
          data.weeklyGoal !== undefined &&
          !numberInRange(data.weeklyGoal, 60, 7 * 24 * 3600)
        ) {
          throw new Error('the weekly goal is invalid');
        }
        if (data.pomodoroLoop !== undefined && typeof data.pomodoroLoop !== 'boolean') {
          throw new Error('the Pomodoro loop setting is invalid');
        }
        const importedConfig =
          data.pomodoroConfig === undefined
            ? null
            : sanitizePomodoroConfig(data.pomodoroConfig);
        if (
          data.pomodoroConfig !== undefined &&
          (!isPlainObject(data.pomodoroConfig) ||
            Object.keys(importedConfig).some(
              (key) =>
                data.pomodoroConfig[key] !== undefined &&
                data.pomodoroConfig[key] !== importedConfig[key]
            ))
        ) {
          throw new Error('the Pomodoro settings are invalid');
        }
        if (
          data.baselineTotal !== undefined &&
          !numberInRange(data.baselineTotal, 0, 100 * 365 * 24 * 3600)
        ) {
          throw new Error('the lifetime baseline is invalid');
        }

        const confirmed = await confirmAction({
          title: 'Import backup?',
          message: `Import ${valid.length} session(s)? They will be merged with your existing history; only matching record occurrences are skipped.`,
          confirmLabel: 'Import sessions',
        });
        if (!confirmed) return;

        let addedCount = 0;
        await mutateSessionsTransaction(
          (remoteSessions) => {
            const unmatchedExistingCounts = new Map();
            remoteSessions.filter(isPlainObject).forEach((session) => {
              const fingerprint = sessionFingerprint(session);
              unmatchedExistingCounts.set(
                fingerprint,
                (unmatchedExistingCounts.get(fingerprint) || 0) + 1
              );
            });

            const additions = valid.filter((session) => {
              const fingerprint = sessionFingerprint(session);
              const existingCount = unmatchedExistingCounts.get(fingerprint) || 0;
              if (existingCount > 0) {
                unmatchedExistingCounts.set(fingerprint, existingCount - 1);
                return false;
              }
              return true;
            });
            addedCount = additions.length;
            return [...additions, ...remoteSessions];
          },
          (remoteData) => {
            const fields = {};
            if (data.dailyGoal !== undefined) fields.dailyGoal = data.dailyGoal;
            if (data.weeklyGoal !== undefined) fields.weeklyGoal = data.weeklyGoal;
            if (data.pomodoroLoop !== undefined) fields.pomodoroLoop = data.pomodoroLoop;
            if (importedConfig) fields.pomodoroConfig = importedConfig;
            if (data.baselineTotal !== undefined) {
              const remoteBaseline = numberInRange(
                remoteData.baselineTotal,
                0,
                100 * 365 * 24 * 3600
              )
                ? remoteData.baselineTotal
                : 0;
              fields.baselineTotal = Math.max(remoteBaseline, data.baselineTotal);
            }
            return fields;
          }
        );

        if (data.dailyGoal !== undefined) setDailyGoal(data.dailyGoal);
        if (data.weeklyGoal !== undefined) setWeeklyGoal(data.weeklyGoal);
        if (data.pomodoroLoop !== undefined) setPomodoroLoop(data.pomodoroLoop);
        if (importedConfig) setPomodoroConfig(importedConfig);
        if (data.baselineTotal !== undefined) {
          setBaselineTotal((previous) => Math.max(previous, data.baselineTotal));
        }

        showSuccess(
          `Imported ${addedCount} session(s). ${valid.length - addedCount} duplicate(s) were skipped.`
        );
      } catch (err) {
        console.error('Failed to import backup:', err);
        alert(
          `Could not complete import: ${
            err.message || 'the file is not a valid backup.'
          } You can retry safely; confirmed duplicate sessions will be skipped.`
        );
      }
    };
    reader.onerror = () => alert('Could not import: the backup file could not be read.');
    reader.readAsText(file);
  };

  const handleExportPDF = () => {
    const win = window.open('', '_blank');
    if (!win) {
      alert('Please allow pop-ups to export a PDF report.');
      return;
    }
    const now = new Date();
    const ordered = [...sessions].sort(
      (a, b) => new Date(b.timestamp) - new Date(a.timestamp)
    );
    const rows = ordered
      .map(
        (s) =>
          `<tr><td>${escapeHtml(s.name)}</td><td>${escapeHtml(
            s.subject || '—'
          )}</td><td class="num">${escapeHtml(formatDuration(s.duration || 0))}</td><td>${escapeHtml(
            new Date(s.timestamp).toLocaleString()
          )}</td></tr>`
      )
      .join('');

    const summary = [
      ['Today', formatDuration(sumTodaySessions(sessions, now))],
      ['This week', formatDuration(sumWeekSessions(sessions, now))],
      ['This month', formatDuration(sumMonthSessions(sessions, now))],
      ['Total', formatDuration(sumAllSessions(sessions) + baselineTotal)],
      ['Current streak', `${getStreak(sessions)} day(s)`],
      ['Sessions', String(sessions.length)],
    ]
      .map(([k, v]) => `<div class="stat"><span>${k}</span><strong>${escapeHtml(v)}</strong></div>`)
      .join('');

    win.document.write(`<!doctype html><html><head><meta charset="utf-8" />
      <title>Study Stopwatch Report</title>
      <style>
        * { font-family: -apple-system, Segoe UI, Roboto, Arial, sans-serif; color: #1c1917; }
        body { margin: 32px; }
        h1 { margin: 0 0 4px; font-size: 22px; }
        .muted { color: #78716c; font-size: 12px; margin-bottom: 20px; }
        .stats { display: flex; flex-wrap: wrap; gap: 12px; margin-bottom: 24px; }
        .stat { border: 1px solid #e7e5e4; border-radius: 10px; padding: 10px 14px; min-width: 120px; }
        .stat span { display: block; font-size: 11px; color: #78716c; }
        .stat strong { font-size: 18px; }
        table { width: 100%; border-collapse: collapse; font-size: 12px; }
        th, td { text-align: left; padding: 8px 10px; border-bottom: 1px solid #eee; }
        th { background: #faf7f2; border-bottom: 2px solid #e7e5e4; }
        td.num { font-variant-numeric: tabular-nums; }
        @media print { body { margin: 12mm; } }
      </style></head><body>
      <h1>Study Stopwatch Report</h1>
      <div class="muted">${escapeHtml(user?.email || '')} · generated ${escapeHtml(
      now.toLocaleString()
    )}</div>
      <div class="stats">${summary}</div>
      <table><thead><tr><th>Session</th><th>Subject</th><th>Duration</th><th>When</th></tr></thead>
      <tbody>${rows || '<tr><td colspan="4" style="color:#78716c">No sessions yet.</td></tr>'}</tbody></table>
      <script>window.onload = function(){ window.focus(); window.print(); };</script>
      </body></html>`);
    win.document.close();
  };

  const handleDeleteAccount = async () => {
    const confirmed = await confirmAction({
      title: 'Permanently delete account?',
      message: 'This permanently deletes your account and all study data. This cannot be undone.',
      confirmLabel: 'Continue',
      destructive: true,
    });
    if (!confirmed) return;

    const typedConfirmation = await promptAction({
      title: 'Confirm account deletion',
      message: 'Type DELETE exactly to continue.',
      inputLabel: 'Confirmation text',
      placeholder: 'DELETE',
      required: true,
      validate: (value) => value === 'DELETE' || 'Type DELETE exactly.',
      confirmLabel: 'Verify',
      destructive: true,
    });
    if (typedConfirmation !== 'DELETE') return;

    const usesPassword = user.providerData.some(
      (provider) => provider.providerId === 'password'
    );
    const password = usesPassword
      ? await promptAction({
          title: 'Verify your identity',
          message: 'Enter your password before any account data is removed.',
          inputLabel: 'Password',
          type: 'password',
          autoComplete: 'current-password',
          required: true,
          confirmLabel: 'Delete account',
          destructive: true,
        })
      : undefined;
    if (usesPassword && !password) return;

    try {
      // Reauthenticate before touching Firestore. Cancellation or failure leaves
      // every existing session and account record unchanged.
      await reauthenticateAccount(password);
    } catch (err) {
      console.error('Account reauthentication failed:', err);
      alert('Account deletion was cancelled because your identity could not be verified.');
      return;
    }

    const userRef = doc(db, 'users', user.uid);
    let backup = null;
    let sessionBackup = [];
    let dataDeleted = false;
    accountDeletionRef.current = true;
    setIsRunning(false);

    try {
      backup = await getDoc(userRef);
      sessionBackup = await deleteAllStoredSessions(db, user.uid);
      await deleteDoc(userRef);
      dataDeleted = true;
      await deleteAccount();
      // onAuthStateChanged will drop us back to the login screen.
    } catch (err) {
      console.error('Account deletion failed:', err);
      sessionBackup = err.sessionBackup || sessionBackup;
      let documentRestored = !dataDeleted || (dataDeleted && backup && !backup.exists());
      let sessionsRestored = sessionBackup.length === 0;

      if (dataDeleted && backup?.exists()) {
        try {
          await setDoc(userRef, backup.data());
          documentRestored = true;
        } catch (restoreErr) {
          console.error('Failed to restore account data after deletion error:', restoreErr);
        }
      }
      if (sessionBackup.length > 0) {
        try {
          await restoreStoredSessions(db, user.uid, sessionBackup);
          sessionsRestored = true;
        } catch (restoreErr) {
          console.error('Failed to restore session data after deletion error:', restoreErr);
        }
      }

      accountDeletionRef.current = false;
      alert(
        documentRestored && sessionsRestored
          ? 'The account was not deleted. Your study data was preserved.'
          : 'Account deletion failed and automatic data restoration also failed. Contact support before making more changes.'
      );
    }
  };

  const handleSaveSession = async () => {
    if (saveInFlightRef.current) return;
    if (!user || loadedUserId !== user.uid) {
      alert('Your saved data is still loading. Please try again in a moment.');
      return;
    }

    const workSecs = pomodoroConfig.work * 60;
    // Pomodoro sessions count accumulated focus seconds only; breaks never
    // contribute to study statistics or the saved session duration.
    const sessionTime = isPomodoroMode ? pomodoroFocusElapsed : time;

    if (sessionTime <= 0) {
      alert('Please run the timer before saving a session!');
      return;
    }

    const normalizedName = sessionName.trim();
    const normalizedSubject = sessionSubject.trim();
    if (normalizedName.length > 200 || normalizedSubject.length > 100) {
      alert('Session names must be 200 characters or fewer and subjects 100 or fewer.');
      return;
    }

    const endedAt = new Date();
    const elapsedWallSeconds = Math.max(time, sessionTime);
    const startedAt = new Date(endedAt.getTime() - elapsedWallSeconds * 1000);
    const newSession = {
      id: globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random()}`,
      name: normalizedName || `Study Session ${sessions.length + 1}`,
      subject: normalizedSubject,
      duration: sessionTime,
      startedAt: startedAt.toISOString(),
      endedAt: endedAt.toISOString(),
      timestamp: endedAt.toISOString(),
      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
    };

    saveInFlightRef.current = true;
    setIsSavingSession(true);

    try {
      const newSessionKey = sessionIdKey(newSession.id);
      await mutateSessionsTransaction((remoteSessions) => [
        newSession,
        ...remoteSessions.filter(
          (session) =>
            !isPlainObject(session) || sessionIdKey(session.id) !== newSessionKey
        ),
      ]);

      setTime(0);
      setSessionName('');
      setSessionSubject('');
      setShowNameInput(false);
      setIsRunning(false);
      setPomodoroTime(workSecs);
      setIsBreak(false);
      setIsLongBreak(false);
      setPomodoroCount(0);
      setPomodoroFocusElapsed(0);
      pomodoroCountRef.current = 0;
      clearTimerDraft(user.uid);
      setTimeout(() => persistTimer(), 0);
    } catch (err) {
      console.error('Failed to save study session:', err);
      alert('The session was not saved. Check your connection and press Save again.');
    } finally {
      saveInFlightRef.current = false;
      setIsSavingSession(false);
    }
  };

  const togglePomodoroMode = () => {
    if (!isPomodoroMode && time > 0) {
      alert('Save or reset the current stopwatch session before switching to Pomodoro.');
      return;
    }
    if (isPomodoroMode && pomodoroFocusElapsed > 0) {
      alert('Save or reset the current Pomodoro session before switching modes.');
      return;
    }

    const nextMode = !isPomodoroMode;
    setIsPomodoroMode(nextMode);
    setTime(0);
    setPomodoroFocusElapsed(0);
    if (nextMode) {
      setPomodoroTime(pomodoroConfig.work * 60);
      setIsBreak(false);
      setIsLongBreak(false);
      setPomodoroCount(0);
      pomodoroCountRef.current = 0;
    }
  };

  const togglePomodoroLoop = () => {
    setPomodoroLoop(!pomodoroLoop);
  };

  const updatePomodoroConfig = (patch) => {
    setPomodoroConfig((prev) => {
      const next = {
        work: clamp(patch.work ?? prev.work, 1, 180),
        shortBreak: clamp(patch.shortBreak ?? prev.shortBreak, 1, 60),
        longBreak: clamp(patch.longBreak ?? prev.longBreak, 1, 120),
        longBreakEvery: clamp(patch.longBreakEvery ?? prev.longBreakEvery, 2, 12),
      };
      // Only reset an untouched idle work phase. Changing settings while a
      // paused session has focus time must never discard that unsaved work.
      if (!isRunning && !isBreak && pomodoroFocusElapsed === 0) {
        setPomodoroTime(next.work * 60);
        setPomodoroCount(0);
        setPomodoroFocusElapsed(0);
        pomodoroCountRef.current = 0;
      }
      return next;
    });
  };

  const deleteSession = async (session) => {
    if (!session?.__storageId) {
      alert('This session is still being synchronized. Refresh and retry; no data was deleted.');
      return;
    }
    const label = session.name ? `“${session.name}”` : 'this session';
    const confirmed = await confirmAction({
      title: 'Delete study session?',
      message: `Delete ${label}? This action cannot be undone.`,
      confirmLabel: 'Delete session',
      destructive: true,
    });
    if (!confirmed) return;

    await deleteCapturedSessions([session.__storageId], 'Failed to delete session:');
  };

  // Keyboard shortcuts: Space = start/pause, Shift+R = reset, F = focus, Esc = exit focus.
  useEffect(() => {
    if (!user) return;

    const onKeyDown = (e) => {
      const t = e.target;
      const tag = t?.tagName;
      const typing =
        tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || t?.isContentEditable;
      if (typing || e.metaKey || e.ctrlKey || e.altKey) return;

      const key = e.key.toLowerCase();
      if (e.code === 'Space' || key === ' ') {
        e.preventDefault();
        if (isRunning) handlePause();
        else handleStart();
      } else if (key === 'r' && e.shiftKey) {
        e.preventDefault();
        handleReset();
      } else if (key === 'f') {
        e.preventDefault();
        setIsFullscreen((v) => !v);
      } else if (key === 'escape' && isFullscreen) {
        setIsFullscreen(false);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, isRunning, isFullscreen, pomodoroConfig]);

  const startEditSession = (session) => {
    if (!session.__storageId) {
      alert('This session is still being synchronized. Refresh before editing it.');
      return;
    }
    setEditingId(session.__storageId);
    setEditName(session.name);
    setEditSubject(session.subject || '');
  };

  const cancelEditSession = () => {
    setEditingId(null);
    setEditName('');
    setEditSubject('');
  };

  const saveEditSession = async () => {
    const name = editName.trim();
    const subject = editSubject.trim();
    if (name.length > 200 || subject.length > 100) {
      alert('Session names must be 200 characters or fewer and subjects 100 or fewer.');
      return;
    }

    if (!editingId || sessionMutationRef.current) {
      showWarning('Another data operation is already in progress.');
      return;
    }

    sessionMutationRef.current = true;
    setSessionMutationPending(true);
    setSyncStatus('saving');
    try {
      await updateStoredSessionFields(db, user.uid, editingId, (remoteSession) => ({
        name:
          name ||
          (typeof remoteSession.name === 'string'
            ? remoteSession.name
            : 'Study Session'),
        subject,
      }));
      setSyncStatus('saved');
      cancelEditSession();
    } catch (err) {
      setSyncStatus('error');
      console.error('Failed to edit session:', err);
      alert('The edit was not saved. Your existing session was left unchanged.');
    } finally {
      sessionMutationRef.current = false;
      setSessionMutationPending(false);
    }
  };

  // Analytics derived from saved sessions. Memoizing these keeps a one-second
  // timer tick from rescanning the entire history and re-rendering every chart.
  const {
    weeklyData,
    streak,
    subjectBreakdown,
    uniqueSubjects,
    hasUntagged,
  } = useMemo(() => ({
    weeklyData: getWeeklyData(sessions),
    streak: getStreak(sessions),
    subjectBreakdown: getSubjectBreakdown(sessions),
    uniqueSubjects: getUniqueSubjects(sessions),
    hasUntagged: sessions.some((session) => !session.subject || !session.subject.trim()),
  }), [sessions]);

  const subjectFilterOptions = useMemo(
    () => [...uniqueSubjects, ...(hasUntagged ? ['Untagged'] : [])],
    [hasUntagged, uniqueSubjects]
  );

  const query = sessionQuery.trim().toLowerCase();
  const filteredSessions = useMemo(() => {
    const sessionSorters = {
      newest: (a, b) => new Date(b.timestamp) - new Date(a.timestamp),
      oldest: (a, b) => new Date(a.timestamp) - new Date(b.timestamp),
      longest: (a, b) => (b.duration || 0) - (a.duration || 0),
      shortest: (a, b) => (a.duration || 0) - (b.duration || 0),
      name: (a, b) => (a.name || '').localeCompare(b.name || ''),
    };
    return sessions
      .filter((session) => {
        const subject = (session.subject && session.subject.trim()) || 'Untagged';
        const matchesQuery =
          !query ||
          (session.name || '').toLowerCase().includes(query) ||
          subject.toLowerCase().includes(query);
        const matchesSubject =
          sessionSubjectFilter === 'all' || subject === sessionSubjectFilter;
        return matchesQuery && matchesSubject;
      })
      .sort(sessionSorters[sessionSort] || sessionSorters.newest);
  }, [query, sessionSort, sessionSubjectFilter, sessions]);

  const filtersActive =
    query !== '' || sessionSubjectFilter !== 'all' || sessionSort !== 'newest';
  const visibleSessions = useMemo(
    () => showAllSessions ? filteredSessions : filteredSessions.slice(0, SESSIONS_PREVIEW),
    [filteredSessions, showAllSessions]
  );

  // Single source of truth: period totals come from saved sessions, plus the
  // current unsaved study time (stopwatch elapsed or Pomodoro focus only).
  const savedStats = useMemo(() => {
    void clockTick;
    const now = new Date();
    return {
      today: sumTodaySessions(sessions, now),
      week: sumWeekSessions(sessions, now),
      month: sumMonthSessions(sessions, now),
      total: sumAllSessions(sessions),
    };
  }, [clockTick, sessions]);
  const activeStudyTime = isPomodoroMode ? pomodoroFocusElapsed : time;
  const todayTime = savedStats.today + activeStudyTime;
  const weekTime = savedStats.week + activeStudyTime;
  const monthTime = savedStats.month + activeStudyTime;
  const totalTime = savedStats.total + activeStudyTime + baselineTotal;

  const goalProgress = dailyGoal > 0 ? todayTime / dailyGoal : 0;
  const goalReached = goalProgress >= 1;
  const weekProgress = weeklyGoal > 0 ? weekTime / weeklyGoal : 0;
  const weekGoalReached = weekProgress >= 1;

  // Do not expose one account's in-memory state while another account's
  // Firestore document is still loading.
  if (authLoading) {
    return (
      <div
        className="flex min-h-screen items-center justify-center bg-background text-muted-foreground"
        role="status"
        aria-label="Loading authentication"
      >
        <Loader2 className="mr-2 size-5 animate-spin" aria-hidden="true" />
        Loading…
      </div>
    );
  }

  if (!user) {
    return <Login />;
  }

  if (loadedUserId !== user.uid) {
    if (dataLoadError) {
      return (
        <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-background px-6 text-center">
          <p className="max-w-md text-sm text-destructive">{dataLoadError}</p>
          <Button onClick={() => setLoadAttempt((attempt) => attempt + 1)}>
            Try again
          </Button>
        </div>
      );
    }

    return (
      <div
        className="flex min-h-screen items-center justify-center bg-background text-muted-foreground"
        role="status"
        aria-label="Loading saved study data"
      >
        <Loader2 className="mr-2 size-5 animate-spin" aria-hidden="true" />
        Loading saved study data…
      </div>
    );
  }

  // Fullscreen focus view
  if (isFullscreen) {
    return (
      <div className="relative flex min-h-screen flex-col items-center justify-center overflow-hidden bg-background">
        <div className="pointer-events-none absolute inset-0 -z-10">
          <div
            className="absolute left-1/2 top-1/2 size-[40rem] -translate-x-1/2 -translate-y-1/2 rounded-full blur-[140px]"
            style={{ backgroundColor: 'rgba(63, 217, 239, 0.14)' }}
          />
        </div>

        {isPomodoroMode && (
          <div
            className={`mb-6 inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-sm font-medium ${
              isBreak
                ? 'bg-chart-3/15 text-chart-3'
                : 'bg-primary/15 text-primary'
            }`}
          >
            {isBreak ? <Coffee className="size-4" /> : <Target className="size-4" />}
            {isBreak ? (isLongBreak ? 'Long Break' : 'Short Break') : 'Focus Time'}
          </div>
        )}

        <output
          className="sr-only"
          role="timer"
          aria-label={`${isPomodoroMode ? (isBreak ? 'Pomodoro break' : 'Pomodoro focus') : 'Stopwatch'} ${isRunning ? 'running' : 'paused'}, ${formatDeviceTime(isPomodoroMode ? pomodoroTime : time)}`}
        >
          {formatDeviceTime(isPomodoroMode ? pomodoroTime : time)}
        </output>
        <motion.div
          animate={{ scale: isRunning ? [1, 1.01, 1] : 1 }}
          transition={{ duration: 2, repeat: Infinity }}
          className="sw-fs-panel"
        >
          <div className="sw-fs-display">
            <div className="sw-mega-glow">
              <SevenSegmentDisplay
                value={formatDeviceTime(isPomodoroMode ? pomodoroTime : time)}
                colonOn={
                  isRunning
                    ? Math.floor(isPomodoroMode ? pomodoroTime : time) % 2 === 0
                    : true
                }
                on={STOPWATCH_CYAN}
                glowColor={STOPWATCH_CYAN}
              />
            </div>
            <div className="sw-fs-reflect" aria-hidden="true">
              <SevenSegmentDisplay
                value={formatDeviceTime(isPomodoroMode ? pomodoroTime : time)}
                colonOn={
                  isRunning
                    ? Math.floor(isPomodoroMode ? pomodoroTime : time) % 2 === 0
                    : true
                }
                on={STOPWATCH_CYAN}
                off="transparent"
                glow={false}
              />
            </div>
          </div>
        </motion.div>

        <div className="mt-10 flex flex-wrap items-center justify-center gap-3">
          {!isRunning ? (
            <Button size="lg" onClick={handleStart}>
              <Play className="fill-current" /> Start
            </Button>
          ) : (
            <Button size="lg" variant="secondary" onClick={handlePause}>
              <Pause className="fill-current" /> Pause
            </Button>
          )}
          <Button size="lg" variant="outline" onClick={() => setIsFullscreen(false)}>
            <Minimize2 /> Exit
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="relative min-h-screen overflow-x-hidden text-foreground">
      <OnboardingDialog eligible={showOnboarding} userId={user.uid} />
      <div className="pointer-events-none absolute inset-0 -z-10 overflow-hidden">
        <div className="absolute -top-48 left-1/2 size-[44rem] -translate-x-1/2 rounded-full bg-amber-200/15 blur-[140px]" />
        <div className="absolute bottom-0 right-0 size-[32rem] rounded-full bg-rose-200/10 blur-[150px]" />
      </div>

      <motion.main
        className="mx-auto max-w-4xl px-4 py-8 sm:px-6"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.35, ease: 'easeOut' }}
      >
        {/* Header */}
        <motion.header
          className="relative z-40 mb-8 flex items-center justify-between gap-3"
          initial={{ opacity: 0, y: -14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ type: 'spring', stiffness: 180, damping: 22 }}
        >
          <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
            <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 ring-1 ring-primary/20 sm:size-11">
              <StopwatchLogo className="size-6 sm:size-7" />
            </div>
            <div className="min-w-0">
              <h1 className="font-brand truncate text-xl font-bold leading-tight tracking-tight text-foreground sm:text-3xl">
                Study Stopwatch
              </h1>
              <p className="font-brand truncate text-[11px] font-bold leading-snug text-muted-foreground sm:text-base">
                Stay focused. Track every minute.
              </p>
            </div>
          </div>

          <div className="ml-auto flex shrink-0 items-center gap-2">
            {streak > 0 && (
              <div
                className="flex items-center gap-1.5 rounded-full border bg-card px-3 py-1.5 text-sm font-semibold"
                title={`${streak} day study streak`}
                aria-label={`${streak} day study streak`}
              >
                <Flame className="size-4 text-amber-500" />
                {streak}
              </div>
            )}

            {/* Universal hamburger menu */}
            <div ref={mobileMenuRef} className="relative shrink-0">
            <Button
              variant="outline"
              size="icon"
              type="button"
              aria-label={mobileMenuOpen ? 'Close account menu' : 'Open account menu'}
              aria-expanded={mobileMenuOpen}
              aria-controls="mobile-header-menu"
              onClick={() => setMobileMenuOpen((open) => !open)}
            >
              <AnimatePresence mode="wait" initial={false}>
                <motion.span
                  key={mobileMenuOpen ? 'close' : 'menu'}
                  initial={{ opacity: 0, rotate: -45, scale: 0.75 }}
                  animate={{ opacity: 1, rotate: 0, scale: 1 }}
                  exit={{ opacity: 0, rotate: 45, scale: 0.75 }}
                  transition={{ duration: 0.15 }}
                >
                  {mobileMenuOpen ? <X className="size-5" /> : <Menu className="size-5" />}
                </motion.span>
              </AnimatePresence>
            </Button>

            <AnimatePresence>
              {mobileMenuOpen && (
                <motion.nav
                  id="mobile-header-menu"
                  aria-label="Account and application options"
                  initial={{ opacity: 0, y: -10, scale: 0.96 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -8, scale: 0.97 }}
                  transition={{ type: 'spring', stiffness: 360, damping: 28 }}
                  style={{ transformOrigin: 'top right' }}
                  className="absolute right-0 top-[calc(100%+0.75rem)] z-50 w-[min(19rem,calc(100vw-2rem))] rounded-2xl border border-border/70 bg-card/95 p-3 shadow-2xl backdrop-blur-xl"
                >
                  <div className="flex min-w-0 items-center gap-3 rounded-xl bg-muted/60 p-3">
                    <div className="flex size-10 shrink-0 items-center justify-center rounded-full border bg-background text-sm font-bold uppercase">
                      {user.email?.[0] ?? 'U'}
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-muted-foreground">Signed in as</p>
                      <p className="truncate text-sm font-semibold" title={user.email}>
                        {user.email || 'Account'}
                      </p>
                    </div>
                  </div>

                  <div className="mt-2 flex items-center justify-between rounded-xl border bg-background/50 p-3">
                    <div>
                      <p className="text-sm font-semibold">Cloud synchronization</p>
                      <p className="text-xs text-muted-foreground">Your saved study data</p>
                    </div>
                    <p
                      role="status"
                      aria-live="polite"
                      className={`text-sm font-bold ${
                        syncStatus === 'error' ? 'text-destructive' : 'text-foreground'
                      }`}
                    >
                      {syncStatus === 'saving'
                        ? 'Saving…'
                        : syncStatus === 'error'
                          ? 'Sync failed'
                          : 'Saved'}
                    </p>
                  </div>

                  <div className="mt-2 flex items-center justify-between rounded-xl border bg-background/50 p-2 pl-3">
                    <div>
                      <p className="text-sm font-semibold">Appearance</p>
                      <p className="text-xs text-muted-foreground">Switch light or dark mode</p>
                    </div>
                    <ModeToggle onToggle={() => setMobileMenuOpen(false)} />
                  </div>

                  <Button
                    variant="outline"
                    className="mt-3 w-full"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      logout();
                    }}
                  >
                    <LogOut className="size-4" />
                    Log out
                  </Button>
                </motion.nav>
              )}
            </AnimatePresence>
            </div>
          </div>
        </motion.header>

        {/* Stats */}
        <Reveal className="relative z-20 mb-6">
          <PeriodStat
            items={[
              {
                key: 'today',
                label: 'Today',
                icon: <CalendarLogo className="size-6" />,
                value: formatTime(todayTime),
                accent: 'text-primary',
                onReset: handleResetToday,
              },
              {
                key: 'week',
                label: 'This Week',
                icon: <TrendingUpLogo className="size-6" />,
                value: formatDuration(weekTime),
                accent: 'text-chart-2',
                onReset: handleResetWeek,
              },
              {
                key: 'month',
                label: 'This Month',
                icon: <MonthLogo className="size-6" />,
                value: formatDuration(monthTime),
                accent: 'text-chart-5',
                onReset: handleResetMonth,
              },
              {
                key: 'total',
                label: 'Total Time',
                icon: <SparklesLogo className="size-6" />,
                value: formatDuration(totalTime),
                accent: 'text-chart-3',
                onReset: handleResetTotal,
                isDestructive: true,
              },
            ]}
          />
        </Reveal>

        {/* Main timer */}
        <Reveal className="relative z-10 mb-6" delay={0.05}>
          <Card className="overflow-hidden">
          <CardContent className="flex flex-col items-center gap-6 py-4">
            {/* Mode segmented control */}
            <div className="inline-flex rounded-full bg-muted p-1" role="group" aria-label="Timer mode">
              <button
                type="button"
                aria-pressed={!isPomodoroMode}
                onClick={() => isPomodoroMode && togglePomodoroMode()}
                className={`relative isolate flex min-h-11 items-center rounded-full px-4 py-1.5 text-sm font-medium transition-colors duration-200 ${
                  !isPomodoroMode
                    ? 'text-white'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                {!isPomodoroMode && (
                  <motion.span
                    layoutId="timer-mode-indicator"
                    className="glossy-segment-indicator absolute inset-0 -z-10 rounded-full"
                    transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                  />
                )}
                <span className="flex items-center gap-1.5">
                  <Timer className="size-4" /> Stopwatch
                </span>
              </button>
              <button
                type="button"
                aria-pressed={isPomodoroMode}
                onClick={() => !isPomodoroMode && togglePomodoroMode()}
                className={`relative isolate flex min-h-11 items-center rounded-full px-4 py-1.5 text-sm font-medium transition-colors duration-200 ${
                  isPomodoroMode
                    ? 'text-white'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                {isPomodoroMode && (
                  <motion.span
                    layoutId="timer-mode-indicator"
                    className="glossy-segment-indicator absolute inset-0 -z-10 rounded-full"
                    transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                  />
                )}
                <span className="flex items-center gap-1.5">
                  <Target className="size-4" /> Pomodoro
                </span>
              </button>
            </div>

            {/* Pomodoro status */}
            <AnimatePresence>
              {isPomodoroMode && (
                <motion.div
                  initial={{ opacity: 0, y: -6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  className={`inline-flex items-center gap-2 rounded-full px-3 py-1 text-xs font-medium ${
                    isBreak
                      ? 'bg-chart-3/15 text-chart-3'
                      : 'bg-primary/15 text-primary'
                  }`}
                >
                  {isBreak ? <Coffee className="size-3.5" /> : <Target className="size-3.5" />}
                  {isBreak ? (isLongBreak ? 'Long Break' : 'Short Break') : 'Focus Time'}
                  {!isBreak && (
                    <span className="opacity-70">
                      · {(pomodoroCount % pomodoroConfig.longBreakEvery) + 1}/
                      {pomodoroConfig.longBreakEvery}
                    </span>
                  )}
                </motion.div>
              )}
            </AnimatePresence>

            {/* The chrome stopwatch is used for both Stopwatch and Pomodoro. */}
            <motion.div
              key={isPomodoroMode ? 'pomo' : 'stop'}
              initial={{ opacity: 0.6, scale: 0.98 }}
              animate={{ opacity: 1, scale: 1 }}
              className="flex flex-col items-center gap-3"
            >
              <StopwatchDevice
                time={isPomodoroMode ? pomodoroTime : time}
                running={isRunning}
                onToggle={isRunning ? handlePause : handleStart}
                onReset={handleReset}
                className="w-60 sm:w-64"
              />
              <div className="flex w-full max-w-xs items-start justify-center gap-8">
                {/* Daily progress */}
                <div className="flex flex-col items-center gap-1">
                  <span className="text-xs text-muted-foreground">
                    Today · {formatDuration(todayTime)} / {dailyGoal / 3600}h
                  </span>
                  <div
                    className="h-1.5 w-24 overflow-hidden rounded-full bg-muted"
                    role="progressbar"
                    aria-label="Daily study goal"
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={Math.min(100, Math.round(goalProgress * 100))}
                    aria-valuetext={goalReached ? 'Daily goal reached' : `${Math.round(goalProgress * 100)}% complete`}
                  >
                    <div
                      className={`h-full rounded-full ${goalReached ? 'bg-success' : 'bg-primary'}`}
                      style={{ width: `${Math.min(100, goalProgress * 100)}%` }}
                    />
                  </div>
                  <span
                    className={`text-[11px] font-semibold ${
                      goalReached ? 'text-success' : 'text-primary'
                    }`}
                  >
                    {goalReached ? '🎉 Reached!' : `${Math.round(goalProgress * 100)}%`}
                  </span>
                </div>

                {/* Weekly progress */}
                <div className="flex flex-col items-center gap-1">
                  <span className="text-xs text-muted-foreground">
                    Week · {formatDuration(weekTime)} / {weeklyGoal / 3600}h
                  </span>
                  <div
                    className="h-1.5 w-24 overflow-hidden rounded-full bg-muted"
                    role="progressbar"
                    aria-label="Weekly study goal"
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={Math.min(100, Math.round(weekProgress * 100))}
                    aria-valuetext={weekGoalReached ? 'Weekly goal reached' : `${Math.round(weekProgress * 100)}% complete`}
                  >
                    <div
                      className={`h-full rounded-full ${weekGoalReached ? 'bg-success' : 'bg-primary'}`}
                      style={{ width: `${Math.min(100, weekProgress * 100)}%` }}
                    />
                  </div>
                  <span
                    className={`text-[11px] font-semibold ${
                      weekGoalReached ? 'text-success' : 'text-primary'
                    }`}
                  >
                    {weekGoalReached ? '🎉 Reached!' : `${Math.round(weekProgress * 100)}%`}
                  </span>
                </div>
              </div>
            </motion.div>

            {/* Daily goal editor */}
            <div className="flex flex-col items-center gap-2">
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setShowGoalSettings(!showGoalSettings)}
                className="text-muted-foreground"
              >
                <Target className="size-4" /> Daily goal: {dailyGoal / 3600}h
              </Button>
              <AnimatePresence>
                {showGoalSettings && (
                  <motion.div
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: 'auto' }}
                    exit={{ opacity: 0, height: 0 }}
                    className="flex gap-1.5 overflow-hidden"
                  >
                    {GOAL_PRESETS.map((h) => (
                      <Button
                        key={h}
                        size="sm"
                        variant={dailyGoal === h * 3600 ? 'default' : 'outline'}
                        onClick={() => setDailyGoal(h * 3600)}
                      >
                        {h}h
                      </Button>
                    ))}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {/* Weekly goal editor */}
            <div className="flex flex-col items-center gap-2">
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setShowWeekGoalSettings(!showWeekGoalSettings)}
                className="text-muted-foreground"
              >
                <CalendarLogo className="size-4" /> Weekly goal: {weeklyGoal / 3600}h
              </Button>
              <AnimatePresence>
                {showWeekGoalSettings && (
                  <motion.div
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: 'auto' }}
                    exit={{ opacity: 0, height: 0 }}
                    className="flex gap-1.5 overflow-hidden"
                  >
                    {WEEKLY_GOAL_PRESETS.map((h) => (
                      <Button
                        key={h}
                        size="sm"
                        variant={weeklyGoal === h * 3600 ? 'default' : 'outline'}
                        onClick={() => setWeeklyGoal(h * 3600)}
                      >
                        {h}h
                      </Button>
                    ))}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {/* Pomodoro settings */}
            {isPomodoroMode && (
              <div className="flex flex-col items-center gap-2">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setShowPomodoroSettings(!showPomodoroSettings)}
                  className="text-muted-foreground"
                >
                  <Settings2 className="size-4" /> Settings
                </Button>
                <AnimatePresence>
                  {showPomodoroSettings && (
                    <motion.div
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: 'auto' }}
                      exit={{ opacity: 0, height: 0 }}
                      className="flex flex-col items-center gap-3 overflow-hidden rounded-xl border bg-card/50 p-4 text-sm"
                    >
                      <div className="grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-4">
                        <DurationField
                          label="Focus"
                          value={pomodoroConfig.work}
                          onChange={(v) => updatePomodoroConfig({ work: v })}
                          min={1}
                          max={180}
                        />
                        <DurationField
                          label="Short break"
                          value={pomodoroConfig.shortBreak}
                          onChange={(v) => updatePomodoroConfig({ shortBreak: v })}
                          min={1}
                          max={60}
                        />
                        <DurationField
                          label="Long break"
                          value={pomodoroConfig.longBreak}
                          onChange={(v) => updatePomodoroConfig({ longBreak: v })}
                          min={1}
                          max={120}
                        />
                        <DurationField
                          label="Long break every"
                          value={pomodoroConfig.longBreakEvery}
                          onChange={(v) => updatePomodoroConfig({ longBreakEvery: v })}
                          min={2}
                          max={12}
                          unit="×"
                        />
                      </div>

                      <div className="flex items-center gap-3">
                        <span className="text-muted-foreground">Auto loop breaks</span>
                        <Button
                          size="sm"
                          variant={pomodoroLoop ? 'success' : 'outline'}
                          onClick={togglePomodoroLoop}
                        >
                          {pomodoroLoop ? 'On' : 'Off'}
                        </Button>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            )}

            {/* Controls */}
            <div className="grid w-full grid-cols-2 gap-3 sm:grid-cols-4">
              {!isRunning ? (
                <Button size="lg" onClick={handleStart} className="w-full" title="Start (Space)">
                  <Play className="fill-current" /> Start
                </Button>
              ) : (
                <Button size="lg" variant="secondary" onClick={handlePause} className="w-full" title="Pause (Space)">
                  <Pause className="fill-current" /> Pause
                </Button>
              )}

              <Button size="lg" variant="outline" onClick={handleReset} className="w-full" title="Reset (Shift+R)">
                <RotateCcw /> Reset
              </Button>

              <Button
                size="lg"
                variant="outline"
                onClick={() => setShowNameInput(!showNameInput)}
                className="w-full"
              >
                <Save /> Save
              </Button>

              <Button
                size="lg"
                variant="outline"
                onClick={() => setIsFullscreen(true)}
                className="w-full"
                title="Focus mode (F)"
              >
                <Maximize2 /> Focus
              </Button>
            </div>
            <p className="-mt-3 text-center text-xs text-muted-foreground">
              Shortcuts: Space start/pause · Shift+R reset · F focus mode · Esc exit
            </p>

            {/* Session name + subject input */}
            <AnimatePresence>
              {showNameInput && (
                <motion.div
                  initial={{ opacity: 0, y: -8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  className="flex w-full flex-col gap-3"
                >
                  <div className="flex flex-col gap-2 sm:flex-row">
                    <Input
                      value={sessionName}
                      onChange={(e) => setSessionName(e.target.value)}
                      placeholder="Session name (e.g., Chapter 5 revision)"
                      onKeyDown={(e) => e.key === 'Enter' && handleSaveSession()}
                      autoFocus
                    />
                    <Input
                      value={sessionSubject}
                      onChange={(e) => setSessionSubject(e.target.value)}
                      placeholder="Subject (e.g., Math)"
                      list="subject-suggestions"
                      onKeyDown={(e) => e.key === 'Enter' && handleSaveSession()}
                      className="sm:max-w-[200px]"
                    />
                    <datalist id="subject-suggestions">
                      {uniqueSubjects.map((s) => (
                        <option key={s} value={s} />
                      ))}
                    </datalist>
                    <Button
                      onClick={handleSaveSession}
                      disabled={isSavingSession || sessionMutationPending}
                      className="sm:w-auto"
                    >
                      {isSavingSession ? (
                        <>
                          <Loader2 className="animate-spin" /> Saving…
                        </>
                      ) : (
                        <>
                          <Check /> Save
                        </>
                      )}
                    </Button>
                  </div>

                  {uniqueSubjects.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Tag className="size-3.5 text-muted-foreground" />
                      {uniqueSubjects.slice(0, 8).map((s) => (
                        <button
                          key={s}
                          type="button"
                          onClick={() => setSessionSubject(s)}
                          className="glossy-button glossy-button--ghost min-h-9 rounded-full px-3 py-1 text-xs font-bold transition-all duration-200 ease-out hover:-translate-y-0.5 active:translate-y-px"
                        >
                          {s}
                        </button>
                      ))}
                    </div>
                  )}
                </motion.div>
              )}
            </AnimatePresence>
          </CardContent>
          </Card>
        </Reveal>

        {/* Insights */}
        <Reveal className="mb-6 grid grid-cols-1 gap-4 lg:grid-cols-2" delay={0.08}>
          <WeeklyChart data={weeklyData} />
          <SubjectBreakdown data={subjectBreakdown} />
        </Reveal>

        {/* Activity heatmap */}
        <Reveal className="mb-6" delay={0.1}>
          <CalendarHeatmap sessions={sessions} />
        </Reveal>

        {/* Sessions */}
        <Reveal delay={0.12}>
          <Card>
          <CardContent className="flex flex-col gap-4">
            <div className="flex items-center gap-2">
              <SparklesLogo className="size-5" />
              <h2 className="text-lg font-semibold">Study Sessions</h2>
              {sessions.length > 0 && (
                <div className="ml-auto flex items-center gap-2">
                  <span className="rounded-full bg-muted px-2.5 py-0.5 text-xs font-medium text-muted-foreground">
                    {filtersActive
                      ? `${filteredSessions.length}/${sessions.length}`
                      : sessions.length}
                  </span>
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => setSessionsCollapsed((c) => !c)}
                    title={sessionsCollapsed ? 'Expand list' : 'Minimize list'}
                    aria-label={sessionsCollapsed ? 'Expand sessions list' : 'Minimize sessions list'}
                  >
                    <ChevronDown
                      className={`size-4 transition-transform duration-200 ${
                        sessionsCollapsed ? '-rotate-90' : ''
                      }`}
                    />
                  </Button>
                </div>
              )}
            </div>

            <datalist id="edit-subject-suggestions">
              {uniqueSubjects.map((s) => (
                <option key={s} value={s} />
              ))}
            </datalist>

            <AnimatePresence initial={false}>
              {!sessionsCollapsed && (
                <motion.div
                  key="sessions-body"
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  exit={{ opacity: 0, height: 0 }}
                  className="overflow-hidden"
                >
            {sessions.length === 0 ? (
              <div className="flex flex-col items-center gap-2 py-10 text-center">
                <div className="flex size-12 items-center justify-center rounded-full bg-muted text-muted-foreground">
                  <Timer className="size-6" />
                </div>
                <p className="text-sm text-muted-foreground">
                  No sessions yet. Start the timer and save your first one!
                </p>
              </div>
            ) : (
              <div className="flex flex-col gap-3">
                {/* Search / filter / sort */}
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                  <div className="relative flex-1">
                    <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                    <Input
                      value={sessionQuery}
                      onChange={(e) => setSessionQuery(e.target.value)}
                      placeholder="Search sessions…"
                      className="pl-9"
                    />
                  </div>
                  <select
                    value={sessionSubjectFilter}
                    onChange={(e) => setSessionSubjectFilter(e.target.value)}
                    className="h-10 rounded-md border border-input bg-transparent px-3 text-sm outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50"
                    aria-label="Filter by subject"
                  >
                    <option value="all">All subjects</option>
                    {subjectFilterOptions.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                  <select
                    value={sessionSort}
                    onChange={(e) => setSessionSort(e.target.value)}
                    className="h-10 rounded-md border border-input bg-transparent px-3 text-sm outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50"
                    aria-label="Sort sessions"
                  >
                    <option value="newest">Newest first</option>
                    <option value="oldest">Oldest first</option>
                    <option value="longest">Longest</option>
                    <option value="shortest">Shortest</option>
                    <option value="name">Name (A–Z)</option>
                  </select>
                </div>

                {filteredSessions.length === 0 ? (
                  <div className="flex flex-col items-center gap-2 py-8 text-center">
                    <p className="text-sm text-muted-foreground">
                      No sessions match your search or filters.
                    </p>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        setSessionQuery('');
                        setSessionSubjectFilter('all');
                        setSessionSort('newest');
                      }}
                    >
                      Clear filters
                    </Button>
                  </div>
                ) : (
                  <div className="flex flex-col gap-2">
                    <AnimatePresence initial={false}>
                      {visibleSessions.map((session) => (
                    <motion.div
                      key={session.id}
                      layout
                      initial={{ opacity: 0, x: -12 }}
                      animate={{ opacity: 1, x: 0 }}
                      exit={{ opacity: 0, x: 12 }}
                      className="group flex flex-wrap items-center gap-2 rounded-lg border bg-card/50 p-3 transition-colors hover:bg-accent sm:gap-3"
                    >
                      <div className="flex size-9 shrink-0 items-center justify-center rounded-md bg-primary/10 text-primary">
                        <Check className="size-4" />
                      </div>

                      {editingId === session.__storageId ? (
                        <>
                          <div className="flex min-w-0 flex-1 flex-col gap-2 sm:flex-row sm:items-center">
                            <Input
                              value={editName}
                              onChange={(e) => setEditName(e.target.value)}
                              placeholder="Session name"
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') saveEditSession();
                                if (e.key === 'Escape') cancelEditSession();
                              }}
                              autoFocus
                              className="h-8"
                            />
                            <Input
                              value={editSubject}
                              onChange={(e) => setEditSubject(e.target.value)}
                              placeholder="Subject"
                              list="edit-subject-suggestions"
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') saveEditSession();
                                if (e.key === 'Escape') cancelEditSession();
                              }}
                              className="h-8 sm:max-w-[160px]"
                            />
                          </div>
                          <div className="flex shrink-0 items-center gap-1">
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={saveEditSession}
                              className="text-success hover:text-success"
                              title="Save changes"
                              aria-label="Save session changes"
                            >
                              <Check className="size-4" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={cancelEditSession}
                              className="text-muted-foreground"
                              title="Cancel"
                              aria-label="Cancel editing session"
                            >
                              <X className="size-4" />
                            </Button>
                          </div>
                        </>
                      ) : (
                        <>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-2">
                              <p className="truncate text-sm font-medium">{session.name}</p>
                              {session.subject && (
                                <span className="shrink-0 rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-medium text-primary">
                                  {session.subject}
                                </span>
                              )}
                            </div>
                            <p className="text-xs text-muted-foreground">
                              {new Date(session.timestamp).toLocaleString()}
                            </p>
                          </div>
                          <span className="rounded-md bg-secondary px-2.5 py-1 font-mono text-sm font-semibold tabular-nums text-secondary-foreground">
                            {formatDuration(session.duration)}
                          </span>
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => startEditSession(session)}
                            className="text-muted-foreground transition-opacity hover:text-primary"
                            title="Edit session"
                            aria-label={`Edit ${session.name}`}
                          >
                            <Pencil className="size-4" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => deleteSession(session)}
                            className="text-muted-foreground transition-opacity hover:text-destructive"
                            title="Delete session"
                            aria-label={`Delete ${session.name}`}
                          >
                            <Trash2 className="size-4" />
                          </Button>
                        </>
                      )}
                    </motion.div>
                  ))}
                    </AnimatePresence>

                    {filteredSessions.length > SESSIONS_PREVIEW && (
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => setShowAllSessions((v) => !v)}
                        className="mt-1 self-center text-muted-foreground"
                      >
                        {showAllSessions
                          ? 'Show less'
                          : `Show all ${filteredSessions.length}`}
                        <ChevronDown
                          className={`size-4 transition-transform duration-200 ${
                            showAllSessions ? 'rotate-180' : ''
                          }`}
                        />
                      </Button>
                    )}
                  </div>
                )}
              </div>
            )}
                </motion.div>
              )}
            </AnimatePresence>
          </CardContent>
          </Card>
        </Reveal>

        {/* Backup & account */}
        <Reveal className="mt-6" delay={0.14}>
          <Card>
          <CardContent className="flex flex-col gap-4">
            <div className="flex items-center gap-2">
              <SparklesLogo className="size-5" />
              <h2 className="text-lg font-semibold">Backup &amp; Account</h2>
            </div>
            <p className="text-sm text-muted-foreground">
              Export your data for safekeeping, restore it from a backup, or save a
              printable report. Your sessions are the source of truth for every stat.
            </p>

            <div className="flex flex-wrap gap-2">
              <Button variant="outline" size="sm" onClick={handleExportJSON}>
                <Download className="size-4" /> Export data (JSON)
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => importInputRef.current?.click()}
              >
                <Upload className="size-4" /> Import data
              </Button>
              <Button variant="outline" size="sm" onClick={handleExportPDF}>
                <FileText className="size-4" /> Export report (PDF)
              </Button>
              <input
                ref={importInputRef}
                type="file"
                accept="application/json,.json"
                onChange={handleImportFile}
                className="hidden"
              />
            </div>

            <div className="mt-1 border-t pt-4">
              <Button
                variant="destructive"
                size="sm"
                onClick={handleDeleteAccount}
                className="gap-2"
              >
                <TrashIcon className="size-4" /> Delete account
              </Button>
              <p className="mt-2 text-xs text-muted-foreground">
                Permanently removes your account and all study data. This can't be undone.
              </p>
            </div>
          </CardContent>
          </Card>
        </Reveal>

        {/* Footer */}
        <motion.footer
          className="mt-10 text-center text-sm text-muted-foreground"
          initial={{ opacity: 0 }}
          whileInView={{ opacity: 1 }}
          viewport={{ once: true, amount: 0.8 }}
          transition={{ duration: 0.4 }}
        >
          Designed and Developed by Rishav &middot; &copy; Copyright 2026
        </motion.footer>
      </motion.main>
    </div>
  );
}

function Reveal({ children, className = '', delay = 0 }) {
  return (
    <motion.div
      className={className}
      initial={{ opacity: 0, y: 18 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.08 }}
      transition={{ type: 'spring', stiffness: 130, damping: 22, delay }}
    >
      {children}
    </motion.div>
  );
}

function DurationField({ label, value, onChange, min = 1, max = 999, unit = 'min' }) {
  return (
    <label className="flex flex-col items-center gap-1">
      <span className="text-xs text-muted-foreground">{label}</span>
      <Input
        type="number"
        inputMode="numeric"
        min={min}
        max={max}
        value={value}
        onChange={(e) => {
          const n = parseInt(e.target.value, 10);
          if (!Number.isNaN(n)) onChange(n);
        }}
        className="h-9 w-20 text-center"
      />
      <span className="text-[10px] text-muted-foreground">{unit}</span>
    </label>
  );
}

function PeriodStat({ items }) {
  const [key, setKey] = useState(items[0].key);
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  const current = items.find((i) => i.key === key) ?? items[0];

  useEffect(() => {
    if (!open) return;
    const onClick = (e) => {
      if (ref.current && !ref.current.contains(e.target)) setOpen(false);
    };
    const onKey = (e) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onClick);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onClick);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  return (
    <motion.div
      whileHover={{ y: -2 }}
      animate={{ scale: open ? 1.005 : 1 }}
      transition={{ type: 'spring', stiffness: 320, damping: 28 }}
      className={open ? 'relative z-50' : 'relative z-0'}
    >
      <Card className="overflow-visible py-0">
        <CardContent className="flex items-center justify-between gap-4 py-5">
          <div className="flex min-w-0 items-center gap-3">
            <div
              className={`flex size-11 shrink-0 items-center justify-center rounded-lg bg-muted ${current.accent}`}
            >
              {current.icon}
            </div>
            <div className="min-w-0" ref={ref}>
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setOpen((o) => !o)}
                  className="glossy-button glossy-button--ghost -ml-1 flex min-h-11 items-center gap-1 rounded-full px-3 py-1 text-sm font-bold transition-all duration-200 ease-out"
                  aria-haspopup="listbox"
                  aria-expanded={open}
                >
                  {current.label}
                  <ChevronDown
                    className={`size-3.5 transition-transform duration-200 ${open ? 'rotate-180' : ''}`}
                  />
                </button>

                <AnimatePresence initial={false}>
                  {open && (
                    <motion.ul
                      initial={{ opacity: 0, y: -8, scale: 0.96 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: -6, scale: 0.97 }}
                      transition={{ type: 'spring', stiffness: 420, damping: 30 }}
                      style={{ transformOrigin: 'top left' }}
                      role="listbox"
                      className="absolute left-0 top-full z-[60] mt-2 w-48 overflow-hidden rounded-xl border bg-popover p-1 shadow-xl"
                    >
                      {items.map((item, index) => (
                        <motion.li
                          key={item.key}
                          initial={{ opacity: 0, x: -6 }}
                          animate={{ opacity: 1, x: 0 }}
                          transition={{ delay: index * 0.025, duration: 0.16 }}
                        >
                          <button
                            type="button"
                            role="option"
                            aria-selected={item.key === key}
                            onClick={() => {
                              setKey(item.key);
                              setOpen(false);
                            }}
                            className={`relative isolate flex min-h-11 w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm transition-colors duration-200 ${
                              item.key === key
                                ? 'text-white'
                                : 'text-muted-foreground hover:bg-accent hover:text-foreground'
                            }`}
                          >
                            {item.key === key && (
                              <motion.span
                                layoutId="period-option-indicator"
                                className="glossy-menu-indicator absolute inset-0 -z-10 rounded-lg"
                                transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                              />
                            )}
                            <span className="flex size-6 shrink-0 items-center justify-center">
                              {item.icon}
                            </span>
                            <span className="flex-1 text-left font-medium">{item.label}</span>
                            {item.key === key && (
                              <motion.span initial={{ scale: 0 }} animate={{ scale: 1 }}>
                                <Check className="size-4 text-white" />
                              </motion.span>
                            )}
                          </button>
                        </motion.li>
                      ))}
                    </motion.ul>
                  )}
                </AnimatePresence>
              </div>

              <AnimatePresence mode="wait" initial={false}>
                <motion.p
                  key={current.key}
                  initial={{ opacity: 0, y: 6, filter: 'blur(3px)' }}
                  animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
                  exit={{ opacity: 0, y: -6, filter: 'blur(3px)' }}
                  transition={{ duration: 0.18, ease: 'easeOut' }}
                  className="mt-4 truncate font-mono text-2xl font-bold tabular-nums"
                >
                  {current.value}
                </motion.p>
              </AnimatePresence>
            </div>
          </div>
          {current.onReset && (
            <Button
              variant={current.isDestructive ? 'destructive' : 'ghost'}
              size="icon"
              onClick={current.onReset}
              className={`shrink-0 rounded-lg transition-colors ${
                current.isDestructive
                  ? 'border border-destructive/30 bg-destructive/10 text-destructive hover:bg-destructive/20 hover:text-destructive'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
              title={`Reset ${current.label}`}
            >
              <RotateCcw className="size-4" />
            </Button>
          )}
        </CardContent>
      </Card>
    </motion.div>
  );
}

export default App;
