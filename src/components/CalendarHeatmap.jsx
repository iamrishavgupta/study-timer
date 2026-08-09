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
  const [view, setView] = useState('year'); // 'year' | 'month'
  const now = new Date();
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth());

  const totals = useMemo(() => getDailyTotals(sessions), [sessions]);

  // --- Year grid (GitHub-style, Monday-based columns) ---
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

  // --- Month grid (calendar weeks as rows) ---
  const monthWeeks = useMemo(() => {
    const first = new Date(year, month, 1);
    const gridStart = new Date(first);
    gridStart.setDate(1 - mondayOffset(first));

    const weeks = [];
    const cur = new Date(gridStart);
    for (let w = 0; w < 6; w++) {
      const days = [];
      for (let i = 0; i < 7; i++) {
        days.push(new Date(cur));
        cur.setDate(cur.getDate() + 1);
      }
      weeks.push(days);
    }
    return weeks;
  }, [year, month]);

  // Total for the visible period.
  const periodTotal = useMemo(() => {
    let sum = 0;
    for (const [k, v] of Object.entries(totals)) {
      const [y, m] = k.split('-').map(Number);
      if (view === 'year' ? y === year : y === year && m - 1 === month) sum += v;
    }
    return sum;
  }, [totals, view, year, month]);

  const goPrev = () => {
    if (view === 'year') setYear((y) => y - 1);
    else if (month === 0) {
      setMonth(11);
      setYear((y) => y - 1);
    } else setMonth((m) => m - 1);
  };

  const goNext = () => {
    if (view === 'year') setYear((y) => y + 1);
    else if (month === 11) {
      setMonth(0);
      setYear((y) => y + 1);
    } else setMonth((m) => m + 1);
  };

  const todayKey = dateKey(now);

  return (
    <Card>
      <CardContent className="flex flex-col gap-4">
        {/* Header */}
        <div className="flex flex-wrap items-center gap-2">
          <CalendarLogo className="size-5" />
          <h2 className="text-lg font-semibold">Activity</h2>
          <span className="text-sm font-medium text-muted-foreground">
            {formatDuration(periodTotal)}
            {view === 'year'
              ? ` in ${year}`
              : ` in ${MONTHS[month]} ${year}`}
          </span>

          <div className="ml-auto flex items-center gap-1.5">
            <div className="inline-flex rounded-full bg-muted p-1">
              <button
                onClick={() => setView('month')}
                className={cn(
                  'rounded-full px-3 py-1 text-xs font-medium transition-colors',
                  view === 'month'
                    ? 'bg-background text-foreground shadow-sm'
                    : 'text-muted-foreground hover:text-foreground'
                )}
              >
                Month
              </button>
              <button
                onClick={() => setView('year')}
                className={cn(
                  'rounded-full px-3 py-1 text-xs font-medium transition-colors',
                  view === 'year'
                    ? 'bg-background text-foreground shadow-sm'
                    : 'text-muted-foreground hover:text-foreground'
                )}
              >
                Year
              </button>
            </div>
            <Button variant="ghost" size="icon" onClick={goPrev} aria-label="Previous">
              <ChevronLeft className="size-4" />
            </Button>
            <Button variant="ghost" size="icon" onClick={goNext} aria-label="Next">
              <ChevronRight className="size-4" />
            </Button>
          </div>
        </div>

        {/* Year (GitHub-style) view */}
        {view === 'year' && (
          <div className="flex gap-2 overflow-x-auto pb-1">
            {/* Weekday labels */}
            <div className="mt-[18px] flex shrink-0 flex-col gap-[3px] pr-1">
              {WEEKDAYS.map((d, i) => (
                <span
                  key={d}
                  className="h-3 text-[9px] leading-3 text-muted-foreground"
                >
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
        )}

        {/* Month view */}
        {view === 'month' && (
          <div className="flex flex-col gap-1.5">
            <div className="grid grid-cols-7 gap-1.5">
              {WEEKDAYS.map((d) => (
                <span key={d} className="text-center text-[10px] text-muted-foreground">
                  {d}
                </span>
              ))}
            </div>
            {monthWeeks.map((week, wi) => (
              <div key={wi} className="grid grid-cols-7 gap-1.5">
                {week.map((date, di) => {
                  const key = dateKey(date);
                  const inMonth = date.getMonth() === month;
                  const secs = totals[key] || 0;
                  return (
                    <div
                      key={di}
                      title={cellTitle(date, secs)}
                      className={cn(
                        'flex aspect-square items-start justify-end rounded-md p-1 text-[10px] ring-1 ring-inset ring-black/5 dark:ring-white/5',
                        inMonth ? LEVEL_CLASS[levelFor(secs)] : 'bg-transparent ring-transparent text-muted-foreground/40',
                        levelFor(secs) >= 3 ? 'text-primary-foreground' : 'text-muted-foreground',
                        key === todayKey && 'ring-2 ring-primary'
                      )}
                    >
                      {inMonth ? date.getDate() : ''}
                    </div>
                  );
                })}
              </div>
            ))}
          </div>
        )}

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
