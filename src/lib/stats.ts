import type { StudySession } from "@/types/study";

const MAX_SPLIT_DAYS = 36600;
const DATE_KEY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

type DateInput = string | number | Date | { toDate?: () => Date } | null | undefined;

export function validDate(value: DateInput): Date | null {
  if (value == null || value === "") return null;
  try {
    const resolved =
      typeof value === "object" && value !== null && "toDate" in value && typeof value.toDate === "function"
        ? value.toDate()
        : value;
    const date = new Date(resolved as string | number | Date);
    return Number.isNaN(date.getTime()) ? null : date;
  } catch {
    return null;
  }
}

export function validDuration(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : 0;
}

function sessionList(sessions: unknown): StudySession[] {
  return Array.isArray(sessions) ? (sessions as StudySession[]) : [];
}

export function dateKey(value: DateInput): string {
  const d = validDate(value);
  if (!d) return "";
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(
    d.getDate()
  ).padStart(2, "0")}`;
}

export function sanitizeDailyDurations(value: unknown): Record<string, number> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};

  return Object.fromEntries(
    Object.entries(value).filter(([key, seconds]) => {
      if (!DATE_KEY_PATTERN.test(key) || !validDuration(seconds)) return false;
      const [year, month, day] = key.split("-").map(Number);
      return dateKey(new Date(year, month - 1, day)) === key;
    })
  ) as Record<string, number>;
}

export function addDurationToDailyTotals(
  value: unknown,
  startedAt: DateInput,
  endedAt: DateInput,
  duration: number
): Record<string, number> {
  const totals = sanitizeDailyDurations(value);
  const start = validDate(startedAt);
  const end = validDate(endedAt);
  const safeDuration = validDuration(duration);
  if (!start || !end || end <= start || safeDuration <= 0) return totals;

  const elapsed = end.getTime() - start.getTime();
  let cursor = new Date(start);
  let allocated = 0;
  while (cursor < end) {
    const nextMidnight = new Date(cursor.getFullYear(), cursor.getMonth(), cursor.getDate() + 1);
    const segmentEnd = nextMidnight < end ? nextMidnight : end;
    const isLast = segmentEnd.getTime() === end.getTime();
    const seconds = isLast
      ? Math.max(0, safeDuration - allocated)
      : safeDuration * ((segmentEnd.getTime() - cursor.getTime()) / elapsed);
    const key = dateKey(cursor);
    totals[key] = (totals[key] || 0) + seconds;
    allocated += seconds;
    cursor = segmentEnd;
  }
  return totals;
}

export function forEachSessionDay(
  sessions: unknown,
  visit: (key: string, seconds: number, day: Date, session: StudySession) => void
): void {
  sessionList(sessions).forEach((session) => {
    if (!session || typeof session !== "object") return;

    const duration = validDuration(session.duration);
    const dailyDurations = sanitizeDailyDurations(session.dailyDurations);
    const allocatedDuration = Object.values(dailyDurations).reduce((sum, seconds) => sum + seconds, 0);
    if (allocatedDuration > 0) {
      Object.entries(dailyDurations).forEach(([key, seconds]) => {
        const [year, month, day] = key.split("-").map(Number);
        visit(key, duration * (seconds / allocatedDuration), new Date(year, month - 1, day), session);
      });
      return;
    }

    const start = validDate(session.startedAt);
    const end = validDate(session.endedAt);

    if (start && end && end > start) {
      const elapsed = end.getTime() - start.getTime();
      const estimatedDays = Math.ceil(elapsed / 86400000) + 2;

      if (estimatedDays <= MAX_SPLIT_DAYS) {
        let cursor = new Date(start);
        let allocated = 0;

        while (cursor < end) {
          const nextMidnight = new Date(cursor.getFullYear(), cursor.getMonth(), cursor.getDate() + 1);
          const segmentEnd = nextMidnight < end ? nextMidnight : end;
          const isLast = segmentEnd.getTime() === end.getTime();
          const seconds = isLast
            ? Math.max(0, duration - allocated)
            : duration * ((segmentEnd.getTime() - cursor.getTime()) / elapsed);

          visit(dateKey(cursor), seconds, cursor, session);
          allocated += seconds;
          cursor = segmentEnd;
        }
        return;
      }
    }

    const completed = validDate(session.timestamp);
    if (completed) visit(dateKey(completed), duration, completed, session);
  });
}

export function getWeekKey(date: DateInput = new Date()): string {
  const d = validDate(date);
  if (!d) return "";
  const diff = (d.getDay() + 6) % 7;
  const startOfWeek = new Date(d);
  startOfWeek.setDate(d.getDate() - diff);
  return dateKey(startOfWeek);
}

export function monthKey(value: DateInput = new Date()): string {
  const d = validDate(value);
  if (!d) return "";
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

export function formatDuration(seconds: number): string {
  const safeSeconds = validDuration(seconds);
  const hrs = Math.floor(safeSeconds / 3600);
  const mins = Math.floor((safeSeconds % 3600) / 60);
  if (hrs > 0) return `${hrs}h ${mins}m`;
  return `${mins}m`;
}

export function formatTimerClock(seconds: number, forceHours = false): string {
  const totalSeconds = Number.isFinite(seconds) ? Math.max(0, Math.floor(seconds)) : 0;
  const hrs = Math.floor(totalSeconds / 3600);
  const mins = Math.floor((totalSeconds % 3600) / 60);
  const secs = totalSeconds % 60;
  if (hrs > 0 || forceHours) {
    return `${String(hrs).padStart(2, "0")}:${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
  }
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export interface WeeklyDayDatum {
  key: string;
  label: string;
  fullLabel: string;
  value: number;
  hours: number;
  isToday: boolean;
}

