"use client";

import * as React from "react";
import { motion, useReducedMotion } from "motion/react";
import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import {
  dateKey,
  formatDuration,
  getDailyTotals,
  getLongestStreak,
  getStreak,
  getStudyYears,
} from "@/lib/stats";
import type { StudySession } from "@/types/study";

const LEVEL_CLASS = [
  "bg-white/[0.06]",
  "bg-[var(--sw-accent,#C8E6D5)]/25",
  "bg-[var(--sw-accent,#C8E6D5)]/48",
  "bg-[var(--sw-accent,#C8E6D5)]/72",
  "bg-[var(--sw-accent,#C8E6D5)]",
];

function levelFor(seconds: number): number {
  if (!seconds) return 0;
  const m = seconds / 60;
  if (m < 30) return 1;
  if (m < 60) return 2;
  if (m < 120) return 3;
  return 4;
}

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const MONTHS = [
  "Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
];

const mondayOffset = (d: Date) => (d.getDay() + 6) % 7;

function cellTitle(date: Date, seconds: number): string {
  const label = date.toLocaleDateString(undefined, {
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
  });
  return `${label} · ${seconds ? formatDuration(seconds) : "No study"}`;
}

function dateFromKey(key: string): Date {
  const [year, month, day] = key.split("-").map(Number);
  return new Date(year, month - 1, day);
}

