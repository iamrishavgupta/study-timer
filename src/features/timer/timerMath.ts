import { addDurationToDailyTotals, sanitizeDailyDurations } from "@/lib/stats";
import type { PomodoroConfig } from "@/types/study";

export interface FocusSlice {
  offsetSeconds: number;
  duration: number;
}

export interface PomodoroAdvanceInput {
  pomodoroTime: number;
  isBreak: boolean;
  isLongBreak?: boolean;
  pomodoroCount: number;
}

export interface PomodoroAdvanceResult {
  pomodoroTime: number;
  isBreak: boolean;
  isLongBreak: boolean;
  pomodoroCount: number;
  focusSecondsConsumed: number;
  focusSlices: FocusSlice[];
  phaseChanged: boolean;
  completedFocusPhase: boolean;
  completedBreakPhase: boolean;
  running: boolean;
}

export function sanitizePomodoroConfig(value: unknown): PomodoroConfig {
  const source =
    value && typeof value === "object" && !Array.isArray(value)
      ? (value as Partial<PomodoroConfig>)
      : {};
  const inRange = (val: unknown, min: number, max: number): val is number =>
    typeof val === "number" && Number.isFinite(val) && val >= min && val <= max;

  return {
    work: inRange(source.work, 1, 180) ? Math.round(source.work) : 25,
    shortBreak: inRange(source.shortBreak, 1, 60) ? Math.round(source.shortBreak) : 5,
    longBreak: inRange(source.longBreak, 1, 90) ? Math.round(source.longBreak) : 15,
    cyclesBeforeLongBreak: inRange(source.cyclesBeforeLongBreak, 1, 12)
      ? Math.round(source.cyclesBeforeLongBreak)
      : 4,
    autoTransitionBreaks: source.autoTransitionBreaks !== false,
    autoTransitionFocus: source.autoTransitionFocus !== false,
  };
}

/**
 * Pure Pomodoro phase-advancement state machine.
 * Uses only numeric durations (independent of intervals or animation frames) so
 * live ticks and page-reload catch-up produce identical results.
 */
export function advancePomodoro(
  state: PomodoroAdvanceInput,
  delta: number,
  cfg: Pick<PomodoroConfig, "work" | "shortBreak"> & Partial<PomodoroConfig>,
  loop: boolean
): PomodoroAdvanceResult {
  const workSecs = Math.max(60, Math.round(cfg.work * 60));
  const shortSecs = Math.max(60, Math.round(cfg.shortBreak * 60));
  const longSecs = Math.max(60, Math.round((cfg.longBreak ?? cfg.shortBreak * 3) * 60));
  const cyclesBeforeLong = Math.max(1, Math.round(cfg.cyclesBeforeLongBreak ?? 4));
  const autoBreaks = loop && cfg.autoTransitionBreaks !== false;
  const autoFocus = loop && cfg.autoTransitionFocus !== false;

  let pTime = state.pomodoroTime;
  let breakState = state.isBreak;
  let longBreakState = Boolean(state.isLongBreak);
  let count = state.pomodoroCount;
  let remaining = Math.max(0, delta);
  let focusSecondsConsumed = 0;
  const focusSlices: FocusSlice[] = [];
  let elapsedSeconds = 0;
  let running = true;
  let phaseChanged = false;
  let completedFocusPhase = false;
  let completedBreakPhase = false;

  if (!Number.isFinite(pTime) || pTime <= 0) {
    return {
      pomodoroTime: 0,
      isBreak: breakState,
      isLongBreak: longBreakState,
      pomodoroCount: count,
      focusSecondsConsumed,
      focusSlices,
      phaseChanged,
      completedFocusPhase,
      completedBreakPhase,
      running: false,
    };
  }

  while (remaining > 0) {
    const consumed = Math.min(remaining, pTime);
    if (!breakState) {
      focusSecondsConsumed += consumed;
      focusSlices.push({ offsetSeconds: elapsedSeconds, duration: consumed });
    }
    remaining -= consumed;
    pTime -= consumed;
    elapsedSeconds += consumed;

    if (pTime > 0) break;
    phaseChanged = true;

    if (!breakState) {
      completedFocusPhase = true;
      count += 1;
      const shouldTakeLongBreak =
        typeof cfg.longBreak === "number" &&
        typeof cfg.cyclesBeforeLongBreak === "number" &&
        count % cyclesBeforeLong === 0;
      if (autoBreaks) {
        breakState = true;
        longBreakState = shouldTakeLongBreak;
        pTime = shouldTakeLongBreak ? longSecs : shortSecs;
      } else {
        breakState = true;
        longBreakState = shouldTakeLongBreak;
        pTime = shouldTakeLongBreak ? longSecs : shortSecs;
        running = false;
        break;
      }
    } else {
      completedBreakPhase = true;
      breakState = false;
      longBreakState = false;
      if (autoFocus) {
        pTime = workSecs;
      } else {
        pTime = workSecs;
        running = false;
        break;
      }
    }
  }

  return {
    pomodoroTime: pTime,
    isBreak: breakState,
    isLongBreak: longBreakState,
    pomodoroCount: count,
    focusSecondsConsumed,
    focusSlices,
    phaseChanged,
    completedFocusPhase,
    completedBreakPhase,
    running,
  };
}

export function addStudySlices(
  dailyDurations: Record<string, number>,
  endedAtMs: number,
  deltaSeconds: number,
  slices: FocusSlice[]
): Record<string, number> {
  const windowStart = endedAtMs - deltaSeconds * 1000;
  return slices.reduce(
    (totals, slice) =>
      addDurationToDailyTotals(
        totals,
        windowStart + slice.offsetSeconds * 1000,
        windowStart + (slice.offsetSeconds + slice.duration) * 1000,
        slice.duration
      ),
    sanitizeDailyDurations(dailyDurations)
  );
}