export function getWeeklyData(sessions: StudySession[], ref: Date = new Date()): WeeklyDayDatum[] {
  const today = new Date(ref);
  const startOfWeek = new Date(today);
  const diff = (today.getDay() + 6) % 7;
  startOfWeek.setDate(today.getDate() - diff);

  const todayKey = dateKey(today);
  const days: WeeklyDayDatum[] = [];
  for (let i = 0; i < 7; i++) {
    const d = new Date(startOfWeek);
    d.setDate(startOfWeek.getDate() + i);
    days.push({
      key: dateKey(d),
      label: d.toLocaleDateString(undefined, { weekday: "short" }).charAt(0),
      fullLabel: d.toLocaleDateString(undefined, { weekday: "short" }),
      value: 0,
      hours: 0,
      isToday: dateKey(d) === todayKey,
    });
  }

  const byKey = Object.fromEntries(days.map((d) => [d.key, d]));
  forEachSessionDay(sessions, (key, seconds) => {
    if (byKey[key]) {
      byKey[key].value += seconds;
      byKey[key].hours = Number((byKey[key].value / 3600).toFixed(2));
    }
  });

  return days;
}

export function getStreak(sessions: StudySession[], ref: Date = new Date()): number {
  const set = new Set<string>();
  forEachSessionDay(sessions, (key, seconds) => {
    if (seconds > 0) set.add(key);
  });
  if (!set.size) return 0;

  const cursor = new Date(ref);
  if (!set.has(dateKey(cursor))) cursor.setDate(cursor.getDate() - 1);

  let streak = 0;
  while (set.has(dateKey(cursor))) {
    streak++;
    cursor.setDate(cursor.getDate() - 1);
  }
  return streak;
}

export function getLongestStreak(sessions: StudySession[]): number {
  const keys = new Set<string>();
  forEachSessionDay(sessions, (key, seconds) => {
    if (seconds > 0) keys.add(key);
  });
  if (!keys.size) return 0;
  const sorted = [...keys].sort();
  let longest = 1;
  let current = 1;

  for (let i = 1; i < sorted.length; i++) {
    const [y1, m1, d1] = sorted[i - 1].split("-").map(Number);
    const [y2, m2, d2] = sorted[i].split("-").map(Number);
    const prev = new Date(y1, m1 - 1, d1);
    const next = new Date(y2, m2 - 1, d2);
    const diffDays = Math.round((next.getTime() - prev.getTime()) / 86400000);
    if (diffDays === 1) {
      current += 1;
      longest = Math.max(longest, current);
    } else if (diffDays > 1) {
      current = 1;
    }
  }
  return longest;
}

