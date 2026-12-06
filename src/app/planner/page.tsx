"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  arrayMove,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import {
  Calendar,
  CheckCircle2,
  Circle,
  Copy,
  GripVertical,
  ListTodo,
  Pencil,
  Play,
  Plus,
  Repeat,
  Search,
  Trash2,
  X,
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
import { dateKey, formatDuration } from "@/lib/stats";
import { cn, createId } from "@/lib/utils";
import type { RecurrenceRule, StudyTask, Subtask, TaskPriority } from "@/types/study";

type PlannerTab = "today" | "upcoming" | "inbox" | "overdue" | "completed" | "weekly";

const PRIORITY_BADGE: Record<TaskPriority, { label: string; variant: "subtle" | "default" | "warning" | "danger" }> = {
  low: { label: "Low", variant: "subtle" },
  medium: { label: "Medium", variant: "default" },
  high: { label: "High", variant: "warning" },
  urgent: { label: "Urgent", variant: "danger" },
};

const taskFormSchema = z.object({
  title: z.string().trim().min(1, "Task title is required").max(240),
  subject: z.string().trim().max(100),
  description: z.string().max(2000),
  notes: z.string().max(5000),
  estimatedMinutes: z.coerce.number().min(1).max(1440),
  priority: z.enum(["low", "medium", "high", "urgent"]),
  dueDate: z.string(),
  scheduledDate: z.string(),
  scheduledStartTime: z.string(),
  recurrence: z.enum(["none", "daily", "weekdays", "weekly", "monthly"]),
});

type TaskFormValues = z.infer<typeof taskFormSchema>;

