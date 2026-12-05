import type {
  AccentPresetKey,
  DockItemKey,
  DynamicEnvironmentEffect,
  LegacyTimerMode,
  TimerDisplayStyle,
  TimerMode,
  UserPreferences,
} from "@/types/study";
import { clamp } from "@/lib/utils";

const PREFERENCE_VERSION = 2;
const VALID_LEGACY_MODES = new Set<LegacyTimerMode>(["clock", "unlimited", "focus", "short"]);
const VALID_V2_MODES = new Set<TimerMode>([
  "stopwatch",
  "pomodoro",
  "countdown",
  "short-break",
  "long-break",
  "clock",
]);
const VALID_ACCENTS = new Set<AccentPresetKey>([
  "sage",
  "sand",
  "lavender",
  "slate",
  "amber",
  "monochrome",
]);
const VALID_EFFECTS = new Set<DynamicEnvironmentEffect>([
  "none",
  "rain",
  "snow",
  "clouds",
  "dust",
  "firelight",
]);
const VALID_TIMER_STYLES = new Set<TimerDisplayStyle>([
  "minimal",
  "circular",
  "flip",
  "typography",
]);
const VALID_DOCK_ITEMS = new Set<DockItemKey>([
  "atmosphere",
  "audio",
  "tasks",
  "progress",
  "mini",
  "fullscreen",
  "zen",
  "settings",
]);
const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;

export const DEFAULT_PREFERENCES: UserPreferences = {
  lastMode: "unlimited",
  lastModeV2: "stopwatch",
  lastSubject: "",
  lastTaskId: null,
  lastDurationMinutes: 25,
  wallpaperId: "classic",
  goalsPaused: false,
  soundEnabled: false,
  vibrationEnabled: false,
  timerNotificationsEnabled: false,
  dailyReminderEnabled: false,
  dailyReminderTime: "18:00",
  language: "en",
  timezone:
    typeof Intl !== "undefined" ? Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC" : "UTC",
  dateFormat: "YYYY-MM-DD",
  clockFormat: "12h",
  defaultLandingPage: "/",
  theme: "atmospheric",
  adaptiveAccent: true,
  manualAccent: "sage",
  glassTransparency: "balanced",
  wallpaperBrightness: 88,
  wallpaperBlur: 0,
  overlayOpacity: 42,
  dynamicEffect: "none",
  autoDayNightWallpaper: false,
  dayWallpaperId: "amber-library",
  nightWallpaperId: "blue-hour",
  scheduledWallpaperRotation: false,
  timerStyle: "minimal",
  fontPreference: "geist",
  showProgressWidget: true,
  showPlanWidget: true,
  visibleDockItems: [
    "atmosphere",
    "audio",
    "tasks",
    "progress",
    "mini",
    "fullscreen",
    "zen",
    "settings",
  ],
  zenAutoHideSeconds: 5,
  zenClockOnly: false,
  zenWallpaperOnly: false,
  idleDetectionEnabled: false,
  idleDetectionMinutes: 10,
  autoSaveSessions: true,
  monthlyGoalSeconds: 80 * 3600,
  restDays: [],
  sessionCompletionAlert: true,
  breakCompletionAlert: true,
  examRemindersEnabled: true,
  revisionRemindersEnabled: true,
  notificationSound: true,
  reducedMotion: "system",
  lowPerformanceMode: false,
  disableAnimatedWallpapers: false,
  disableAdvancedGlass: false,
  animationIntensity: "balanced",
  batteryFriendlyMode: false,
  shortcuts: {
    toggleTimer: "Space",
    resetTimer: "r",
    zenMode: "z",
    fullscreen: "f",
    commandPalette: "k",
  },
};

const boundedText = (value: unknown, maxLength: number, fallback = "") =>
  typeof value === "string" ? value.trim().slice(0, maxLength) : fallback;

export function mapLegacyModeToV2(mode: LegacyTimerMode): TimerMode {
  switch (mode) {
    case "focus":
      return "pomodoro";
    case "short":
      return "short-break";
    case "clock":
      return "clock";
    case "unlimited":
    default:
      return "stopwatch";
  }
}

