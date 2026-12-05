export type TimerMode =
  | "stopwatch"
  | "pomodoro"
  | "countdown"
  | "short-break"
  | "long-break"
  | "clock";

export type LegacyTimerMode = "clock" | "unlimited" | "focus" | "short";

export type TimerDisplayStyle = "minimal" | "circular" | "flip" | "typography";

export interface PomodoroConfig {
  work: number;
  shortBreak: number;
  longBreak: number;
  cyclesBeforeLongBreak: number;
  autoTransitionBreaks: boolean;
  autoTransitionFocus: boolean;
}

export interface FocusPreset {
  id: string;
  name: string;
  mode: Exclude<TimerMode, "clock" | "short-break" | "long-break">;
  focusMinutes: number;
  shortBreakMinutes: number;
  longBreakMinutes: number;
  cyclesBeforeLongBreak: number;
  subject?: string;
  isDefault?: boolean;
}

export interface StudySession {
  id: string | number;
  name: string;
  subject: string;
  duration: number;
  startedAt?: string;
  endedAt?: string;
  timestamp: string;
  timezone?: string;
  dailyDurations?: Record<string, number>;
  storageVersion?: number;
  taskId?: string | null;
  subjectId?: string | null;
  notes?: string;
  mode?: TimerMode;
  presetId?: string | null;
  isManual?: boolean;
  __storageId?: string;
}

export type TaskPriority = "low" | "medium" | "high" | "urgent";
export type RecurrenceRule = "none" | "daily" | "weekdays" | "weekly" | "monthly";

export interface Subtask {
  id: string;
  title: string;
  completed: boolean;
}

