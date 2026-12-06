"use client";

import * as React from "react";
import Link from "next/link";
import gsap from "gsap";
import {
  AlarmClock,
  ArrowUpRight,
  Check,
  Clock3,
  Coffee,
  Eye,
  EyeOff,
  Headphones,
  Hourglass,
  Image as ImageIcon,
  ListTodo,
  MoonStar,
  Shuffle,
  Target,
  Timer,
} from "lucide-react";
import { WallpaperBackdrop } from "@/components/atmosphere/WallpaperBackdrop";
import { FloatingTopNav } from "@/components/navigation/FloatingTopNav";
import { MobileBottomNav } from "@/components/navigation/MobileBottomNav";
import { SegmentedControl, type SegmentedOption } from "@/components/ui/segmented-control";
import { Sheet, SheetContent } from "@/components/ui/sheet";
import { TimerDisplay } from "./TimerDisplay";
import { TimerControls } from "./TimerControls";
import { FocusProgressWidget } from "./FocusProgressWidget";
import { FocusPlanWidget } from "./FocusPlanWidget";
import { FloatingDock } from "./FloatingDock";
import { AmbientMixerPanel } from "@/components/audio/AmbientMixerPanel";
import { MiniTimerPortal, useMiniTimerPiP } from "./MiniTimerPortal";
import {
  ManualSessionDialog,
  PresetsAndTimerDialog,
  SaveSessionDialog,
  SessionCompletionCard,
} from "./SessionDialogs";
import { useStudyStore } from "@/stores/useStudyStore";
import { useUiStore } from "@/stores/useUiStore";
import { useFeedback } from "@/components/feedback/FeedbackProvider";
import { WALLPAPERS, getWallpaper } from "@/lib/wallpapers";
import { cn } from "@/lib/utils";
import type { TimerMode } from "@/types/study";

const MODE_OPTIONS: SegmentedOption<TimerMode>[] = [
  { value: "stopwatch", label: "Stopwatch", icon: <Timer className="size-3.5" /> },
  { value: "pomodoro", label: "Pomodoro", icon: <AlarmClock className="size-3.5" /> },
  { value: "countdown", label: "Countdown", icon: <Hourglass className="size-3.5" /> },
  { value: "short-break", label: "Short break", icon: <Coffee className="size-3.5" /> },
  { value: "long-break", label: "Long break", icon: <MoonStar className="size-3.5" /> },
  { value: "clock", label: "Clock", icon: <Clock3 className="size-3.5" /> },
];