export default function PlannerPage() {
  const router = useRouter();
  const tasks = useStudyStore((s) => s.tasks);
  const subjects = useStudyStore((s) => s.subjects);
  const addTask = useStudyStore((s) => s.addTask);
  const updateTask = useStudyStore((s) => s.updateTask);
  const toggleTaskComplete = useStudyStore((s) => s.toggleTaskComplete);
  const duplicateTask = useStudyStore((s) => s.duplicateTask);
  const deleteTask = useStudyStore((s) => s.deleteTask);
  const reorderTasks = useStudyStore((s) => s.reorderTasks);
  const carryOverdueTasks = useStudyStore((s) => s.carryOverdueTasks);
  const selectTaskForTimer = useStudyStore((s) => s.selectTaskForTimer);

  const [tab, setTab] = React.useState<PlannerTab>("today");
  const [search, setSearch] = React.useState("");
  const [subjectFilter, setSubjectFilter] = React.useState("all");
  const [quickTitle, setQuickTitle] = React.useState("");
  const [quickSubject, setQuickSubject] = React.useState("");
  const [quickMinutes, setQuickMinutes] = React.useState(25);
  const [editingTask, setEditingTask] = React.useState<StudyTask | null>(null);
  const [editorOpen, setEditorOpen] = React.useState(false);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  const today = dateKey(new Date());

  const counts = React.useMemo(() => {
    return {
      today: tasks.filter((t) => !t.completed && t.dueDate === today).length,
      upcoming: tasks.filter((t) => !t.completed && t.dueDate && t.dueDate > today).length,
      inbox: tasks.filter((t) => !t.completed && !t.dueDate).length,
      overdue: tasks.filter((t) => !t.completed && t.dueDate && t.dueDate < today).length,
      completed: tasks.filter((t) => t.completed).length,
    };
  }, [tasks, today]);

  const filteredTasks = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    return tasks
      .filter((t) => {
        if (tab === "today" && (t.completed || t.dueDate !== today)) return false;
        if (tab === "upcoming" && (t.completed || !t.dueDate || t.dueDate <= today)) return false;
        if (tab === "inbox" && (t.completed || t.dueDate !== null)) return false;
        if (tab === "overdue" && (t.completed || !t.dueDate || t.dueDate >= today)) return false;
        if (tab === "completed" && !t.completed) return false;
        if (tab === "weekly" && t.completed) return false;

        if (subjectFilter !== "all" && (t.subject || "Untagged") !== subjectFilter) return false;
        if (
          q &&
          !t.title.toLowerCase().includes(q) &&
          !(t.subject || "").toLowerCase().includes(q) &&
          !(t.description || "").toLowerCase().includes(q)
        ) {
          return false;
        }
        return true;
      })
      .sort((a, b) => a.order - b.order);
  }, [tasks, tab, today, subjectFilter, search]);

  const weekDays = React.useMemo(() => {
    const base = new Date();
    const diff = (base.getDay() + 6) % 7;
    const monday = new Date(base);
    monday.setDate(base.getDate() - diff);
    return Array.from({ length: 7 }, (_, i) => {
      const d = new Date(monday);
      d.setDate(monday.getDate() + i);
      return {
        key: dateKey(d),
        label: d.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" }),
      };
    });
  }, []);

  const handleQuickAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickTitle.trim()) return;
    addTask({
      title: quickTitle.trim(),
      subject: quickSubject.trim(),
      estimatedMinutes: quickMinutes,
      dueDate: tab === "inbox" ? null : today,
    });
    setQuickTitle("");
  };

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const oldIndex = filteredTasks.findIndex((t) => t.id === active.id);
    const newIndex = filteredTasks.findIndex((t) => t.id === over.id);
    if (oldIndex < 0 || newIndex < 0) return;
    const reorderedSubset = arrayMove(filteredTasks, oldIndex, newIndex).map((t) => t.id);
    const remainingIds = tasks
      .filter((t) => !reorderedSubset.includes(t.id))
      .map((t) => t.id);
    reorderTasks([...reorderedSubset, ...remainingIds]);
  };

  const openNewEditor = () => {
    setEditingTask(null);
    setEditorOpen(true);
  };

  const openEditEditor = (task: StudyTask) => {
    setEditingTask(task);
    setEditorOpen(true);
  };

  const handleStartFocus = (task: StudyTask) => {
    selectTaskForTimer(task);
    router.push("/");
  };

  return (
    <WorkspaceShell
      title="Study Planner"
      subtitle="Organize tasks, estimate study blocks, and start focused sessions directly from any plan."
      actions={
        <Button size="sm" onClick={openNewEditor}>
          <Plus className="size-4" />
          New detailed task
        </Button>
      }
    >
      <div className="space-y-5">
        {/* Quick Add Bar */}
        <form
          onSubmit={handleQuickAdd}
          className="glass-panel flex flex-col gap-2.5 rounded-2xl p-3 sm:flex-row sm:items-center"
        >
          <Input
            value={quickTitle}
            onChange={(e) => setQuickTitle(e.target.value)}
            placeholder="Quick add a study task…"
            className="flex-1"
            aria-label="Quick add task title"
          />
          <Input
            value={quickSubject}
            onChange={(e) => setQuickSubject(e.target.value)}
            list="planner-subject-list"
            placeholder="Subject"
            className="sm:w-40"
            aria-label="Quick add subject"
          />
          <datalist id="planner-subject-list">
            {subjects.map((s) => (
              <option key={s.id} value={s.name} />
            ))}
          </datalist>
          <div className="flex flex-wrap items-center gap-2">
            <Input
              type="number"
              min={5}
              max={480}
              value={quickMinutes}
              onChange={(e) => setQuickMinutes(Number(e.target.value) || 25)}
              className="w-20 text-center font-mono"
              aria-label="Estimated minutes"
            />
            <span className="text-xs text-muted-foreground">min</span>
            <Button type="submit" className="ml-auto sm:ml-0" disabled={!quickTitle.trim()}>
              <Plus className="size-4" />
              Add
            </Button>
          </div>
        </form>

        {/* Tabs & Search */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                ["today", "Today", counts.today],
                ["upcoming", "Upcoming", counts.upcoming],
                ["inbox", "Inbox", counts.inbox],
                ["overdue", "Overdue", counts.overdue],
                ["weekly", "Weekly Plan", undefined],
                ["completed", "Completed", counts.completed],
              ] as Array<[PlannerTab, string, number | undefined]>
            ).map(([key, label, count]) => (
              <button
                key={key}
                type="button"
                onClick={() => setTab(key)}
                className={cn(
                  "inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-medium transition-colors",
                  tab === key
                    ? "border-[var(--sw-accent,#C8E6D5)]/45 bg-[var(--sw-accent,#C8E6D5)] text-[#090C0F]"
                    : "border-white/10 bg-white/[0.03] text-muted-foreground hover:text-foreground"
                )}
              >
                <span>{label}</span>
                {count !== undefined && (
                  <span
                    className={cn(
                      "rounded-full px-1.5 py-0.5 font-mono text-[10px]",
                      tab === key ? "bg-black/15" : "bg-white/10"
                    )}
                  >
                    {count}
                  </span>
                )}
              </button>
            ))}
          </div>

          <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
            <div className="relative min-w-0 flex-1 sm:flex-initial">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search tasks…"
                className="h-9 w-full pl-8 text-xs sm:w-48"
              />
            </div>
            <select
              value={subjectFilter}
              onChange={(e) => setSubjectFilter(e.target.value)}
              aria-label="Filter tasks by subject"
              className="h-9 rounded-xl border border-input bg-background px-3 text-xs text-foreground outline-none"
            >
              <option value="all">All subjects</option>
              {subjects.map((s) => (
                <option key={s.id} value={s.name}>
                  {s.name}
                </option>
              ))}
              <option value="Untagged">Untagged</option>
            </select>
          </div>
        </div>

        {tab === "overdue" && counts.overdue > 0 && (
          <div className="glass-panel flex flex-wrap items-center justify-between gap-3 rounded-2xl border-[#E7C5A4]/30 px-4 py-3">
            <p className="text-xs text-[#E7C5A4]">
              You have {counts.overdue} unfinished task(s) from earlier dates.
            </p>
            <Button size="sm" variant="secondary" onClick={carryOverdueTasks}>
              Reschedule all to Today
            </Button>
          </div>
        )}

        {/* Weekly Planning Grid OR Sortable List */}
        {tab === "weekly" ? (
          <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7">
            {weekDays.map((day) => {
              const dayTasks = filteredTasks.filter((t) => t.dueDate === day.key);
              const totalEst = dayTasks.reduce((sum, t) => sum + t.estimatedMinutes, 0);
              return (
                <div key={day.key} className="glass-panel flex flex-col gap-3 rounded-2xl p-3.5">
                  <div className="flex items-center justify-between border-b border-white/10 pb-2">
                    <span className="text-xs font-semibold text-foreground">{day.label}</span>
                    <span className="font-mono text-[10px] text-muted-foreground">
                      {totalEst}m
                    </span>
                  </div>
                  <div className="flex-1 space-y-2">
                    {dayTasks.length === 0 ? (
                      <p className="py-4 text-center text-[11px] text-muted-foreground">
                        Open day
                      </p>
                    ) : (
                      dayTasks.map((t) => (
                        <div
                          key={t.id}
                          className="rounded-xl border border-white/10 bg-white/[0.03] p-2.5"
                        >
                          <p className="text-xs font-medium text-foreground">{t.title}</p>
                          <div className="mt-1.5 flex items-center justify-between text-[10px] text-muted-foreground">
                            <span>{t.subject || "General"}</span>
                            <button
                              type="button"
                              onClick={() => handleStartFocus(t)}
                              className="inline-flex cursor-pointer items-center gap-1 text-[var(--sw-accent,#C8E6D5)] hover:underline"
                            >
                              <Play className="size-2.5 fill-current" />
                              Start
                            </button>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const title = window.prompt(`Add task for ${day.label}:`);
                      if (title?.trim()) {
                        addTask({ title: title.trim(), dueDate: day.key, scheduledDate: day.key });
                      }
                    }}
                    className="inline-flex cursor-pointer items-center justify-center gap-1 rounded-xl border border-dashed border-white/15 py-1.5 text-[11px] text-muted-foreground hover:border-white/30 hover:text-foreground"
                  >
                    <Plus className="size-3" /> Add
                  </button>
                </div>
              );
            })}
          </div>
        ) : filteredTasks.length === 0 ? (
          <EmptyState
            icon={<ListTodo className="size-5" />}
            title={`No ${tab} tasks`}
            description="Create a task above to track estimated vs actual focus time and stay organized."
            action={
              <Button size="sm" variant="secondary" onClick={openNewEditor}>
                <Plus className="size-4" />
                Create task
              </Button>
            }
          />
        ) : (
          <DndContext
            sensors={sensors}
            collisionDetection={closestCenter}
            onDragEnd={handleDragEnd}
          >
            <SortableContext
              items={filteredTasks.map((t) => t.id)}
              strategy={verticalListSortingStrategy}
            >
              <div className="space-y-2.5">
                {filteredTasks.map((task) => (
                  <SortableTaskRow
                    key={task.id}
                    task={task}
                    onToggleComplete={() => toggleTaskComplete(task.id)}
                    onStartFocus={() => handleStartFocus(task)}
                    onEdit={() => openEditEditor(task)}
                    onDuplicate={() => duplicateTask(task.id)}
                    onDelete={() => deleteTask(task.id)}
                  />
                ))}
              </div>
            </SortableContext>
          </DndContext>
        )}
      </div>

      <TaskEditorDialog
        key={`${editingTask?.id || "new"}-${editorOpen ? "open" : "closed"}`}
        open={editorOpen}
        onOpenChange={setEditorOpen}
        task={editingTask}
        subjects={subjects.map((s) => s.name)}
        onSave={(values, subtasks) => {
          if (editingTask) {
            updateTask(editingTask.id, {
              ...values,
              dueDate: values.dueDate || null,
              scheduledDate: values.scheduledDate || null,
              scheduledStartTime: values.scheduledStartTime || null,
              subtasks,
            });
          } else {
            addTask({
              ...values,
              dueDate: values.dueDate || null,
              scheduledDate: values.scheduledDate || null,
              scheduledStartTime: values.scheduledStartTime || null,
              subtasks,
            });
          }
        }}
      />
    </WorkspaceShell>
  );
}

