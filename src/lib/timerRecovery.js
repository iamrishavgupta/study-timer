const TIMER_DRAFT_VERSION = 1;
const keyFor = (uid) => `study-stopwatch:timer-draft:${uid}`;
const finiteNonNegative = (value) =>
  typeof value === 'number' && Number.isFinite(value) && value >= 0;

export function loadTimerDraft(uid) {
  if (!uid) return null;
  try {
    const draft = JSON.parse(localStorage.getItem(keyFor(uid)) || 'null');
    if (!draft || !finiteNonNegative(draft.updatedAt)) return null;
    if (draft.version !== undefined && draft.version !== TIMER_DRAFT_VERSION) return null;
    if (!finiteNonNegative(draft.time) || !finiteNonNegative(draft.pomodoroFocusElapsed)) {
      return null;
    }
    return draft;
  } catch {
    return null;
  }
}

export function saveTimerDraft(uid, state) {
  if (!uid) return false;
  try {
    const hasProgress = state.time > 0 || state.pomodoroFocusElapsed > 0;
    if (!hasProgress && !state.isRunning) {
      localStorage.removeItem(keyFor(uid));
      return true;
    }
    localStorage.setItem(
      keyFor(uid),
      JSON.stringify({ ...state, version: TIMER_DRAFT_VERSION, updatedAt: Date.now() })
    );
    return true;
  } catch {
    return false;
  }
}

export function clearTimerDraft(uid) {
  if (!uid) return false;
  try {
    localStorage.removeItem(keyFor(uid));
    return true;
  } catch {
    return false;
  }
}
