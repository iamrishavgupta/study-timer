// Shared formatting + analytics helpers derived from saved sessions.

const MAX_SPLIT_DAYS = 36600;
const DATE_KEY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

function validDate(value) {
  if (value == null || value === '') return null;
  try {
    const resolved = value && typeof value.toDate === 'function' ? value.toDate() : value;
    const date = new Date(resolved);
    return Number.isNaN(date.getTime()) ? null : date;
  } catch {
    return null;
  }
}

function validDuration(value) {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : 0;
}

function sessionList(sessions) {
  return Array.isArray(sessions) ? sessions : [];
}

export function sanitizeDailyDurations(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};

  return Object.fromEntries(
    Object.entries(value).filter(([key, seconds]) => {
      if (!DATE_KEY_PATTERN.test(key) || !validDuration(seconds)) return false;
      const [year, month, day] = key.split('-').map(Number);
      return dateKey(new Date(year, month - 1, day)) === key;
    })
  );
}

export function addDurationToDailyTotals(value, startedAt, endedAt, duration) {
  const totals = sanitizeDailyDurations(value);
  const start = validDate(startedAt);
  const end = validDate(endedAt);
  const safeDuration = validDuration(duration);
  if (!start || !end || end <= start || safeDuration <= 0) return totals;

  const elapsed = end.getTime() - start.getTime();
  let cursor = new Date(start);
  let allocated = 0;
  while (cursor < end) {
    const nextMidnight = new Date(
      cursor.getFullYear(),
      cursor.getMonth(),
      cursor.getDate() + 1
    );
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

// Visits each local calendar day touched by a session exactly once. A valid
// interval receives the saved duration proportionally; legacy data remains on
// its completion (timestamp) date.
function forEachSessionDay(sessions, visit) {
  sessionList(sessions).forEach((session) => {
    if (!session || typeof session !== 'object') return;

    const duration = validDuration(session.duration);
    const dailyDurations = sanitizeDailyDurations(session.dailyDurations);
    const allocatedDuration = Object.values(dailyDurations).reduce(
      (sum, seconds) => sum + seconds,
      0
    );
    if (allocatedDuration > 0) {
      Object.entries(dailyDurations).forEach(([key, seconds]) => {
        const [year, month, day] = key.split('-').map(Number);
        visit(key, duration * (seconds / allocatedDuration), new Date(year, month - 1, day));
      });
      return;
    }

    const start = validDate(session.startedAt);
    const end = validDate(session.endedAt);

    if (start && end && end > start) {
      const elapsed = end.getTime() - start.getTime();
      const estimatedDays = Math.ceil(elapsed / 86400000) + 2;

      // Prevent corrupt, extreme intervals from blocking analytics rendering.
      if (estimatedDays <= MAX_SPLIT_DAYS) {
        let cursor = new Date(start);
        let allocated = 0;

        while (cursor < end) {
          const nextMidnight = new Date(
            cursor.getFullYear(),
            cursor.getMonth(),
            cursor.getDate() + 1
          );
          const segmentEnd = nextMidnight < end ? nextMidnight : end;
          const isLast = segmentEnd.getTime() === end.getTime();
          const seconds = isLast
            ? Math.max(0, duration - allocated)
            : duration * ((segmentEnd.getTime() - cursor.getTime()) / elapsed);

          visit(dateKey(cursor), seconds, cursor);
          allocated += seconds;
          cursor = segmentEnd;
        }
        return;
      }
    }

    const completed = validDate(session.timestamp);
    if (completed) visit(dateKey(completed), duration, completed);
  });
}

export function dateKey(value) {
  const d = validDate(value);
  if (!d) return '';
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate()
  ).padStart(2, '0')}`;
}

// ISO-style week key: weeks start on Monday.
export function getWeekKey(date = new Date()) {
  const d = validDate(date);
  if (!d) return '';
  const diff = (d.getDay() + 6) % 7; // days since Monday (Sun=6, Mon=0 … Sat=5)
  const startOfWeek = new Date(d);
  startOfWeek.setDate(d.getDate() - diff);
  return dateKey(startOfWeek);
}

export function monthKey(value = new Date()) {
  const d = validDate(value);
  if (!d) return '';
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

export function formatDuration(seconds) {
  const safeSeconds = validDuration(seconds);
  const hrs = Math.floor(safeSeconds / 3600);
  const mins = Math.floor((safeSeconds % 3600) / 60);
  if (hrs > 0) return `${hrs}h ${mins}m`;
  return `${mins}m`;
}

// Current calendar week (Monday -> Sunday) with total study seconds per day.
export function getWeeklyData(sessions) {
  const today = new Date();
  const startOfWeek = new Date(today);
  const diff = (today.getDay() + 6) % 7; // days since Monday
  startOfWeek.setDate(today.getDate() - diff); // back to Monday

  const todayKey = dateKey(today);
  const days = [];
  for (let i = 0; i < 7; i++) {
    const d = new Date(startOfWeek);
    d.setDate(startOfWeek.getDate() + i);
    days.push({
      key: dateKey(d),
      label: d.toLocaleDateString(undefined, { weekday: 'short' }).charAt(0),
      fullLabel: d.toLocaleDateString(undefined, { weekday: 'short' }),
      value: 0,
      isToday: dateKey(d) === todayKey,
    });
  }

  const byKey = Object.fromEntries(days.map((d) => [d.key, d]));
  forEachSessionDay(sessions, (key, seconds) => {
    if (byKey[key]) byKey[key].value += seconds;
  });

  return days;
}

// Consecutive days with at least one session, allowing today to be empty.
export function getStreak(sessions) {
  const set = new Set();
  forEachSessionDay(sessions, (key, seconds) => {
    if (seconds > 0) set.add(key);
  });
  if (!set.size) return 0;

  const cursor = new Date();
  if (!set.has(dateKey(cursor))) cursor.setDate(cursor.getDate() - 1);

  let streak = 0;
  while (set.has(dateKey(cursor))) {
    streak++;
    cursor.setDate(cursor.getDate() - 1);
  }
  return streak;
}

// Total study time grouped by subject, sorted by most studied.
export function getSubjectBreakdown(sessions) {
  const map = {};
  sessionList(sessions).forEach((session) => {
    if (!session || typeof session !== 'object') return;
    const name = (typeof session.subject === 'string' && session.subject.trim()) || 'Untagged';
    map[name] = (map[name] || 0) + validDuration(session.duration);
  });

  const total = Object.values(map).reduce((a, b) => a + b, 0);
  return Object.entries(map)
    .map(([name, value]) => ({ name, value, pct: total ? value / total : 0 }))
    .sort((a, b) => b.value - a.value);
}

export function getSubjectTotalsForDate(sessions, ref = new Date()) {
  const target = dateKey(ref);
  const totals = {};
  if (!target) return totals;

  sessionList(sessions).forEach((session) => {
    const subject =
      (typeof session?.subject === 'string' && session.subject.trim()) || 'Untagged';
    forEachSessionDay([session], (key, seconds) => {
      if (key === target) totals[subject] = (totals[subject] || 0) + seconds;
    });
  });
  return totals;
}

// Total saved-session seconds that fall in "today" for the given reference date.
export function sumTodaySessions(sessions, ref = new Date()) {
  const target = dateKey(ref);
  if (!target) return 0;
  let total = 0;
  forEachSessionDay(sessions, (key, seconds) => {
    if (key === target) total += seconds;
  });
  return total;
}

// Total saved-session seconds that fall in the current (Monday-based) week.
export function sumWeekSessions(sessions, ref = new Date()) {
  const target = getWeekKey(ref);
  if (!target) return 0;
  let total = 0;
  forEachSessionDay(sessions, (_key, seconds, day) => {
    if (getWeekKey(day) === target) total += seconds;
  });
  return total;
}

// Total saved-session seconds across all time.
export function sumAllSessions(sessions) {
  return sessionList(sessions).reduce(
    (sum, session) => sum + validDuration(session && session.duration),
    0
  );
}

// Total saved-session seconds that fall in the current month.
export function sumMonthSessions(sessions, ref = new Date()) {
  const target = monthKey(ref);
  if (!target) return 0;
  let total = 0;
  forEachSessionDay(sessions, (_key, seconds, day) => {
    if (monthKey(day) === target) total += seconds;
  });
  return total;
}

// Map of dateKey -> total study seconds, for calendar/heatmap views.
export function getDailyTotals(sessions) {
  const map = {};
  forEachSessionDay(sessions, (key, seconds) => {
    map[key] = (map[key] || 0) + seconds;
  });
  return map;
}

// Distinct years (desc) that have at least one session, always including now.
export function getStudyYears(sessions) {
  const years = new Set([new Date().getFullYear()]);
  forEachSessionDay(sessions, (_key, _seconds, day) => years.add(day.getFullYear()));
  return [...years].sort((a, b) => b - a);
}

export function getUniqueSubjects(sessions) {
  const seen = [];
  sessionList(sessions).forEach((session) => {
    const name = session && typeof session.subject === 'string' && session.subject.trim();
    if (name && !seen.includes(name)) seen.push(name);
  });
  return seen;
}