export function mapV2ModeToLegacy(mode: TimerMode): LegacyTimerMode {
  switch (mode) {
    case "pomodoro":
    case "countdown":
      return "focus";
    case "short-break":
    case "long-break":
      return "short";
    case "clock":
      return "clock";
    case "stopwatch":
    default:
      return "unlimited";
  }
}

export function sanitizePreferences(value: unknown): UserPreferences {
  const source =
    value && typeof value === "object" && !Array.isArray(value)
      ? (value as Partial<UserPreferences>)
      : {};
  const duration = Number(source.lastDurationMinutes);
  const legacyMode = VALID_LEGACY_MODES.has(source.lastMode as LegacyTimerMode)
    ? (source.lastMode as LegacyTimerMode)
    : DEFAULT_PREFERENCES.lastMode;
  const v2Mode = VALID_V2_MODES.has(source.lastModeV2 as TimerMode)
    ? (source.lastModeV2 as TimerMode)
    : mapLegacyModeToV2(legacyMode);

  const dockItems = Array.isArray(source.visibleDockItems)
    ? source.visibleDockItems.filter((item): item is DockItemKey => VALID_DOCK_ITEMS.has(item))
    : DEFAULT_PREFERENCES.visibleDockItems;

  const restDays = Array.isArray(source.restDays)
    ? [...new Set(source.restDays.filter((d) => Number.isInteger(d) && d >= 0 && d <= 6))]
    : DEFAULT_PREFERENCES.restDays;

  return {
    ...DEFAULT_PREFERENCES,
    lastMode: legacyMode,
    lastModeV2: v2Mode,
    lastSubject: boundedText(source.lastSubject, 100),
    lastTaskId: typeof source.lastTaskId === "string" ? source.lastTaskId.slice(0, 128) : null,
    lastDurationMinutes:
      Number.isFinite(duration) && duration >= 1 && duration <= 180
        ? Math.round(duration)
        : DEFAULT_PREFERENCES.lastDurationMinutes,
    wallpaperId: boundedText(source.wallpaperId, 80, DEFAULT_PREFERENCES.wallpaperId) || "classic",
    goalsPaused: source.goalsPaused === true,
    soundEnabled: source.soundEnabled === true,
    vibrationEnabled: source.vibrationEnabled === true,
    timerNotificationsEnabled: source.timerNotificationsEnabled === true,
    dailyReminderEnabled: source.dailyReminderEnabled === true,
    dailyReminderTime: TIME_PATTERN.test(source.dailyReminderTime || "")
      ? (source.dailyReminderTime as string)
      : DEFAULT_PREFERENCES.dailyReminderTime,
    language: boundedText(source.language, 16, DEFAULT_PREFERENCES.language) || "en",
    timezone: boundedText(source.timezone, 80, DEFAULT_PREFERENCES.timezone) || DEFAULT_PREFERENCES.timezone,
    dateFormat:
      source.dateFormat === "DD/MM/YYYY" || source.dateFormat === "MM/DD/YYYY"
        ? source.dateFormat
        : "YYYY-MM-DD",
    clockFormat: source.clockFormat === "24h" ? "24h" : "12h",
    defaultLandingPage:
      source.defaultLandingPage === "/planner" || source.defaultLandingPage === "/insights"
        ? source.defaultLandingPage
        : "/",
    theme:
      source.theme === "dark" || source.theme === "light" || source.theme === "system"
        ? source.theme
        : "atmospheric",
    adaptiveAccent: source.adaptiveAccent !== false,
    manualAccent: VALID_ACCENTS.has(source.manualAccent as AccentPresetKey)
      ? (source.manualAccent as AccentPresetKey)
      : DEFAULT_PREFERENCES.manualAccent,
    glassTransparency:
      source.glassTransparency === "subtle" || source.glassTransparency === "rich"
        ? source.glassTransparency
        : "balanced",
    wallpaperBrightness: clamp(Number(source.wallpaperBrightness ?? 88), 25, 120),
    wallpaperBlur: clamp(Number(source.wallpaperBlur ?? 0), 0, 24),
    overlayOpacity: clamp(Number(source.overlayOpacity ?? 42), 0, 85),
    dynamicEffect: VALID_EFFECTS.has(source.dynamicEffect as DynamicEnvironmentEffect)
      ? (source.dynamicEffect as DynamicEnvironmentEffect)
      : "none",
    autoDayNightWallpaper: source.autoDayNightWallpaper === true,
    dayWallpaperId: boundedText(source.dayWallpaperId, 80, DEFAULT_PREFERENCES.dayWallpaperId) || "amber-library",
    nightWallpaperId:
      boundedText(source.nightWallpaperId, 80, DEFAULT_PREFERENCES.nightWallpaperId) || "blue-hour",
    scheduledWallpaperRotation: source.scheduledWallpaperRotation === true,
    timerStyle: VALID_TIMER_STYLES.has(source.timerStyle as TimerDisplayStyle)
      ? (source.timerStyle as TimerDisplayStyle)
      : "minimal",
    fontPreference:
      source.fontPreference === "manrope" || source.fontPreference === "jakarta"
        ? source.fontPreference
        : "geist",
    showProgressWidget: source.showProgressWidget !== false,
    showPlanWidget: source.showPlanWidget !== false,
    visibleDockItems: dockItems.length > 0 ? dockItems : DEFAULT_PREFERENCES.visibleDockItems,
    zenAutoHideSeconds: clamp(Number(source.zenAutoHideSeconds ?? 5), 0, 60),
    zenClockOnly: source.zenClockOnly === true,
    zenWallpaperOnly: source.zenWallpaperOnly === true,
    idleDetectionEnabled: source.idleDetectionEnabled === true,
    idleDetectionMinutes: clamp(Number(source.idleDetectionMinutes ?? 10), 2, 60),
    autoSaveSessions: source.autoSaveSessions !== false,
    monthlyGoalSeconds: clamp(Number(source.monthlyGoalSeconds ?? 80 * 3600), 1800, 744 * 3600),
    restDays,
    sessionCompletionAlert: source.sessionCompletionAlert !== false,
    breakCompletionAlert: source.breakCompletionAlert !== false,
    examRemindersEnabled: source.examRemindersEnabled !== false,
    revisionRemindersEnabled: source.revisionRemindersEnabled !== false,
    notificationSound: source.notificationSound !== false,
    reducedMotion:
      source.reducedMotion === "reduce" || source.reducedMotion === "full"
        ? source.reducedMotion
        : "system",
    lowPerformanceMode: source.lowPerformanceMode === true,
    disableAnimatedWallpapers: source.disableAnimatedWallpapers === true,
    disableAdvancedGlass: source.disableAdvancedGlass === true,
    animationIntensity:
      source.animationIntensity === "minimal" || source.animationIntensity === "cinematic"
        ? source.animationIntensity
        : "balanced",
    batteryFriendlyMode: source.batteryFriendlyMode === true,
    shortcuts: {
      toggleTimer: boundedText(source.shortcuts?.toggleTimer, 16, "Space") || "Space",
      resetTimer: boundedText(source.shortcuts?.resetTimer, 16, "r") || "r",
      zenMode: boundedText(source.shortcuts?.zenMode, 16, "z") || "z",
      fullscreen: boundedText(source.shortcuts?.fullscreen, 16, "f") || "f",
      commandPalette: boundedText(source.shortcuts?.commandPalette, 16, "k") || "k",
    },
  };
}

const keyFor = (uid: string) => `study-stopwatch:preferences:${uid}`;

export function loadPreferences(uid?: string | null, fallback: Partial<UserPreferences> = {}): UserPreferences {
  const effectiveUid = uid || "guest";
  if (typeof window === "undefined") {
    return sanitizePreferences({ ...DEFAULT_PREFERENCES, ...fallback });
  }
  try {
    const stored = localStorage.getItem(keyFor(effectiveUid));
    return sanitizePreferences(
      stored
        ? { ...fallback, ...JSON.parse(stored) }
        : {
            ...DEFAULT_PREFERENCES,
            ...fallback,
          }
    );
  } catch {
    return sanitizePreferences({ ...DEFAULT_PREFERENCES, ...fallback });
  }
}

export function savePreferences(uid: string | null | undefined, preferences: UserPreferences): boolean {
  if (typeof window === "undefined") return false;
  const effectiveUid = uid || "guest";
  try {
    localStorage.setItem(
      keyFor(effectiveUid),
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

export function clearPreferences(uid?: string | null): boolean {
  if (!uid || typeof window === "undefined") return false;
  try {
    localStorage.removeItem(keyFor(uid));
    return true;
  } catch {
    return false;
  }
}
