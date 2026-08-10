import React, { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';

import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { CalendarLogo } from '@/components/Icons';
import { cn } from '@/lib/utils';
import { dateKey, getDailyTotals, formatDuration } from '@/lib/stats';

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

export function CalendarHeatmap({ sessions }) {
  const now = new Date();
  const [year, setYear] = useState(now.getFullYear());

  const totals = useMemo(() => getDailyTotals(sessions), [sessions]);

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

  const yearTotal = useMemo(() => {
    let sum = 0;
    for (const [k, v] of Object.entries(totals)) {
      if (Number(k.split('-')[0]) === year) sum += v;
    }
    return sum;
  }, [totals, year]);

  const todayKey = dateKey(now);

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
              onClick={() => setYear((y) => y - 1)}
              aria-label="Previous year"
            >
              <ChevronLeft className="size-4" />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              onClick={() => setYear((y) => y + 1)}
              aria-label="Next year"
            >
              <ChevronRight className="size-4" />
            </Button>
          </div>
        </div>

        {/* Year (GitHub-style) grid */}
        <div className="flex gap-2 overflow-x-auto pb-1">
          {/* Weekday labels */}
          <div className="mt-[18px] flex shrink-0 flex-col gap-[3px] pr-1">
            {WEEKDAYS.map((d, i) => (
              <span key={d} className="h-3 text-[9px] leading-3 text-muted-foreground">
                {i % 2 === 0 ? d : ''}
              </span>
            ))}
          </div>

          <div className="flex flex-col gap-[3px]">
            {/* Month labels */}
            <div className="flex gap-[3px]">
              {yearColumns.map((col, i) => (
                <div key={i} className="relative h-3.5 w-3">
                  {col.monthLabel && (
                    <span className="absolute left-0 top-0 whitespace-nowrap text-[9px] text-muted-foreground">
                      {col.monthLabel}
                    </span>
                  )}
                </div>
              ))}
            </div>

            {/* Columns of days */}
            <div className="flex gap-[3px]">
              {yearColumns.map((col, ci) => (
                <div key={ci} className="flex flex-col gap-[3px]">
                  {col.days.map((date, di) => {
                    const key = dateKey(date);
                    const inYear = date.getFullYear() === year;
                    const secs = totals[key] || 0;
                    return (
                      <div
                        key={di}
                        title={cellTitle(date, secs)}
                        className={cn(
                          'size-3 rounded-[3px] ring-1 ring-inset ring-black/5 dark:ring-white/5',
                          inYear ? LEVEL_CLASS[levelFor(secs)] : 'bg-transparent ring-transparent',
                          key === todayKey && 'ring-2 ring-primary'
                        )}
                      />
                    );
                  })}
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Legend */}
        <div className="flex items-center gap-1.5 self-end text-[10px] text-muted-foreground">
          <span>Less</span>
          {LEVEL_CLASS.map((c, i) => (
            <span
              key={i}
              className={cn('size-3 rounded-[3px] ring-1 ring-inset ring-black/5 dark:ring-white/5', c)}
            />
          ))}
          <span>More</span>
        </div>
      </CardContent>
    </Card>
  );
}
