"use client";

import * as React from "react";
import Link from "next/link";
import { motion } from "motion/react";
import { ChevronDown, ChevronUp, Flame, Target, ArrowUpRight } from "lucide-react";
import { useStudyStore } from "@/stores/useStudyStore";
import {
  formatDuration,
  getStreak,
  sumTodaySessions,
  sumWeekSessions,
} from "@/lib/stats";
import { cn } from "@/lib/utils";

export function FocusProgressWidget({ hidden = false }: { hidden?: boolean }) {
  const sessions = useStudyStore((s) => s.sessions);
  const dailyGoal = useStudyStore((s) => s.dailyGoal);
  const weeklyGoal = useStudyStore((s) => s.weeklyGoal);
  const preferences = useStudyStore((s) => s.preferences);
  const isPomodoroMode = useStudyStore((s) => s.isPomodoroMode);
  const time = useStudyStore((s) => s.time);
  const pomodoroFocusElapsed = useStudyStore((s) => s.pomodoroFocusElapsed);

  const [collapsed, setCollapsed] = React.useState(false);

  const activeFocus = isPomodoroMode ? pomodoroFocusElapsed : time;
  const todaySeconds = React.useMemo(() => sumTodaySessions(sessions), [sessions]) + activeFocus;
  const weekSeconds = React.useMemo(() => sumWeekSessions(sessions), [sessions]) + activeFocus;
  const streak = React.useMemo(() => getStreak(sessions), [sessions]);

  const dailyPct = dailyGoal > 0 ? Math.min(100, Math.round((todaySeconds / dailyGoal) * 100)) : 0;
  const weeklyPct =
    weeklyGoal > 0 ? Math.min(100, Math.round((weekSeconds / weeklyGoal) * 100)) : 0;

  if (!preferences.showProgressWidget) return null;

  return (
    <motion.aside
      aria-label="Study progress"
      initial={{ opacity: 0, x: -12 }}
      animate={{ opacity: hidden ? 0 : 1, x: 0 }}
      transition={{ duration: 0.3 }}
      className={cn(
        "glass-panel w-full rounded-2xl p-4 text-left transition-opacity duration-500 xl:w-64",
        hidden && "pointer-events-none"
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Target className="size-3.5 text-[var(--sw-accent,#C8E6D5)]" />
          <span className="text-xs font-semibold text-white/90">Progress</span>
        </div>
        <div className="flex items-center gap-1.5">
          {streak > 0 && (
            <span
              className="inline-flex items-center gap-1 rounded-full bg-[#E7C5A4]/15 px-2 py-0.5 text-[11px] font-semibold text-[#E7C5A4]"
              title={`${streak} day study streak`}
            >
              <Flame className="size-3" />
              {streak}d
            </span>
          )}
          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            className="inline-flex size-7 cursor-pointer items-center justify-center rounded-lg text-white/55 hover:bg-white/10 hover:text-white"
            aria-label={collapsed ? "Expand progress widget" : "Collapse progress widget"}
          >
            {collapsed ? <ChevronDown className="size-3.5" /> : <ChevronUp className="size-3.5" />}
          </button>
        </div>
      </div>

      {!collapsed && (
        <div className="mt-3.5 space-y-3.5">
          {/* Today */}
          <div>
            <div className="flex items-baseline justify-between text-xs">
              <span className="text-white/60">Today</span>
              <span className="tabular-nums font-mono text-white/90">
                {formatDuration(todaySeconds)} / {Math.round((dailyGoal / 3600) * 10) / 10}h
              </span>
            </div>
            <div
              className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-white/12"
              role="progressbar"
              aria-label="Daily goal progress"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={dailyPct}
            >
              <div
                className="h-full rounded-full bg-[var(--sw-accent,#C8E6D5)] transition-[width] duration-500"
                style={{ width: `${dailyPct}%` }}
              />
            </div>
            <p className="mt-1 text-[11px] text-white/50">
              {preferences.goalsPaused
                ? "Goals paused"
                : dailyPct >= 100
                  ? "Daily target reached"
                  : `${dailyPct}% of daily goal`}
            </p>
          </div>

          {/* Weekly */}
          <div>
            <div className="flex items-baseline justify-between text-xs">
              <span className="text-white/60">This week</span>
              <span className="tabular-nums font-mono text-white/90">
                {formatDuration(weekSeconds)} / {Math.round((weeklyGoal / 3600) * 10) / 10}h
              </span>
            </div>
            <div
              className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-white/12"
              role="progressbar"
              aria-label="Weekly goal progress"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={weeklyPct}
            >
              <div
                className="h-full rounded-full bg-[var(--sw-accent-secondary,#E7C5A4)] transition-[width] duration-500"
                style={{ width: `${weeklyPct}%` }}
              />
            </div>
          </div>

          <Link
            href="/insights"
            className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--sw-accent,#C8E6D5)] hover:underline"
          >
            <span>Open Insights</span>
            <ArrowUpRight className="size-3" />
          </Link>
        </div>
      )}
    </motion.aside>
  );
}
