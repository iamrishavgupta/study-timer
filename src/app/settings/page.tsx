"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  Bell,
  Clock,
  Cpu,
  Database,
  Download,
  LogIn,
  LogOut,
  Palette,
  RotateCcw,
  Target,
  Trash2,
  Upload,
  UserRound,
} from "lucide-react";
import { WorkspaceShell } from "@/components/navigation/WorkspaceShell";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Slider, Switch } from "@/components/ui/switch";
import { SyncIndicator } from "@/components/navigation/SyncIndicator";
import { useStudyStore } from "@/stores/useStudyStore";
import { useAuth } from "@/features/authentication/AuthProvider";
import { useFeedback } from "@/components/feedback/FeedbackProvider";
import { ACCENT_PRESETS } from "@/lib/wallpapers";
import { dateKey } from "@/lib/stats";
import { cn } from "@/lib/utils";
import type { AccentPresetKey, DockItemKey, TimerDisplayStyle } from "@/types/study";

type SettingsSection =
  | "general"
  | "appearance"
  | "timer"
  | "goals"
  | "notifications"
  | "performance"
  | "account"
  | "data";

const SECTION_TABS: Array<{
  id: SettingsSection;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: "general", label: "General", icon: Clock },
  { id: "appearance", label: "Appearance", icon: Palette },
  { id: "timer", label: "Timer", icon: Target },
  { id: "goals", label: "Goals", icon: Target },
  { id: "notifications", label: "Notifications", icon: Bell },
  { id: "performance", label: "Performance", icon: Cpu },
  { id: "account", label: "Account & Sync", icon: UserRound },
  { id: "data", label: "Data & Privacy", icon: Database },
];

