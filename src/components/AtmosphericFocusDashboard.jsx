import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlarmClock,
  Check,
  Circle,
  Clock3,
  Cloud,
  CloudRain,
  Coffee,
  ExternalLink,
  Folder,
  Headphones,
  Info,
  LayoutDashboard,
  ListChecks,
  LogOut,
  Maximize2,
  Minimize2,
  Pause,
  PictureInPicture2,
  Play,
  RotateCcw,
  Save,
  Timer,
  Trash2,
  TreePine,
  Volume2,
  VolumeX,
  Waves,
  X,
} from 'lucide-react';
import { createAmbientAudio } from '../lib/ambientAudio';

const MODE_LABELS = [
  ['clock', 'Clock', Clock3],
  ['unlimited', 'Stopwatch', Timer],
  ['focus', 'Focus', AlarmClock],
  ['mini', 'Mini', PictureInPicture2],
  ['short', 'Short break', Coffee],
];

const AMBIENT_SOUNDS = [
  ['rain', 'Rain', CloudRain],
  ['ocean', 'Ocean', Waves],
  ['nature', 'Nature', TreePine],
  ['cafe', 'Cafe', Coffee],
];

function readAudioPreferences(storageKey) {
  try {
    const value = JSON.parse(localStorage.getItem(storageKey) || '{}');
    const soundExists = AMBIENT_SOUNDS.some(([sound]) => sound === value.sound);
    return {
      sound: soundExists ? value.sound : 'rain',
      volume: Number.isFinite(value.volume) ? Math.min(1, Math.max(0, value.volume)) : 0.45,
      youtubeUrl: typeof value.youtubeUrl === 'string' ? value.youtubeUrl : '',
    };
  } catch {
    return { sound: 'rain', volume: 0.45, youtubeUrl: '' };
  }
}

function getYouTubeEmbedUrl(value) {
  try {
    const url = new URL(value.trim());
    const isYouTube = /(^|\.)youtube\.com$/i.test(url.hostname);
    const isShortLink = url.hostname.toLowerCase() === 'youtu.be';
    if (!isYouTube && !isShortLink) return null;

    const videoId = isShortLink
      ? url.pathname.split('/').filter(Boolean)[0]
      : url.searchParams.get('v') || url.pathname.match(/^\/(?:embed|shorts)\/([^/]+)/)?.[1];
    const playlistId = url.searchParams.get('list');
    const validId = (id) => typeof id === 'string' && /^[\w-]+$/.test(id);
    const params = new URLSearchParams({ autoplay: '1' });

    if (playlistId && validId(playlistId)) params.set('list', playlistId);
    if (videoId && validId(videoId)) {
      return `https://www.youtube-nocookie.com/embed/${videoId}?${params}`;
    }
    if (playlistId && validId(playlistId)) {
      params.set('listType', 'playlist');
      return `https://www.youtube-nocookie.com/embed/videoseries?${params}`;
    }
    return null;
  } catch {
    return null;
  }
}

const formatClock = (date) => {
  const parts = new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    hour: 'numeric',
    minute: '2-digit',
    second: '2-digit',
    hour12: true,
  }).formatToParts(date);

  return {
    time: parts
      .filter(({ type }) => type !== 'dayPeriod')
      .map(({ value }) => value)
      .join('')
      .trim(),
    period: parts.find(({ type }) => type === 'dayPeriod')?.value.toUpperCase() ?? '',
  };
};

const formatDate = (date) =>
  date
    .toLocaleDateString([], {
      timeZone: 'Asia/Kolkata',
      weekday: 'long',
      day: '2-digit',
      month: 'long',
      year: 'numeric',
    })
    .toUpperCase();

const formatTimer = (seconds) => {
  const safeSeconds = Math.max(0, Math.floor(seconds));
  const hours = Math.floor(safeSeconds / 3600);
  const minutes = Math.floor((safeSeconds % 3600) / 60);
  const remainder = safeSeconds % 60;
  return hours > 0
    ? `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(remainder).padStart(2, '0')}`
    : `${String(minutes).padStart(2, '0')}:${String(remainder).padStart(2, '0')}`;
};