function SortableTaskRow({
  task,
  onToggleComplete,
  onStartFocus,
  onEdit,
  onDuplicate,
  onDelete,
}: {
  task: StudyTask;
  onToggleComplete: () => void;
  onStartFocus: () => void;
  onEdit: () => void;
  onDuplicate: () => void;
  onDelete: () => void;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: task.id,
  });

  const style: React.CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  const estSeconds = task.estimatedMinutes * 60;
  const pct = estSeconds > 0 ? Math.min(100, Math.round((task.actualSeconds / estSeconds) * 100)) : 0;
  const doneSubtasks = task.subtasks.filter((st) => st.completed).length;
  const badge = PRIORITY_BADGE[task.priority];

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={cn(
        "glass-panel flex flex-wrap items-center gap-3 rounded-2xl p-3.5 transition-colors sm:flex-nowrap",
        isDragging && "z-20 opacity-80 ring-2 ring-[var(--sw-accent,#C8E6D5)]"
      )}
    >
      <button
        type="button"
        {...attributes}
        {...listeners}
        className="cursor-grab touch-none text-muted-foreground/50 hover:text-foreground active:cursor-grabbing"
        aria-label={`Reorder ${task.title}`}
      >
        <GripVertical className="size-4" />
      </button>

      <button
        type="button"
        onClick={onToggleComplete}
        className="shrink-0 cursor-pointer text-muted-foreground hover:text-[var(--sw-accent,#C8E6D5)]"
        aria-label={task.completed ? `Mark ${task.title} incomplete` : `Complete ${task.title}`}
      >
        {task.completed ? (
          <CheckCircle2 className="size-5 text-[var(--sw-accent,#C8E6D5)]" />
        ) : (
          <Circle className="size-5" />
        )}
      </button>

      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <p
            className={cn(
              "text-sm font-medium",
              task.completed ? "text-muted-foreground line-through" : "text-foreground"
            )}
          >
            {task.title}
          </p>
          {task.subject && <Badge variant="accent">{task.subject}</Badge>}
          <Badge variant={badge.variant}>{badge.label}</Badge>
          {task.recurrence !== "none" && (
            <Badge variant="subtle">
              <Repeat className="size-3" />
              {task.recurrence}
            </Badge>
          )}
        </div>

        {task.description && (
          <p className="mt-1 line-clamp-1 text-xs text-muted-foreground">{task.description}</p>
        )}

        <div className="mt-2 flex flex-wrap items-center gap-3 text-[11px] text-muted-foreground">
          {task.dueDate && (
            <span className="inline-flex items-center gap-1">
              <Calendar className="size-3" />
              {task.dueDate}
              {task.scheduledStartTime ? ` · ${task.scheduledStartTime}` : ""}
            </span>
          )}
          <span className="font-mono tabular-nums">
            {formatDuration(task.actualSeconds)} logged / {task.estimatedMinutes}m est ({pct}%)
          </span>
          {task.subtasks.length > 0 && (
            <span>
              Subtasks {doneSubtasks}/{task.subtasks.length}
            </span>
          )}
        </div>
      </div>

      <div className="flex basis-full items-center justify-end gap-1 sm:basis-auto sm:shrink-0 sm:justify-start">
        {!task.completed && (
          <Button size="sm" variant="secondary" onClick={onStartFocus}>
            <Play className="size-3.5 fill-current" />
            Focus
          </Button>
        )}
        <Button size="icon-sm" variant="ghost" onClick={onEdit} aria-label="Edit task">
          <Pencil className="size-3.5" />
        </Button>
        <Button size="icon-sm" variant="ghost" onClick={onDuplicate} aria-label="Duplicate task">
          <Copy className="size-3.5" />
        </Button>
        <Button
          size="icon-sm"
          variant="ghost"
          onClick={onDelete}
          className="hover:text-destructive"
          aria-label="Delete task"
        >
          <Trash2 className="size-3.5" />
        </Button>
      </div>
    </div>
  );
}

