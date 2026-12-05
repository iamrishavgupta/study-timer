"use client";

import { useEffect, useRef } from "react";
import { MotionConfig } from "motion/react";
import { useAuth } from "@/features/authentication/AuthProvider";
import { useStudyStore } from "@/stores/useStudyStore";
import { useAudioStore } from "@/stores/useAudioStore";
import { useUiStore } from "@/stores/useUiStore";
import { useFeedback } from "@/components/feedback/FeedbackProvider";
import { dateKey } from "@/lib/stats";

export function StudyEngineProvider({ children }: { children: React.ReactNode }) {
  const { user, loading: authLoading } = useAuth();
  const feedback = useFeedback();

  const hydrateForUser = useStudyStore((s) => s.hydrateForUser);
  const hydrateForGuest = useStudyStore((s) => s.hydrateForGuest);
  const cleanupSubscriptions = useStudyStore((s) => s.cleanupSubscriptions);
  const setOnline = useStudyStore((s) => s.setOnline);
  const isRunning = useStudyStore((s) => s.isRunning);
  const tickTimer = useStudyStore((s) => s.tickTimer);
  const persistTimerNow = useStudyStore((s) => s.persistTimerNow);
  const startTimer = useStudyStore((s) => s.startTimer);
  const pauseTimer = useStudyStore((s) => s.pauseTimer);
  const resetTimer = useStudyStore((s) => s.resetTimer);
  const mode = useStudyStore((s) => s.mode);
  const preferences = useStudyStore((s) => s.preferences);
  const uid = useStudyStore((s) => s.uid);
  const dataLoaded = useStudyStore((s) => s.dataLoaded);
  const lastAlert = useStudyStore((s) => s.lastAlert);
  const clearAlert = useStudyStore((s) => s.clearAlert);
  const undoLastSavedSession = useStudyStore((s) => s.undoLastSavedSession);

  const initAudioForUser = useAudioStore((s) => s.initForUser);
  const onFocusStarted = useAudioStore((s) => s.onFocusStarted);
  const onSessionEnded = useAudioStore((s) => s.onSessionEnded);

  const toggleZenMode = useUiStore((s) => s.toggleZenMode);
  const toggleCommandPalette = useUiStore((s) => s.toggleCommandPalette);

  const prevRunningRef = useRef(false);

  // Hydrate workspace when auth state settles
  useEffect(() => {
    if (authLoading) return;
    if (user) {
      hydrateForUser(user.uid, user.email ?? null);
      initAudioForUser(user.uid);
    } else {
      hydrateForGuest();
      initAudioForUser("guest");
    }
    return () => {
      cleanupSubscriptions();
    };
  }, [authLoading, user, hydrateForUser, hydrateForGuest, initAudioForUser, cleanupSubscriptions]);

  // Network listeners
  useEffect(() => {
    setOnline(typeof navigator === "undefined" ? true : navigator.onLine);
    const onOnline = () => {
      setOnline(true);
      if (user && !useStudyStore.getState().dataLoaded) {
        hydrateForUser(user.uid, user.email ?? null);
      } else {
        persistTimerNow();
      }
    };
    const onOffline = () => setOnline(false);
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
    };
  }, [setOnline, user, hydrateForUser, persistTimerNow]);

  // High-precision timestamp-based tick + background catchup
  useEffect(() => {
    if (!isRunning) return undefined;
    const id = window.setInterval(() => tickTimer(), 250);
    const handleFocus = () => {
      if (document.visibilityState === "visible" || document.hasFocus()) {
        tickTimer();
      }
    };
    document.addEventListener("visibilitychange", handleFocus);
    window.addEventListener("focus", handleFocus);
    return () => {
      window.clearInterval(id);
      document.removeEventListener("visibilitychange", handleFocus);
      window.removeEventListener("focus", handleFocus);
    };
  }, [isRunning, tickTimer]);

  // Periodic cloud heartbeat + pagehide recovery
  useEffect(() => {
    if (!dataLoaded || !isRunning) return undefined;
    const id = window.setInterval(() => {
      persistTimerNow();
    }, 15000);
    return () => window.clearInterval(id);
  }, [dataLoaded, isRunning, persistTimerNow]);

  useEffect(() => {
    const handleUnload = () => {
      persistTimerNow();
    };
    window.addEventListener("beforeunload", handleUnload);
    window.addEventListener("pagehide", handleUnload);
    return () => {
      window.removeEventListener("beforeunload", handleUnload);
      window.removeEventListener("pagehide", handleUnload);
    };
  }, [persistTimerNow]);

  // Audio focus-start / session-end automation
  useEffect(() => {
    if (isRunning && !prevRunningRef.current) {
      onFocusStarted();
    } else if (!isRunning && prevRunningRef.current) {
      onSessionEnded();
    }
    prevRunningRef.current = isRunning;
  }, [isRunning, onFocusStarted, onSessionEnded]);

  // Daily reminder check while app is open
  useEffect(() => {
    if (!preferences.dailyReminderEnabled || !("Notification" in window)) return undefined;
    const checkReminder = () => {
      if (Notification.permission !== "granted") return;
      const now = new Date();
      const hhmm = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
      const today = dateKey(now);
      const reminderKey = `study-stopwatch:daily-reminder:${uid}`;
      if (hhmm === preferences.dailyReminderTime && localStorage.getItem(reminderKey) !== today) {
        new Notification("Ready for a focus session?", {
          body: "Open your plan and choose the next subject.",
          tag: "study-timer-daily-reminder",
        });
        localStorage.setItem(reminderKey, today);
      }
    };
    checkReminder();
    const id = window.setInterval(checkReminder, 30000);
    return () => window.clearInterval(id);
  }, [preferences.dailyReminderEnabled, preferences.dailyReminderTime, uid]);

  // Global keyboard shortcuts (never fire while typing in inputs)
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const key = event.key.toLowerCase();
      if ((event.metaKey || event.ctrlKey) && key === (preferences.shortcuts.commandPalette || "k")) {
        event.preventDefault();
        toggleCommandPalette();
        return;
      }

      const target = event.target as HTMLElement | null;
      const tag = target?.tagName;
      const isTyping =
        tag === "INPUT" ||
        tag === "TEXTAREA" ||
        tag === "SELECT" ||
        target?.isContentEditable;
      if (isTyping || event.metaKey || event.ctrlKey || event.altKey) return;

      if (useUiStore.getState().commandPaletteOpen) return;

      if (event.code === "Space" || key === " ") {
        if (mode === "clock") return;
        event.preventDefault();
        if (isRunning) pauseTimer();
        else startTimer();
      } else if (key === (preferences.shortcuts.resetTimer || "r")) {
        if (mode === "clock") return;
        event.preventDefault();
        resetTimer();
      } else if (key === (preferences.shortcuts.zenMode || "z")) {
        event.preventDefault();
        toggleZenMode();
      } else if (key === (preferences.shortcuts.fullscreen || "f")) {
        event.preventDefault();
        if (document.fullscreenElement) {
          document.exitFullscreen().catch(() => {});
        } else {
          document.documentElement.requestFullscreen().catch(() => {});
        }
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    isRunning,
    mode,
    pauseTimer,
    preferences.shortcuts,
    resetTimer,
    startTimer,
    toggleCommandPalette,
    toggleZenMode,
  ]);

  // Surface store alerts through FeedbackProvider toasts (with Undo support!)
  useEffect(() => {
    if (!lastAlert) return;
    const alert = lastAlert;
    clearAlert();
    feedback.toast({
      type: alert.type,
      message: alert.message,
      action: alert.undoSessionId
        ? {
            label: "Undo save",
            onClick: async () => {
              await undoLastSavedSession();
            },
          }
        : undefined,
    });
  }, [lastAlert, clearAlert, feedback, undoLastSavedSession]);

  const reducedMotionSetting =
    preferences.reducedMotion === "reduce" || preferences.lowPerformanceMode
      ? "always"
      : preferences.reducedMotion === "full"
        ? "never"
        : "user";

  return <MotionConfig reducedMotion={reducedMotionSetting}>{children}</MotionConfig>;
}
