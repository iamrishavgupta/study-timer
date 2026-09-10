const PREFERENCE_VERSION = 1;
const VALID_MODES = new Set(['clock', 'unlimited', 'focus', 'short']);
const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;

export const DEFAULT_PREFERENCES = Object.freeze({
  lastMode: 'unlimited',
  lastSubject: '',
  lastDurationMinutes: 25,
  wallpaperId: 'classic',
  goalsPaused: false,
  soundEnabled: false,
  vibrationEnabled: false,
  timerNotificationsEnabled: false,
  dailyReminderEnabled: false,
  dailyReminderTime: '18:00',
});

const boundedText = (value, maxLength, fallback = '') =>
  typeof value === 'string' ? value.trim().slice(0, maxLength) : fallback;

export function sanitizePreferences(value) {
  const source = value && typeof value === 'object' && !Array.isArray(value) ? value : {};
  const duration = Number(source.lastDurationMinutes);

  return {
    lastMode: VALID_MODES.has(source.lastMode)
      ? source.lastMode
      : DEFAULT_PREFERENCES.lastMode,
    lastSubject: boundedText(source.lastSubject, 100),
    lastDurationMinutes:
      Number.isFinite(duration) && duration >= 1 && duration <= 180
        ? Math.round(duration)
        : DEFAULT_PREFERENCES.lastDurationMinutes,
    wallpaperId: boundedText(
      source.wallpaperId,
      80,
      DEFAULT_PREFERENCES.wallpaperId
    ),
    goalsPaused: source.goalsPaused === true,
    soundEnabled: source.soundEnabled === true,
    vibrationEnabled: source.vibrationEnabled === true,
    timerNotificationsEnabled: source.timerNotificationsEnabled === true,
    dailyReminderEnabled: source.dailyReminderEnabled === true,
    dailyReminderTime: TIME_PATTERN.test(source.dailyReminderTime)
      ? source.dailyReminderTime
      : DEFAULT_PREFERENCES.dailyReminderTime,
  };
}

const keyFor = (uid) => `study-stopwatch:preferences:${uid}`;

export function loadPreferences(uid, fallback = {}) {
  if (!uid) return sanitizePreferences({ ...DEFAULT_PREFERENCES, ...fallback });
  try {
    const stored = localStorage.getItem(keyFor(uid));
    return sanitizePreferences(stored ? JSON.parse(stored) : {
      ...DEFAULT_PREFERENCES,
      ...fallback,
    });
  } catch {
    return sanitizePreferences({ ...DEFAULT_PREFERENCES, ...fallback });
  }
}

export function savePreferences(uid, preferences) {
  if (!uid) return false;
  try {
    localStorage.setItem(
      keyFor(uid),
      JSON.stringify({
        ...sanitizePreferences(preferences),
        version: PREFERENCE_VERSION,
        updatedAt: Date.now(),
      })
    );
    return true;
  } catch {
    return false;
  }
}

export function clearPreferences(uid) {
  if (!uid) return false;
  try {
    localStorage.removeItem(keyFor(uid));
    return true;
  } catch {
    return false;
  }
}