function TaskEditorDialog({
  open,
  onOpenChange,
  task,
  subjects,
  onSave,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  task: StudyTask | null;
  subjects: string[];
  onSave: (values: TaskFormValues, subtasks: Subtask[]) => void;
}) {
  const [subtasks, setSubtasks] = React.useState<Subtask[]>(() => task?.subtasks || []);
  const [newSubtask, setNewSubtask] = React.useState("");

  const form = useForm<TaskFormValues>({
    resolver: zodResolver(taskFormSchema) as never,
    defaultValues: task
      ? {
          title: task.title,
          subject: task.subject,
          description: task.description,
          notes: task.notes,
          estimatedMinutes: task.estimatedMinutes,
          priority: task.priority,
          dueDate: task.dueDate || "",
          scheduledDate: task.scheduledDate || "",
          scheduledStartTime: task.scheduledStartTime || "",
          recurrence: task.recurrence,
        }
      : {
          title: "",
          subject: "",
          description: "",
          notes: "",
          estimatedMinutes: 25,
          priority: "medium",
          dueDate: dateKey(new Date()),
          scheduledDate: dateKey(new Date()),
          scheduledStartTime: "",
          recurrence: "none",
        },
  });

  const addSubtaskItem = () => {
    if (!newSubtask.trim()) return;
    setSubtasks((prev) => [
      ...prev,
      { id: createId("sub"), title: newSubtask.trim(), completed: false },
    ]);
    setNewSubtask("");
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle>{task ? "Edit study task" : "Create detailed task"}</DialogTitle>
          <DialogDescription>
            Schedule study blocks, attach subtasks, and configure recurrence.
          </DialogDescription>
        </DialogHeader>

        <form
          onSubmit={form.handleSubmit((values) => {
            onSave(values, subtasks);
            onOpenChange(false);
          })}
          className="space-y-4"
        >
          <div className="space-y-1.5">
            <Label htmlFor="task-title">Title</Label>
            <Input id="task-title" {...form.register("title")} placeholder="Solve 20 calculus integrals" />
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label htmlFor="task-subject">Subject</Label>
              <Input id="task-subject" list="task-editor-subjects" {...form.register("subject")} />
              <datalist id="task-editor-subjects">
                {subjects.map((s) => (
                  <option key={s} value={s} />
                ))}
              </datalist>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="task-est">Estimated (min)</Label>
              <Input id="task-est" type="number" min={1} max={1440} {...form.register("estimatedMinutes")} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="task-priority">Priority</Label>
              <select
                id="task-priority"
                {...form.register("priority")}
                className="h-10 w-full rounded-xl border border-input bg-background px-3 text-sm"
              >
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
                <option value="urgent">Urgent</option>
              </select>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label htmlFor="task-due">Due date</Label>
              <Input id="task-due" type="date" {...form.register("dueDate")} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="task-sched-date">Scheduled date</Label>
              <Input id="task-sched-date" type="date" {...form.register("scheduledDate")} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="task-sched-time">Start time</Label>
              <Input id="task-sched-time" type="time" {...form.register("scheduledStartTime")} />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="task-recurrence">Recurrence</Label>
            <select
              id="task-recurrence"
              {...form.register("recurrence")}
              className="h-10 w-full rounded-xl border border-input bg-background px-3 text-sm"
            >
              {(["none", "daily", "weekdays", "weekly", "monthly"] as RecurrenceRule[]).map((r) => (
                <option key={r} value={r}>
                  {r === "none" ? "One-time task" : `Repeats ${r}`}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="task-desc">Description</Label>
            <Textarea id="task-desc" {...form.register("description")} placeholder="Chapter scope or resources…" />
          </div>

          <div className="space-y-2">
            <Label>Subtasks</Label>
            <div className="flex gap-2">
              <Input
                value={newSubtask}
                onChange={(e) => setNewSubtask(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    addSubtaskItem();
                  }
                }}
                placeholder="Add subtask…"
                className="h-9 text-xs"
              />
              <Button type="button" size="sm" variant="secondary" onClick={addSubtaskItem}>
                Add
              </Button>
            </div>
            {subtasks.length > 0 && (
              <ul className="space-y-1.5">
                {subtasks.map((st) => (
                  <li
                    key={st.id}
                    className="flex items-center justify-between gap-2 rounded-lg border border-white/10 bg-white/[0.03] px-3 py-1.5 text-xs"
                  >
                    <button
                      type="button"
                      onClick={() =>
                        setSubtasks((prev) =>
                          prev.map((item) =>
                            item.id === st.id ? { ...item, completed: !item.completed } : item
                          )
                        )
                      }
                      className="flex flex-1 cursor-pointer items-center gap-2 text-left"
                    >
                      {st.completed ? (
                        <CheckCircle2 className="size-3.5 text-[var(--sw-accent,#C8E6D5)]" />
                      ) : (
                        <Circle className="size-3.5 text-muted-foreground" />
                      )}
                      <span className={st.completed ? "line-through text-muted-foreground" : ""}>
                        {st.title}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setSubtasks((prev) => prev.filter((item) => item.id !== st.id))}
                      className="cursor-pointer text-muted-foreground hover:text-destructive"
                    >
                      <X className="size-3.5" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit">{task ? "Save changes" : "Create task"}</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
