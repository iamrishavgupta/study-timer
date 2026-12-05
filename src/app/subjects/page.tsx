"use client";

import * as React from "react";
import Link from "next/link";
import {
  Archive,
  ArrowRight,
  Atom,
  BookOpen,
  Brain,
  Calculator,
  Code2,
  FlaskConical,
  Globe,
  Languages,
  Music,
  PenTool,
  Plus,
  Scale,
  Trash2,
} from "lucide-react";
import { WorkspaceShell } from "@/components/navigation/WorkspaceShell";
import { Button } from "@/components/ui/button";
import { Input, Textarea } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useStudyStore } from "@/stores/useStudyStore";
import { SUBJECT_COLOR_POOL } from "@/features/migrations/dataMigrations";
import { formatDuration, sumWeekSessions } from "@/lib/stats";
import { cn } from "@/lib/utils";
import type { Subject } from "@/types/study";

export const SUBJECT_ICONS: Array<{ name: string; icon: React.ComponentType<{ className?: string }> }> = [
  { name: "BookOpen", icon: BookOpen },
  { name: "Calculator", icon: Calculator },
  { name: "Code2", icon: Code2 },
  { name: "FlaskConical", icon: FlaskConical },
  { name: "Atom", icon: Atom },
  { name: "Brain", icon: Brain },
  { name: "Globe", icon: Globe },
  { name: "Languages", icon: Languages },
  { name: "PenTool", icon: PenTool },
  { name: "Scale", icon: Scale },
  { name: "Music", icon: Music },
];

export function SubjectIconGlyph({ name, className }: { name: string; className?: string }) {
  const found = SUBJECT_ICONS.find((item) => item.name === name);
  const Icon = found ? found.icon : BookOpen;
  return <Icon className={className} />;
}

