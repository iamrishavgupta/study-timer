import React, { useEffect, useMemo, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { ChevronLeft, ChevronRight } from 'lucide-react';

import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { CalendarLogo } from '@/components/Icons';
import { cn } from '@/lib/utils';
import { dateKey, getDailyTotals, formatDuration, getStudyYears } from '@/lib/stats';

// Colour intensity buckets (tuned for study minutes).
const LEVEL_CLASS = [
  'bg-muted',
  'bg-primary/25',
  'bg-primary/45',
  'bg-primary/70',
  'bg-primary',
];

function levelFor(seconds) {
  if (!seconds) return 0;
  const m = seconds / 60;
  if (m < 30) return 1;
  if (m < 60) return 2;
  if (m < 120) return 3;
  return 4;
}

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const MONTHS = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
];

// Days since Monday (Mon=0 … Sun=6).
const mondayOffset = (d) => (d.getDay() + 6) % 7;

function cellTitle(date, seconds) {
  const label = date.toLocaleDateString(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
  return `${label} · ${seconds ? formatDuration(seconds) : 'No study'}`;
}

function dateFromKey(key) {
  const [year, month, day] = key.split('-').map(Number);
  return new Date(year, month - 1, day);
}

export const CalendarHeatmap = React.memo(function CalendarHeatmap({ sessions, onSelectDate }) {
  const now = new Date();
  const currentYear = now.getFullYear();
  const todayKey = dateKey(now);
  const [year, setYear] = useState(currentYear);
  const [selectedKey, setSelectedKey] = useState(todayKey);
  const shouldReduceMotion = useReducedMotion();

  const totals = useMemo(() => getDailyTotals(sessions), [sessions]);
  const studyYears = useMemo(() => getStudyYears(sessions).sort((a, b) => a - b), [sessions]);

  useEffect(() => {
    if (studyYears.includes(year)) return;
    setYear(currentYear);
    setSelectedKey(todayKey);
  }, [currentYear, studyYears, todayKey, year]);

  // GitHub-style grid, Monday-based columns spanning the calendar year.
  const yearColumns = useMemo(() => {
    const start = new Date(year, 0, 1);
    start.setDate(start.getDate() - mondayOffset(start)); // back to Monday
    const end = new Date(year, 11, 31);
    end.setDate(end.getDate() + (6 - mondayOffset(end))); // forward to Sunday

    const columns = [];
    const cur = new Date(start);
    let prevMonth = -1;
    while (cur <= end) {
      const days = [];
      let monthLabel = '';
      for (let i = 0; i < 7; i++) {
        const date = new Date(cur);
        if (i === 0) {
          // Label the column when its week introduces a new month.
          if (date.getMonth() !== prevMonth && date.getFullYear() === year) {
            monthLabel = MONTHS[date.getMonth()];
            prevMonth = date.getMonth();
          }
        }
        days.push(date);
        cur.setDate(cur.getDate() + 1);
      }
      columns.push({ days, monthLabel });
    }
    return columns;
  }, [year]);

  const monthlySummary = useMemo(() => {
    const months = MONTHS.map((name) => ({ name, seconds: 0, activeDays: 0 }));
    for (const [key, seconds] of Object.entries(totals)) {
      const [entryYear, entryMonth] = key.split('-').map(Number);
      if (entryYear === year && seconds > 0) {
        months[entryMonth - 1].seconds += seconds;
        months[entryMonth - 1].activeDays += 1;
      }
    }
    return months;
  }, [totals, year]);

  const yearTotal = monthlySummary.reduce((sum, month) => sum + month.seconds, 0);
  const selectedDate = dateFromKey(selectedKey);
  const selectedSeconds = totals[selectedKey] || 0;
  const selectedLabel = cellTitle(selectedDate, selectedSeconds);

  const selectYear = (nextYear) => {
    if (!studyYears.includes(nextYear)) return;
    setYear(nextYear);
    setSelectedKey(nextYear === currentYear ? todayKey : `${nextYear}-01-01`);
  };

  const moveSelection = (currentDate, deltaDays) => {
    const next = new Date(currentDate);
    next.setDate(next.getDate() + deltaDays);
    if (next.getFullYear() !== year) return;
    const nextKey = dateKey(next);
    setSelectedKey(nextKey);
    requestAnimationFrame(() => {
      document.querySelector(`[data-activity-date="${nextKey}"]`)?.focus();
    });
  };

  const handleCellKeyDown = (event, date) => {
    const moves = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };
    if (moves[event.key]) {
      event.preventDefault();
      moveSelection(date, moves[event.key]);
    } else if (event.key === 'Home' || event.key === 'End') {
      event.preventDefault();
      const next = new Date(date);
      next.setMonth(event.key === 'Home' ? 0 : 11, event.key === 'Home' ? 1 : 31);
      moveSelection(date, Math.round((next - date) / 86400000));
    }
  };

  return (
    <Card>
      <CardContent className="flex flex-col gap-4">
        {/* Header */}
        <div className="flex flex-wrap items-center gap-2">
          <CalendarLogo className="size-5" />
          <h2 className="text-lg font-semibold">Activity</h2>
          <span className="text-sm font-medium text-muted-foreground">
            {formatDuration(yearTotal)} in {year}
          </span>

          <div className="ml-auto flex items-center gap-1.5">
            <Button
              variant="ghost"
              size="icon"
              onClick={() => selectYear(year - 1)}
              disabled={!studyYears.includes(year - 1)}
              aria-label="Previous year with study activity"
            >
              <ChevronLeft className="size-4" />
            </Button>
            <select
              value={year}
              onChange={(event) => selectYear(Number(event.target.value))}
              className="min-h-11 rounded-md border border-input bg-transparent px-2 text-sm font-semibold outline-none focus-visible:ring-2 focus-visible:ring-ring"
              aria-label="Activity year"
            >
              {studyYears.map((availableYear) => (
                <option key={availableYear} value={availableYear}>{availableYear}</option>
              ))}
            </select>
            <Button
              variant="ghost"
              size="icon"
              onClick={() => selectYear(year + 1)}
              disabled={!studyYears.includes(year + 1)}
              aria-label="Next year with study activity"
            >
              <ChevronRight className="size-4" />
            </Button>
          </div>
        </div>

        {/* Year (GitHub-style) grid */}
        <div className="activity-scroll flex gap-2 overflow-x-auto pb-2" role="region" aria-label={`${year} activity calendar; scroll horizontally to see all days`}>
          {/* Weekday labels */}
          <div className="mt-[18px] flex shrink-0 flex-col pr-1" aria-hidden="true">
            {WEEKDAYS.map((d, i) => (
              <span key={d} className="h-6 text-[9px] leading-6 text-muted-foreground">
                {i % 2 === 0 ? d : ''}
              </span>
            ))}
          </div>

          <div className="flex flex-col gap-[3px]">
            {/* Month labels */}
            <div className="flex" aria-hidden="true">
              {yearColumns.map((col, i) => (
                <div key={i} className="relative h-3.5 w-6">
                  {col.monthLabel && (
                    <span className="absolute left-0 top-0 whitespace-nowrap text-[9px] text-muted-foreground">
                      {col.monthLabel}
                    </span>
                  )}
                </div>
              ))}
            </div>

            {/* Columns of days */}
            <div className="flex" aria-label={`${year} daily study activity`}>
              {yearColumns.map((col, ci) => (
                <div key={ci} className="flex flex-col">
                  {col.days.map((date) => {
                    const key = dateKey(date);
                    const inYear = date.getFullYear() === year;
                    const secs = totals[key] || 0;
                    const title = cellTitle(date, secs);
                    const cellVisualClass = cn(
                      'size-3 rounded-[3px] ring-1 ring-inset ring-black/5 dark:ring-white/5',
                      inYear ? LEVEL_CLASS[levelFor(secs)] : 'bg-transparent ring-transparent',
                      key === todayKey && 'ring-2 ring-primary'
                    );

                    if (!inYear) {
                      return (
                        <span
                          key={key}
                          className="flex size-6 items-center justify-center"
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
                        aria-label={`${title}${key === todayKey ? ' · Today' : ''}`}
                        aria-pressed={selectedKey === key}
                        aria-current={key === todayKey ? 'date' : undefined}
                        data-activity-date={key}
                        tabIndex={selectedKey === key ? 0 : -1}
                        onClick={() => {
                          setSelectedKey(key);
                          onSelectDate?.(key);
                        }}
                        onKeyDown={(event) => handleCellKeyDown(event, date)}
                        className="flex size-6 cursor-pointer touch-manipulation items-center justify-center rounded-md border-0 bg-transparent p-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1"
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

        <motion.p
          key={selectedKey}
          className="text-sm text-muted-foreground"
          initial={shouldReduceMotion ? false : { opacity: 0, y: -2 }}
          animate={{ opacity: 1, y: 0 }}
          transition={shouldReduceMotion ? { duration: 0 } : { duration: 0.18 }}
          aria-live="polite"
        >
          <span className="font-medium text-foreground">Selected day:</span> {selectedLabel}
        </motion.p>

        {/* Legend */}
        <div className="flex items-center gap-1.5 self-end text-[10px] text-muted-foreground" aria-hidden="true">
          <span>Less</span>
          {LEVEL_CLASS.map((c, i) => (
            <span
              key={i}
              className={cn('size-3 rounded-[3px] ring-1 ring-inset ring-black/5 dark:ring-white/5', c)}
            />
          ))}
          <span>More</span>
        </div>

        <details className="text-xs text-muted-foreground">
          <summary className="w-fit cursor-pointer rounded-sm font-medium text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
            Accessible monthly summary
          </summary>
          <div className="mt-2 max-h-48 overflow-auto rounded-md border">
            <table className="w-full text-left tabular-nums">
              <caption className="sr-only">Study activity by month for {year}</caption>
              <thead className="sticky top-0 bg-background">
                <tr>
                  <th scope="col" className="px-2 py-1">Month</th>
                  <th scope="col" className="px-2 py-1">Study time</th>
                  <th scope="col" className="px-2 py-1 text-right">Active days</th>
                </tr>
              </thead>
              <tbody>
                {monthlySummary.map((month) => (
                  <tr key={month.name} className="border-t">
                    <th scope="row" className="px-2 py-1 font-medium text-foreground">{month.name}</th>
                    <td className="px-2 py-1">{formatDuration(month.seconds)}</td>
                    <td className="px-2 py-1 text-right">{month.activeDays}</td>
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