const WEEKDAY_NAMES = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export default function SettingsPage() {
  const router = useRouter();
  const feedback = useFeedback();
  const { user, logout, reauthenticateAccount, deleteAccount } = useAuth();

  const isGuest = useStudyStore((s) => s.isGuest);
  const userEmail = useStudyStore((s) => s.userEmail);
  const isOnline = useStudyStore((s) => s.isOnline);
  const subcollectionsAvailable = useStudyStore((s) => s.subcollectionsAvailable);
  const preferences = useStudyStore((s) => s.preferences);
  const setPreference = useStudyStore((s) => s.setPreference);
  const setPreferencesBatch = useStudyStore((s) => s.setPreferencesBatch);
  const pomodoroConfig = useStudyStore((s) => s.pomodoroConfig);
  const updatePomodoroConfig = useStudyStore((s) => s.updatePomodoroConfig);
  const pomodoroLoop = useStudyStore((s) => s.pomodoroLoop);
  const togglePomodoroLoop = useStudyStore((s) => s.togglePomodoroLoop);
  const dailyGoal = useStudyStore((s) => s.dailyGoal);
  const weeklyGoal = useStudyStore((s) => s.weeklyGoal);
  const monthlyGoal = useStudyStore((s) => s.monthlyGoal);
  const setGoals = useStudyStore((s) => s.setGoals);
  const exportBackupJson = useStudyStore((s) => s.exportBackupJson);
  const exportSessionsCsv = useStudyStore((s) => s.exportSessionsCsv);
  const importSessionsJson = useStudyStore((s) => s.importSessionsJson);
  const resetPeriodSessions = useStudyStore((s) => s.resetPeriodSessions);
  const wipeCloudAndLocalForAccountDeletion = useStudyStore(
    (s) => s.wipeCloudAndLocalForAccountDeletion
  );

  const [section, setSection] = React.useState<SettingsSection>("general");
  const importInputRef = React.useRef<HTMLInputElement>(null);

  const requestNotificationPermission = async (
    prefKey: "timerNotificationsEnabled" | "dailyReminderEnabled"
  ) => {
    if (preferences[prefKey]) {
      setPreference(prefKey, false);
      return;
    }
    if (!("Notification" in window)) {
      feedback.warning("Browser notifications are not supported on this device.");
      return;
    }
    const perm = await Notification.requestPermission();
    if (perm === "granted") {
      setPreference(prefKey, true);
      feedback.success("Notifications enabled.");
    } else {
      feedback.warning("Permission not granted; notification toggle stays off.");
    }
  };

  const handleToggleDockItem = (item: DockItemKey) => {
    const exists = preferences.visibleDockItems.includes(item);
    const next = exists
      ? preferences.visibleDockItems.filter((i) => i !== item)
      : [...preferences.visibleDockItems, item];
    if (next.length === 0) return;
    setPreference("visibleDockItems", next);
  };

  const handleToggleRestDay = (dayIndex: number) => {
    const exists = preferences.restDays.includes(dayIndex);
    const next = exists
      ? preferences.restDays.filter((d) => d !== dayIndex)
      : [...preferences.restDays, dayIndex];
    setPreference("restDays", next);
  };

  const handleResetPeriod = async (period: "today" | "week" | "month" | "all", label: string) => {
    const confirmed = await feedback.confirm({
      title: `Reset ${label} study sessions?`,
      message:
        period === "all"
          ? "This permanently deletes all saved study sessions and resets your lifetime baseline. Cannot be undone."
          : `Delete all saved study sessions contributing to ${label}?`,
      confirmLabel: "Delete sessions",
      destructive: true,
    });
    if (!confirmed) return;
    const count = await resetPeriodSessions(period);
    feedback.success(`Deleted ${count} saved session(s).`);
  };

  const handleDeleteAccount = async () => {
    if (!user || isGuest) return;
    if (!isOnline) {
      feedback.warning("Reconnect to the internet before deleting your account.");
      return;
    }
    const confirmed = await feedback.confirm({
      title: "Permanently delete account?",
      message:
        "This removes your Firebase account, cloud study data, and local device caches permanently.",
      confirmLabel: "Continue",
      destructive: true,
    });
    if (!confirmed) return;

    const typed = await feedback.prompt({
      title: "Confirm account deletion",
      message: "Type DELETE in uppercase to confirm.",
      inputLabel: "Confirmation",
      placeholder: "DELETE",
      required: true,
      validate: (val) => val === "DELETE" || "Type DELETE exactly.",
      confirmLabel: "Verify",
      destructive: true,
    });
    if (typed !== "DELETE") return;

    const usesPassword = user.providerData.some((p) => p.providerId === "password");
    const password = usesPassword
      ? await feedback.prompt({
          title: "Verify password",
          message: "Enter your password to authorize account deletion.",
          inputLabel: "Password",
          type: "password",
          required: true,
          confirmLabel: "Delete permanently",
          destructive: true,
        })
      : undefined;
    if (usesPassword && !password) return;

    try {
      await reauthenticateAccount(password || undefined);
    } catch {
      feedback.error("Reauthentication failed. Account was not modified.");
      return;
    }

    const ok = await wipeCloudAndLocalForAccountDeletion(deleteAccount);
    if (ok) {
      router.push("/login");
    } else {
      feedback.error("Account deletion failed; your study data was preserved.");
    }
  };

  const handleExportJson = () => {
    const blob = new Blob([exportBackupJson()], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `study-watch-backup-${dateKey(new Date())}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleExportCsv = () => {
    const blob = new Blob([exportSessionsCsv()], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `study-sessions-${dateKey(new Date())}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImport = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const res = await importSessionsJson(String(reader.result || ""));
        feedback.success(`Imported ${res.added} session(s), skipped ${res.skipped} duplicate(s).`);
      } catch (err) {
        feedback.error((err as Error).message || "Invalid backup file.");
      }
    };
    reader.readAsText(file);
  };

  return (
    <WorkspaceShell
      title="Settings"
      subtitle="Customize your study environment, timers, goals, performance, and data controls."
    >
      <div className="grid gap-5 lg:grid-cols-[14rem_minmax(0,1fr)]">
        {/* Category List */}
        <nav
          aria-label="Settings categories"
          className="glass-panel flex gap-1 overflow-x-auto rounded-2xl p-2 lg:flex-col lg:self-start"
        >
          {SECTION_TABS.map((item) => {
            const Icon = item.icon;
            const active = section === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setSection(item.id)}
                className={cn(
                  "flex shrink-0 cursor-pointer items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium transition-colors",
                  active
                    ? "bg-[var(--sw-accent-tint,rgba(200,230,213,0.16))] text-[var(--sw-accent,#C8E6D5)]"
                    : "text-muted-foreground hover:bg-white/[0.05] hover:text-foreground"
                )}
              >
                <Icon className="size-4 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Active Settings Content */}
        <div className="space-y-4">
          {section === "general" && (
            <Card>
              <CardHeader>
                <CardTitle>General Preferences</CardTitle>
                <CardDescription>Time zone, formatting, and default workspace behavior</CardDescription>
              </CardHeader>
              <CardContent className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="set-tz">Time zone</Label>
                  <Input
                    id="set-tz"
                    value={preferences.timezone}
                    onChange={(e) => setPreference("timezone", e.target.value)}
                    placeholder="Asia/Kolkata"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="set-clock">Clock format</Label>
                  <select
                    id="set-clock"
                    value={preferences.clockFormat}
                    onChange={(e) =>
                      setPreference("clockFormat", e.target.value as "12h" | "24h")
                    }
                    className="h-10 w-full rounded-xl border border-input bg-background px-3 text-sm"
                  >
                    <option value="12h">12-hour (AM/PM)</option>
                    <option value="24h">24-hour</option>
                  </select>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="set-datefmt">Date format</Label>
                  <select
                    id="set-datefmt"
                    value={preferences.dateFormat}
                    onChange={(e) =>
                      setPreference(
                        "dateFormat",
                        e.target.value as "YYYY-MM-DD" | "DD/MM/YYYY" | "MM/DD/YYYY"
                      )
                    }
                    className="h-10 w-full rounded-xl border border-input bg-background px-3 text-sm"
                  >
                    <option value="YYYY-MM-DD">YYYY-MM-DD</option>
                    <option value="DD/MM/YYYY">DD/MM/YYYY</option>
                    <option value="MM/DD/YYYY">MM/DD/YYYY</option>
                  </select>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="set-landing">Default landing route</Label>
                  <select
                    id="set-landing"
                    value={preferences.defaultLandingPage}
                    onChange={(e) =>
                      setPreference(
                        "defaultLandingPage",
                        e.target.value as "/" | "/planner" | "/insights"
                      )
                    }
                    className="h-10 w-full rounded-xl border border-input bg-background px-3 text-sm"
                  >
                    <option value="/">Focus Room (/)</option>
                    <option value="/planner">Study Planner</option>
                    <option value="/insights">Insights Dashboard</option>
                  </select>
                </div>
              </CardContent>
            </Card>
          )}

          {section === "appearance" && (
            <Card>
              <CardHeader>
                <CardTitle>Atmospheric Glass Appearance</CardTitle>
                <CardDescription>Themes, adaptive colors, typography, timer appearance, and dock</CardDescription>
              </CardHeader>
              <CardContent className="space-y-5">
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="set-theme">Theme mode</Label>
                    <select
                      id="set-theme"
                      value={preferences.theme}
                      onChange={(e) =>
                        setPreference(
                          "theme",
                          e.target.value as "atmospheric" | "dark" | "light" | "system"
                        )
                      }
                      className="h-10 w-full rounded-xl border border-input bg-background px-3 text-sm"
                    >
                      <option value="atmospheric">Atmospheric Glass (Recommended)</option>
                      <option value="dark">Deep Obsidian Dark</option>
                      <option value="light">Porcelain Light</option>
                      <option value="system">System Preference</option>
                    </select>
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="set-font">Interface font</Label>
                    <select
                      id="set-font"
                      value={preferences.fontPreference}
                      onChange={(e) =>
                        setPreference(
                          "fontPreference",
                          e.target.value as "geist" | "manrope" | "jakarta"
                        )
                      }
                      className="h-10 w-full rounded-xl border border-input bg-background px-3 text-sm"
                    >
                      <option value="geist">Geist</option>
                      <option value="manrope">Manrope</option>
                      <option value="jakarta">Plus Jakarta Sans</option>
                    </select>
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="set-timer-style">Timer readout style</Label>
                    <select
                      id="set-timer-style"
                      value={preferences.timerStyle}
                      onChange={(e) =>
                        setPreference("timerStyle", e.target.value as TimerDisplayStyle)
                      }
                      className="h-10 w-full rounded-xl border border-input bg-background px-3 text-sm"
                    >
                      <option value="minimal">Minimal Digital</option>
                      <option value="circular">Circular Progress Ring</option>
                      <option value="flip">Split-Flap Glass Tiles</option>
                      <option value="typography">Oversized Typography</option>
                    </select>
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="set-glass">Glass panel density</Label>
                    <select
                      id="set-glass"
                      value={preferences.glassTransparency}
                      onChange={(e) =>
                        setPreference(
                          "glassTransparency",
                          e.target.value as "subtle" | "balanced" | "rich"
                        )
                      }
                      className="h-10 w-full rounded-xl border border-input bg-background px-3 text-sm"
                    >
                      <option value="subtle">Subtle (more wallpaper visible)</option>
                      <option value="balanced">Balanced</option>
                      <option value="rich">Rich (higher contrast)</option>
                    </select>
                  </div>
                </div>

                {/* Adaptive vs manual accent */}
                <div className="space-y-3 rounded-2xl border border-white/10 bg-white/[0.02] p-4">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <p className="text-xs font-medium">Adaptive wallpaper accent colors</p>
                      <p className="text-[11px] text-muted-foreground">
                        Automatically shifts accent tokens to match the active wallpaper
                      </p>
                    </div>
                    <Switch
                      checked={preferences.adaptiveAccent}
                      onCheckedChange={(v) => setPreference("adaptiveAccent", v)}
                    />
                  </div>
                  {!preferences.adaptiveAccent && (
                    <div className="flex flex-wrap gap-2 pt-2">
                      {(Object.keys(ACCENT_PRESETS) as AccentPresetKey[]).map((key) => {
                        const preset = ACCENT_PRESETS[key];
                        const active = preferences.manualAccent === key;
                        return (
                          <button
                            key={key}
                            type="button"
                            onClick={() => setPreference("manualAccent", key)}
                            className={cn(
                              "inline-flex cursor-pointer items-center gap-2 rounded-full border px-3 py-1.5 text-xs",
                              active
                                ? "border-white bg-white/10 font-semibold"
                                : "border-white/10 text-muted-foreground"
                            )}
                          >
                            <span
                              className="size-3 rounded-full"
                              style={{ backgroundColor: preset.primary }}
                            />
                            {preset.label}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Backdrop tuning */}
                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <div className="flex justify-between text-xs">
                      <span>Wallpaper brightness</span>
                      <span className="font-mono">{preferences.wallpaperBrightness}%</span>
                    </div>
                    <Slider
                      value={[preferences.wallpaperBrightness]}
                      min={25}
                      max={120}
                      onValueChange={([v]) => setPreference("wallpaperBrightness", v)}
                    />
                  </div>
                  <div>
                    <div className="flex justify-between text-xs">
                      <span>Overlay contrast scrim</span>
                      <span className="font-mono">{preferences.overlayOpacity}%</span>
                    </div>
                    <Slider
                      value={[preferences.overlayOpacity]}
                      min={0}
                      max={85}
                      onValueChange={([v]) => setPreference("overlayOpacity", v)}
                    />
                  </div>
                </div>

                {/* Dock & widget visibility */}
                <div className="space-y-2.5 border-t border-white/10 pt-4">
                  <p className="text-xs font-medium">Focus workspace widgets &amp; dock items</p>
                  <div className="grid gap-2 sm:grid-cols-2">
                    <div className="flex items-center justify-between rounded-xl border border-white/10 px-3 py-2">
                      <span className="text-xs">Show progress widget</span>
                      <Switch
                        checked={preferences.showProgressWidget}
                        onCheckedChange={(v) => setPreference("showProgressWidget", v)}
                      />
                    </div>
                    <div className="flex items-center justify-between rounded-xl border border-white/10 px-3 py-2">
                      <span className="text-xs">Show Today’s Plan widget</span>
                      <Switch
                        checked={preferences.showPlanWidget}
                        onCheckedChange={(v) => setPreference("showPlanWidget", v)}
                      />
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {(
                      [
                        "atmosphere",
                        "audio",
                        "tasks",
                        "progress",
                        "mini",
                        "fullscreen",
                        "zen",
                        "settings",
                      ] as DockItemKey[]
                    ).map((item) => {
                      const active = preferences.visibleDockItems.includes(item);
                      return (
                        <button
                          key={item}
                          type="button"
                          onClick={() => handleToggleDockItem(item)}
                          className={cn(
                            "cursor-pointer rounded-full border px-3 py-1 text-xs capitalize",
                            active
                              ? "border-[var(--sw-accent,#C8E6D5)]/50 bg-[var(--sw-accent-tint,rgba(200,230,213,0.14))] text-[var(--sw-accent,#C8E6D5)]"
                              : "border-white/10 text-muted-foreground"
                          )}
                        >
                          {item}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </CardContent>
            </Card>
          )}

          {section === "timer" && (
            <Card>
              <CardHeader>
                <CardTitle>Timer, Zen Mode &amp; Shortcuts</CardTitle>
                <CardDescription>Pomodoro rhythm, autosave behavior, and keyboard bindings</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid gap-3 sm:grid-cols-4">
                  <div>
                    <Label className="mb-1 block">Focus (min)</Label>
                    <Input
                      type="number"
                      min={1}
                      max={180}
                      value={pomodoroConfig.work}
                      onChange={(e) => updatePomodoroConfig({ work: Number(e.target.value) || 25 })}
                    />
                  </div>
                  <div>
                    <Label className="mb-1 block">Short break</Label>
                    <Input
                      type="number"
                      min={1}
                      max={60}
                      value={pomodoroConfig.shortBreak}
                      onChange={(e) =>
                        updatePomodoroConfig({ shortBreak: Number(e.target.value) || 5 })
                      }
                    />
                  </div>
                  <div>
                    <Label className="mb-1 block">Long break</Label>
                    <Input
                      type="number"
                      min={1}
                      max={90}
                      value={pomodoroConfig.longBreak}
                      onChange={(e) =>
                        updatePomodoroConfig({ longBreak: Number(e.target.value) || 15 })
                      }
                    />
                  </div>
                  <div>
                    <Label className="mb-1 block">Cycles / long break</Label>
                    <Input
                      type="number"
                      min={1}
                      max={12}
                      value={pomodoroConfig.cyclesBeforeLongBreak}
                      onChange={(e) =>
                        updatePomodoroConfig({
                          cyclesBeforeLongBreak: Number(e.target.value) || 4,
                        })
                      }
                    />
                  </div>
                </div>

                <div className="space-y-2.5">
                  <div className="flex items-center justify-between rounded-xl border border-white/10 p-3">
                    <div>
                      <p className="text-xs font-medium">Auto-transition Pomodoro phases</p>
                      <p className="text-[11px] text-muted-foreground">
                        Automatically advance from focus to break and back
                      </p>
                    </div>
                    <Switch checked={pomodoroLoop} onCheckedChange={togglePomodoroLoop} />
                  </div>
                  <div className="flex items-center justify-between rounded-xl border border-white/10 p-3">
                    <div>
                      <p className="text-xs font-medium">Auto-save completed Pomodoro &amp; countdowns</p>
                      <p className="text-[11px] text-muted-foreground">
                        Saves completed timed sessions automatically with undo option
                      </p>
                    </div>
                    <Switch
                      checked={preferences.autoSaveSessions}
                      onCheckedChange={(v) => setPreference("autoSaveSessions", v)}
                    />
                  </div>
                  <div className="flex items-center justify-between rounded-xl border border-white/10 p-3">
                    <div>
                      <p className="text-xs font-medium">Zen wallpaper-only screensaver</p>
                      <p className="text-[11px] text-muted-foreground">
                        Hide even the timer readout while Zen mode is active
                      </p>
                    </div>
                    <Switch
                      checked={preferences.zenWallpaperOnly}
                      onCheckedChange={(v) => setPreference("zenWallpaperOnly", v)}
                    />
                  </div>
                  <div className="flex items-center justify-between rounded-xl border border-white/10 p-3">
                    <div>
                      <p className="text-xs font-medium">Zen clock-only mode</p>
                      <p className="text-[11px] text-muted-foreground">
                        Display local time only when Zen mode is toggled
                      </p>
                    </div>
                    <Switch
                      checked={preferences.zenClockOnly}
                      onCheckedChange={(v) => setPreference("zenClockOnly", v)}
                    />
                  </div>
                </div>

                <div className="grid gap-3 border-t border-white/10 pt-4 sm:grid-cols-3">
                  <div className="space-y-1.5">
                    <Label htmlFor="set-zen-hide">Auto-hide controls (sec)</Label>
                    <Input
                      id="set-zen-hide"
                      type="number"
                      min={0}
                      max={60}
                      value={preferences.zenAutoHideSeconds}
                      onChange={(e) =>
                        setPreference("zenAutoHideSeconds", Number(e.target.value) || 0)
                      }
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="set-key-zen">Zen mode shortcut</Label>
                    <Input
                      id="set-key-zen"
                      maxLength={1}
                      value={preferences.shortcuts.zenMode}
                      onChange={(e) =>
                        setPreferencesBatch({
                          shortcuts: {
                            ...preferences.shortcuts,
                            zenMode: e.target.value.toLowerCase() || "z",
                          },
                        })
                      }
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="set-key-fs">Fullscreen shortcut</Label>
                    <Input
                      id="set-key-fs"
                      maxLength={1}
                      value={preferences.shortcuts.fullscreen}
                      onChange={(e) =>
                        setPreferencesBatch({
                          shortcuts: {
                            ...preferences.shortcuts,
                            fullscreen: e.target.value.toLowerCase() || "f",
                          },
                        })
                      }
                    />
                  </div>
                </div>
              </CardContent>
            </Card>
          )}

          {section === "goals" && (
            <Card>
              <CardHeader>
                <CardTitle>Study Goals &amp; Rest Days</CardTitle>
                <CardDescription>Flexible, encouraging study targets with zero guilt pressure</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid gap-3 sm:grid-cols-3">
                  <div className="space-y-1.5">
                    <Label htmlFor="goal-daily">Daily target (hours)</Label>
                    <Input
                      id="goal-daily"
                      type="number"
                      min={0.25}
                      max={24}
                      step={0.25}
                      value={dailyGoal / 3600}
                      onChange={(e) => setGoals({ dailyGoal: Number(e.target.value) * 3600 })}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="goal-weekly">Weekly target (hours)</Label>
                    <Input
                      id="goal-weekly"
                      type="number"
                      min={0.5}
                      max={168}
                      step={0.5}
                      value={weeklyGoal / 3600}
                      onChange={(e) => setGoals({ weeklyGoal: Number(e.target.value) * 3600 })}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="goal-monthly">Monthly target (hours)</Label>
                    <Input
                      id="goal-monthly"
                      type="number"
                      min={1}
                      max={744}
                      step={1}
                      value={monthlyGoal / 3600}
                      onChange={(e) => setGoals({ monthlyGoal: Number(e.target.value) * 3600 })}
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <Label>Scheduled rest days</Label>
                  <div className="flex flex-wrap gap-2">
                    {WEEKDAY_NAMES.map((day, idx) => {
                      const active = preferences.restDays.includes(idx);
                      return (
                        <button
                          key={day}
                          type="button"
                          onClick={() => handleToggleRestDay(idx)}
                          className={cn(
                            "cursor-pointer rounded-xl border px-3 py-1.5 text-xs font-medium",
                            active
                              ? "border-[#E7C5A4]/50 bg-[#E7C5A4]/15 text-[#E7C5A4]"
                              : "border-white/10 text-muted-foreground"
                          )}
                        >
                          {day}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="flex items-center justify-between rounded-xl border border-white/10 p-3">
                  <div>
                    <p className="text-xs font-medium">Pause study goals</p>
                    <p className="text-[11px] text-muted-foreground">
                      Take a break without resetting your targets or streak history
                    </p>
                  </div>
                  <Switch
                    checked={preferences.goalsPaused}
                    onCheckedChange={(v) => setPreference("goalsPaused", v)}
                  />
                </div>
              </CardContent>
            </Card>
          )}

          {section === "notifications" && (
            <Card>
              <CardHeader>
                <CardTitle>Notifications &amp; Reminders</CardTitle>
                <CardDescription>
                  Browser alerts run while Study Watch is open; OS-level background timers are subject to browser rules.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="flex items-center justify-between rounded-xl border border-white/10 p-3">
                  <div>
                    <p className="text-xs font-medium">Timer completion notifications</p>
                    <p className="text-[11px] text-muted-foreground">
                      Notify when focus or break phases complete
                    </p>
                  </div>
                  <Switch
                    checked={preferences.timerNotificationsEnabled}
                    onCheckedChange={() =>
                      void requestNotificationPermission("timerNotificationsEnabled")
                    }
                  />
                </div>

                <div className="flex items-center justify-between rounded-xl border border-white/10 p-3">
                  <div>
                    <p className="text-xs font-medium">Daily study reminder</p>
                    <p className="text-[11px] text-muted-foreground">
                      Gentle reminder at your preferred hour while app is open
                    </p>
                  </div>
                  <Switch
                    checked={preferences.dailyReminderEnabled}
                    onCheckedChange={() =>
                      void requestNotificationPermission("dailyReminderEnabled")
                    }
                  />
                </div>

                <div className="max-w-xs space-y-1.5">
                  <Label htmlFor="rem-time">Daily reminder time</Label>
                  <Input
                    id="rem-time"
                    type="time"
                    value={preferences.dailyReminderTime}
                    disabled={!preferences.dailyReminderEnabled}
                    onChange={(e) => setPreference("dailyReminderTime", e.target.value)}
                  />
                </div>

                <div className="flex items-center justify-between rounded-xl border border-white/10 p-3">
                  <div>
                    <p className="text-xs font-medium">Device vibration on phase end</p>
                    <p className="text-[11px] text-muted-foreground">
                      Uses haptic vibration on supported mobile devices
                    </p>
                  </div>
                  <Switch
                    checked={preferences.vibrationEnabled}
                    onCheckedChange={(v) => setPreference("vibrationEnabled", v)}
                  />
                </div>
              </CardContent>
            </Card>
          )}

          {section === "performance" && (
            <Card>
              <CardHeader>
                <CardTitle>Performance &amp; Accessibility</CardTitle>
                <CardDescription>Tune visual effects and motion for battery life or reduced motion</CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="space-y-1.5">
                  <Label htmlFor="set-motion">Motion preference</Label>
                  <select
                    id="set-motion"
                    value={preferences.reducedMotion}
                    onChange={(e) =>
                      setPreference("reducedMotion", e.target.value as "system" | "reduce" | "full")
                    }
                    className="h-10 w-full max-w-xs rounded-xl border border-input bg-background px-3 text-sm"
                  >
                    <option value="system">Follow system prefers-reduced-motion</option>
                    <option value="reduce">Always reduce motion</option>
                    <option value="full">Full animations</option>
                  </select>
                </div>

                <div className="flex items-center justify-between rounded-xl border border-white/10 p-3">
                  <div>
                    <p className="text-xs font-medium">Low-performance / battery-friendly mode</p>
                    <p className="text-[11px] text-muted-foreground">
                      Disables backdrop blur, animated weather overlays, and heavy transitions
                    </p>
                  </div>
                  <Switch
                    checked={preferences.lowPerformanceMode}
                    onCheckedChange={(v) =>
                      setPreferencesBatch({
                        lowPerformanceMode: v,
                        batteryFriendlyMode: v,
                        disableAnimatedWallpapers: v,
                        disableAdvancedGlass: v,
                      })
                    }
                  />
                </div>

                <div className="flex items-center justify-between rounded-xl border border-white/10 p-3">
                  <div>
                    <p className="text-xs font-medium">Disable animated environment overlays</p>
                    <p className="text-[11px] text-muted-foreground">
                      Keep static high-resolution wallpapers without rain, snow, or dust particles
                    </p>
                  </div>
                  <Switch
                    checked={preferences.disableAnimatedWallpapers}
                    onCheckedChange={(v) => setPreference("disableAnimatedWallpapers", v)}
                  />
                </div>
              </CardContent>
            </Card>
          )}

          {section === "account" && (
            <Card>
              <CardHeader>
                <CardTitle>Account &amp; Cloud Sync</CardTitle>
                <CardDescription>Manage authentication and inspect synchronization status</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/10 bg-white/[0.03] p-4">
                  <div>
                    <p className="text-xs text-muted-foreground">
                      {isGuest ? "Current mode" : "Signed in as"}
                    </p>
                    <p className="mt-0.5 text-sm font-semibold">
                      {isGuest ? "Guest Mode (Local Storage + IndexedDB)" : userEmail || "Account"}
                    </p>
                  </div>
                  <SyncIndicator />
                </div>

                {!isGuest && !subcollectionsAvailable && (
                  <p className="rounded-xl border border-[#E7C5A4]/30 bg-[#E7C5A4]/10 p-3 text-xs text-[#E7C5A4]">
                    Using compatible document fallback for Tasks, Subjects, and Exams because updated Firestore subcollection rules have not yet been deployed to this project. Deploy <code>firestore.rules</code> to enable dedicated subcollections.
                  </p>
                )}

                <div className="flex flex-wrap gap-2">
                  {isGuest ? (
                    <Button asChild>
                      <Link href="/login">
                        <LogIn className="size-4" />
                        Sign in / Create account
                      </Link>
                    </Button>
                  ) : (
                    <Button
                      variant="outline"
                      onClick={async () => {
                        await logout();
                        router.push("/login");
                      }}
                    >
                      <LogOut className="size-4" />
                      Sign out
                    </Button>
                  )}
                </div>
              </CardContent>
            </Card>
          )}

          {section === "data" && (
            <div className="space-y-4">
              <Card>
                <CardHeader>
                  <CardTitle>Backups, Export &amp; Import</CardTitle>
                  <CardDescription>
                    Your study data stays under your control. Exports include sessions, tasks, subjects, exams, and preferences.
                  </CardDescription>
                </CardHeader>
                <CardContent className="flex flex-wrap gap-2">
                  <Button variant="outline" onClick={handleExportJson}>
                    <Download className="size-4" />
                    Export JSON backup
                  </Button>
                  <Button variant="outline" onClick={handleExportCsv}>
                    <Download className="size-4" />
                    Export CSV
                  </Button>
                  <Button variant="outline" onClick={() => importInputRef.current?.click()}>
                    <Upload className="size-4" />
                    Import JSON backup
                  </Button>
                  <input
                    ref={importInputRef}
                    type="file"
                    accept="application/json,.json"
                    onChange={handleImport}
                    className="hidden"
                  />
                </CardContent>
              </Card>

              <Card className="border-destructive/30">
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-destructive">
                    <AlertTriangle className="size-4" />
                    Danger Zone
                  </CardTitle>
                  <CardDescription>
                    Irreversible actions that permanently erase study history or delete your account.
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="flex flex-wrap gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => void handleResetPeriod("today", "today's")}
                    >
                      <RotateCcw className="size-3.5" />
                      Clear today
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => void handleResetPeriod("week", "this week's")}
                    >
                      <RotateCcw className="size-3.5" />
                      Clear this week
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => void handleResetPeriod("month", "this month's")}
                    >
                      <RotateCcw className="size-3.5" />
                      Clear this month
                    </Button>
                    <Button
                      size="sm"
                      variant="destructive"
                      onClick={() => void handleResetPeriod("all", "all")}
                    >
                      <Trash2 className="size-3.5" />
                      Delete all history
                    </Button>
                  </div>

                  {!isGuest && (
                    <div className="border-t border-white/10 pt-4">
                      <Button
                        variant="destructive"
                        onClick={handleDeleteAccount}
                        disabled={!isOnline}
                      >
                        <Trash2 className="size-4" />
                        Delete account and all cloud data
                      </Button>
                    </div>
                  )}
                </CardContent>
              </Card>
            </div>
          )}
        </div>
      </div>
    </WorkspaceShell>
  );
}
