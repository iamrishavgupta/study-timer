import React, { useState, useEffect, useRef, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { doc, getDoc, setDoc, onSnapshot, deleteDoc } from 'firebase/firestore';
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
} from 'lucide-react';

import { db } from './firebase';
import { useAuth } from './AuthContext';
import Login from './Login';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent } from '@/components/ui/card';
import { StopwatchDevice, formatDeviceTime, STOPWATCH_CYAN } from '@/components/StopwatchDevice';
import { ModeToggle } from '@/components/mode-toggle';
import { SevenSegmentDisplay } from '@/components/SevenSegmentDisplay';
import { WeeklyChart } from '@/components/WeeklyChart';
import { SubjectBreakdown } from '@/components/SubjectBreakdown';
import { CalendarHeatmap } from '@/components/CalendarHeatmap';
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
  getWeekKey,
  monthKey,
  sumTodaySessions,
  sumWeekSessions,
  sumMonthSessions,
  sumAllSessions,
} from '@/lib/stats';

const GOAL_PRESETS = [1, 2, 4, 6, 8, 12];
const WEEKLY_GOAL_PRESETS = [5, 10, 15, 20, 30, 40];
const SESSIONS_PREVIEW = 5;
// Cap for auto-resuming a running timer after reload/crash. If more than this
// much real time has passed since the last save, we assume the user simply
// forgot to pause and resume paused at the last known value instead of
// crediting the whole gap.
const RESUME_MAX_SECONDS = 8 * 3600;

// Default Pomodoro settings (minutes, and how many work sessions before a long break)
const DEFAULT_POMODORO = { work: 25, shortBreak: 5, longBreak: 15, longBreakEvery: 4 };

const clamp = (n, min, max) => Math.min(max, Math.max(min, n));

const escapeHtml = (str) =>
  String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

// Advance Pomodoro phase state by `delta` seconds. Pure (no side effects) so it
// can be used to catch the timer up after a reload/crash.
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
  let running = true;

  while (remaining > 0) {
    if (remaining < pTime) {
      pTime -= remaining;
      remaining = 0;
    } else {
      remaining -= pTime;
      if (!breakState) {
        count += 1;
        if (loop) {
          breakState = true;
          longState = count % every === 0;
          pTime = longState ? longSecs : shortSecs;
        } else {
          pTime = 0;
          running = false;
          break;
        }
      } else {
        breakState = false;
        longState = false;
        if (loop) {
          pTime = workSecs;
        } else {
          pTime = 0;
          running = false;
          break;
        }
      }
    }
  }
  return { pomodoroTime: pTime, isBreak: breakState, isLongBreak: longState, pomodoroCount: count, running };
}

