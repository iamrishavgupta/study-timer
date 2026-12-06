"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  DndContext,
  useDraggable,
  useDroppable,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  addDays,
  addMonths,
  endOfMonth,
  endOfWeek,
  format,
  startOfMonth,
  startOfWeek,
  subDays,
  subMonths,
} from "date-fns";
import {
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  Clock,
  GraduationCap,
  Minus,
  Play,
  Plus,
  Sparkles,
} from "lucide-react";
import { WorkspaceShell } from "@/components/navigation/WorkspaceShell";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { EmptyState } from "@/components/ui/empty-state";
import { useStudyStore } from "@/stores/useStudyStore";
import { dateKey, formatDuration } from "@/lib/stats";
import { cn } from "@/lib/utils";
import type { CalendarScheduleBlock, StudyTask } from "@/types/study";

type CalendarView = "day" | "week" | "month" | "agenda";

const HOURS = Array.from({ length: 16 }, (_, i) => i + 6); // 06:00 to 21:00

export default function CalendarPage() {
  const router = useRouter();
  const tasks = useStudyStore((s) => s.tasks);
  const sessions = useStudyStore((s) => s.sessions);
  const subjects = useStudyStore((s) => s.subjects);
  const exams = useStudyStore((s) => s.exams);
  const updateTask = useStudyStore((s) => s.updateTask);
  const addTask = useStudyStore((s) => s.addTask);
  const selectTaskForTimer = useStudyStore((s) => s.selectTaskForTimer);

  const isMobileViewport = React.useSyncExternalStore(
    (cb) => {
      const mq = window.matchMedia("(max-width: 767px)");
      mq.addEventListener("change", cb);
      return () => mq.removeEventListener("change", cb);
    },
    () => window.innerWidth < 768,
    () => false
  );
  const [selectedView, setSelectedView] = React.useState<CalendarView | null>(null);
  const view: CalendarView = selectedView ?? (isMobileViewport ? "agenda" : "week");
  const setView = (next: CalendarView) => setSelectedView(next);
  const [cursorDate, setCursorDate] = React.useState(() => new Date());

  const subjectColorMap = React.useMemo(() => {
    const map = new Map<string, string>();
    subjects.forEach((s) => map.set(s.name.trim().toLowerCase(), s.color));
    return map;
  }, [subjects]);

  const colorForSubject = React.useCallback(
    (name: string) => subjectColorMap.get(name.trim().toLowerCase()) || "#C8E6D5",
    [subjectColorMap]
  );

  // Build unified calendar blocks from scheduled tasks, exams, revisions, and completed sessions
  const blocks = React.useMemo<CalendarScheduleBlock[]>(() => {
    const result: CalendarScheduleBlock[] = [];

    tasks.forEach((t) => {
      const targetDate = t.scheduledDate || t.dueDate;
      if (!targetDate) return;
      result.push({
        id: `task-${t.id}`,
        title: t.title,
        date: targetDate,
        startTime: t.scheduledStartTime || "09:00",
        durationMinutes: t.scheduledDurationMinutes || t.estimatedMinutes || 25,
        subject: t.subject || "Study",
        subjectId: t.subjectId,
        color: colorForSubject(t.subject),
        kind: "task",
        taskId: t.id,
        completed: t.completed,
      });
    });

    exams.forEach((exam) => {
      result.push({
        id: `exam-${exam.id}`,
        title: `Exam: ${exam.name}`,
        date: exam.examDate,
        startTime: "08:00",
        durationMinutes: 120,
        subject: exam.subjectNames[0] || "Exam",
        subjectId: exam.subjectIds[0] ?? null,
        color: "#E7C5A4",
        kind: "exam",
        examId: exam.id,
      });
      exam.topics.forEach((topic) => {
        topic.revisionDates.forEach((revDate, idx) => {
          result.push({
            id: `rev-${exam.id}-${topic.id}-${idx}`,
            title: `Revise: ${topic.title}`,
            date: revDate,
            startTime: "18:00",
            durationMinutes: 30,
            subject: exam.name,
            subjectId: topic.subjectId,
            color: "#B8ADE3",
            kind: "revision",
            examId: exam.id,
          });
        });
      });
    });

    sessions.slice(0, 120).forEach((sess) => {
      const start = new Date(sess.startedAt || sess.timestamp);
      if (Number.isNaN(start.getTime())) return;
      const dKey = dateKey(start);
      const hhmm = `${String(start.getHours()).padStart(2, "0")}:${String(
        start.getMinutes()
      ).padStart(2, "0")}`;
      result.push({
        id: `sess-${String(sess.id)}`,
        title: sess.name,
        date: dKey,
        startTime: hhmm,
        durationMinutes: Math.max(15, Math.round(sess.duration / 60)),
        subject: sess.subject || "Completed",
        subjectId: sess.subjectId ?? null,
        color: colorForSubject(sess.subject),
        kind: "session",
        completed: true,
      });
    });

    return result;
  }, [tasks, exams, sessions, colorForSubject]);

  const unscheduledTasks = React.useMemo(
    () => tasks.filter((t) => !t.completed && !t.scheduledStartTime),
    [tasks]
  );

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over) return;
    const overId = String(over.id); // slot::YYYY-MM-DD::HH or day::YYYY-MM-DD
    const taskId = String(active.id).replace(/^drag-task-/, "");
    const targetTask = tasks.find((t) => t.id === taskId);
    if (!targetTask) return;

    if (overId.startsWith("slot::")) {
      const [, date, hour] = overId.split("::");
      updateTask(targetTask.id, {
        dueDate: date,
        scheduledDate: date,
        scheduledStartTime: `${hour.padStart(2, "0")}:00`,
        scheduledDurationMinutes:
          targetTask.scheduledDurationMinutes || targetTask.estimatedMinutes || 30,
      });
    } else if (overId.startsWith("day::")) {
      const [, date] = overId.split("::");
      updateTask(targetTask.id, {
        dueDate: date,
        scheduledDate: date,
        scheduledStartTime: targetTask.scheduledStartTime || "09:00",
      });
    }
  };

  const navigatePrev = () => {
    if (view === "day") setCursorDate((d) => subDays(d, 1));
    else if (view === "week" || view === "agenda") setCursorDate((d) => subDays(d, 7));
    else setCursorDate((d) => subMonths(d, 1));
  };

  const navigateNext = () => {
    if (view === "day") setCursorDate((d) => addDays(d, 1));
    else if (view === "week" || view === "agenda") setCursorDate((d) => addDays(d, 7));
    else setCursorDate((d) => addMonths(d, 1));
  };

  const startBlockFocus = (block: CalendarScheduleBlock) => {
    if (block.taskId) {
      const task = tasks.find((t) => t.id === block.taskId);
      if (task) {
        selectTaskForTimer(task);
        router.push("/");
        return;
      }
    }
    const created = addTask({
      title: block.title,
      subject: block.subject,
      estimatedMinutes: block.durationMinutes,
      dueDate: block.date,
    });
    selectTaskForTimer(created);
    router.push("/");
  };

  const resizeTaskBlock = (taskId: string, deltaMinutes: number) => {
    const task = tasks.find((t) => t.id === taskId);
    if (!task) return;
    const current = task.scheduledDurationMinutes || task.estimatedMinutes || 30;
    const next = Math.max(15, Math.min(360, current + deltaMinutes));
    updateTask(taskId, {
      scheduledDurationMinutes: next,
      estimatedMinutes: next,
    });
  };

  const weekStart = startOfWeek(cursorDate, { weekStartsOn: 1 });
  const weekDays = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));

  const monthStart = startOfMonth(cursorDate);
  const monthGridStart = startOfWeek(monthStart, { weekStartsOn: 1 });
  const monthGridEnd = endOfWeek(endOfMonth(cursorDate), { weekStartsOn: 1 });
  const monthDays: Date[] = [];
  let cursor = monthGridStart;
  while (cursor <= monthGridEnd) {
    monthDays.push(cursor);
    cursor = addDays(cursor, 1);
  }

  const todayKey = dateKey(new Date());

  return (
    <WorkspaceShell
      title="Study Calendar"
      subtitle="Time-block your study week, drag tasks into slots, and launch sessions in one click."
    >
      <DndContext onDragEnd={handleDragEnd}>
        <div className="space-y-5">
          {/* Toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <Button size="icon-sm" variant="outline" onClick={navigatePrev} aria-label="Previous">
                <ChevronLeft className="size-4" />
              </Button>
              <Button size="sm" variant="outline" onClick={() => setCursorDate(new Date())}>
                Today
              </Button>
              <Button size="icon-sm" variant="outline" onClick={navigateNext} aria-label="Next">
                <ChevronRight className="size-4" />
              </Button>
              <h2 className="text-sm font-semibold sm:ml-2 sm:text-base">
                {view === "day"
                  ? format(cursorDate, "EEEE, MMM d, yyyy")
                  : view === "month"
                    ? format(cursorDate, "MMMM yyyy")
                    : `${format(weekStart, "MMM d")} – ${format(addDays(weekStart, 6), "MMM d, yyyy")}`}
              </h2>
            </div>

            <SegmentedControl
              value={view}
              onChange={setView}
              layoutId="calendar-view-pill"
              compact
              options={[
                { value: "day", label: "Day" },
                { value: "week", label: "Week" },
                { value: "month", label: "Month" },
                { value: "agenda", label: "Agenda" },
              ]}
            />
          </div>

          <div className="grid gap-5 lg:grid-cols-[15rem_minmax(0,1fr)]">
            {/* Draggable Unscheduled Task Pool */}
            <aside className="glass-panel h-fit rounded-2xl p-4">
              <p className="text-xs font-semibold text-foreground">Unscheduled Tasks</p>
              <p className="mt-0.5 text-[11px] text-muted-foreground">
                Drag onto any day or hour slot to time-block
              </p>
              <div className="mt-3 space-y-2">
                {unscheduledTasks.length === 0 ? (
                  <p className="py-4 text-center text-xs text-muted-foreground">
                    All pending tasks are scheduled.
                  </p>
                ) : (
                  unscheduledTasks.slice(0, 12).map((task) => (
                    <DraggableTaskChip key={task.id} task={task} color={colorForSubject(task.subject)} />
                  ))
                )}
              </div>
            </aside>

            {/* Active Calendar View */}
            <div className="min-w-0">
              {(view === "day" || view === "week") && (
                <div className="glass-panel overflow-x-auto rounded-2xl p-3">
                  <div className="min-w-[38rem]">
                    {/* Column Header */}
                    <div
                      className={cn(
                        "grid border-b border-white/10 pb-2",
                        view === "day"
                          ? "grid-cols-[3.5rem_minmax(0,1fr)]"
                          : "grid-cols-[3.5rem_repeat(7,minmax(0,1fr))]"
                      )}
                    >
                      <div />
                      {(view === "day" ? [cursorDate] : weekDays).map((day) => {
                        const dKey = dateKey(day);
                        const isToday = dKey === todayKey;
                        return (
                          <div key={dKey} className="px-1.5 text-center">
                            <p className="text-[11px] text-muted-foreground">
                              {format(day, "EEE")}
                            </p>
                            <p
                              className={cn(
                                "mx-auto mt-0.5 inline-flex size-7 items-center justify-center rounded-full text-xs font-semibold",
                                isToday
                                  ? "bg-[var(--sw-accent,#C8E6D5)] text-[#090C0F]"
                                  : "text-foreground"
                              )}
                            >
                              {format(day, "d")}
                            </p>
                          </div>
                        );
                      })}
                    </div>

                    {/* Hourly Slots */}
                    <div className="divide-y divide-white/[0.06]">
                      {HOURS.map((hour) => {
                        const hourPrefix = `${String(hour).padStart(2, "0")}:`;
                        return (
                          <div
                            key={hour}
                            className={cn(
                              "grid min-h-14",
                              view === "day"
                                ? "grid-cols-[3.5rem_minmax(0,1fr)]"
                                : "grid-cols-[3.5rem_repeat(7,minmax(0,1fr))]"
                            )}
                          >
                            <div className="pr-2 pt-1 text-right font-mono text-[10px] text-muted-foreground">
                              {`${String(hour).padStart(2, "0")}:00`}
                            </div>
                            {(view === "day" ? [cursorDate] : weekDays).map((day) => {
                              const dKey = dateKey(day);
                              const slotId = `slot::${dKey}::${hour}`;
                              const slotBlocks = blocks.filter(
                                (b) => b.date === dKey && b.startTime.startsWith(hourPrefix)
                              );
                              return (
                                <DroppableSlot key={slotId} id={slotId}>
                                  {slotBlocks.map((block) => (
                                    <div
                                      key={block.id}
                                      className="group relative mb-1 rounded-lg border px-2 py-1 text-[11px] transition-colors"
                                      style={{
                                        borderColor: `${block.color}55`,
                                        backgroundColor: `${block.color}18`,
                                      }}
                                    >
                                      <div className="flex items-start justify-between gap-1">
                                        <button
                                          type="button"
                                          onClick={() => startBlockFocus(block)}
                                          className="min-w-0 flex-1 cursor-pointer text-left"
                                          title="Click to start focus session"
                                        >
                                          <p className="truncate font-semibold text-foreground">
                                            {block.title}
                                          </p>
                                          <p className="truncate text-[10px] text-muted-foreground">
                                            {block.kind === "session" ? "Completed · " : ""}
                                            {block.durationMinutes}m
                                          </p>
                                        </button>
                                        {block.kind === "task" && block.taskId && (
                                          <div className="hidden shrink-0 items-center gap-0.5 group-hover:flex">
                                            <button
                                              type="button"
                                              onClick={() => resizeTaskBlock(block.taskId!, -15)}
                                              className="rounded p-0.5 hover:bg-white/15"
                                              aria-label="Shorten block by 15 minutes"
                                            >
                                              <Minus className="size-2.5" />
                                            </button>
                                            <button
                                              type="button"
                                              onClick={() => resizeTaskBlock(block.taskId!, 15)}
                                              className="rounded p-0.5 hover:bg-white/15"
                                              aria-label="Extend block by 15 minutes"
                                            >
                                              <Plus className="size-2.5" />
                                            </button>
                                          </div>
                                        )}
                                      </div>
                                    </div>
                                  ))}
                                </DroppableSlot>
                              );
                            })}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}

              {view === "month" && (
                <div className="glass-panel overflow-x-auto rounded-2xl p-3">
                  <div className="min-w-[32rem] sm:min-w-0">
                    <div className="mb-2 grid grid-cols-7 text-center text-[11px] font-medium text-muted-foreground">
                      {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => (
                        <span key={d}>{d}</span>
                      ))}
                    </div>
                    <div className="grid grid-cols-7 gap-1.5">
                      {monthDays.map((day) => {
                        const dKey = dateKey(day);
                        const inMonth = day.getMonth() === cursorDate.getMonth();
                        const dayBlocks = blocks.filter((b) => b.date === dKey);
                        return (
                          <DroppableDayCell
                            key={dKey}
                            id={`day::${dKey}`}
                            isToday={dKey === todayKey}
                            inMonth={inMonth}
                            dayNumber={format(day, "d")}
                          >
                            <div className="mt-1 space-y-1">
                              {dayBlocks.slice(0, 3).map((b) => (
                                <button
                                  key={b.id}
                                  type="button"
                                  onClick={() => startBlockFocus(b)}
                                  className="block w-full cursor-pointer truncate rounded px-1.5 py-0.5 text-left text-[10px] font-medium text-foreground"
                                  style={{ backgroundColor: `${b.color}25` }}
                                >
                                  {b.title}
                                </button>
                              ))}
                              {dayBlocks.length > 3 && (
                                <span className="block px-1 text-[10px] text-muted-foreground">
                                  +{dayBlocks.length - 3} more
                                </span>
                              )}
                            </div>
                          </DroppableDayCell>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}

              {view === "agenda" && (
                <div className="space-y-3">
                  {weekDays.map((day) => {
                    const dKey = dateKey(day);
                    const dayBlocks = blocks
                      .filter((b) => b.date === dKey)
                      .sort((a, b) => a.startTime.localeCompare(b.startTime));
                    const completedSeconds = sessions
                      .filter((s) => dateKey(s.timestamp) === dKey)
                      .reduce((sum, s) => sum + s.duration, 0);

                    return (
                      <div key={dKey} className="glass-panel rounded-2xl p-4">
                        <div className="mb-3 flex items-center justify-between">
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-semibold text-foreground">
                              {format(day, "EEEE, MMM d")}
                            </span>
                            {dKey === todayKey && <Badge variant="accent">Today</Badge>}
                          </div>
                          {completedSeconds > 0 && (
                            <span className="font-mono text-xs text-muted-foreground">
                              {formatDuration(completedSeconds)} studied
                            </span>
                          )}
                        </div>

                        {dayBlocks.length === 0 ? (
                          <p className="text-xs text-muted-foreground">No study blocks scheduled.</p>
                        ) : (
                          <div className="space-y-2">
                            {dayBlocks.map((block) => (
                              <div
                                key={block.id}
                                className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2.5"
                              >
                                <div className="flex min-w-0 items-center gap-2.5">
                                  <span
                                    className="size-2.5 shrink-0 rounded-full"
                                    style={{ backgroundColor: block.color }}
                                  />
                                  <div className="min-w-0">
                                    <p className="truncate text-xs font-semibold text-foreground">
                                      {block.title}
                                    </p>
                                    <p className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
                                      <Clock className="size-3" />
                                      <span>
                                        {block.startTime} · {block.durationMinutes}m · {block.subject}
                                      </span>
                                      {block.kind === "exam" && (
                                        <GraduationCap className="size-3 text-[#E7C5A4]" />
                                      )}
                                      {block.kind === "session" && (
                                        <Sparkles className="size-3 text-[var(--sw-accent,#C8E6D5)]" />
                                      )}
                                    </p>
                                  </div>
                                </div>

                                {block.kind !== "session" && (
                                  <Button
                                    size="sm"
                                    variant="secondary"
                                    onClick={() => startBlockFocus(block)}
                                  >
                                    <Play className="size-3 fill-current" />
                                    Focus
                                  </Button>
                                )}
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })}
                  {blocks.length === 0 && (
                    <EmptyState
                      icon={<CalendarIcon className="size-5" />}
                      title="Your study schedule is clear"
                      description="Add tasks in the Planner or drag items onto calendar slots to build your study schedule."
                    />
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      </DndContext>
    </WorkspaceShell>
  );
}

function DraggableTaskChip({ task, color }: { task: StudyTask; color: string }) {
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({
    id: `drag-task-${task.id}`,
  });
  const style: React.CSSProperties = transform
    ? { transform: `translate3d(${transform.x}px, ${transform.y}px, 0)` }
    : {};

  return (
    <div
      ref={setNodeRef}
      style={style}
      {...listeners}
      {...attributes}
      className={cn(
        "cursor-grab rounded-xl border border-white/10 bg-white/[0.04] p-2.5 text-xs transition-colors hover:border-white/25 active:cursor-grabbing",
        isDragging && "z-50 opacity-85 ring-2 ring-[var(--sw-accent,#C8E6D5)]"
      )}
    >
      <div className="flex items-center gap-2">
        <span className="size-2 shrink-0 rounded-full" style={{ backgroundColor: color }} />
        <p className="truncate font-medium text-foreground">{task.title}</p>
      </div>
      <p className="mt-1 pl-4 text-[10px] text-muted-foreground">
        {task.subject || "General"} · {task.estimatedMinutes}m
      </p>
    </div>
  );
}

function DroppableSlot({ id, children }: { id: string; children: React.ReactNode }) {
  const { isOver, setNodeRef } = useDroppable({ id });
  return (
    <div
      ref={setNodeRef}
      className={cn(
        "border-l border-white/[0.06] p-1 transition-colors",
        isOver && "bg-[var(--sw-accent-tint,rgba(200,230,213,0.14))]"
      )}
    >
      {children}
    </div>
  );
}

function DroppableDayCell({
  id,
  isToday,
  inMonth,
  dayNumber,
  children,
}: {
  id: string;
  isToday: boolean;
  inMonth: boolean;
  dayNumber: string;
  children: React.ReactNode;
}) {
  const { isOver, setNodeRef } = useDroppable({ id });
  return (
    <div
      ref={setNodeRef}
      className={cn(
        "min-h-24 rounded-xl border border-white/[0.08] p-1.5 transition-colors",
        !inMonth && "opacity-45",
        isOver && "border-[var(--sw-accent,#C8E6D5)] bg-[var(--sw-accent-tint,rgba(200,230,213,0.1))]"
      )}
    >
      <span
        className={cn(
          "inline-flex size-6 items-center justify-center rounded-full text-[11px] font-semibold",
          isToday ? "bg-[var(--sw-accent,#C8E6D5)] text-[#090C0F]" : "text-foreground/80"
        )}
      >
        {dayNumber}
      </span>
      {children}
    </div>
  );
}