export function getSubjectBreakdown(sessions: StudySession[]) {
  const map: Record<string, number> = {};
  sessionList(sessions).forEach((session) => {
    if (!session || typeof session !== "object") return;
    const name = (typeof session.subject === "string" && session.subject.trim()) || "Untagged";
    map[name] = (map[name] || 0) + validDuration(session.duration);
  });

  const total = Object.values(map).reduce((a, b) => a + b, 0);
  return Object.entries(map)
    .map(([name, value]) => ({
      name,
      value,
      hours: Number((value / 3600).toFixed(2)),
      pct: total ? value / total : 0,
    }))
    .sort((a, b) => b.value - a.value);
}

export function getSubjectTotalsForDate(sessions: StudySession[], ref: Date = new Date()): Record<string, number> {
  const target = dateKey(ref);
  const totals: Record<string, number> = {};
  if (!target) return totals;

  sessionList(sessions).forEach((session) => {
    const subject = (typeof session?.subject === "string" && session.subject.trim()) || "Untagged";
    forEachSessionDay([session], (key, seconds) => {
      if (key === target) totals[subject] = (totals[subject] || 0) + seconds;
    });
  });
  return totals;
}

export function sumTodaySessions(sessions: StudySession[], ref: Date = new Date()): number {
  const target = dateKey(ref);
  if (!target) return 0;
  let total = 0;
  forEachSessionDay(sessions, (key, seconds) => {
    if (key === target) total += seconds;
  });
  return total;
}

export function sumWeekSessions(sessions: StudySession[], ref: Date = new Date()): number {
  const target = getWeekKey(ref);
  if (!target) return 0;
  let total = 0;
  forEachSessionDay(sessions, (_key, seconds, day) => {
    if (getWeekKey(day) === target) total += seconds;
  });
  return total;
}

export function sumMonthSessions(sessions: StudySession[], ref: Date = new Date()): number {
  const target = monthKey(ref);
  if (!target) return 0;
  let total = 0;
  forEachSessionDay(sessions, (_key, seconds, day) => {
    if (monthKey(day) === target) total += seconds;
  });
  return total;
}

export function sumAllSessions(sessions: StudySession[]): number {
  return sessionList(sessions).reduce((sum, session) => sum + validDuration(session?.duration), 0);
}

export function getDailyTotals(sessions: StudySession[]): Record<string, number> {
  const map: Record<string, number> = {};
  forEachSessionDay(sessions, (key, seconds) => {
    map[key] = (map[key] || 0) + seconds;
  });
  return map;
}

export function getStudyYears(sessions: StudySession[]): number[] {
  const years = new Set([new Date().getFullYear()]);
  forEachSessionDay(sessions, (_key, _seconds, day) => years.add(day.getFullYear()));
  return [...years].sort((a, b) => b - a);
}

export function getUniqueSubjects(sessions: StudySession[]): string[] {
  const seen: string[] = [];
  sessionList(sessions).forEach((session) => {
    const name = session && typeof session.subject === "string" && session.subject.trim();
    if (name && !seen.includes(name)) seen.push(name);
  });
  return seen;
}

export function getHourOfDayDistribution(sessions: StudySession[]) {
  const buckets = Array.from({ length: 24 }, (_, hour) => ({
    hour,
    label: `${String(hour).padStart(2, "0")}:00`,
    seconds: 0,
    minutes: 0,
    sessions: 0,
  }));

  sessionList(sessions).forEach((session) => {
    const date = validDate(session.startedAt || session.timestamp);
    if (!date) return;
    const h = date.getHours();
    const dur = validDuration(session.duration);
    buckets[h].seconds += dur;
    buckets[h].minutes = Math.round(buckets[h].seconds / 60);
    buckets[h].sessions += 1;
  });

  return buckets;
}