export function FocusWorkspace() {
  const feedback = useFeedback();
  const mode = useStudyStore((s) => s.mode);
  const time = useStudyStore((s) => s.time);
  const isRunning = useStudyStore((s) => s.isRunning);
  const isPomodoroMode = useStudyStore((s) => s.isPomodoroMode);
  const pomodoroTime = useStudyStore((s) => s.pomodoroTime);
  const pomodoroConfig = useStudyStore((s) => s.pomodoroConfig);
  const pomodoroCount = useStudyStore((s) => s.pomodoroCount);
  const pomodoroFocusElapsed = useStudyStore((s) => s.pomodoroFocusElapsed);
  const isBreak = useStudyStore((s) => s.isBreak);
  const isLongBreak = useStudyStore((s) => s.isLongBreak);
  const countdownDurationSeconds = useStudyStore((s) => s.countdownDurationSeconds);
  const countdownRemainingSeconds = useStudyStore((s) => s.countdownRemainingSeconds);
  const sessionSubject = useStudyStore((s) => s.sessionSubject);
  const activeTaskId = useStudyStore((s) => s.activeTaskId);
  const tasks = useStudyStore((s) => s.tasks);
  const preferences = useStudyStore((s) => s.preferences);
  const customWallpapers = useStudyStore((s) => s.customWallpapers);
  const isSaving = useStudyStore((s) => s.isSavingSession);

  const setMode = useStudyStore((s) => s.setMode);
  const startTimer = useStudyStore((s) => s.startTimer);
  const pauseTimer = useStudyStore((s) => s.pauseTimer);
  const resetTimer = useStudyStore((s) => s.resetTimer);
  const skipBreak = useStudyStore((s) => s.skipBreak);
  const saveCurrentSession = useStudyStore((s) => s.saveCurrentSession);
  const setWallpaper = useStudyStore((s) => s.setWallpaper);

  const zenMode = useUiStore((s) => s.zenMode);
  const setZenMode = useUiStore((s) => s.setZenMode);
  const zenControlsHidden = useUiStore((s) => s.zenControlsHidden);
  const setZenControlsHidden = useUiStore((s) => s.setZenControlsHidden);
  const activeFocusDrawer = useUiStore((s) => s.activeFocusDrawer);
  const setActiveFocusDrawer = useUiStore((s) => s.setActiveFocusDrawer);
  const setSaveDialogOpen = useUiStore((s) => s.setSaveDialogOpen);

  const isFullscreen = React.useSyncExternalStore(
    (cb) => {
      document.addEventListener("fullscreenchange", cb);
      return () => document.removeEventListener("fullscreenchange", cb);
    },
    () => Boolean(document.fullscreenElement),
    () => false
  );
  const [presetsOpen, setPresetsOpen] = React.useState(false);
  const [manualOpen, setManualOpen] = React.useState(false);
  const idleTimeoutRef = React.useRef<number | null>(null);
  const stageRef = React.useRef<HTMLDivElement>(null);
  const hasAnimatedMount = React.useRef(false);

  const { miniContainer, pipError, openMiniTimer } = useMiniTimerPiP();
  const activeWallpaper = getWallpaper(preferences.wallpaperId, customWallpapers);
  const activeTask = activeTaskId ? tasks.find((t) => t.id === activeTaskId) : undefined;

  // Surface PiP unsupported message cleanly
  React.useEffect(() => {
    if (pipError) feedback.info(pipError);
  }, [pipError, feedback]);

  // Subtle one-time GSAP cinematic entrance on first workspace mount
  React.useEffect(() => {
    if (hasAnimatedMount.current || !stageRef.current) return;
    hasAnimatedMount.current = true;
    const reduced =
      preferences.reducedMotion === "reduce" ||
      preferences.lowPerformanceMode ||
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced) return;

    const ctx = gsap.context(() => {
      gsap.from("[data-focus-reveal]", {
        opacity: 0,
        duration: 0.45,
        stagger: 0.06,
        ease: "power2.out",
      });
    }, stageRef);
    return () => ctx.revert();
  }, [preferences.reducedMotion, preferences.lowPerformanceMode]);

  // Auto-hide controls during Zen mode or active focus (configurable via zenAutoHideSeconds)
  React.useEffect(() => {
    const autoHideMs =
      zenMode
        ? Math.max(2000, (preferences.zenAutoHideSeconds || 4) * 1000)
        : isRunning && preferences.zenAutoHideSeconds > 0
          ? preferences.zenAutoHideSeconds * 1000
          : 0;

    const wake = () => {
      setZenControlsHidden(false);
      if (idleTimeoutRef.current) window.clearTimeout(idleTimeoutRef.current);
      if (autoHideMs > 0) {
        idleTimeoutRef.current = window.setTimeout(() => {
          setZenControlsHidden(true);
        }, autoHideMs);
      }
    };

    wake();
    window.addEventListener("pointermove", wake, { passive: true });
    window.addEventListener("pointerdown", wake, { passive: true });
    window.addEventListener("keydown", wake);
    return () => {
      if (idleTimeoutRef.current) window.clearTimeout(idleTimeoutRef.current);
      window.removeEventListener("pointermove", wake);
      window.removeEventListener("pointerdown", wake);
      window.removeEventListener("keydown", wake);
    };
  }, [zenMode, isRunning, preferences.zenAutoHideSeconds, setZenControlsHidden]);

  const toggleFullscreen = async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    } catch {
      // Browsers require user gesture.
    }
  };

  // Display calculations
  const displaySeconds =
    mode === "stopwatch"
      ? time
      : mode === "countdown"
        ? countdownRemainingSeconds
        : pomodoroTime;

  const progressFraction = React.useMemo(() => {
    if (mode === "countdown") {
      return countdownDurationSeconds > 0
        ? 1 - countdownRemainingSeconds / countdownDurationSeconds
        : 0;
    }
    if (mode === "pomodoro") {
      const total = pomodoroConfig.work * 60;
      return total > 0 ? 1 - pomodoroTime / total : 0;
    }
    if (mode === "short-break") {
      const total = pomodoroConfig.shortBreak * 60;
      return total > 0 ? 1 - pomodoroTime / total : 0;
    }
    if (mode === "long-break") {
      const total = pomodoroConfig.longBreak * 60;
      return total > 0 ? 1 - pomodoroTime / total : 0;
    }
    if (mode === "stopwatch") {
      return (time % 3600) / 3600;
    }
    return 0;
  }, [
    mode,
    time,
    countdownDurationSeconds,
    countdownRemainingSeconds,
    pomodoroConfig.work,
    pomodoroConfig.shortBreak,
    pomodoroConfig.longBreak,
    pomodoroTime,
  ]);

  const hasUnsavedProgress = isPomodoroMode
    ? pomodoroFocusElapsed > 0 || time > 0
    : mode === "countdown"
      ? countdownRemainingSeconds < countdownDurationSeconds
      : time > 0;

  const handleFinishAction = () => {
    if (mode === "stopwatch" || mode === "countdown") {
      setSaveDialogOpen(true);
    } else {
      void saveCurrentSession();
    }
  };

  const handleToggleTimer = () => {
    if (isRunning) pauseTimer();
    else void startTimer();
  };

  const chromeHidden = zenMode || zenControlsHidden;
  const effectiveMode: TimerMode =
    zenMode && preferences.zenClockOnly ? "clock" : mode;
  const hideTimerInScreensaver = zenMode && preferences.zenWallpaperOnly;

  const randomWallpaper = () => {
    const pool = WALLPAPERS.filter((w) => w.id !== activeWallpaper.id);
    const picked = pool[Math.floor(Math.random() * pool.length)] || WALLPAPERS[0];
    setWallpaper(picked.id);
  };

  return (
    <div
      ref={stageRef}
      className="relative flex min-h-dvh w-full flex-col justify-between overflow-x-hidden pl-[max(0.75rem,env(safe-area-inset-left))] pr-[max(0.75rem,env(safe-area-inset-right))] pb-[max(5.25rem,calc(env(safe-area-inset-bottom)+4.5rem))] pt-[max(0.75rem,env(safe-area-inset-top))] sm:px-7 md:pb-5 [@media(max-height:520px)]:pb-3"
    >
      <WallpaperBackdrop />

      {/* Top Navigation */}
      <div data-focus-reveal>
        <FloatingTopNav hidden={chromeHidden} />
      </div>

      {/* Subtle Zen recovery pill */}
      {zenMode && !zenControlsHidden && (
        <div className="fixed left-1/2 top-[max(1rem,env(safe-area-inset-top))] z-40 -translate-x-1/2">
          <button
            type="button"
            onClick={() => setZenMode(false)}
            className="glass-pill inline-flex cursor-pointer items-center gap-2 whitespace-nowrap rounded-full px-4 py-2 text-xs font-medium text-white/85 hover:text-white"
          >
            <Eye className="size-3.5 text-[var(--sw-accent,#C8E6D5)]" />
            <span>Exit Zen Mode (Z)</span>
          </button>
        </div>
      )}

      {/* Center Stage: Left Progress Widget + Center Timer + Right Plan Widget */}
      <main className="relative z-20 mx-auto flex w-full max-w-[90rem] flex-1 items-center justify-center py-2 sm:py-4 [@media(max-height:520px)]:py-1">
        <div className="grid w-full grid-cols-[minmax(0,1fr)] items-center gap-4 md:gap-6 xl:grid-cols-[16rem_minmax(0,1fr)_18rem]">
          {/* Left Desktop Widget */}
          <div className="hidden justify-self-start xl:block" data-focus-reveal>
            {!zenMode && <FocusProgressWidget hidden={zenControlsHidden} />}
          </div>

          {/* Dominant Center Timer */}
          <div
            data-focus-reveal
            className={cn(
              "flex w-full min-w-0 flex-col items-center justify-center transition-opacity duration-500",
              hideTimerInScreensaver && "pointer-events-none opacity-0"
            )}
          >
            {!chromeHidden && (
              <div className="mb-4 flex w-full max-w-full justify-center sm:mb-6 [@media(max-height:540px)]:mb-2">
                <SegmentedControl
                  value={mode}
                  onChange={setMode}
                  options={MODE_OPTIONS}
                  layoutId="focus-mode-pill"
                  ariaLabel="Timer mode"
                  compact
                />
              </div>
            )}

            <TimerDisplay
              mode={effectiveMode}
              styleVariant={preferences.timerStyle}
              displaySeconds={displaySeconds}
              progressFraction={progressFraction}
              isRunning={isRunning}
              pomodoroCount={pomodoroCount}
              cyclesBeforeLongBreak={pomodoroConfig.cyclesBeforeLongBreak}
              timezone={preferences.timezone}
              clockFormat={preferences.clockFormat}
              subject={sessionSubject}
              taskTitle={activeTask?.title}
              zenMode={zenMode}
            />

            <TimerControls
              mode={effectiveMode}
              isRunning={isRunning}
              hasUnsavedProgress={hasUnsavedProgress}
              isBreak={isBreak}
              isSaving={isSaving}
              hidden={chromeHidden}
              onToggle={handleToggleTimer}
              onReset={() => void resetTimer()}
              onFinishSave={handleFinishAction}
              onSkipBreak={skipBreak}
              onOpenPresets={() => setPresetsOpen(true)}
              onOpenManualEntry={() => setManualOpen(true)}
            />

            {/* Quick Mobile Tools Strip */}
            {!chromeHidden && (
              <div className="glass-pill mt-4 flex max-w-full items-center gap-1 rounded-full px-2 py-1 md:hidden [@media(max-height:460px)]:hidden">
                <button
                  type="button"
                  onClick={() => setActiveFocusDrawer("atmosphere")}
                  className="inline-flex size-9 cursor-pointer items-center justify-center rounded-full text-white/75 hover:bg-white/10 hover:text-white"
                  aria-label="Quick atmosphere switcher"
                  title="Atmosphere"
                >
                  <ImageIcon className="size-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setActiveFocusDrawer("audio")}
                  className="inline-flex size-9 cursor-pointer items-center justify-center rounded-full text-white/75 hover:bg-white/10 hover:text-white"
                  aria-label="Ambient sounds"
                  title="Ambient Sounds"
                >
                  <Headphones className="size-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setActiveFocusDrawer("tasks")}
                  className="inline-flex size-9 cursor-pointer items-center justify-center rounded-full text-white/75 hover:bg-white/10 hover:text-white"
                  aria-label="Today's study plan"
                  title="Today's Plan"
                >
                  <ListTodo className="size-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setActiveFocusDrawer("progress")}
                  className="inline-flex size-9 cursor-pointer items-center justify-center rounded-full text-white/75 hover:bg-white/10 hover:text-white"
                  aria-label="Study progress"
                  title="Progress"
                >
                  <Target className="size-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setZenMode(true)}
                  className="inline-flex size-9 cursor-pointer items-center justify-center rounded-full text-white/75 hover:bg-white/10 hover:text-white"
                  aria-label="Zen Mode"
                  title="Zen Mode"
                >
                  <EyeOff className="size-4" />
                </button>
              </div>
            )}
          </div>

          {/* Right Desktop Widget */}
          <div className="hidden justify-self-end xl:block" data-focus-reveal>
            {!zenMode && <FocusPlanWidget hidden={zenControlsHidden} />}
          </div>
        </div>
      </main>

      {/* Bottom Dock + Minimal Wallpaper Credit */}
      <footer
        data-focus-reveal
        className={cn(
          "relative z-20 flex max-w-full flex-col items-center gap-2 transition-opacity duration-500 [@media(max-height:520px)]:gap-1",
          chromeHidden && "pointer-events-none opacity-0"
        )}
      >
        <div className="hidden max-w-full md:block">
          <FloatingDock
            hidden={chromeHidden}
            isFullscreen={isFullscreen}
            onToggleFullscreen={toggleFullscreen}
            onOpenMiniTimer={() => void openMiniTimer()}
          />
        </div>
        <div className="hidden items-center gap-2 text-[11px] text-white/50 sm:flex [@media(max-height:520px)]:hidden">
          <span>{activeWallpaper.name}</span>
          <span>·</span>
          <span>{activeWallpaper.category}</span>
          {isLongBreak && <span>· Long break</span>}
        </div>
      </footer>

      {/* Mobile Floating Bottom Navigation */}
      <MobileBottomNav hidden={chromeHidden} />

      {/* Drawers / Mobile Sheets triggered from Floating Dock */}
      <Sheet
        open={activeFocusDrawer === "audio"}
        onOpenChange={(open) => setActiveFocusDrawer(open ? "audio" : null)}
      >
        <SheetContent
          side="bottom"
          title="Ambient Sound Studio"
          description="Layer multiple soundscapes or connect YouTube Music"
          className="mx-auto max-w-3xl"
        >
          <AmbientMixerPanel compact />
        </SheetContent>
      </Sheet>

      <Sheet
        open={activeFocusDrawer === "atmosphere"}
        onOpenChange={(open) => setActiveFocusDrawer(open ? "atmosphere" : null)}
      >
        <SheetContent
          side="bottom"
          title="Quick Atmosphere Switcher"
          description="Select a scene or open Atmosphere Studio for full controls"
          className="mx-auto max-w-4xl"
        >
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                onClick={randomWallpaper}
                className="glass-pill inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-medium text-foreground hover:bg-white/10"
              >
                <Shuffle className="size-3.5" />
                Surprise scene
              </button>
              <Link
                href="/atmosphere"
                onClick={() => setActiveFocusDrawer(null)}
                className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--sw-accent,#C8E6D5)] hover:underline"
              >
                Open Atmosphere Studio <ArrowUpRight className="size-3.5" />
              </Link>
            </div>

            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 md:grid-cols-5">
              {[...customWallpapers, ...WALLPAPERS].map((wp) => {
                const selected = wp.id === activeWallpaper.id;
                return (
                  <button
                    key={wp.id}
                    type="button"
                    onClick={() => setWallpaper(wp.id)}
                    className={cn(
                      "group relative cursor-pointer overflow-hidden rounded-xl border text-left transition-all",
                      selected
                        ? "border-[var(--sw-accent,#C8E6D5)] ring-2 ring-[var(--sw-accent,#C8E6D5)]/35"
                        : "border-white/10 hover:border-white/30"
                    )}
                  >
                    <img
                      src={wp.src}
                      alt={wp.name}
                      loading="lazy"
                      className="aspect-video w-full object-cover transition-transform duration-300 group-hover:scale-105"
                    />
                    <div className="bg-black/60 px-2.5 py-1.5">
                      <p className="truncate text-[11px] font-medium text-white">{wp.name}</p>
                      <p className="truncate text-[10px] text-white/55">{wp.category}</p>
                    </div>
                    {selected && (
                      <span className="absolute right-1.5 top-1.5 flex size-5 items-center justify-center rounded-full bg-[var(--sw-accent,#C8E6D5)] text-[#090C0F]">
                        <Check className="size-3" />
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        </SheetContent>
      </Sheet>

      <Sheet
        open={activeFocusDrawer === "tasks"}
        onOpenChange={(open) => setActiveFocusDrawer(open ? "tasks" : null)}
      >
        <SheetContent side="bottom" title="Today’s Plan" className="mx-auto max-w-lg">
          <FocusPlanWidget />
        </SheetContent>
      </Sheet>

      <Sheet
        open={activeFocusDrawer === "progress"}
        onOpenChange={(open) => setActiveFocusDrawer(open ? "progress" : null)}
      >
        <SheetContent side="bottom" title="Study Progress" className="mx-auto max-w-lg">
          <FocusProgressWidget />
        </SheetContent>
      </Sheet>

      {/* Modals & Portals */}
      <SaveSessionDialog />
      <PresetsAndTimerDialog open={presetsOpen} onOpenChange={setPresetsOpen} />
      <ManualSessionDialog open={manualOpen} onOpenChange={setManualOpen} />
      <SessionCompletionCard />

      <MiniTimerPortal
        container={miniContainer}
        mode={effectiveMode}
        displaySeconds={displaySeconds}
        isRunning={isRunning}
        subject={sessionSubject}
        onToggle={handleToggleTimer}
        onReset={() => void resetTimer()}
        onSave={handleFinishAction}
      />
    </div>
  );
}