export const CalendarHeatmap = React.memo(function CalendarHeatmap({
  sessions,
  onSelectDate,
}: {
  sessions: StudySession[];
  onSelectDate?: (key: string) => void;
}) {
  const now = React.useMemo(() => new Date(), []);
  const currentYear = now.getFullYear();
  const todayKey = dateKey(now);
  const [year, setYear] = React.useState(currentYear);
  const [selectedKey, setSelectedKey] = React.useState(todayKey);
  const shouldReduceMotion = useReducedMotion();

  const totals = React.useMemo(() => getDailyTotals(sessions), [sessions]);
  const studyYears = React.useMemo(
    () => getStudyYears(sessions).sort((a, b) => a - b),
    [sessions]
  );

  React.useEffect(() => {
    if (studyYears.includes(year)) return;
    setYear(currentYear);
    setSelectedKey(todayKey);
  }, [currentYear, studyYears, todayKey, year]);

  const yearColumns = React.useMemo(() => {
    const start = new Date(year, 0, 1);
    start.setDate(start.getDate() - mondayOffset(start));
    const end = new Date(year, 11, 31);
    end.setDate(end.getDate() + (6 - mondayOffset(end)));

    const columns: Array<{ days: Date[]; monthLabel: string }> = [];
    const cur = new Date(start);
    let prevMonth = -1;
    while (cur <= end) {
      const days: Date[] = [];
      let monthLabel = "";
      for (let i = 0; i < 7; i++) {
        const date = new Date(cur);
        if (i === 0 && date.getMonth() !== prevMonth && date.getFullYear() === year) {
          monthLabel = MONTHS[date.getMonth()];
          prevMonth = date.getMonth();
        }
        days.push(date);
        cur.setDate(cur.getDate() + 1);
      }
      columns.push({ days, monthLabel });
    }
    return columns;
  }, [year]);

  const monthlySummary = React.useMemo(() => {
    const months = MONTHS.map((name) => ({ name, seconds: 0, activeDays: 0 }));
    for (const [key, seconds] of Object.entries(totals)) {
      const [entryYear, entryMonth] = key.split("-").map(Number);
      if (entryYear === year && seconds > 0) {
        months[entryMonth - 1].seconds += seconds;
        months[entryMonth - 1].activeDays += 1;
      }
    }
    return months;
  }, [totals, year]);

  const yearTotal = monthlySummary.reduce((sum, month) => sum + month.seconds, 0);
  const yearActiveDays = monthlySummary.reduce((sum, month) => sum + month.activeDays, 0);
  const currentStreak = React.useMemo(() => getStreak(sessions), [sessions]);
  const longestStreak = React.useMemo(() => getLongestStreak(sessions), [sessions]);

  const selectedDate = dateFromKey(selectedKey);
  const selectedSeconds = totals[selectedKey] || 0;
  const selectedLabel = cellTitle(selectedDate, selectedSeconds);

  const selectYear = (nextYear: number) => {
    if (!studyYears.includes(nextYear)) return;
    setYear(nextYear);
    setSelectedKey(nextYear === currentYear ? todayKey : `${nextYear}-01-01`);
  };

  const moveSelection = (currentDate: Date, deltaDays: number) => {
    const next = new Date(currentDate);
    next.setDate(next.getDate() + deltaDays);
    if (next.getFullYear() !== year) return;
    const nextKey = dateKey(next);
    setSelectedKey(nextKey);
    requestAnimationFrame(() => {
      const el = document.querySelector<HTMLElement>(`[data-activity-date="${nextKey}"]`);
      el?.focus();
    });
  };

  const handleCellKeyDown = (event: React.KeyboardEvent, date: Date) => {
    const moves: Record<string, number> = {
      ArrowLeft: -1,
      ArrowRight: 1,
      ArrowUp: -7,
      ArrowDown: 7,
    };
    if (moves[event.key]) {
      event.preventDefault();
      moveSelection(date, moves[event.key]);
    } else if (event.key === "Home" || event.key === "End") {
      event.preventDefault();
      const next = new Date(date);
      next.setMonth(event.key === "Home" ? 0 : 11, event.key === "Home" ? 1 : 31);
      moveSelection(date, Math.round((next.getTime() - date.getTime()) / 86400000));
    }
  };

  return (
    <Card>
      <CardContent className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <CalendarDays className="size-4 text-[var(--sw-accent,#C8E6D5)]" />
          <div>
            <h2 className="text-base font-semibold">Study Activity Heatmap</h2>
            <p className="text-xs text-muted-foreground">
              {formatDuration(yearTotal)} across {yearActiveDays} active day{yearActiveDays === 1 ? "" : "s"} in {year} · Current streak {currentStreak}d · Longest {longestStreak}d
            </p>
          </div>

          <div className="ml-auto flex items-center gap-1.5">
            <Button
              variant="ghost"
              size="icon-sm"
              onClick={() => selectYear(year - 1)}
              disabled={!studyYears.includes(year - 1)}
              aria-label="Previous year"
            >
              <ChevronLeft className="size-4" />
            </Button>
            <select
              value={year}
              onChange={(event) => selectYear(Number(event.target.value))}
              className="h-8 rounded-xl border border-input bg-background px-2.5 text-xs font-semibold outline-none"
              aria-label="Activity year"
            >
              {studyYears.map((availableYear) => (
                <option key={availableYear} value={availableYear}>
                  {availableYear}
                </option>
              ))}
            </select>
            <Button
              variant="ghost"
              size="icon-sm"
              onClick={() => selectYear(year + 1)}
              disabled={!studyYears.includes(year + 1)}
              aria-label="Next year"
            >
              <ChevronRight className="size-4" />
            </Button>
          </div>
        </div>

        <div
          className="flex gap-2 overflow-x-auto pb-2"
          role="region"
          aria-label={`${year} daily study heatmap`}
        >
          <div className="mt-[18px] flex shrink-0 flex-col pr-1" aria-hidden="true">
            {WEEKDAYS.map((d, i) => (
              <span key={d} className="h-5 text-[9px] leading-5 text-muted-foreground">
                {i % 2 === 0 ? d : ""}
              </span>
            ))}
          </div>

          <div className="flex flex-col gap-[3px]">
            <div className="flex" aria-hidden="true">
              {yearColumns.map((col, i) => (
                <div key={i} className="relative h-3.5 w-5">
                  {col.monthLabel && (
                    <span className="absolute left-0 top-0 whitespace-nowrap text-[9px] text-muted-foreground">
                      {col.monthLabel}
                    </span>
                  )}
                </div>
              ))}
            </div>

            <div className="flex" aria-label={`${year} daily study activity`}>
              {yearColumns.map((col, ci) => (
                <div key={ci} className="flex flex-col">
                  {col.days.map((date) => {
                    const key = dateKey(date);
                    const inYear = date.getFullYear() === year;
                    const secs = totals[key] || 0;
                    const title = cellTitle(date, secs);
                    const cellVisualClass = cn(
                      "size-3.5 rounded-[3px] ring-1 ring-inset ring-white/5 transition-transform",
                      inYear ? LEVEL_CLASS[levelFor(secs)] : "bg-transparent ring-transparent",
                      key === todayKey && "ring-2 ring-[var(--sw-accent,#C8E6D5)]"
                    );

                    if (!inYear) {
                      return (
                        <span
                          key={key}
                          className="flex size-5 items-center justify-center"
                          aria-hidden="true"
                        >
                          <span className={cellVisualClass} />
                        </span>
                      );
                    }

                    return (
                      <button
                        key={key}
                        type="button"
                        title={title}
                        aria-label={`${title}${key === todayKey ? " · Today" : ""}`}
                        aria-pressed={selectedKey === key}
                        aria-current={key === todayKey ? "date" : undefined}
                        data-activity-date={key}
                        tabIndex={selectedKey === key ? 0 : -1}
                        onClick={() => {
                          setSelectedKey(key);
                          onSelectDate?.(key);
                        }}
                        onKeyDown={(event) => handleCellKeyDown(event, date)}
                        className="flex size-5 cursor-pointer touch-manipulation items-center justify-center rounded-sm bg-transparent p-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--sw-accent,#C8E6D5)]"
                      >
                        <span className={cellVisualClass} aria-hidden="true" />
                      </button>
                    );
                  })}
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <motion.p
            key={selectedKey}
            className="text-xs text-muted-foreground"
            initial={shouldReduceMotion ? false : { opacity: 0, y: -2 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.16 }}
            aria-live="polite"
          >
            <span className="font-medium text-foreground">Selected day:</span> {selectedLabel}
          </motion.p>

          <div className="flex items-center gap-1.5 text-[10px] text-muted-foreground" aria-hidden="true">
            <span>Less</span>
            {LEVEL_CLASS.map((c, i) => (
              <span key={i} className={cn("size-3 rounded-[3px] ring-1 ring-white/5", c)} />
            ))}
            <span>More</span>
          </div>
        </div>

        <details className="text-xs text-muted-foreground">
          <summary className="w-fit cursor-pointer rounded-sm font-medium text-foreground">
            Monthly activity summary table
          </summary>
          <div className="mt-2 max-h-48 overflow-auto rounded-xl border border-white/10">
            <table className="w-full text-left tabular-nums">
              <thead className="sticky top-0 bg-card">
                <tr>
                  <th scope="col" className="px-3 py-1.5">Month</th>
                  <th scope="col" className="px-3 py-1.5">Study time</th>
                  <th scope="col" className="px-3 py-1.5 text-right">Active days</th>
                </tr>
              </thead>
              <tbody>
                {monthlySummary.map((month) => (
                  <tr key={month.name} className="border-t border-white/10">
                    <th scope="row" className="px-3 py-1.5 font-medium text-foreground">
                      {month.name}
                    </th>
                    <td className="px-3 py-1.5">{formatDuration(month.seconds)}</td>
                    <td className="px-3 py-1.5 text-right">{month.activeDays}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
      </CardContent>
    </Card>
  );
});
