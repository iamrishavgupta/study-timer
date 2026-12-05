"use client";

import * as React from "react";
import Link from "next/link";
import { motion } from "motion/react";
import {
  ArrowUpRight,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Circle,
  ListTodo,
  Play,
  Plus,
} from "lucide-react";
import { useStudyStore } from "@/stores/useStudyStore";
import { dateKey, formatDuration } from "@/lib/stats";
import { cn } from "@/lib/utils";

export function FocusPlanWidget({ hidden = false }: { hidden?: boolean }) {
  const tasks = useStudyStore((s) => s.tasks);
  const activeTaskId = useStudyStore((s) => s.activeTaskId);
  const preferences = useStudyStore((s) => s.preferences);
  const sessionSubject = useStudyStore((s) => s.sessionSubject);
  const addTask = useStudyStore((s) => s.addTask);
  const toggleTaskComplete = useStudyStore((s) => s.toggleTaskComplete);
  const selectTaskForTimer = useStudyStore((s) => s.selectTaskForTimer);
  const carryOverdueTasks = useStudyStore((s) => s.carryOverdueTasks);

  const [collapsed, setCollapsed] = React.useState(false);
  const [quickOpen, setQuickOpen] = React.useState(false);
  const [quickTitle, setQuickTitle] = React.useState("");

  const today = dateKey(new Date());
  const todaysTasks = React.useMemo(
    () =>
      tasks
        .filter((t) => !t.dueDate || t.dueDate === today)
        .sort((a, b) => Number(a.completed) - Number(b.completed)),
    [tasks, today]
  );
  const overdueCount = React.useMemo(
    () => tasks.filter((t) => t.dueDate && t.dueDate < today && !t.completed).length,
    [tasks, today]
  );

  if (!preferences.showPlanWidget) return null;

  const submitQuickAdd = (event: React.FormEvent) => {
    event.preventDefault();
    const trimmed = quickTitle.trim();
    if (!trimmed) return;
    addTask({
      title: trimmed,
      subject: sessionSubject,
      dueDate: today,
      estimatedMinutes: 25,
    });
    setQuickTitle("");
    setQuickOpen(false);
  };

  return (
    <motion.aside
      aria-label="Today's study plan"
      initial={{ opacity: 0, x: 12 }}
      animate={{ opacity: hidden ? 0 : 1, x: 0 }}
      transition={{ duration: 0.3 }}
      className={cn(
        "glass-panel w-full rounded-2xl p-4 text-left transition-opacity duration-500 xl:w-72",
        hidden && "pointer-events-none"
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <ListTodo className="size-3.5 text-[var(--sw-accent,#C8E6D5)]" />
          <span className="text-xs font-semibold text-white/90">Today’s Plan</span>
          <span className="rounded-full bg-white/[0.08] px-1.5 py-0.5 font-mono text-[10px] text-white/70">
            {todaysTasks.filter((t) => !t.completed).length}
          </span>
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => {
              setCollapsed(false);
              setQuickOpen((v) => !v);
            }}
            className="inline-flex size-7 cursor-pointer items-center justify-center rounded-lg text-white/70 hover:bg-white/10 hover:text-white"
            aria-label="Quick add task"
            title="Quick add task"
          >
            <Plus className="size-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            className="inline-flex size-7 cursor-pointer items-center justify-center rounded-lg text-white/55 hover:bg-white/10 hover:text-white"
            aria-label={collapsed ? "Expand study plan" : "Collapse study plan"}
          >
            {collapsed ? <ChevronDown className="size-3.5" /> : <ChevronUp className="size-3.5" />}
          </button>
        </div>
      </div>

      {!collapsed && (
        <div className="mt-3 space-y-2.5">
          {quickOpen && (
            <form onSubmit={submitQuickAdd} className="flex gap-1.5">
              <input
                value={quickTitle}
                onChange={(e) => setQuickTitle(e.target.value)}
                placeholder="Add task for today…"
                maxLength={200}
                autoFocus
                className="h-8 min-w-0 flex-1 rounded-lg border border-white/15 bg-white/[0.05] px-2.5 text-xs text-white placeholder:text-white/45 outline-none focus:border-[var(--sw-accent,#C8E6D5)]/60"
              />
              <button
                type="submit"
                className="h-8 shrink-0 cursor-pointer rounded-lg bg-[var(--sw-accent,#C8E6D5)] px-2.5 text-[11px] font-semibold text-[#090C0F]"
              >
                Add
              </button>
            </form>
          )}

          {overdueCount > 0 && (
            <button
              type="button"
              onClick={carryOverdueTasks}
              className="w-full cursor-pointer rounded-xl border border-[#E7C5A4]/25 bg-[#E7C5A4]/10 px-2.5 py-1.5 text-left text-[11px] font-medium text-[#E7C5A4] hover:bg-[#E7C5A4]/15"
            >
              Move {overdueCount} unfinished task{overdueCount === 1 ? "" : "s"} to today
            </button>
          )}

          {todaysTasks.length === 0 ? (
            <p className="py-3 text-xs text-white/50">
              No tasks scheduled for today. Click + to add one.
            </p>
          ) : (
            <ul className="max-h-52 space-y-1.5 overflow-y-auto pr-0.5">
              {todaysTasks.slice(0, 6).map((task) => {
                const isActive = activeTaskId === task.id;
                return (
                  <li
                    key={task.id}
                    className={cn(
                      "group flex items-center gap-2 rounded-xl px-2 py-1.5 transition-colors",
                      isActive
                        ? "border border-[var(--sw-accent,#C8E6D5)]/35 bg-[var(--sw-accent-tint,rgba(200,230,213,0.12))]"
                        : "hover:bg-white/[0.05]"
                    )}
                  >
                    <button
                      type="button"
                      onClick={() => toggleTaskComplete(task.id)}
                      className="shrink-0 cursor-pointer text-white/60 hover:text-[var(--sw-accent,#C8E6D5)]"
                      aria-label={
                        task.completed ? `Mark ${task.title} incomplete` : `Complete ${task.title}`
                      }
                    >
                      {task.completed ? (
                        <CheckCircle2 className="size-4 text-[var(--sw-accent,#C8E6D5)]" />
                      ) : (
                        <Circle className="size-4" />
                      )}
                    </button>
                    <div className="min-w-0 flex-1">
                      <p
                        className={cn(
                          "truncate text-xs font-medium",
                          task.completed ? "text-white/40 line-through" : "text-white/90"
                        )}
                      >
                        {task.title}
                      </p>
                      <p className="truncate text-[10px] text-white/45">
                        {task.subject ? `${task.subject} · ` : ""}
                        {formatDuration(task.actualSeconds)} / {task.estimatedMinutes}m
                      </p>
                    </div>
                    {!task.completed && (
                      <button
                        type="button"
                        onClick={() => selectTaskForTimer(task)}
                        className={cn(
                          "inline-flex size-6 shrink-0 cursor-pointer items-center justify-center rounded-lg transition-opacity",
                          isActive
                            ? "bg-[var(--sw-accent,#C8E6D5)] text-[#090C0F] opacity-100"
                            : "bg-white/10 text-white/75 opacity-0 group-hover:opacity-100 focus:opacity-100"
                        )}
                        title="Focus on this task"
                        aria-label={`Focus on ${task.title}`}
                      >
                        <Play className="size-3 fill-current" />
                      </button>
                    )}
                  </li>
                );
              })}
            </ul>
          )}

          <Link
            href="/planner"
            className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--sw-accent,#C8E6D5)] hover:underline"
          >
            <span>Open Planner</span>
            <ArrowUpRight className="size-3" />
          </Link>
        </div>
      )}
    </motion.aside>
  );
}