export default function SubjectsPage() {
  const subjects = useStudyStore((s) => s.subjects);
  const sessions = useStudyStore((s) => s.sessions);
  const tasks = useStudyStore((s) => s.tasks);
  const addSubject = useStudyStore((s) => s.addSubject);
  const updateSubject = useStudyStore((s) => s.updateSubject);
  const deleteSubject = useStudyStore((s) => s.deleteSubject);

  const [showArchived, setShowArchived] = React.useState(false);
  const [dialogOpen, setDialogOpen] = React.useState(false);
  const [name, setName] = React.useState("");
  const [description, setDescription] = React.useState("");
  const [color, setColor] = React.useState(SUBJECT_COLOR_POOL[0]);
  const [icon, setIcon] = React.useState("BookOpen");
  const [weeklyGoalHours, setWeeklyGoalHours] = React.useState(5);

  const visibleSubjects = React.useMemo(
    () => subjects.filter((s) => (showArchived ? s.archived : !s.archived)),
    [subjects, showArchived]
  );

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    addSubject({
      name: name.trim().slice(0, 100),
      description: description.trim().slice(0, 500),
      color,
      icon,
      weeklyGoalHours: Math.max(0.5, Math.min(168, weeklyGoalHours)),
      archived: false,
    });
    setName("");
    setDescription("");
    setDialogOpen(false);
  };

  return (
    <WorkspaceShell
      title="Subjects"
      subtitle="Organize courses, set subject-level weekly targets, and review progress per discipline."
      actions={
        <div className="flex items-center gap-2">
          <Button
            size="sm"
            variant="outline"
            onClick={() => setShowArchived((v) => !v)}
          >
            <Archive className="size-3.5" />
            {showArchived ? "Active" : "Archived"}
          </Button>
          <Button size="sm" onClick={() => setDialogOpen(true)}>
            <Plus className="size-4" />
            Add subject
          </Button>
        </div>
      }
    >
      {visibleSubjects.length === 0 ? (
        <EmptyState
          icon={<BookOpen className="size-5" />}
          title={showArchived ? "No archived subjects" : "No subjects created yet"}
          description="Create subjects to color-code your calendar, filter analytics, and track weekly targets per course."
          action={
            !showArchived && (
              <Button size="sm" onClick={() => setDialogOpen(true)}>
                <Plus className="size-4" />
                Create first subject
              </Button>
            )
          }
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {visibleSubjects.map((subject: Subject) => {
            const subjSessions = sessions.filter(
              (s) => s.subject.trim().toLowerCase() === subject.name.trim().toLowerCase()
            );
            const totalSeconds = subjSessions.reduce((sum, s) => sum + s.duration, 0);
            const weekSeconds = sumWeekSessions(subjSessions);
            const subjTasks = tasks.filter(
              (t) =>
                t.subjectId === subject.id ||
                t.subject.trim().toLowerCase() === subject.name.trim().toLowerCase()
            );
            const pendingCount = subjTasks.filter((t) => !t.completed).length;
            const goalSecs = subject.weeklyGoalHours * 3600;
            const pct = goalSecs > 0 ? Math.min(100, Math.round((weekSeconds / goalSecs) * 100)) : 0;

            return (
              <div
                key={subject.id}
                className="glass-panel flex flex-col justify-between gap-4 rounded-2xl p-5"
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div
                        className="flex size-10 shrink-0 items-center justify-center rounded-xl text-[#090C0F]"
                        style={{ backgroundColor: subject.color }}
                      >
                        <SubjectIconGlyph name={subject.icon} className="size-5" />
                      </div>
                      <div className="min-w-0">
                        <h3 className="truncate text-base font-semibold text-foreground">
                          {subject.name}
                        </h3>
                        <p className="text-xs text-muted-foreground">
                          {subjSessions.length} session{subjSessions.length === 1 ? "" : "s"} ·{" "}
                          {pendingCount} pending task{pendingCount === 1 ? "" : "s"}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-1">
                      <Button
                        size="icon-sm"
                        variant="ghost"
                        onClick={() => updateSubject(subject.id, { archived: !subject.archived })}
                        aria-label={subject.archived ? "Restore subject" : "Archive subject"}
                        title={subject.archived ? "Restore" : "Archive"}
                      >
                        <Archive className="size-3.5" />
                      </Button>
                      <Button
                        size="icon-sm"
                        variant="ghost"
                        onClick={() => deleteSubject(subject.id)}
                        className="hover:text-destructive"
                        aria-label={`Delete ${subject.name}`}
                      >
                        <Trash2 className="size-3.5" />
                      </Button>
                    </div>
                  </div>

                  {subject.description && (
                    <p className="mt-3 line-clamp-2 text-xs text-muted-foreground">
                      {subject.description}
                    </p>
                  )}

                  <div className="mt-4 space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-muted-foreground">Weekly target</span>
                      <span className="font-mono tabular-nums text-foreground">
                        {formatDuration(weekSeconds)} / {subject.weeklyGoalHours}h
                      </span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                      <div
                        className="h-full rounded-full transition-[width] duration-300"
                        style={{ width: `${pct}%`, backgroundColor: subject.color }}
                      />
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-between border-t border-white/10 pt-3">
                  <Badge variant="subtle">Total: {formatDuration(totalSeconds)}</Badge>
                  <Link
                    href={`/subjects/${subject.id}`}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--sw-accent,#C8E6D5)] hover:underline"
                  >
                    <span>Details</span>
                    <ArrowRight className="size-3.5" />
                  </Link>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Create subject</DialogTitle>
            <DialogDescription>
              Customize color, icon, and weekly target hours.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleCreate} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="subj-name">Subject name</Label>
              <Input
                id="subj-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Linear Algebra"
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="subj-goal">Weekly target (hours)</Label>
              <Input
                id="subj-goal"
                type="number"
                min={0.5}
                max={168}
                step={0.5}
                value={weeklyGoalHours}
                onChange={(e) => setWeeklyGoalHours(Number(e.target.value) || 5)}
              />
            </div>

            <div className="space-y-1.5">
              <Label>Color accent</Label>
              <div className="flex flex-wrap gap-2">
                {SUBJECT_COLOR_POOL.map((hex) => (
                  <button
                    key={hex}
                    type="button"
                    onClick={() => setColor(hex)}
                    className={cn(
                      "size-7 cursor-pointer rounded-full border-2 transition-transform",
                      color === hex ? "scale-110 border-white" : "border-transparent"
                    )}
                    style={{ backgroundColor: hex }}
                    aria-label={`Select color ${hex}`}
                  />
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <Label>Icon</Label>
              <div className="flex flex-wrap gap-2">
                {SUBJECT_ICONS.map(({ name: iconName, icon: Icon }) => (
                  <button
                    key={iconName}
                    type="button"
                    onClick={() => setIcon(iconName)}
                    className={cn(
                      "inline-flex size-9 cursor-pointer items-center justify-center rounded-xl border",
                      icon === iconName
                        ? "border-[var(--sw-accent,#C8E6D5)] bg-[var(--sw-accent-tint,rgba(200,230,213,0.16))] text-[var(--sw-accent,#C8E6D5)]"
                        : "border-white/10 bg-white/[0.03] text-muted-foreground"
                    )}
                    aria-label={iconName}
                  >
                    <Icon className="size-4" />
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="subj-desc">Description (optional)</Label>
              <Textarea
                id="subj-desc"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Syllabus focus, instructor, or textbook notes…"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="ghost" onClick={() => setDialogOpen(false)}>
                Cancel
              </Button>
              <Button type="submit">Create subject</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </WorkspaceShell>
  );
}