export interface StudyTask {
  id: string;
  title: string;
  description: string;
  notes: string;
  subject: string;
  subjectId: string | null;
  priority: TaskPriority;
  estimatedMinutes: number;
  actualSeconds: number;
  dueDate: string | null;
  scheduledDate: string | null;
  scheduledStartTime: string | null;
  scheduledDurationMinutes: number | null;
  subtasks: Subtask[];
  completed: boolean;
  completedAt: number | null;
  recurrence: RecurrenceRule;
  order: number;
  dateKey?: string;
  targetSeconds?: number;
  carryAllowed?: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface Subject {
  id: string;
  name: string;
  color: string;
  icon: string;
  description: string;
  weeklyGoalHours: number;
  archived: boolean;
  createdAt: number;
  updatedAt: number;
}

export type TopicDifficulty = "easy" | "medium" | "hard";

export interface SyllabusTopic {
  id: string;
  title: string;
  subjectId: string | null;
  difficulty: TopicDifficulty;
  completed: boolean;
  estimatedHours: number;
  revisionDates: string[];
  lastReviewedAt: string | null;
  intervalDays: number;
}

export interface Exam {
  id: string;
  name: string;
  examDate: string;
  subjectIds: string[];
  subjectNames: string[];
  targetHours: number;
  notes: string;
  topics: SyllabusTopic[];
  spacedRepetitionEnabled: boolean;
  createdAt: number;
  updatedAt: number;
}

export type WallpaperCategory =
  | "All"
  | "Cozy rooms"
  | "Libraries"
  | "Nature"
  | "Rainy environments"
  | "Café"
  | "Anime"
  | "City"
  | "Mountains"
  | "Space"
  | "Minimal"
  | "Night environments"
  | "Custom";

export type DynamicEnvironmentEffect =
  | "none"
  | "rain"
  | "snow"
  | "clouds"
  | "dust"
  | "firelight";

export interface Wallpaper {
  id: string;
  name: string;
  category: Exclude<WallpaperCategory, "All">;
  tags: Exclude<WallpaperCategory, "All">[];
  src: string;
  accentHex: string;
  secondaryHex: string;
  accentToken: AccentPresetKey;
  isNight: boolean;
  defaultEffect: DynamicEnvironmentEffect;
  isCustom?: boolean;
  createdAt?: number;
}

export type SoundChannelId =
  | "rain"
  | "thunder"
  | "ocean"
  | "forest"
  | "fireplace"
  | "cafe"
  | "wind"
  | "brown-noise"
  | "white-noise"
  | "pink-noise"
  | "keyboard"
  | "night";

export interface SoundMix {
  id: string;
  name: string;
  tracks: Partial<Record<SoundChannelId, number>>;
  masterVolume: number;
  createdAt: number;
}

export interface AudioPreferences {
  tracks: Partial<Record<SoundChannelId, number>>;
  masterVolume: number;
  muted: boolean;
  favorites: SoundChannelId[];
  savedMixes: SoundMix[];
  autoPlayOnFocus: boolean;
  fadeOnSessionEnd: boolean;
  youtubeUrl: string;
}

export type AccentPresetKey =
  | "sage"
  | "sand"
  | "lavender"
  | "slate"
  | "amber"
  | "monochrome";

export type DockItemKey =
  | "atmosphere"
  | "audio"
  | "tasks"
  | "progress"
  | "mini"
  | "fullscreen"
  | "zen"
  | "settings";

export interface UserPreferences {
  lastMode: LegacyTimerMode;
  lastModeV2: TimerMode;
  lastSubject: string;
  lastTaskId: string | null;
  lastDurationMinutes: number;
  wallpaperId: string;
  goalsPaused: boolean;
  soundEnabled: boolean;
  vibrationEnabled: boolean;
  timerNotificationsEnabled: boolean;
  dailyReminderEnabled: boolean;
  dailyReminderTime: string;
  language: string;
  timezone: string;
  dateFormat: "YYYY-MM-DD" | "DD/MM/YYYY" | "MM/DD/YYYY";
  clockFormat: "12h" | "24h";
  defaultLandingPage: "/" | "/planner" | "/insights";
  theme: "atmospheric" | "dark" | "light" | "system";
  adaptiveAccent: boolean;
  manualAccent: AccentPresetKey;
  glassTransparency: "subtle" | "balanced" | "rich";
  wallpaperBrightness: number;
  wallpaperBlur: number;
  overlayOpacity: number;
  dynamicEffect: DynamicEnvironmentEffect;
  autoDayNightWallpaper: boolean;
  dayWallpaperId: string;
  nightWallpaperId: string;
  scheduledWallpaperRotation: boolean;
  timerStyle: TimerDisplayStyle;
  fontPreference: "geist" | "manrope" | "jakarta";
  showProgressWidget: boolean;
  showPlanWidget: boolean;
  visibleDockItems: DockItemKey[];
  zenAutoHideSeconds: number;
  zenClockOnly: boolean;
  zenWallpaperOnly: boolean;
  idleDetectionEnabled: boolean;
  idleDetectionMinutes: number;
  autoSaveSessions: boolean;
  monthlyGoalSeconds: number;
  restDays: number[];
  sessionCompletionAlert: boolean;
  breakCompletionAlert: boolean;
  examRemindersEnabled: boolean;
  revisionRemindersEnabled: boolean;
  notificationSound: boolean;
  reducedMotion: "system" | "reduce" | "full";
  lowPerformanceMode: boolean;
  disableAnimatedWallpapers: boolean;
  disableAdvancedGlass: boolean;
  animationIntensity: "minimal" | "balanced" | "cinematic";
  batteryFriendlyMode: boolean;
  shortcuts: {
    toggleTimer: string;
    resetTimer: string;
    zenMode: string;
    fullscreen: string;
    commandPalette: string;
  };
}

export interface TimerDraft {
  version: number;
  updatedAt: number;
  mode: TimerMode;
  time: number;
  isRunning: boolean;
  isPomodoroMode: boolean;
  pomodoroTime: number;
  countdownDurationSeconds: number;
  countdownRemainingSeconds: number;
  isBreak: boolean;
  isLongBreak: boolean;
  pomodoroCount: number;
  pomodoroFocusElapsed: number;
  pomodoroConfig: PomodoroConfig;
  pomodoroLoop: boolean;
  timerDailyDurations: Record<string, number>;
  activeTaskId: string | null;
  activeSubject: string;
  activeSessionName: string;
  activePresetId: string | null;
  startedEpochMs: number | null;
}

export type SyncStatus = "saved" | "saving" | "local" | "offline" | "error";

export interface CalendarScheduleBlock {
  id: string;
  title: string;
  date: string;
  startTime: string;
  durationMinutes: number;
  subject: string;
  subjectId: string | null;
  color: string;
  kind: "task" | "session" | "exam" | "revision" | "custom";
  taskId?: string | null;
  examId?: string | null;
  completed?: boolean;
}
