"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Command } from "cmdk";
import { AnimatePresence, motion } from "motion/react";
import {
  BarChart3,
  BookOpen,
  Calendar,
  CheckCircle2,
  Clock,
  EyeOff,
  GraduationCap,
  Headphones,
  History,
  Image as ImageIcon,
  ListTodo,
  Maximize2,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Save,
  Search,
  Settings,
  Sparkles,
  Timer,
} from "lucide-react";
import { useUiStore } from "@/stores/useUiStore";
import { useStudyStore } from "@/stores/useStudyStore";
import { useAudioStore } from "@/stores/useAudioStore";
import { WALLPAPERS } from "@/lib/wallpapers";

export function CommandPalette() {
  const router = useRouter();
  const open = useUiStore((s) => s.commandPaletteOpen);
  const setOpen = useUiStore((s) => s.setCommandPaletteOpen);
  const toggleZenMode = useUiStore((s) => s.toggleZenMode);

  const isRunning = useStudyStore((s) => s.isRunning);
  const startTimer = useStudyStore((s) => s.startTimer);
  const pauseTimer = useStudyStore((s) => s.pauseTimer);
  const resetTimer = useStudyStore((s) => s.resetTimer);
  const saveCurrentSession = useStudyStore((s) => s.saveCurrentSession);
  const setMode = useStudyStore((s) => s.setMode);
  const presets = useStudyStore((s) => s.presets);
  const applyPreset = useStudyStore((s) => s.applyPreset);
  const tasks = useStudyStore((s) => s.tasks);
  const selectTaskForTimer = useStudyStore((s) => s.selectTaskForTimer);
  const subjects = useStudyStore((s) => s.subjects);
  const setSessionSubject = useStudyStore((s) => s.setSessionSubject);
  const setWallpaper = useStudyStore((s) => s.setWallpaper);
  const addTask = useStudyStore((s) => s.addTask);

  const isAnyPlaying = useAudioStore((s) => s.isAnyPlaying);
  const stopAll = useAudioStore((s) => s.stopAll);
  const toggleTrack = useAudioStore((s) => s.toggleTrack);

  const [query, setQuery] = React.useState("");

  const closePalette = React.useCallback(() => {
    setQuery("");
    setOpen(false);
  }, [setOpen]);

  const runAndClose = (fn: () => void) => {
    fn();
    closePalette();
  };

  const pendingTasks = tasks.filter((t) => !t.completed).slice(0, 8);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="fixed inset-0 z-[90] flex items-start justify-center bg-black/65 px-4 pt-[12vh] backdrop-blur-sm"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.14 }}
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) closePalette();
          }}
        >
          <motion.div
            initial={{ opacity: 0, y: -12, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -8, scale: 0.97 }}
            transition={{ type: "spring", stiffness: 380, damping: 30 }}
            className="glass-panel-elevated w-full max-w-xl overflow-hidden rounded-2xl shadow-2xl"
          >
            <Command
              label="Study Watch command palette"
              className="flex flex-col text-foreground"
              onKeyDown={(e) => {
                if (e.key === "Escape") closePalette();
              }}
            >
              <div className="flex items-center gap-3 border-b border-white/10 px-4 py-3">
                <Search className="size-4 text-muted-foreground" />
                <Command.Input
                  autoFocus
                  value={query}
                  onValueChange={setQuery}
                  placeholder="Type a command, task, subject, preset, or route…"
                  className="w-full bg-transparent text-sm text-foreground placeholder:text-muted-foreground outline-none"
                />
                <kbd className="hidden rounded-md border border-white/15 bg-white/[0.06] px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground sm:inline-block">
                  ESC
                </kbd>
              </div>

              <Command.List className="max-h-[60vh] overflow-y-auto p-2">
                <Command.Empty className="py-10 text-center text-xs text-muted-foreground">
                  No matching commands.
                </Command.Empty>

                {query.trim().length > 1 && (
                  <Command.Group
                    heading="Quick create"
                    className="px-2 py-1.5 text-[11px] font-medium text-muted-foreground"
                  >
                    <CommandItem
                      icon={<Plus className="size-4" />}
                      label={`Create task "${query.trim()}"`}
                      onSelect={() =>
                        runAndClose(() => {
                          const created = addTask({ title: query.trim() });
                          selectTaskForTimer(created);
                        })
                      }
                    />
                  </Command.Group>
                )}

                <Command.Group
                  heading="Timer & Focus"
                  className="px-2 py-1.5 text-[11px] font-medium text-muted-foreground"
                >
                  <CommandItem
                    icon={isRunning ? <Pause className="size-4" /> : <Play className="size-4" />}
                    label={isRunning ? "Pause timer" : "Start focus session"}
                    shortcut="Space"
                    onSelect={() => runAndClose(() => (isRunning ? pauseTimer() : startTimer()))}
                  />
                  <CommandItem
                    icon={<Save className="size-4" />}
                    label="Finish & save current session"
                    onSelect={() => runAndClose(() => void saveCurrentSession())}
                  />
                  <CommandItem
                    icon={<RotateCcw className="size-4" />}
                    label="Reset timer"
                    shortcut="R"
                    onSelect={() => runAndClose(() => void resetTimer())}
                  />
                  <CommandItem
                    icon={<Timer className="size-4" />}
                    label="Switch to Stopwatch mode"
                    onSelect={() => runAndClose(() => setMode("stopwatch"))}
                  />
                  <CommandItem
                    icon={<Clock className="size-4" />}
                    label="Switch to Clock mode"
                    onSelect={() => runAndClose(() => setMode("clock"))}
                  />
                  <CommandItem
                    icon={<EyeOff className="size-4" />}
                    label="Toggle Zen mode"
                    shortcut="Z"
                    onSelect={() =>
                      runAndClose(() => {
                        router.push("/");
                        toggleZenMode();
                      })
                    }
                  />
                  <CommandItem
                    icon={<Maximize2 className="size-4" />}
                    label="Toggle browser fullscreen"
                    shortcut="F"
                    onSelect={() =>
                      runAndClose(() => {
                        if (document.fullscreenElement) {
                          document.exitFullscreen().catch(() => {});
                        } else {
                          document.documentElement.requestFullscreen().catch(() => {});
                        }
                      })
                    }
                  />
                  <CommandItem
                    icon={<Headphones className="size-4" />}
                    label={isAnyPlaying ? "Mute / stop ambient audio" : "Play ambient rain"}
                    onSelect={() =>
                      runAndClose(() => (isAnyPlaying ? stopAll() : toggleTrack("rain")))
                    }
                  />
                </Command.Group>

                <Command.Group
                  heading="Navigation"
                  className="px-2 py-1.5 text-[11px] font-medium text-muted-foreground"
                >
                  <CommandItem
                    icon={<Sparkles className="size-4" />}
                    label="Open Focus Room"
                    onSelect={() => runAndClose(() => router.push("/"))}
                  />
                  <CommandItem
                    icon={<ListTodo className="size-4" />}
                    label="Open Study Planner"
                    onSelect={() => runAndClose(() => router.push("/planner"))}
                  />
                  <CommandItem
                    icon={<Calendar className="size-4" />}
                    label="Open Study Calendar"
                    onSelect={() => runAndClose(() => router.push("/calendar"))}
                  />
                  <CommandItem
                    icon={<BookOpen className="size-4" />}
                    label="Open Subjects"
                    onSelect={() => runAndClose(() => router.push("/subjects"))}
                  />
                  <CommandItem
                    icon={<BarChart3 className="size-4" />}
                    label="Open Insights & Analytics"
                    onSelect={() => runAndClose(() => router.push("/insights"))}
                  />
                  <CommandItem
                    icon={<History className="size-4" />}
                    label="Open Session History"
                    onSelect={() => runAndClose(() => router.push("/sessions"))}
                  />
                  <CommandItem
                    icon={<GraduationCap className="size-4" />}
                    label="Open Exam Preparation"
                    onSelect={() => runAndClose(() => router.push("/exams"))}
                  />
                  <CommandItem
                    icon={<ImageIcon className="size-4" />}
                    label="Open Atmosphere Studio"
                    onSelect={() => runAndClose(() => router.push("/atmosphere"))}
                  />
                  <CommandItem
                    icon={<Settings className="size-4" />}
                    label="Open Settings"
                    onSelect={() => runAndClose(() => router.push("/settings"))}
                  />
                </Command.Group>

                <Command.Group
                  heading="Focus Presets"
                  className="px-2 py-1.5 text-[11px] font-medium text-muted-foreground"
                >
                  {presets.map((preset) => (
                    <CommandItem
                      key={preset.id}
                      icon={<Timer className="size-4 text-[var(--sw-accent,#C8E6D5)]" />}
                      label={`Preset: ${preset.name} (${preset.focusMinutes}m)`}
                      onSelect={() =>
                        runAndClose(() => {
                          applyPreset(preset);
                          router.push("/");
                        })
                      }
                    />
                  ))}
                </Command.Group>

                {pendingTasks.length > 0 && (
                  <Command.Group
                    heading="Focus on Task"
                    className="px-2 py-1.5 text-[11px] font-medium text-muted-foreground"
                  >
                    {pendingTasks.map((task) => (
                      <CommandItem
                        key={task.id}
                        icon={<CheckCircle2 className="size-4 text-[#E7C5A4]" />}
                        label={`Task: ${task.title}${task.subject ? ` · ${task.subject}` : ""}`}
                        onSelect={() =>
                          runAndClose(() => {
                            selectTaskForTimer(task);
                            router.push("/");
                          })
                        }
                      />
                    ))}
                  </Command.Group>
                )}

                {subjects.filter((s) => !s.archived).length > 0 && (
                  <Command.Group
                    heading="Switch Subject"
                    className="px-2 py-1.5 text-[11px] font-medium text-muted-foreground"
                  >
                    {subjects
                      .filter((s) => !s.archived)
                      .map((subject) => (
                        <CommandItem
                          key={subject.id}
                          icon={
                            <span
                              className="inline-block size-3 rounded-full"
                              style={{ backgroundColor: subject.color }}
                            />
                          }
                          label={`Subject: ${subject.name}`}
                          onSelect={() => runAndClose(() => setSessionSubject(subject.name))}
                        />
                      ))}
                  </Command.Group>
                )}

                <Command.Group
                  heading="Atmospheres"
                  className="px-2 py-1.5 text-[11px] font-medium text-muted-foreground"
                >
                  {WALLPAPERS.slice(0, 8).map((wp) => (
                    <CommandItem
                      key={wp.id}
                      icon={<ImageIcon className="size-4 text-[#B8ADE3]" />}
                      label={`Wallpaper: ${wp.name} (${wp.category})`}
                      onSelect={() => runAndClose(() => setWallpaper(wp.id))}
                    />
                  ))}
                </Command.Group>
              </Command.List>
            </Command>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

function CommandItem({
  icon,
  label,
  shortcut,
  onSelect,
}: {
  icon: React.ReactNode;
  label: string;
  shortcut?: string;
  onSelect: () => void;
}) {
  return (
    <Command.Item
      onSelect={onSelect}
      className="flex cursor-pointer items-center gap-3 rounded-xl px-3 py-2.5 text-sm text-foreground/90 outline-none aria-selected:bg-white/[0.09] aria-selected:text-white"
    >
      <span className="shrink-0 text-muted-foreground">{icon}</span>
      <span className="min-w-0 flex-1 truncate">{label}</span>
      {shortcut && (
        <kbd className="rounded-md border border-white/15 bg-white/[0.06] px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
          {shortcut}
        </kbd>
      )}
    </Command.Item>
  );
}
