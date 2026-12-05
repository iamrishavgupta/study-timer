import type { FocusPreset } from "@/types/study";

export const DEFAULT_FOCUS_PRESETS: FocusPreset[] = [
  {
    id: "classic-pomodoro",
    name: "Classic Pomodoro",
    mode: "pomodoro",
    focusMinutes: 25,
    shortBreakMinutes: 5,
    longBreakMinutes: 15,
    cyclesBeforeLongBreak: 4,
    isDefault: true,
  },
  {
    id: "deep-focus",
    name: "Deep Focus",
    mode: "pomodoro",
    focusMinutes: 50,
    shortBreakMinutes: 10,
    longBreakMinutes: 20,
    cyclesBeforeLongBreak: 3,
    isDefault: true,
  },
  {
    id: "extended-focus",
    name: "Extended Focus",
    mode: "pomodoro",
    focusMinutes: 90,
    shortBreakMinutes: 15,
    longBreakMinutes: 30,
    cyclesBeforeLongBreak: 2,
    isDefault: true,
  },
  {
    id: "reading",
    name: "Reading",
    mode: "countdown",
    focusMinutes: 25,
    shortBreakMinutes: 5,
    longBreakMinutes: 15,
    cyclesBeforeLongBreak: 4,
    subject: "Reading",
    isDefault: true,
  },
  {
    id: "coding",
    name: "Coding",
    mode: "countdown",
    focusMinutes: 90,
    shortBreakMinutes: 15,
    longBreakMinutes: 25,
    cyclesBeforeLongBreak: 2,
    subject: "Coding",
    isDefault: true,
  },
  {
    id: "exam-revision",
    name: "Exam Revision",
    mode: "pomodoro",
    focusMinutes: 45,
    shortBreakMinutes: 10,
    longBreakMinutes: 20,
    cyclesBeforeLongBreak: 3,
    subject: "Revision",
    isDefault: true,
  },
];

const PRESETS_KEY_PREFIX = "study-watch:presets:";

export function loadLocalPresets(uid?: string | null): FocusPreset[] {
  if (typeof window === "undefined") return DEFAULT_FOCUS_PRESETS;
  const key = `${PRESETS_KEY_PREFIX}${uid || "guest"}`;
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return DEFAULT_FOCUS_PRESETS;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : DEFAULT_FOCUS_PRESETS;
  } catch {
    return DEFAULT_FOCUS_PRESETS;
  }
}

export function saveLocalPresets(uid: string | null | undefined, presets: FocusPreset[]): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(`${PRESETS_KEY_PREFIX}${uid || "guest"}`, JSON.stringify(presets));
  } catch {
    // Ignore storage limits.
  }
}
