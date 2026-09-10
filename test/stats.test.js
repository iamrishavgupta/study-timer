import assert from 'node:assert/strict';
import test from 'node:test';

import {
  addDurationToDailyTotals,
  getDailyTotals,
  sanitizeDailyDurations,
  sumAllSessions,
} from '../src/lib/stats.js';

test('splits active study time across local midnight', () => {
  const start = new Date(2026, 8, 8, 23, 30);
  const end = new Date(2026, 8, 9, 0, 30);
  const totals = addDurationToDailyTotals({}, start, end, 3600);

  assert.deepEqual(totals, {
    '2026-09-08': 1800,
    '2026-09-09': 1800,
  });
});

test('keeps resumed study periods on the days when they occurred', () => {
  let dailyDurations = addDurationToDailyTotals(
    {},
    new Date(2026, 8, 7, 9),
    new Date(2026, 8, 7, 10),
    3600
  );
  dailyDurations = addDurationToDailyTotals(
    dailyDurations,
    new Date(2026, 8, 9, 9),
    new Date(2026, 8, 9, 10),
    3600
  );

  const session = {
    duration: 7200,
    dailyDurations,
    startedAt: new Date(2026, 8, 9, 8).toISOString(),
    endedAt: new Date(2026, 8, 9, 10).toISOString(),
    timestamp: new Date(2026, 8, 9, 10).toISOString(),
  };

  assert.deepEqual(getDailyTotals([session]), {
    '2026-09-07': 3600,
    '2026-09-09': 3600,
  });
  assert.equal(sumAllSessions([session]), 7200);
});

test('normalizes a partial ledger to the saved session duration', () => {
  const session = {
    duration: 3600,
    dailyDurations: { '2026-09-09': 30 },
    timestamp: new Date(2026, 8, 9, 10).toISOString(),
  };

  assert.deepEqual(getDailyTotals([session]), { '2026-09-09': 3600 });
});

test('rejects invalid date keys and duration values', () => {
  assert.deepEqual(
    sanitizeDailyDurations({
      '2026-02-29': 60,
      '2026-02-28': 120,
      invalid: 30,
      '2026-03-01': -1,
    }),
    { '2026-02-28': 120 }
  );
});