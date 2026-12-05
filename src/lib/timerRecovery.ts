import type { TimerDraft } from "@/types/study";

const TIMER_DRAFT_VERSION = 2;
const LEGACY_TIMER_DRAFT_VERSION = 1;
const keyFor = (uid: string) => `study-stopwatch:timer-draft:${uid}`;
const finiteNonNegative = (value: unknown): value is number =>
  typeof value === "number" && Number.isFinite(value) && value >= 0;

export function loadTimerDraft(uid?: string | null): Partial<TimerDraft> | null {
  if (typeof window === "undefined") return null;
  const effectiveUid = uid || "guest";
  try {
    const raw = localStorage.getItem(keyFor(effectiveUid));
    const draft = JSON.parse(raw || "null");
    if (!draft || !finiteNonNegative(draft.updatedAt)) return null;
    if (
      draft.version !== undefined &&
      draft.version !== TIMER_DRAFT_VERSION &&
      draft.version !== LEGACY_TIMER_DRAFT_VERSION
    ) {
      return null;
    }
    if (!finiteNonNegative(draft.time) || !finiteNonNegative(draft.pomodoroFocusElapsed)) {
      return null;
    }
    return draft;
  } catch {
    return null;
  }
}

export function saveTimerDraft(uid: string | null | undefined, state: Partial<TimerDraft>): boolean {
  if (typeof window === "undefined") return false;
  const effectiveUid = uid || "guest";
  try {
    const hasProgress =
      (state.time ?? 0) > 0 ||
      (state.pomodoroFocusElapsed ?? 0) > 0 ||
      (state.mode === "countdown" &&
        finiteNonNegative(state.countdownRemainingSeconds) &&
        finiteNonNegative(state.countdownDurationSeconds) &&
        state.countdownRemainingSeconds < state.countdownDurationSeconds);
    if (!hasProgress && !state.isRunning) {
      localStorage.removeItem(keyFor(effectiveUid));
      return true;
    }
    localStorage.setItem(
      keyFor(effectiveUid),
      JSON.stringify({
        ...state,
        version: TIMER_DRAFT_VERSION,
        updatedAt: Date.now(),
      })
    );
    return true;
  } catch {
    return false;
  }
}

export function clearTimerDraft(uid?: string | null): boolean {
  if (typeof window === "undefined") return false;
  const effectiveUid = uid || "guest";
  try {
    localStorage.removeItem(keyFor(effectiveUid));
    return true;
  } catch {
    return false;
  }
}
