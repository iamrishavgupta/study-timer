const MAX_DRAFT_AGE_MS = 7 * 24 * 60 * 60 * 1000;
const keyFor = (uid) => `study-stopwatch:timer-draft:${uid}`;
const finiteNonNegative = (value) =>
  typeof value === 'number' && Number.isFinite(value) && value >= 0;

export function loadTimerDraft(uid) {
  if (!uid) return null;
  try {
    const draft = JSON.parse(localStorage.getItem(keyFor(uid)) || 'null');
    if (!draft || !finiteNonNegative(draft.updatedAt)) return null;
    if (Date.now() - draft.updatedAt > MAX_DRAFT_AGE_MS) return null;
    if (!finiteNonNegative(draft.time) || !finiteNonNegative(draft.pomodoroFocusElapsed)) {
      return null;
    }
    return draft;
  } catch {
    return null;
  }
}

export function saveTimerDraft(uid, state) {
  if (!uid) return;
  try {
    const hasProgress = state.time > 0 || state.pomodoroFocusElapsed > 0;
    if (!hasProgress && !state.isRunning) {
      localStorage.removeItem(keyFor(uid));
      return;
    }
    localStorage.setItem(keyFor(uid), JSON.stringify({ ...state, updatedAt: Date.now() }));
  } catch {
    // Storage can be unavailable in private mode; Firestore remains the fallback.
  }
}

export function clearTimerDraft(uid) {
  if (!uid) return;
  try {
    localStorage.removeItem(keyFor(uid));
  } catch {
    // Best effort only.
  }
}