export function getDayOfWeekDistribution(sessions: StudySession[]) {
  const labels = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
  const buckets = labels.map((day, idx) => ({
    day,
    dayIndex: idx,
    seconds: 0,
    hours: 0,
  }));

  forEachSessionDay(sessions, (_key, seconds, dayDate) => {
    const idx = (dayDate.getDay() + 6) % 7;
    buckets[idx].seconds += seconds;
    buckets[idx].hours = Number((buckets[idx].seconds / 3600).toFixed(2));
  });

  return buckets;
}

export function getMonthlySeries(sessions: StudySession[], days = 30, ref: Date = new Date()) {
  const totals = getDailyTotals(sessions);
  const series: { key: string; label: string; seconds: number; minutes: number; hours: number }[] = [];
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(ref);
    d.setDate(ref.getDate() - i);
    const key = dateKey(d);
    const secs = totals[key] || 0;
    series.push({
      key,
      label: d.toLocaleDateString(undefined, { month: "short", day: "numeric" }),
      seconds: secs,
      minutes: Math.round(secs / 60),
      hours: Number((secs / 3600).toFixed(2)),
    });
  }
  return series;
}

export function getDurationDistribution(sessions: StudySession[]) {
  const buckets = [
    { label: "< 15m", count: 0 },
    { label: "15–30m", count: 0 },
    { label: "30–60m", count: 0 },
    { label: "60–90m", count: 0 },
    { label: "90m+", count: 0 },
  ];
  sessionList(sessions).forEach((s) => {
    const mins = validDuration(s.duration) / 60;
    if (mins < 15) buckets[0].count += 1;
    else if (mins < 30) buckets[1].count += 1;
    else if (mins < 60) buckets[2].count += 1;
    else if (mins < 90) buckets[3].count += 1;
    else buckets[4].count += 1;
  });
  return buckets;
}

export function getFactualInsights(sessions: StudySession[], ref: Date = new Date()): string[] {
  const list = sessionList(sessions);
  if (list.length === 0) return [];

  const insights: string[] = [];
  const totalSecs = sumAllSessions(list);
  const avgSessionSecs = totalSecs / list.length;
  insights.push(`Average session duration is ${formatDuration(avgSessionSecs)} across ${list.length} recorded session${list.length === 1 ? "" : "s"}.`);

  const bySubject = getSubjectBreakdown(list).filter((s) => s.name !== "Untagged");
  if (bySubject.length > 0) {
    const top = bySubject[0];
    insights.push(
      `Most studied subject is ${top.name} with ${formatDuration(top.value)} (${Math.round(top.pct * 100)}% of tracked time).`
    );
  }

  const hourly = getHourOfDayDistribution(list);
  const bestHour = [...hourly].sort((a, b) => b.seconds - a.seconds)[0];
  if (bestHour && bestHour.seconds > 0) {
    const endHour = (bestHour.hour + 1) % 24;
    insights.push(
      `Most productive study window starts around ${String(bestHour.hour).padStart(2, "0")}:00–${String(endHour).padStart(2, "0")}:00.`
    );
  }

  const thisWeek = sumWeekSessions(list, ref);
  const prevWeekRef = new Date(ref);
  prevWeekRef.setDate(ref.getDate() - 7);
  const lastWeek = sumWeekSessions(list, prevWeekRef);
  if (lastWeek > 0) {
    const diffPct = Math.round(((thisWeek - lastWeek) / lastWeek) * 100);
    if (diffPct > 0) {
      insights.push(`This week's study volume is ${diffPct}% higher than last week (${formatDuration(thisWeek)} vs ${formatDuration(lastWeek)}).`);
    } else if (diffPct < 0) {
      insights.push(`This week is ${Math.abs(diffPct)}% below last week (${formatDuration(thisWeek)} vs ${formatDuration(lastWeek)}).`);
    } else {
      insights.push(`This week matches last week's pace at ${formatDuration(thisWeek)}.`);
    }
  }

  const activeDays = Object.values(getDailyTotals(list)).filter((s) => s > 0).length;
  if (activeDays > 0) {
    insights.push(`You have logged focus time on ${activeDays} active day${activeDays === 1 ? "" : "s"}, with a longest streak of ${getLongestStreak(list)} day${getLongestStreak(list) === 1 ? "" : "s"}.`);
  }

  return insights;
}