function App() {
  const { user, loading: authLoading, logout, deleteAccount } = useAuth();
  const [dataLoaded, setDataLoaded] = useState(false);

  const [time, setTime] = useState(0);
  const [isRunning, setIsRunning] = useState(false);
  const [isPomodoroMode, setIsPomodoroMode] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [sessions, setSessions] = useState([]);
  // One-time carry-over of lifetime study time that predates session tracking,
  // so migrating to session-derived stats never lowers a user's total.
  const [baselineTotal, setBaselineTotal] = useState(0);
  // Forces a re-render on a timer so derived period stats (today/week/month)
  // stay current and roll over even while the app sits idle.
  const [clockTick, setClockTick] = useState(0);
  const [sessionName, setSessionName] = useState('');
  const [sessionSubject, setSessionSubject] = useState('');
  const [showNameInput, setShowNameInput] = useState(false);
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
  const pomodoroCountRef = useRef(0);

  const lastTickRef = useRef(null);
  const intervalRef = useRef(null);
  const importInputRef = useRef(null);
  const audioRef = useRef(new Audio('data:audio/wav;base64,UklGRnoGAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQoGAACBhYqFbF1fdJivrJBhNjVgodDbq2EcBj+a2/LDciUFLIHO8tiJNwgZaLvt559NEAxQp+PwtmMcBjiR1/LMeSwFJHfH8N2QQAoUXrTp66hVFApGn+DyvmwhBSyBzvLYiTcIGWi77eefTRAMUKfj8LZjHAY4ktfyzHksBSR3x/DdkEAKFF606+uoVRQKRp/g8r5sIQUsgc7y2Ik3CBlou+3nn00QDFA='));

  // Load this user's data from Firestore whenever they log in
  useEffect(() => {
    if (!user) {
      setDataLoaded(false);
      return;
    }

    let cancelled = false;
    setDataLoaded(false);

    (async () => {
      const now = new Date();
      try {
        const snap = await getDoc(doc(db, 'users', user.uid));
        if (cancelled) return;

        if (snap.exists()) {
          const d = snap.data();
          const loadedSessions = Array.isArray(d.sessions) ? d.sessions : [];
          setSessions(loadedSessions);

          // Preserve lifetime total across the move to session-derived stats.
          // Use the stored baseline if migration already ran; otherwise derive
          // it once from the old totalTime counter (anything it counted beyond
          // saved sessions is carried over).
          if (typeof d.baselineTotal === 'number') {
            setBaselineTotal(d.baselineTotal);
          } else if (typeof d.totalTime === 'number') {
            setBaselineTotal(Math.max(0, d.totalTime - sumAllSessions(loadedSessions)));
          } else {
            setBaselineTotal(0);
          }

          setPomodoroLoop(d.pomodoroLoop ?? true);
          setPomodoroConfig({ ...DEFAULT_POMODORO, ...(d.pomodoroConfig || {}) });
          setDailyGoal(d.dailyGoal || 4 * 3600);
          setWeeklyGoal(d.weeklyGoal || 20 * 3600);

          // Resume the stopwatch where it left off. If it was running at the
          // last save, credit the real time that elapsed while the tab was
          // closed — unless the gap is implausibly large (likely left running
          // by accident), in which case resume paused at the last value. This
          // unsaved elapsed time is added on top of the session-derived stats.
          const savedElapsed = d.timerElapsed || 0;
          let gap = 0;
          let resumeRunning = false;
          if (d.timerRunning && d.timerUpdatedAt) {
            const g = Math.max(0, Math.floor((now.getTime() - d.timerUpdatedAt) / 1000));
            if (g <= RESUME_MAX_SECONDS) {
              gap = g;
              resumeRunning = true;
            }
          }
          setTime(savedElapsed + gap);

          // Restore the Pomodoro phase, advancing it across the offline gap so
          // it lands in the correct focus/break block after a reload.
          const wasPomodoro = !!d.isPomodoroMode;
          const cfg = { ...DEFAULT_POMODORO, ...(d.pomodoroConfig || {}) };
          let pTime = typeof d.pomodoroTime === 'number' ? d.pomodoroTime : cfg.work * 60;
          let breakState = !!d.isBreak;
          let longState = !!d.isLongBreak;
          let count = typeof d.pomodoroCount === 'number' ? d.pomodoroCount : 0;
          let finalRunning = resumeRunning;

          if (wasPomodoro && resumeRunning && gap > 0) {
            const adv = advancePomodoro(
              { pomodoroTime: pTime, isBreak: breakState, isLongBreak: longState, pomodoroCount: count },
              gap,
              cfg,
              d.pomodoroLoop ?? true
            );
            pTime = adv.pomodoroTime;
            breakState = adv.isBreak;
            longState = adv.isLongBreak;
            count = adv.pomodoroCount;
            finalRunning = adv.running;
          }

          setIsPomodoroMode(wasPomodoro);
          setPomodoroTime(pTime);
          setIsBreak(breakState);
          setIsLongBreak(longState);
          setPomodoroCount(count);
          pomodoroCountRef.current = count;
          setIsRunning(finalRunning);
        } else {
          setTime(0);
          setSessions([]);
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
          pomodoroCountRef.current = 0;
        }
      } catch (err) {
        console.error('Failed to load data from Firestore:', err);
      } finally {
        if (!cancelled) setDataLoaded(true);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [user]);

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
  };

  // Shared data (source of truth) — written only on real user changes, so a
  // frequent timer autosave can never clobber sessions edited on another tab.
  const persistShared = useCallback(async () => {
    if (!user || !dataLoaded) return;
    const s = stateRef.current;
    try {
      await setDoc(
        doc(db, 'users', user.uid),
        {
          sessions: s.sessions,
          baselineTotal: s.baselineTotal,
          pomodoroLoop: s.pomodoroLoop,
          pomodoroConfig: s.pomodoroConfig,
          dailyGoal: s.dailyGoal,
          weeklyGoal: s.weeklyGoal,
        },
        { merge: true }
      );
    } catch (err) {
      console.error('Failed to save data to Firestore:', err);
    }
  }, [user, dataLoaded]);

  // Per-tab timer/phase — written frequently while running. Disjoint fields,
  // so it never touches the shared sessions/settings.
  const persistTimer = useCallback(async () => {
    if (!user || !dataLoaded) return;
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
        },
        { merge: true }
      );
    } catch (err) {
      console.error('Failed to save timer to Firestore:', err);
    }
  }, [user, dataLoaded]);

  useEffect(() => {
    if (!isRunning || !dataLoaded) return;
    const id = setInterval(persistTimer, 15000);
    return () => clearInterval(id);
  }, [isRunning, dataLoaded, persistTimer]);

  useEffect(() => {
    if (dataLoaded && !isRunning) persistTimer();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isRunning]);

  useEffect(() => {
    if (dataLoaded) persistShared();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sessions]);

  useEffect(() => {
    if (dataLoaded) persistShared();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dailyGoal, weeklyGoal]);

  // Persist the migrated baseline once it's computed on load.
  useEffect(() => {
    if (dataLoaded) persistShared();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [baselineTotal]);

  useEffect(() => {
    if (dataLoaded) persistShared();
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

      if (Array.isArray(d.sessions) && JSON.stringify(d.sessions) !== JSON.stringify(cur.sessions)) {
        setSessions(d.sessions);
      }
      if (typeof d.baselineTotal === 'number' && d.baselineTotal !== cur.baselineTotal) {
        setBaselineTotal(d.baselineTotal);
      }
      if (typeof d.dailyGoal === 'number' && d.dailyGoal !== cur.dailyGoal) {
        setDailyGoal(d.dailyGoal);
      }
      if (typeof d.weeklyGoal === 'number' && d.weeklyGoal !== cur.weeklyGoal) {
        setWeeklyGoal(d.weeklyGoal);
      }
      if (typeof d.pomodoroLoop === 'boolean' && d.pomodoroLoop !== cur.pomodoroLoop) {
        setPomodoroLoop(d.pomodoroLoop);
      }
      const remoteCfg = { ...DEFAULT_POMODORO, ...(d.pomodoroConfig || {}) };
      if (JSON.stringify(remoteCfg) !== JSON.stringify(cur.pomodoroConfig)) {
        setPomodoroConfig(remoteCfg);
      }
    });
    return () => unsub();
  }, [user, dataLoaded]);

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
        const workSecs = pomodoroConfig.work * 60;
        const shortSecs = pomodoroConfig.shortBreak * 60;
        const longSecs = pomodoroConfig.longBreak * 60;
        const every = Math.max(1, pomodoroConfig.longBreakEvery);

        setPomodoroTime((currentPomoTime) => {
          let remainingDelta = deltaSecs;
          let pTime = currentPomoTime;
          let breakState = isBreak;
          let longState = isLongBreak;
          let count = pomodoroCountRef.current;
          const loopState = pomodoroLoop;
          let timerShouldStop = false;

          while (remainingDelta > 0 && !timerShouldStop) {
            if (remainingDelta < pTime) {
              pTime -= remainingDelta;
              remainingDelta = 0;
            } else {
              remainingDelta -= pTime;
              try {
                audioRef.current.play().catch(() => {});
              } catch (e) {}

              if (!breakState) {
                // A work session just finished.
                count += 1;
                if (loopState) {
                  breakState = true;
                  longState = count % every === 0; // long break every Nth work session
                  pTime = longState ? longSecs : shortSecs;
                } else {
                  pTime = 0;
                  timerShouldStop = true;
                  setIsRunning(false);
                }
              } else {
                // A break just finished -> back to work.
                breakState = false;
                longState = false;
                if (loopState) {
                  pTime = workSecs;
                } else {
                  pTime = 0;
                  timerShouldStop = true;
                  setIsRunning(false);
                }
              }
            }
          }

          if (breakState !== isBreak) setIsBreak(breakState);
          if (longState !== isLongBreak) setIsLongBreak(longState);
          if (count !== pomodoroCountRef.current) {
            pomodoroCountRef.current = count;
            setPomodoroCount(count);
          }
          return pTime;
        });
      }
    },
    [isPomodoroMode, isBreak, isLongBreak, pomodoroLoop, pomodoroConfig]
  );

  useEffect(() => {
    if (!isRunning) {
      lastTickRef.current = null;
      return;
    }

    if (!lastTickRef.current) {
      lastTickRef.current = Date.now();
    }

    const tick = () => {
      const now = Date.now();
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
    const hrs = Math.floor(seconds / 3600);
    const mins = Math.floor((seconds % 3600) / 60);
    const secs = seconds % 60;
    return `${hrs.toString().padStart(2, '0')}:${mins
      .toString()
      .padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  const handleStart = () => setIsRunning(true);
  const handlePause = () => setIsRunning(false);

  const handleReset = () => {
    setIsRunning(false);
    setTime(0);
    setPomodoroTime(pomodoroConfig.work * 60);
    setIsBreak(false);
    setIsLongBreak(false);
    setPomodoroCount(0);
    pomodoroCountRef.current = 0;
    // Persist the cleared timer so a reload doesn't resume a stale value.
    setTimeout(() => persistTimer(), 0);
  };

  // Stats are derived from sessions, so "resetting" a period means removing
  // that period's saved sessions. These are destructive and confirmed.
  const handleResetToday = () => {
    const key = dateKey(new Date());
    const affected = sessions.filter((s) => dateKey(s.timestamp) === key).length;
    if (affected === 0) return;
    if (
      window.confirm(
        `Delete today's ${affected} saved session(s)? This clears today's stats and can't be undone.`
      )
    ) {
      setSessions(sessions.filter((s) => dateKey(s.timestamp) !== key));
    }
  };

  const handleResetWeek = () => {
    const key = getWeekKey(new Date());
    const affected = sessions.filter((s) => getWeekKey(s.timestamp) === key).length;
    if (affected === 0) return;
    if (
      window.confirm(
        `Delete this week's ${affected} saved session(s)? This clears this week's stats and can't be undone.`
      )
    ) {
      setSessions(sessions.filter((s) => getWeekKey(s.timestamp) !== key));
    }
  };

  const handleResetMonth = () => {
    const key = monthKey(new Date());
    const affected = sessions.filter((s) => monthKey(s.timestamp) === key).length;
    if (affected === 0) return;
    if (
      window.confirm(
        `Delete this month's ${affected} saved session(s)? This clears this month's stats and can't be undone.`
      )
    ) {
      setSessions(sessions.filter((s) => monthKey(s.timestamp) !== key));
    }
  };

  const handleResetTotal = () => {
    if (sessions.length === 0 && baselineTotal === 0) return;
    if (
      window.confirm(
        `⚠️ WARNING: Delete ALL ${sessions.length} saved session(s) and reset your lifetime total? This wipes your entire study history and cannot be undone.`
      )
    ) {
      setSessions([]);
      setBaselineTotal(0);
    }
  };

  // --- Backup / restore / account ---

  const handleExportJSON = () => {
    const data = {
      app: 'study-stopwatch',
      version: 1,
      exportedAt: new Date().toISOString(),
      email: user?.email ?? null,
      sessions,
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

    const reader = new FileReader();
    reader.onload = () => {
      try {
        const data = JSON.parse(reader.result);
        const incoming = Array.isArray(data?.sessions) ? data.sessions : null;
        if (!incoming) throw new Error('no sessions');

        // Keep only well-formed sessions.
        const valid = incoming.filter(
          (s) => s && s.id != null && s.timestamp && typeof s.duration === 'number'
        );
        if (
          !window.confirm(
            `Import ${valid.length} session(s)? They'll be merged with your existing history (duplicates by id are skipped).`
          )
        ) {
          return;
        }

        // Merge by id so re-importing doesn't duplicate.
        const byId = new Map(sessions.map((s) => [s.id, s]));
        valid.forEach((s) => {
          if (!byId.has(s.id)) {
            byId.set(s.id, {
              id: s.id,
              name: s.name || 'Study Session',
              subject: (s.subject || '').trim(),
              duration: s.duration || 0,
              timestamp: s.timestamp,
            });
          }
        });
        const merged = [...byId.values()].sort(
          (a, b) => new Date(b.timestamp) - new Date(a.timestamp)
        );
        setSessions(merged);

        if (typeof data.dailyGoal === 'number') setDailyGoal(data.dailyGoal);
        if (typeof data.weeklyGoal === 'number') setWeeklyGoal(data.weeklyGoal);
        if (typeof data.pomodoroLoop === 'boolean') setPomodoroLoop(data.pomodoroLoop);
        if (data.pomodoroConfig)
          setPomodoroConfig({ ...DEFAULT_POMODORO, ...data.pomodoroConfig });
        if (typeof data.baselineTotal === 'number')
          setBaselineTotal((prev) => Math.max(prev, data.baselineTotal));

        alert(`Imported ${valid.length} session(s).`);
      } catch {
        alert('Could not import: the file is not a valid Study Stopwatch backup.');
      }
    };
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
    if (
      !window.confirm(
        '⚠️ Permanently delete your account and ALL study data? This cannot be undone.'
      )
    ) {
      return;
    }
    if (window.prompt('Type DELETE to confirm.') !== 'DELETE') return;

    try {
      await deleteDoc(doc(db, 'users', user.uid));
      await deleteAccount();
      // onAuthStateChanged will drop us back to the login screen.
    } catch (err) {
      if (err.code === 'auth/requires-recent-login') {
        alert(
          'For security, please log out and log back in, then delete your account again. (Your study data has been removed.)'
        );
      } else {
        alert('Could not delete account: ' + (err.message || err.code));
      }
    }
  };

  const handleSaveSession = () => {
    const workSecs = pomodoroConfig.work * 60;
    // In Pomodoro mode, credit the elapsed focus time of the current work
    // block (or a full block if we're mid-break); otherwise use the stopwatch.
    const sessionTime = isPomodoroMode
      ? isBreak
        ? workSecs
        : workSecs - pomodoroTime
      : time;

    if (sessionTime <= 0 && time === 0) {
      alert('Please run the timer before saving a session!');
      return;
    }

    const newSession = {
      id: Date.now(),
      name: sessionName || `Study Session ${sessions.length + 1}`,
      subject: sessionSubject.trim(),
      duration: sessionTime > 0 ? sessionTime : time,
      timestamp: new Date().toISOString(),
    };

    setSessions([newSession, ...sessions]);
    setTime(0);
    setSessionName('');
    setSessionSubject('');
    setShowNameInput(false);
    setIsRunning(false);
    setPomodoroTime(workSecs);
    setIsBreak(false);
    setIsLongBreak(false);
    setPomodoroCount(0);
    pomodoroCountRef.current = 0;
  };

  const togglePomodoroMode = () => {
    setIsPomodoroMode(!isPomodoroMode);
    if (!isPomodoroMode) {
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
      // If sitting idle at the start of a work phase, reflect a new work length now.
      if (!isRunning && !isBreak) {
        setPomodoroTime(next.work * 60);
        setPomodoroCount(0);
        pomodoroCountRef.current = 0;
      }
      return next;
    });
  };

  const deleteSession = (id) => {
    const session = sessions.find((s) => s.id === id);
    const label = session?.name ? `"${session.name}"` : 'this session';
    if (window.confirm(`Delete ${label}? This action cannot be undone.`)) {
      setSessions(sessions.filter((s) => s.id !== id));
    }
  };

  // Keyboard shortcuts: Space = start/pause, R = reset, F = focus, Esc = exit focus.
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
      } else if (key === 'r') {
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
    setEditingId(session.id);
    setEditName(session.name);
    setEditSubject(session.subject || '');
  };

  const cancelEditSession = () => {
    setEditingId(null);
    setEditName('');
    setEditSubject('');
  };

  const saveEditSession = () => {
    const name = editName.trim();
    setSessions(
      sessions.map((s) =>
        s.id === editingId
          ? { ...s, name: name || s.name, subject: editSubject.trim() }
          : s
      )
    );
    cancelEditSession();
  };

  const displayTime = isPomodoroMode ? formatTime(pomodoroTime) : formatTime(time);

  // Analytics derived from saved sessions
  const weeklyData = getWeeklyData(sessions);
  const streak = getStreak(sessions);
  const subjectBreakdown = getSubjectBreakdown(sessions);
  const uniqueSubjects = getUniqueSubjects(sessions);
  // Search + filter + sort applied to the session history.
  const hasUntagged = sessions.some((s) => !s.subject || !s.subject.trim());
  const subjectFilterOptions = [...uniqueSubjects, ...(hasUntagged ? ['Untagged'] : [])];
  const sessionSorters = {
    newest: (a, b) => new Date(b.timestamp) - new Date(a.timestamp),
    oldest: (a, b) => new Date(a.timestamp) - new Date(b.timestamp),
    longest: (a, b) => (b.duration || 0) - (a.duration || 0),
    shortest: (a, b) => (a.duration || 0) - (b.duration || 0),
    name: (a, b) => (a.name || '').localeCompare(b.name || ''),
  };
  const query = sessionQuery.trim().toLowerCase();
  const filteredSessions = sessions
    .filter((s) => {
      const subject = (s.subject && s.subject.trim()) || 'Untagged';
      const matchesQuery =
        !query ||
        (s.name || '').toLowerCase().includes(query) ||
        subject.toLowerCase().includes(query);
      const matchesSubject =
        sessionSubjectFilter === 'all' || subject === sessionSubjectFilter;
      return matchesQuery && matchesSubject;
    })
    .sort(sessionSorters[sessionSort] || sessionSorters.newest);
  const filtersActive =
    query !== '' || sessionSubjectFilter !== 'all' || sessionSort !== 'newest';
  const visibleSessions = showAllSessions
    ? filteredSessions
    : filteredSessions.slice(0, SESSIONS_PREVIEW);

  // Single source of truth: period totals come from saved sessions, plus the
  // current unsaved stopwatch time (`time`) attributed to the present moment.
  // clockTick is referenced so these recompute on the periodic timer.
  void clockTick;
  const statNow = new Date();
  const todayTime = sumTodaySessions(sessions, statNow) + time;
  const weekTime = sumWeekSessions(sessions, statNow) + time;
  const monthTime = sumMonthSessions(sessions, statNow) + time;
  const totalTime = sumAllSessions(sessions) + time + baselineTotal;

  const goalProgress = dailyGoal > 0 ? todayTime / dailyGoal : 0;
  const goalReached = goalProgress >= 1;
  const weekProgress = weeklyGoal > 0 ? weekTime / weeklyGoal : 0;
  const weekGoalReached = weekProgress >= 1;

  // While Firebase checks the existing session, show a simple loader
  if (authLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background text-muted-foreground">
        <Loader2 className="mr-2 size-5 animate-spin" />
        Loading…
      </div>
    );
  }

  if (!user) {
    return <Login />;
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

        <div className="mt-10 flex items-center gap-3">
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
      {/* Ambient tint over the background photo */}
      <div className="pointer-events-none absolute inset-0 -z-10 overflow-hidden">
        <div className="absolute -top-48 left-1/2 size-[44rem] -translate-x-1/2 rounded-full bg-amber-200/15 blur-[140px]" />
        <div className="absolute bottom-0 right-0 size-[32rem] rounded-full bg-rose-200/10 blur-[150px]" />
      </div>

      <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6">
        {/* Header */}
        <header className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-primary/10 ring-1 ring-primary/20">
              <StopwatchLogo className="size-7" />
            </div>
            <div className="min-w-0">
              <h1 className="font-brand text-2xl font-bold leading-tight tracking-tight text-foreground sm:text-3xl">
                Study Stopwatch
              </h1>
              <p className="font-brand truncate text-base font-bold leading-snug text-muted-foreground">
                Stay focused. Track every minute.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 self-end sm:self-auto">
            {streak > 0 && (
              <div
                className="flex items-center gap-1.5 rounded-full border bg-card px-3 py-1.5 text-sm font-semibold"
                title={`${streak} day study streak`}
              >
                <Flame className="size-4 text-amber-500" />
                {streak}
              </div>
            )}
            <div
              title={user.email}
              className="flex size-9 items-center justify-center rounded-full border bg-muted text-sm font-semibold uppercase text-foreground"
            >
              {user.email?.[0] ?? 'U'}
            </div>
            <ModeToggle />
            <Button variant="outline" size="sm" onClick={logout} className="gap-2">
              <LogOut className="size-4" />
              <span className="hidden sm:inline">Log out</span>
            </Button>
          </div>
        </header>

        {/* Stats */}
        <div className="mb-6">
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
        </div>

        {/* Main timer */}
        <Card className="mb-6 overflow-hidden">
          <CardContent className="flex flex-col items-center gap-6 py-4">
            {/* Mode segmented control */}
            <div className="inline-flex rounded-full bg-muted p-1">
              <button
                onClick={() => isPomodoroMode && togglePomodoroMode()}
                className={`relative flex items-center gap-1.5 rounded-full px-4 py-1.5 text-sm font-medium transition-colors ${
                  !isPomodoroMode
                    ? 'bg-background text-foreground shadow-sm'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                <Timer className="size-4" /> Stopwatch
              </button>
              <button
                onClick={() => !isPomodoroMode && togglePomodoroMode()}
                className={`relative flex items-center gap-1.5 rounded-full px-4 py-1.5 text-sm font-medium transition-colors ${
                  isPomodoroMode
                    ? 'bg-background text-foreground shadow-sm'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                <Target className="size-4" /> Pomodoro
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
                  <div className="h-1.5 w-24 overflow-hidden rounded-full bg-muted">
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
                  <div className="h-1.5 w-24 overflow-hidden rounded-full bg-muted">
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

              <Button size="lg" variant="outline" onClick={handleReset} className="w-full" title="Reset (R)">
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
                    <Button onClick={handleSaveSession} className="sm:w-auto">
                      <Check /> Save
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
                          className="rounded-full border px-2.5 py-0.5 text-xs text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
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

        {/* Insights */}
        <div className="mb-6 grid grid-cols-1 gap-4 lg:grid-cols-2">
          <WeeklyChart data={weeklyData} />
          <SubjectBreakdown data={subjectBreakdown} />
        </div>

        {/* Activity heatmap */}
        <div className="mb-6">
          <CalendarHeatmap sessions={sessions} />
        </div>

        {/* Sessions */}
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
                      className="group flex items-center gap-3 rounded-lg border bg-card/50 p-3 transition-colors hover:bg-accent"
                    >
                      <div className="flex size-9 shrink-0 items-center justify-center rounded-md bg-primary/10 text-primary">
                        <Check className="size-4" />
                      </div>

                      {editingId === session.id ? (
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
                            >
                              <Check className="size-4" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={cancelEditSession}
                              className="text-muted-foreground"
                              title="Cancel"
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
                            className="text-muted-foreground opacity-0 transition-opacity hover:text-primary group-hover:opacity-100"
                            title="Edit session"
                          >
                            <Pencil className="size-4" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => deleteSession(session.id)}
                            className="text-muted-foreground opacity-0 transition-opacity hover:text-destructive group-hover:opacity-100"
                            title="Delete session"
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

        {/* Backup & account */}
        <Card className="mt-6">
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

        {/* Footer */}
        <footer className="mt-10 text-center text-sm text-muted-foreground">
          Designed and Developed by Rishav &middot; &copy; Copyright 2026
        </footer>
      </div>
    </div>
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
    <motion.div whileHover={{ y: -2 }}>
      <Card className="py-0">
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
                  className="-ml-1 flex items-center gap-1 rounded-md px-1 py-0.5 text-sm text-muted-foreground transition-colors hover:text-foreground"
                  aria-haspopup="listbox"
                  aria-expanded={open}
                >
                  {current.label}
                  <ChevronDown
                    className={`size-3.5 transition-transform duration-200 ${open ? 'rotate-180' : ''}`}
                  />
                </button>

                <AnimatePresence>
                  {open && (
                    <motion.ul
                      initial={{ opacity: 0, y: -6, scale: 0.97 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: -6, scale: 0.97 }}
                      transition={{ duration: 0.15 }}
                      role="listbox"
                      className="absolute left-0 top-full z-20 mt-2 w-48 overflow-hidden rounded-xl border bg-popover p-1 shadow-xl"
                    >
                      {items.map((i) => (
                        <li key={i.key}>
                          <button
                            type="button"
                            role="option"
                            aria-selected={i.key === key}
                            onClick={() => {
                              setKey(i.key);
                              setOpen(false);
                            }}
                            className={`flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm transition-colors ${
                              i.key === key
                                ? 'bg-accent text-foreground'
                                : 'text-muted-foreground hover:bg-accent hover:text-foreground'
                            }`}
                          >
                            <span className="flex size-6 shrink-0 items-center justify-center">
                              {i.icon}
                            </span>
                            <span className="flex-1 text-left font-medium">{i.label}</span>
                            {i.key === key && <Check className="size-4 text-primary" />}
                          </button>
                        </li>
                      ))}
                    </motion.ul>
                  )}
                </AnimatePresence>
              </div>

              <p className="truncate font-mono text-2xl font-bold tabular-nums">
                {current.value}
              </p>
            </div>
          </div>
          {current.onReset && (
            <Button
              variant="ghost"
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
