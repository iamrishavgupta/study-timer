"use client";

import * as React from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Check, Plus, Trash2, CheckCircle2, Sparkles } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input, Textarea } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { useStudyStore } from "@/stores/useStudyStore";
import { useUiStore } from "@/stores/useUiStore";
import { formatDuration } from "@/lib/stats";
import { cn } from "@/lib/utils";

const manualSessionFormSchema = z.object({
  name: z.string().trim().min(1, "Enter a session name").max(200),
  subject: z.string().trim().max(100),
  durationMinutes: z.coerce.number().min(1, "At least 1 minute").max(1440),
  dateLocal: z.string().min(1),
  notes: z.string().max(2000),
});

type ManualSessionValues = z.infer<typeof manualSessionFormSchema>;

export function SaveSessionDialog() {
  const open = useUiStore((s) => s.saveDialogOpen);
  const setOpen = useUiStore((s) => s.setSaveDialogOpen);

  const sessionName = useStudyStore((s) => s.sessionName);
  const sessionSubject = useStudyStore((s) => s.sessionSubject);
  const setSessionName = useStudyStore((s) => s.setSessionName);
  const setSessionSubject = useStudyStore((s) => s.setSessionSubject);
  const activeTaskId = useStudyStore((s) => s.activeTaskId);
  const tasks = useStudyStore((s) => s.tasks);
  const subjects = useStudyStore((s) => s.subjects);
  const toggleTaskComplete = useStudyStore((s) => s.toggleTaskComplete);
  const clearActiveTask = useStudyStore((s) => s.clearActiveTask);
  const saveCurrentSession = useStudyStore((s) => s.saveCurrentSession);
  const isSaving = useStudyStore((s) => s.isSavingSession);

  const [notes, setNotes] = React.useState("");
  const [markTaskDone, setMarkTaskDone] = React.useState(false);

  const activeTask = activeTaskId ? tasks.find((t) => t.id === activeTaskId) : undefined;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const saved = await saveCurrentSession({
      name: sessionName,
      subject: sessionSubject,
      notes,
    });
    if (saved) {
      if (activeTask && markTaskDone && !activeTask.completed) {
        toggleTaskComplete(activeTask.id);
        clearActiveTask();
      }
      setNotes("");
      setMarkTaskDone(false);
      setOpen(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Finish &amp; save study session</DialogTitle>
          <DialogDescription>
            Record your progress with an optional subject and study notes.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="save-session-name">Session title</Label>
            <Input
              id="save-session-name"
              value={sessionName}
              onChange={(e) => setSessionName(e.target.value)}
              placeholder="e.g. Organic chemistry reactions"
              maxLength={200}
              autoFocus
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="save-session-subject">Subject</Label>
            <Input
              id="save-session-subject"
              value={sessionSubject}
              onChange={(e) => setSessionSubject(e.target.value)}
              placeholder="e.g. Chemistry"
              list="save-subject-options"
              maxLength={100}
            />
            <datalist id="save-subject-options">
              {subjects
                .filter((s) => !s.archived)
                .map((s) => (
                  <option key={s.id} value={s.name} />
                ))}
            </datalist>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="save-session-notes">Notes (optional)</Label>
            <Textarea
              id="save-session-notes"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Key takeaways, pages covered, or next steps…"
              maxLength={2000}
            />
          </div>

          {activeTask && !activeTask.completed && (
            <div className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-white/[0.03] px-3.5 py-2.5">
              <div className="min-w-0">
                <p className="truncate text-xs font-medium text-foreground">
                  Mark task complete: {activeTask.title}
                </p>
              </div>
              <Switch
                checked={markTaskDone}
                onCheckedChange={setMarkTaskDone}
                aria-label="Mark linked task complete"
              />
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={isSaving}>
              <Check className="size-4" />
              {isSaving ? "Saving…" : "Save session"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function PresetsAndTimerDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const presets = useStudyStore((s) => s.presets);
  const applyPreset = useStudyStore((s) => s.applyPreset);
  const savePreset = useStudyStore((s) => s.savePreset);
  const deletePreset = useStudyStore((s) => s.deletePreset);
  const pomodoroConfig = useStudyStore((s) => s.pomodoroConfig);
  const updatePomodoroConfig = useStudyStore((s) => s.updatePomodoroConfig);
  const pomodoroLoop = useStudyStore((s) => s.pomodoroLoop);
  const togglePomodoroLoop = useStudyStore((s) => s.togglePomodoroLoop);
  const mode = useStudyStore((s) => s.mode);
  const countdownDurationSeconds = useStudyStore((s) => s.countdownDurationSeconds);
  const setCountdownMinutes = useStudyStore((s) => s.setCountdownMinutes);

  const [newName, setNewName] = React.useState("");
  const [newMinutes, setNewMinutes] = React.useState(45);
  const [newBreak, setNewBreak] = React.useState(10);

  const handleCreatePreset = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    savePreset({
      name: newName.trim().slice(0, 60),
      mode: "pomodoro",
      focusMinutes: newMinutes,
      shortBreakMinutes: newBreak,
      longBreakMinutes: Math.max(newBreak * 2, 15),
      cyclesBeforeLongBreak: 4,
    });
    setNewName("");
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle>Focus presets &amp; timer rhythm</DialogTitle>
          <DialogDescription>
            Choose a curated session preset or customize Pomodoro intervals and countdowns.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-5">
          {/* Curated & Custom Presets */}
          <div className="space-y-2.5">
            <p className="text-xs font-medium text-muted-foreground">Presets</p>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {presets.map((preset) => (
                <div
                  key={preset.id}
                  className="flex items-center justify-between gap-2 rounded-xl border border-white/10 bg-white/[0.03] p-2.5 transition-colors hover:border-white/20"
                >
                  <button
                    type="button"
                    onClick={() => {
                      applyPreset(preset);
                      onOpenChange(false);
                    }}
                    className="min-w-0 flex-1 cursor-pointer text-left"
                  >
                    <p className="truncate text-xs font-semibold text-foreground">{preset.name}</p>
                    <p className="text-[11px] text-muted-foreground">
                      {preset.mode === "pomodoro"
                        ? `${preset.focusMinutes}m focus · ${preset.shortBreakMinutes}m break`
                        : `${preset.focusMinutes}m countdown`}
                    </p>
                  </button>
                  {!preset.isDefault && (
                    <button
                      type="button"
                      onClick={() => deletePreset(preset.id)}
                      className="inline-flex size-7 cursor-pointer items-center justify-center rounded-lg text-muted-foreground hover:bg-destructive/15 hover:text-destructive"
                      aria-label={`Delete ${preset.name}`}
                    >
                      <Trash2 className="size-3.5" />
                    </button>
                  )}
                </div>
              ))}
            </div>

            <form onSubmit={handleCreatePreset} className="grid grid-cols-[1fr_4.5rem_4.5rem_auto] gap-2 pt-1">
              <Input
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="New preset name…"
                className="h-9 text-xs"
              />
              <Input
                type="number"
                min={1}
                max={180}
                value={newMinutes}
                onChange={(e) => setNewMinutes(Number(e.target.value) || 25)}
                className="h-9 text-center font-mono text-xs"
                title="Focus minutes"
              />
              <Input
                type="number"
                min={1}
                max={60}
                value={newBreak}
                onChange={(e) => setNewBreak(Number(e.target.value) || 5)}
                className="h-9 text-center font-mono text-xs"
                title="Break minutes"
              />
              <Button type="submit" size="sm" variant="secondary">
                <Plus className="size-3.5" />
                Save
              </Button>
            </form>
          </div>

          {/* Pomodoro Intervals */}
          <div className="space-y-3 border-t border-white/10 pt-4">
            <p className="text-xs font-medium text-muted-foreground">Pomodoro intervals (minutes)</p>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div>
                <Label className="mb-1 block">Focus</Label>
                <Input
                  type="number"
                  min={1}
                  max={180}
                  value={pomodoroConfig.work}
                  onChange={(e) => updatePomodoroConfig({ work: Number(e.target.value) || 25 })}
                  className="font-mono"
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
                  className="font-mono"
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
                  className="font-mono"
                />
              </div>
              <div>
                <Label className="mb-1 block">Cycles</Label>
                <Input
                  type="number"
                  min={1}
                  max={12}
                  value={pomodoroConfig.cyclesBeforeLongBreak}
                  onChange={(e) =>
                    updatePomodoroConfig({ cyclesBeforeLongBreak: Number(e.target.value) || 4 })
                  }
                  className="font-mono"
                />
              </div>
            </div>

            <div className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-white/[0.02] px-3.5 py-2.5">
              <div>
                <p className="text-xs font-medium">Automatic cycle transitions</p>
                <p className="text-[11px] text-muted-foreground">
                  Continue automatically between focus and break phases
                </p>
              </div>
              <Switch
                checked={pomodoroLoop}
                onCheckedChange={togglePomodoroLoop}
                aria-label="Automatic cycle transitions"
              />
            </div>
          </div>

          {/* Custom Countdown duration */}
          {mode === "countdown" && (
            <div className="space-y-2 border-t border-white/10 pt-4">
              <Label>Custom countdown duration (minutes)</Label>
              <div className="flex flex-wrap gap-2">
                {[15, 25, 45, 60, 90, 120].map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setCountdownMinutes(m)}
                    className={cn(
                      "cursor-pointer rounded-lg border px-3 py-1.5 font-mono text-xs",
                      Math.round(countdownDurationSeconds / 60) === m
                        ? "border-[var(--sw-accent,#C8E6D5)] bg-[var(--sw-accent-tint,rgba(200,230,213,0.16))] text-[var(--sw-accent,#C8E6D5)]"
                        : "border-white/10 bg-white/[0.03] text-muted-foreground hover:text-foreground"
                    )}
                  >
                    {m}m
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

export function ManualSessionDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const addManualSession = useStudyStore((s) => s.addManualSession);
  const subjects = useStudyStore((s) => s.subjects);

  const defaultLocal = React.useMemo(() => {
    const d = new Date();
    const offset = d.getTimezoneOffset() * 60000;
    return new Date(d.getTime() - offset).toISOString().slice(0, 16);
  }, []);

  const form = useForm<ManualSessionValues>({
    resolver: zodResolver(manualSessionFormSchema) as never,
    defaultValues: {
      name: "",
      subject: "",
      durationMinutes: 30,
      dateLocal: defaultLocal,
      notes: "",
    },
  });

  const onSubmit = async (values: ManualSessionValues) => {
    await addManualSession({
      name: values.name,
      subject: values.subject,
      durationMinutes: values.durationMinutes,
      dateIso: new Date(values.dateLocal).toISOString(),
      notes: values.notes,
    });
    form.reset();
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Log manual study time</DialogTitle>
          <DialogDescription>
            Record offline reading, lectures, or study sessions completed away from your screen.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="manual-name">Session title</Label>
            <Input
              id="manual-name"
              placeholder="e.g. Textbook Chapter 4"
              {...form.register("name")}
            />
            {form.formState.errors.name && (
              <p className="text-xs text-destructive">{form.formState.errors.name.message}</p>
            )}
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="manual-subject">Subject</Label>
              <Input
                id="manual-subject"
                list="manual-subject-list"
                placeholder="e.g. Biology"
                {...form.register("subject")}
              />
              <datalist id="manual-subject-list">
                {subjects.map((s) => (
                  <option key={s.id} value={s.name} />
                ))}
              </datalist>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="manual-duration">Duration (minutes)</Label>
              <Input
                id="manual-duration"
                type="number"
                min={1}
                max={1440}
                {...form.register("durationMinutes")}
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="manual-date">Completed at</Label>
            <Input
              id="manual-date"
              type="datetime-local"
              {...form.register("dateLocal")}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="manual-notes">Notes (optional)</Label>
            <Textarea
              id="manual-notes"
              placeholder="Topics reviewed…"
              {...form.register("notes")}
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit">Add study time</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function SessionCompletionCard() {
  const summary = useStudyStore((s) => s.lastCompletedSummary);
  const dismiss = useStudyStore((s) => s.dismissCompletedSummary);
  const undo = useStudyStore((s) => s.undoLastSavedSession);

  if (!summary) return null;

  return (
    <div className="glass-panel-elevated fixed bottom-24 left-1/2 z-40 flex w-[min(26rem,calc(100vw-2rem))] -translate-x-1/2 items-center justify-between gap-3 rounded-2xl border-[var(--sw-accent,#C8E6D5)]/35 p-4 shadow-2xl">
      <div className="flex min-w-0 items-center gap-3">
        <div className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-[var(--sw-accent-tint,rgba(200,230,213,0.16))] text-[var(--sw-accent,#C8E6D5)]">
          <Sparkles className="size-4" />
        </div>
        <div className="min-w-0">
          <p className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
            <CheckCircle2 className="size-3.5 text-[var(--sw-accent,#C8E6D5)]" />
            <span className="truncate">{summary.session.name}</span>
          </p>
          <p className="truncate text-[11px] text-muted-foreground">
            {formatDuration(summary.session.duration)} saved
            {summary.session.subject ? ` · ${summary.session.subject}` : ""}
          </p>
        </div>
      </div>
      <div className="flex shrink-0 items-center gap-1.5">
        <Button size="sm" variant="ghost" onClick={() => void undo()}>
          Undo
        </Button>
        <Button size="sm" variant="secondary" onClick={dismiss}>
          Done
        </Button>
      </div>
    </div>
  );
}