const formatMiniTimer = (seconds) => {
  const safeSeconds = Math.max(0, Math.floor(seconds));
  const hours = Math.floor(safeSeconds / 3600);
  const minutes = Math.floor((safeSeconds % 3600) / 60);
  const remainder = safeSeconds % 60;
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(remainder).padStart(2, '0')}`;
};

const formatRemaining = (seconds) => {
  const minutes = Math.ceil(Math.max(0, seconds) / 60);
  if (minutes <= 0) return 'Goal reached';
  const hours = Math.floor(minutes / 60);
  const remainder = minutes % 60;
  return hours > 0 ? `${hours}h ${remainder}m left` : `${remainder}m left`;
};

const localDateKey = (date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

const formatPlanDuration = (seconds) => {
  const minutes = Math.round(Math.max(0, seconds) / 60);
  const hours = Math.floor(minutes / 60);
  const remainder = minutes % 60;
  return hours > 0 ? `${hours}h ${remainder}m` : `${remainder}m`;
};

const MINI_TIMER_STYLES = `
  :root { color-scheme: dark; }
  * { box-sizing: border-box; }
  html, body, #focus-mini-root { width: 100%; height: 100%; margin: 0; }
  body { overflow: hidden; background: #08090a; color: #f5f5f4; font-family: 'Manrope Variable', 'Manrope', sans-serif; }
  button { border: 0; font: inherit; }
  .focus-mini-shell { display: flex; width: 100%; height: 100%; min-height: 180px; flex-direction: column; align-items: center; justify-content: center; padding: 18px 20px 16px; background: radial-gradient(circle at 50% 0%, #17191c 0%, #090a0b 52%, #050506 100%); }
  .focus-mini-kicker { color: rgba(255,255,255,.34); font-size: 8px; font-weight: 700; letter-spacing: .24em; text-transform: uppercase; }
  .focus-mini-time { position: relative; margin-top: 7px; color: #f7f7f5; font-size: clamp(34px, 15vw, 52px); font-weight: 300; font-variant-numeric: tabular-nums; line-height: 1; letter-spacing: 0; white-space: nowrap; text-shadow: 0 0 28px rgba(255,255,255,.08); }
  .focus-mini-period { position: absolute; bottom: .08em; left: 100%; margin-left: .35em; color: rgba(255,255,255,.55); font-size: .26em; font-weight: 600; line-height: 1; }
  .focus-mini-status { display: flex; align-items: center; gap: 6px; margin-top: 7px; color: rgba(255,255,255,.45); font-size: 9px; text-transform: capitalize; }
  .focus-mini-dot { width: 5px; height: 5px; border-radius: 50%; background: #737373; }
  .focus-mini-dot.is-running { background: #3b82f6; box-shadow: 0 0 8px rgba(59,130,246,.65); }
  .focus-mini-state { margin-top: 2px; color: rgba(255,255,255,.24); font-size: 7px; font-weight: 700; letter-spacing: .2em; text-transform: uppercase; }
  .focus-mini-controls { display: flex; align-items: center; justify-content: center; gap: 9px; min-height: 34px; margin-top: 9px; }
  .focus-mini-control { display: inline-flex; width: 30px; height: 30px; align-items: center; justify-content: center; border: 1px solid rgba(255,255,255,.13); border-radius: 50%; background: rgba(255,255,255,.025); color: rgba(255,255,255,.55); cursor: pointer; transition: color .16s ease, border-color .16s ease, background .16s ease; }
  .focus-mini-control:hover { border-color: rgba(255,255,255,.28); background: rgba(255,255,255,.07); color: white; }
  .focus-mini-control svg { width: 13px; height: 13px; }
  .focus-mini-save { display: inline-flex; min-width: 58px; height: 30px; align-items: center; justify-content: center; border: 1px solid rgba(255,255,255,.13); border-radius: 999px; background: transparent; color: rgba(255,255,255,.48); cursor: pointer; font-size: 8px; font-weight: 700; letter-spacing: .16em; text-transform: uppercase; transition: color .16s ease, border-color .16s ease, background .16s ease; }
  .focus-mini-save:hover { border-color: rgba(255,255,255,.3); background: rgba(255,255,255,.07); color: white; }
  .focus-mini-save:disabled { cursor: wait; opacity: .45; }
`;

function MiniTimer({ mode, now, timerSeconds, isRunning, isSaving, onReset, onToggleTimer, onSave }) {
  const clock = formatClock(now);
  const display = mode === 'clock' ? clock.time : formatMiniTimer(timerSeconds);
  const modeLabel = mode === 'unlimited' ? 'Stopwatch' : mode.replace('-', ' ');

  return (
    <main className="focus-mini-shell">
      <p className="focus-mini-kicker">Focus mini</p>
      <output
        className="focus-mini-time"
        role={mode === 'clock' ? 'status' : 'timer'}
        aria-label={mode === 'clock' ? `${clock.time} ${clock.period}` : undefined}
        aria-live="off"
      >
        {display}
        {mode === 'clock' && <span className="focus-mini-period">{clock.period}</span>}
      </output>
      <div className="focus-mini-status">
        <span className={`focus-mini-dot ${isRunning ? 'is-running' : ''}`} />
        <span>{modeLabel}</span>
      </div>
      {mode !== 'clock' && (
        <>
          <p className="focus-mini-state">{isRunning ? 'In progress' : 'Paused'}</p>
          <div className="focus-mini-controls">
            <button type="button" className="focus-mini-control" onClick={onReset} aria-label="Reset timer" title="Reset">
              <RotateCcw />
            </button>
            <button type="button" className="focus-mini-control" onClick={onToggleTimer} aria-label={isRunning ? 'Pause timer' : 'Start timer'} title={isRunning ? 'Pause' : 'Start'}>
              {isRunning ? <Pause /> : <Play />}
            </button>
            <button type="button" className="focus-mini-save" onClick={onSave} disabled={isSaving}>Save</button>
          </div>
        </>
      )}
    </main>
  );
}

function readTasks(storageKey) {
  try {
    const value = JSON.parse(localStorage.getItem(storageKey) || '[]');
    const today = localDateKey(new Date());
    return Array.isArray(value)
      ? value.map((task) => ({
          ...task,
          dateKey: task.dateKey || today,
          targetSeconds: Number.isFinite(task.targetSeconds)
            ? task.targetSeconds
            : 25 * 60,
          carryAllowed: task.carryAllowed === true,
        }))
      : [];
  } catch {
    return [];
  }
}

async function toggleBrowserFullscreen() {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await document.documentElement.requestFullscreen();
  } catch {
    // Browsers may reject fullscreen when it is not triggered by a user gesture.
  }
}

export function AtmosphericFocusDashboard({
  userId,
  email,
  wallpaper,
  mode,
  timerSeconds,
  isRunning,
  sessionName,
  sessionSubject,
  completedBySubject,
  syncStatus,
  localSaveStatus,
  todayLabel,
  weekLabel,
  dailyGoalHours,
  weeklyGoalHours,
  dailyGoalProgress,
  weeklyGoalProgress,
  goalsPaused,
  streak,
  activePanel,
  panelContent,
  onPanelChange,
  onModeChange,
  onNameChange,
  onSubjectChange,
  onToggleTimer,
  onReset,
  onSaveSession,
  onOpenWorkspace,
  onLogout,
  isSaving,
}) {
  const storageKey = `study-focus-tasks:${userId}`;
  const audioStorageKey = `study-focus-audio:${userId}`;
  const [now, setNow] = useState(() => new Date());
  const [tasks, setTasks] = useState(() => readTasks(storageKey));
  const [audioPreferences, setAudioPreferences] = useState(() => readAudioPreferences(audioStorageKey));
  const [audioOpen, setAudioOpen] = useState(false);
  const [isAmbientPlaying, setIsAmbientPlaying] = useState(false);
  const [audioError, setAudioError] = useState('');
  const [youtubeEmbedUrl, setYoutubeEmbedUrl] = useState('');
  const [youtubeError, setYoutubeError] = useState('');
  const [isOnline, setIsOnline] = useState(() => navigator.onLine);
  const [targetMinutes, setTargetMinutes] = useState(25);
  const [isIdle, setIsIdle] = useState(false);
  const [infoOpen, setInfoOpen] = useState(false);
  const [saveDialogOpen, setSaveDialogOpen] = useState(false);
  const [miniPortal, setMiniPortal] = useState(null);
  const [miniError, setMiniError] = useState('');
  const [isDocumentFullscreen, setIsDocumentFullscreen] = useState(Boolean(document.fullscreenElement));
  const idleTimerRef = useRef(null);
  const miniWindowRef = useRef(null);
  const ambientAudioRef = useRef(null);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    setTasks(readTasks(storageKey));
  }, [storageKey]);

  useEffect(() => {
    localStorage.setItem(storageKey, JSON.stringify(tasks));
  }, [storageKey, tasks]);

  useEffect(() => {
    setAudioPreferences(readAudioPreferences(audioStorageKey));
    setIsAmbientPlaying(false);
    setYoutubeEmbedUrl('');
    ambientAudioRef.current?.stop();
  }, [audioStorageKey]);

  useEffect(() => {
    localStorage.setItem(audioStorageKey, JSON.stringify(audioPreferences));
    ambientAudioRef.current?.setVolume(audioPreferences.volume);
  }, [audioStorageKey, audioPreferences]);

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => {
      setIsOnline(false);
      setYoutubeEmbedUrl('');
    };
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  useEffect(() => () => ambientAudioRef.current?.destroy(), []);

  useEffect(() => {
    const handleFullscreen = () => setIsDocumentFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', handleFullscreen);
    return () => document.removeEventListener('fullscreenchange', handleFullscreen);
  }, []);

  useEffect(() => () => miniWindowRef.current?.close(), []);

  useEffect(() => {
    const wake = () => {
      setIsIdle(false);
      window.clearTimeout(idleTimerRef.current);
      if (isRunning) {
        idleTimerRef.current = window.setTimeout(() => setIsIdle(true), 4000);
      }
    };

    wake();
    window.addEventListener('pointermove', wake, { passive: true });
    window.addEventListener('pointerdown', wake, { passive: true });
    window.addEventListener('keydown', wake);
    return () => {
      window.clearTimeout(idleTimerRef.current);
      window.removeEventListener('pointermove', wake);
      window.removeEventListener('pointerdown', wake);
      window.removeEventListener('keydown', wake);
    };
  }, [isRunning]);

  const todayKey = localDateKey(now);
  const todaysTasks = useMemo(
    () => tasks.filter((task) => !task.dateKey || task.dateKey === todayKey),
    [tasks, todayKey]
  );
  const pendingCarryTasks = useMemo(
    () => tasks.filter((task) => task.dateKey && task.dateKey < todayKey && !task.completed),
    [tasks, todayKey]
  );
  const groupedTasks = useMemo(() => {
    const groups = new Map();
    todaysTasks.forEach((task) => {
      const category = task.subject || 'Inbox';
      if (!groups.has(category)) groups.set(category, []);
      groups.get(category).push(task);
    });
    return [...groups.entries()].slice(0, 3);
  }, [todaysTasks]);
  const plannedSeconds = todaysTasks.reduce(
    (sum, task) => sum + (Number.isFinite(task.targetSeconds) ? task.targetSeconds : 25 * 60),
    0
  );
  const plannedSubjects = new Set(todaysTasks.map((task) => task.subject || 'Inbox'));
  const completedPlanSeconds = [...plannedSubjects].reduce(
    (sum, subject) => sum + (completedBySubject?.[subject] || 0),
    0
  );

  const addTask = () => {
    const title = sessionName.trim() || sessionSubject.trim();
    if (!title) return;
    setTasks((current) => [
      ...current,
      {
        id: globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random()}`,
        title,
        subject: sessionSubject.trim(),
        targetSeconds: Math.max(1, Math.min(180, targetMinutes)) * 60,
        dateKey: todayKey,
        carryAllowed: false,
        completed: false,
        createdAt: Date.now(),
      },
    ]);
    onNameChange('');
  };

  const carryPendingTasks = () => {
    setTasks((current) => current.map((task) =>
      task.dateKey && task.dateKey < todayKey && !task.completed
        ? { ...task, dateKey: todayKey, carryAllowed: true }
        : task
    ));
  };

  const toggleTask = (taskId) => {
    setTasks((current) =>
      current.map((task) =>
        task.id === taskId ? { ...task, completed: !task.completed } : task
      )
    );
  };

  const removeTask = (taskId) => {
    setTasks((current) => current.filter((task) => task.id !== taskId));
  };

  const saveNamedSession = async (event) => {
    event.preventDefault();
    const saved = await onSaveSession();
    if (saved) setSaveDialogOpen(false);
  };

  const openMiniTimer = async () => {
    setMiniError('');
    if (miniWindowRef.current && !miniWindowRef.current.closed) {
      miniWindowRef.current.focus();
      return;
    }

    if (!window.documentPictureInPicture?.requestWindow) {
      setMiniError('Mini mode is not supported by this browser.');
      return;
    }

    try {
      const pipWindow = await window.documentPictureInPicture.requestWindow({ width: 360, height: 220 });
      pipWindow.document.title = 'Focus Mini Timer';
      const style = pipWindow.document.createElement('style');
      style.textContent = MINI_TIMER_STYLES;
      const container = pipWindow.document.createElement('div');
      container.id = 'focus-mini-root';
      pipWindow.document.head.append(style);
      pipWindow.document.body.append(container);

      miniWindowRef.current = pipWindow;
      setMiniPortal({ container, pipWindow });
      pipWindow.addEventListener('pagehide', () => {
        miniWindowRef.current = null;
        setMiniPortal(null);
      }, { once: true });
    } catch (error) {
      if (error?.name !== 'NotAllowedError') {
        setMiniError('Mini mode could not be opened.');
      }
    }
  };

  const saveFromMiniTimer = () => {
    if (mode === 'unlimited') {
      setSaveDialogOpen(true);
      window.focus();
      return;
    }
    onSaveSession();
  };

  const toggleAmbientSound = async () => {
    setAudioError('');
    if (isAmbientPlaying) {
      ambientAudioRef.current?.stop();
      setIsAmbientPlaying(false);
      return;
    }

    try {
      ambientAudioRef.current ??= createAmbientAudio();
      ambientAudioRef.current.setVolume(audioPreferences.volume);
      await ambientAudioRef.current.play(audioPreferences.sound);
      setIsAmbientPlaying(true);
    } catch (error) {
      setAudioError(error?.message || 'Ambient sound could not be started.');
    }
  };

  const selectAmbientSound = async (sound) => {
    setAudioPreferences((current) => ({ ...current, sound }));
    if (!isAmbientPlaying) return;

    try {
      await ambientAudioRef.current?.play(sound);
    } catch (error) {
      setIsAmbientPlaying(false);
      setAudioError(error?.message || 'Ambient sound could not be changed.');
    }
  };

  const loadYouTubePlayer = () => {
    setYoutubeError('');
    if (!isOnline) {
      setYoutubeError('YouTube requires an internet connection.');
      return;
    }

    const embedUrl = getYouTubeEmbedUrl(audioPreferences.youtubeUrl);
    if (!embedUrl) {
      setYoutubeError('Paste a valid YouTube or YouTube Music video or playlist link.');
      return;
    }
    setYoutubeEmbedUrl(embedUrl);
  };

  const clock = formatClock(now);
  const display = mode === 'clock'
    ? clock.time
    : formatTimer(timerSeconds);
  const dailyGoalPercent = Math.min(100, Math.max(0, Math.round(dailyGoalProgress * 100)));
  const weeklyGoalPercent = Math.min(100, Math.max(0, Math.round(weeklyGoalProgress * 100)));
  const controlsHidden = isIdle && isRunning;

  return (
    <div className="focus-room relative h-dvh w-screen overflow-y-auto bg-neutral-950 text-white lg:overflow-hidden">
      <motion.img
        key={wallpaper.id}
        src={wallpaper.src}
        alt=""
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.45, ease: 'easeOut' }}
        className="pointer-events-none absolute inset-0 h-full w-full object-cover"
      />
      <div className="pointer-events-none absolute inset-0 bg-black/40" />
      <div className="focus-vignette pointer-events-none absolute inset-0" />

      <div className="relative z-10 flex min-h-full flex-col px-4 py-4 sm:px-7 sm:py-6 lg:px-10">
        <header
          className={`relative flex items-start justify-between transition-opacity duration-700 ${
            controlsHidden ? 'pointer-events-none opacity-0' : 'opacity-100'
          }`}
        >
          <div className="focus-brand" aria-label="Study Watch. Stay Focused. Time Your Growth.">
            <span className="focus-brand-study">Study</span>
            <span className="focus-brand-watch">Watch</span>
            <span className="focus-brand-tagline">Stay Focused. Time Your Growth.</span>
          </div>

          <div className="relative ml-auto flex items-center gap-1 sm:mr-5 lg:mr-35">
            <button
              className="inline-flex h-11 items-center justify-center gap-2 rounded-full border border-white/25 bg-transparent px-4 text-sm font-semibold text-white shadow-sm transition-colors hover:border-white/40 hover:bg-transparent"
              onClick={onOpenWorkspace}
              title="Open dashboard"
              aria-label="Open dashboard"
            >
              <LayoutDashboard className="size-5" />
              <span>Dashboard</span>
            </button>
            <button
              className="focus-icon-button"
              onClick={() => {
                setInfoOpen((open) => !open);
                setAudioOpen(false);
              }}
              title="About and status"
              aria-label="About and status"
              aria-expanded={infoOpen}
            >
              <Info className="size-4" />
            </button>
            <button
              className="focus-icon-button"
              onClick={toggleBrowserFullscreen}
              title="Toggle fullscreen (F)"
              aria-label="Toggle browser fullscreen"
            >
              {isDocumentFullscreen ? <Minimize2 className="size-4" /> : <Maximize2 className="size-4" />}
            </button>
            <button className="focus-icon-button" onClick={onLogout} title="Log out" aria-label="Log out">
              <LogOut className="size-4" />
            </button>

            <AnimatePresence>
              {miniError && (
                <motion.p
                  role="status"
                  initial={{ opacity: 0, y: -4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  className="focus-mini-error"
                >
                  {miniError}
                </motion.p>
              )}
              {infoOpen && (
                <motion.div
                  initial={{ opacity: 0, y: -8, scale: 0.97 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -8, scale: 0.97 }}
                  className="focus-glass absolute right-0 top-11 w-64 p-4 text-left"
                >
                  <button
                    className="absolute right-2 top-2 text-white/50 hover:text-white"
                    onClick={() => setInfoOpen(false)}
                    aria-label="Close status"
                  >
                    <X className="size-4" />
                  </button>
                  <p className="pr-5 text-sm font-semibold">Focus room</p>
                  <p className="mt-1 truncate text-xs text-white/55">{email}</p>
                  <div className="mt-4 grid grid-cols-2 gap-2 text-xs">
                    <div className="border-l border-white/20 pl-2">
                      <p className="text-white/45">Today</p>
                      <p className="mt-0.5 font-mono tabular-nums">{todayLabel}</p>
                    </div>
                    <div className="border-l border-white/20 pl-2">
                      <p className="text-white/45">This week</p>
                      <p className="mt-0.5 font-mono tabular-nums">{weekLabel}</p>
                    </div>
                  </div>
                  <p className="mt-4 flex items-center gap-2 text-[10px] uppercase tracking-widest text-white/55">
                    <Cloud className="size-3.5" />
                    {localSaveStatus === 'error'
                      ? 'Local save unavailable'
                      : syncStatus === 'saving'
                        ? 'Local saved · Cloud syncing'
                        : syncStatus === 'error' || syncStatus === 'local'
                          ? 'Local saved · Cloud pending'
                          : 'Local saved · Cloud synced'}
                    {streak > 0 ? ` · ${streak} day streak` : ''}
                  </p>
                </motion.div>
              )}
              {audioOpen && (
                <motion.section
                  initial={{ opacity: 0, y: -8, scale: 0.97 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -8, scale: 0.97 }}
                  className="focus-glass focus-audio-panel absolute right-0 top-12 z-50 w-[min(22rem,calc(100vw-2rem))] p-4 text-left"
                  aria-label="Ambient sound controls"
                >
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <p className="text-sm font-semibold">Ambient sound</p>
                      <p className="mt-0.5 text-[11px] text-white/45">Stored locally and available offline</p>
                    </div>
                    <button type="button" className="focus-icon-button" onClick={() => setAudioOpen(false)} aria-label="Close ambient sound" title="Close">
                      <X className="size-4" />
                    </button>
                  </div>

                  <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3" role="group" aria-label="Ambient sound">
                    {AMBIENT_SOUNDS.map(([sound, label, Icon]) => (
                      <button
                        key={sound}
                        type="button"
                        onClick={() => selectAmbientSound(sound)}
                        className={`focus-audio-choice ${audioPreferences.sound === sound ? 'is-active' : ''}`}
                        aria-pressed={audioPreferences.sound === sound}
                      >
                        <Icon className="size-4" />
                        <span>{label}</span>
                      </button>
                    ))}
                  </div>

                  <div className="mt-4 flex items-center gap-3">
                    <button type="button" className="focus-audio-play" onClick={toggleAmbientSound}>
                      {isAmbientPlaying ? <Pause className="size-4" /> : <Play className="size-4" />}
                      {isAmbientPlaying ? 'Pause' : 'Play'}
                    </button>
                    {audioPreferences.volume === 0 ? <VolumeX className="size-4 text-white/45" /> : <Volume2 className="size-4 text-white/45" />}
                    <label className="sr-only" htmlFor="ambient-volume">Ambient volume</label>
                    <input
                      id="ambient-volume"
                      type="range"
                      min="0"
                      max="1"
                      step="0.01"
                      value={audioPreferences.volume}
                      onChange={(event) => setAudioPreferences((current) => ({ ...current, volume: Number(event.target.value) }))}
                      className="focus-audio-volume"
                    />
                    <span className="w-8 text-right font-mono text-[10px] tabular-nums text-white/45">{Math.round(audioPreferences.volume * 100)}%</span>
                  </div>
                  {audioError && <p className="mt-2 text-xs text-red-300" role="alert">{audioError}</p>}

                  <div className="mt-5 border-t border-white/10 pt-4">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="text-xs font-semibold">YouTube Music</p>
                        <p className="mt-1 text-[10px] leading-relaxed text-white/40">Sign in on YouTube Music, then paste a video or playlist share link.</p>
                      </div>
                      <a href="https://music.youtube.com/" target="_blank" rel="noreferrer" className="focus-youtube-link" title="Open YouTube Music">
                        <ExternalLink className="size-3.5" />
                        Open
                      </a>
                    </div>
                    <div className="mt-3 flex gap-2">
                      <input
                        type="url"
                        value={audioPreferences.youtubeUrl}
                        onChange={(event) => {
                          setAudioPreferences((current) => ({ ...current, youtubeUrl: event.target.value }));
                          setYoutubeError('');
                        }}
                        placeholder="Paste YouTube link"
                        className="focus-youtube-input min-w-0 flex-1"
                        aria-label="YouTube video or playlist link"
                      />
                      <button type="button" className="focus-youtube-load" onClick={loadYouTubePlayer} disabled={!isOnline}>Load</button>
                    </div>
                    {!isOnline && <p className="mt-2 text-[10px] text-amber-200/75">Offline: built-in sounds still work.</p>}
                    {youtubeError && <p className="mt-2 text-[10px] text-red-300" role="alert">{youtubeError}</p>}
                    {youtubeEmbedUrl && (
                      <div className="mt-3 overflow-hidden rounded-md border border-white/10 bg-black">
                        <iframe
                          className="aspect-video w-full"
                          src={youtubeEmbedUrl}
                          title="YouTube music player"
                          allow="autoplay; encrypted-media; picture-in-picture"
                          referrerPolicy="strict-origin-when-cross-origin"
                          allowFullScreen
                        />
                      </div>
                    )}
                  </div>
                </motion.section>
              )}
            </AnimatePresence>
          </div>
        </header>

        <main className="flex flex-1 flex-col items-center justify-center py-8 lg:py-2">
          <nav
            aria-label="Focus mode"
            className={`focus-mode-switcher mb-5 max-w-full overflow-x-auto rounded-full border border-white/12 bg-black/20 p-1 backdrop-blur-md transition-opacity duration-700 sm:mb-7 ${
              controlsHidden ? 'pointer-events-none opacity-0' : 'opacity-100'
            }`}
          >
            {MODE_LABELS.map(([value, label, Icon]) => (
              <button
                key={value}
                type="button"
                onClick={value === 'mini' ? openMiniTimer : () => onModeChange(value)}
                aria-label={value === 'mini' ? 'Open picture-in-picture mini timer' : undefined}
                className={`focus-mode-option min-h-9 whitespace-nowrap rounded-full px-3 text-[9px] font-medium transition sm:px-4 sm:text-[10px] ${
                  mode === value
                    ? 'bg-white text-neutral-900 shadow-md'
                    : 'text-white/65 hover:bg-white/8 hover:text-white'
                }`}
              >
                <Icon aria-hidden="true" />
                {label}
              </button>
            ))}
          </nav>

          <motion.output
            key={mode}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            className={`focus-readout select-none text-center font-light leading-none tracking-tight text-white drop-shadow-[0_8px_30px_rgba(0,0,0,0.45)] ${mode === 'clock' ? 'focus-clock-readout' : ''}`}
            role={mode === 'clock' ? 'status' : 'timer'}
            aria-label={mode === 'clock' ? `${clock.time} ${clock.period}` : undefined}
            aria-live="off"
          >
            {display}
            {mode === 'clock' && <span className="focus-clock-period">{clock.period}</span>}
          </motion.output>
          <p className="mt-4 font-mono text-[9px] font-medium uppercase tracking-[0.15em] text-white/65 sm:text-[10px]">
            {mode === 'clock' ? formatDate(now) : `${mode === 'unlimited' ? 'stopwatch' : mode.replace('-', ' ')} · ${isRunning ? 'in progress' : 'ready'}`}
          </p>

          {mode === 'unlimited' && (
            <section className="mt-5 grid w-full max-w-md gap-3 sm:grid-cols-2" aria-label="Study goal progress">
              {[
                ['Daily goal', todayLabel, dailyGoalHours, dailyGoalPercent],
                ['Weekly goal', weekLabel, weeklyGoalHours, weeklyGoalPercent],
              ].map(([label, elapsed, goalHours, percent]) => (
                <motion.div
                  key={label}
                  className={`focus-glass px-3 py-2.5 ${percent >= 100 && !goalsPaused ? 'ring-1 ring-emerald-300/35' : ''}`}
                  animate={percent >= 100 && !goalsPaused ? { y: [0, -2, 0] } : { y: 0 }}
                  transition={{ duration: 0.45 }}
                >
                  <div className="flex items-center justify-between gap-3 text-[9px] font-medium uppercase tracking-[0.12em] text-white/60">
                    <span>{label}</span>
                    <span className="font-mono normal-case tracking-normal text-white/75">{elapsed} / {goalHours}h</span>
                  </div>
                  <div
                    className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-white/15"
                    role="progressbar"
                    aria-label={label}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={percent}
                    aria-valuetext={`${percent}% complete`}
                  >
                    <div
                      className="h-full rounded-full bg-white transition-[width] duration-500"
                      style={{ width: `${percent}%` }}
                    />
                  </div>
                  <p className="mt-1.5 text-[9px] text-white/50">
                    {goalsPaused
                      ? 'Paused for today'
                      : formatRemaining(goalHours * 3600 * (1 - percent / 100))}
                  </p>
                </motion.div>
              ))}
            </section>
          )}

          {mode !== 'clock' && (
            <div className="mt-5 flex h-11 items-center justify-center gap-3">
              <button className="focus-round-control" onClick={onReset} title="Reset (R)" aria-label="Reset timer">
                <RotateCcw className="size-4" />
              </button>
              <button
                className="focus-play-control"
                onClick={onToggleTimer}
                title={isRunning ? 'Pause (Space)' : 'Start (Space)'}
                aria-label={isRunning ? 'Pause timer' : 'Start timer'}
              >
                {isRunning ? <Pause className="size-5 fill-current" /> : <Play className="ml-0.5 size-5 fill-current" />}
              </button>
              <button
                className="focus-round-control"
                onClick={() => mode === 'unlimited' ? setSaveDialogOpen(true) : onSaveSession()}
                disabled={isSaving}
                title="Save study session"
                aria-label="Save study session"
              >
                {isSaving ? <Cloud className="size-4 animate-pulse" /> : <Save className="size-4" />}
              </button>
            </div>
          )}

          <section
            className={`mt-6 w-full max-w-sm transition-opacity duration-700 ${
              controlsHidden ? 'pointer-events-none opacity-0' : 'opacity-100'
            }`}
            aria-label="Quick task"
          >
            <input
              value={sessionName}
              onChange={(event) => onNameChange(event.target.value)}
              onKeyDown={(event) => event.key === 'Enter' && addTask()}
              placeholder="ENTER A TASK"
              maxLength={200}
              className="focus-task-input w-full border-b-0"
            />
            <div className="grid grid-cols-[minmax(0,1fr)_5.5rem_auto]">
              <input
                value={sessionSubject}
                onChange={(event) => onSubjectChange(event.target.value)}
                onKeyDown={(event) => event.key === 'Enter' && addTask()}
                placeholder="SUBJECT"
                maxLength={100}
                className="focus-task-input min-w-0"
              />
              <label className="relative min-w-0">
                <span className="sr-only">Target minutes</span>
                <input
                  type="number"
                  min="1"
                  max="180"
                  value={targetMinutes}
                  onChange={(event) => setTargetMinutes(Math.max(1, Math.min(180, Number(event.target.value) || 1)))}
                  className="focus-task-input w-full pr-6"
                />
                <span className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-[9px] text-white/40">MIN</span>
              </label>
              <button onClick={addTask} className="min-h-10 bg-white px-5 text-[10px] font-semibold uppercase tracking-wider text-neutral-900 hover:bg-white/90">
                Add plan
              </button>
            </div>
            <div className="mt-2 flex items-center justify-between gap-3 text-[9px] uppercase tracking-wider text-white/50">
              <span>Today’s plan · {formatPlanDuration(completedPlanSeconds)} / {formatPlanDuration(plannedSeconds)}</span>
              {pendingCarryTasks.length > 0 && (
                <button type="button" onClick={carryPendingTasks} className="text-white/70 underline underline-offset-4 hover:text-white">
                  Carry {pendingCarryTasks.length} unfinished
                </button>
              )}
            </div>
            <div className="mt-2 flex justify-center gap-1">
              <button className="focus-icon-button" onClick={() => onPanelChange('overview')} title="Study overview" aria-label="Open study overview">
                <Folder className="size-4" />
              </button>
              <button className="focus-icon-button" onClick={() => onPanelChange('sessions')} title="Saved sessions" aria-label="Open saved sessions">
                <ListChecks className="size-4" />
              </button>
              <button
                type="button"
                className={`focus-icon-button ${isAmbientPlaying ? 'is-active' : ''}`}
                onClick={() => {
                  setAudioOpen((open) => !open);
                  setInfoOpen(false);
                }}
                title="Ambient sound"
                aria-label="Ambient sound"
                aria-expanded={audioOpen}
              >
                <Headphones className="size-4" />
              </button>
            </div>
          </section>
        </main>

        <section
          className={`mx-auto grid w-full max-w-6xl shrink-0 gap-3 pb-1 transition-opacity duration-700 md:grid-cols-3 ${
            controlsHidden ? 'pointer-events-none opacity-0' : 'opacity-100'
          }`}
          aria-label="Today's plan"
        >
          {groupedTasks.length === 0 ? (
            <div className="focus-glass col-span-full flex min-h-24 items-center justify-between px-5 py-4">
              <div>
                <span className="focus-category-tag">Inbox</span>
                <p className="mt-3 text-sm font-medium text-white/70">No tasks queued</p>
              </div>
              <Circle className="size-5 text-white/25" />
            </div>
          ) : (
            groupedTasks.map(([category, categoryTasks]) => (
              <article key={category} className="focus-glass min-h-32 p-4 sm:p-5">
                <div className="mb-3 flex items-center justify-between gap-3">
                  <span className="focus-category-tag">{category}</span>
                  <span className="font-mono text-[9px] text-white/40">
                    {formatPlanDuration(completedBySubject?.[category] || 0)} / {formatPlanDuration(categoryTasks.reduce((sum, task) => sum + (task.targetSeconds || 25 * 60), 0))}
                  </span>
                </div>
                <div className="space-y-1.5">
                  {categoryTasks.slice(0, 4).map((task) => (
                    <div key={task.id} className="group flex min-w-0 items-center gap-2.5">
                      <button
                        onClick={() => toggleTask(task.id)}
                        className="shrink-0 text-white/60 transition hover:text-white"
                        aria-label={`${task.completed ? 'Mark incomplete' : 'Complete'} ${task.title}`}
                      >
                        {task.completed ? <Check className="size-4" /> : <Circle className="size-4" />}
                      </button>
                      <span className={`min-w-0 flex-1 truncate text-xs ${task.completed ? 'text-white/35 line-through' : 'text-white/80'}`}>
                        {task.title}
                      </span>
                      <span className="shrink-0 font-mono text-[9px] text-white/35">{formatPlanDuration(task.targetSeconds || 25 * 60)}</span>
                      <button
                        onClick={() => removeTask(task.id)}
                        className="shrink-0 opacity-0 text-white/35 transition hover:text-white group-hover:opacity-100 focus:opacity-100"
                        aria-label={`Delete ${task.title}`}
                      >
                        <Trash2 className="size-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </article>
            ))
          )}
        </section>
      </div>

      <AnimatePresence>
        {saveDialogOpen && (
          <motion.div
            className="focus-panel-backdrop fixed inset-0 z-60 flex items-center justify-center p-4"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onMouseDown={(event) => event.target === event.currentTarget && setSaveDialogOpen(false)}
          >
            <motion.section
              role="dialog"
              aria-modal="true"
              aria-label="Name study session"
              initial={{ opacity: 0, y: 18, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 12, scale: 0.98 }}
              className="focus-feature-panel w-full max-w-md overflow-hidden"
            >
              <header className="flex items-center justify-between border-b border-white/10 px-5 py-4 sm:px-6">
                <div>
                  <p className="focus-panel-kicker">Save your progress</p>
                  <h2 className="mt-1 text-xl font-semibold text-white">Name this session</h2>
                </div>
                <button type="button" onClick={() => setSaveDialogOpen(false)} className="focus-icon-button" aria-label="Cancel saving" title="Close">
                  <X className="size-4" />
                </button>
              </header>
              <form onSubmit={saveNamedSession} className="space-y-4 p-5 sm:p-6">
                <label className="block">
                  <span className="focus-panel-label mb-2 block">Session name</span>
                  <input
                    value={sessionName}
                    onChange={(event) => onNameChange(event.target.value)}
                    placeholder="e.g. Chapter 5 revision"
                    maxLength={200}
                    autoFocus
                    className="focus-task-input w-full"
                  />
                </label>
                <label className="block">
                  <span className="focus-panel-label mb-2 block">Subject (optional)</span>
                  <input
                    value={sessionSubject}
                    onChange={(event) => onSubjectChange(event.target.value)}
                    placeholder="e.g. Mathematics"
                    maxLength={100}
                    className="focus-task-input w-full"
                  />
                </label>
                <div className="flex justify-end gap-2 pt-2">
                  <button type="button" onClick={() => setSaveDialogOpen(false)} className="min-h-10 px-4 text-xs font-semibold text-white/55 transition hover:text-white">
                    Cancel
                  </button>
                  <button type="submit" disabled={isSaving} className="flex min-h-10 items-center gap-2 bg-white px-5 text-xs font-semibold text-neutral-900 transition hover:bg-white/90 disabled:opacity-50">
                    {isSaving ? <Cloud className="size-4 animate-pulse" /> : <Check className="size-4" />}
                    {isSaving ? 'Saving...' : 'Save session'}
                  </button>
                </div>
              </form>
            </motion.section>
          </motion.div>
        )}

        {activePanel && (
          <motion.div
            className="focus-panel-backdrop fixed inset-0 z-50 flex items-end justify-center p-0 sm:items-center sm:p-6"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onMouseDown={(event) => event.target === event.currentTarget && onPanelChange(null)}
          >
            <motion.section
              role="dialog"
              aria-modal="true"
              aria-label={`${activePanel} panel`}
              initial={{ opacity: 0, y: 28, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 20, scale: 0.98 }}
              className="focus-feature-panel flex max-h-[92dvh] w-full max-w-6xl flex-col overflow-hidden sm:max-h-[88dvh]"
            >
              <header className="flex shrink-0 flex-wrap items-center justify-between gap-y-3 border-b border-white/10 px-5 py-4 sm:flex-nowrap sm:px-7">
                <div className="order-1">
                  <p className="font-mono text-[9px] uppercase tracking-[0.18em] text-white/40">Focus workspace</p>
                  <h2 className="mt-1 text-xl font-semibold capitalize text-white sm:text-2xl">{activePanel}</h2>
                </div>
                <button type="button" onClick={() => onPanelChange(null)} className="focus-icon-button order-2 sm:order-3" aria-label="Close panel" title="Close">
                  <X className="size-4" />
                </button>
                <nav aria-label="Workspace panels" className="order-3 flex w-full items-center justify-center gap-1 border-t border-white/10 pt-3 sm:order-2 sm:w-auto sm:border-0 sm:pt-0">
                  {['overview', 'sessions', 'wallpaper', 'settings'].map((panel) => (
                    <button key={panel} type="button" onClick={() => onPanelChange(panel)} className={`min-h-9 px-2 text-[9px] font-semibold uppercase tracking-wider sm:px-3 sm:text-[10px] ${activePanel === panel ? 'text-white' : 'text-white/40 hover:text-white/75'}`}>{panel}</button>
                  ))}
                </nav>
              </header>
              <div className="overflow-y-auto p-4 sm:p-7">{panelContent}</div>
            </motion.section>
          </motion.div>
        )}
      </AnimatePresence>

      {miniPortal && createPortal(
        <MiniTimer
          mode={mode}
          now={now}
          timerSeconds={timerSeconds}
          isRunning={isRunning}
          isSaving={isSaving}
          onReset={onReset}
          onToggleTimer={onToggleTimer}
          onSave={saveFromMiniTimer}
        />,
        miniPortal.container
      )}
    </div>
  );
}