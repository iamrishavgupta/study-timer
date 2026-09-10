import assert from 'node:assert/strict';
import test from 'node:test';

import { sessionsForExport } from '../src/lib/sessionStore.js';
import { dateKey, getDailyTotals, sumAllSessions } from '../src/lib/stats.js';

test('counts legacy timestamp-only sessions without requiring new fields', () => {
  const completedAt = new Date(2024, 4, 12, 18, 30);
  const legacySession = {
    id: 1715538600000,
    duration: 2700,
    timestamp: completedAt.toISOString(),
  };

  assert.equal(sumAllSessions([legacySession]), 2700);
  assert.deepEqual(getDailyTotals([legacySession]), {
    [dateKey(completedAt)]: 2700,
  });
  assert.deepEqual(legacySession, {
    id: 1715538600000,
    duration: 2700,
    timestamp: completedAt.toISOString(),
  });
});

test('keeps unmigrated legacy records in backups without duplicating migrated ones', () => {
  const storedSession = {
    __storageId: 'stored-session',
    id: 'valid-session',
    name: 'Existing study',
    subject: '',
    duration: 600,
    timestamp: '2024-05-12T12:00:00.000Z',
  };
  const migratedLegacySession = { ...storedSession, __storageId: undefined };
  const unrecognizedLegacyRecord = { id: 'old-format', elapsedSeconds: 300 };
  const normalizeLegacy = (session) =>
    typeof session.duration === 'number' ? session : null;

  const exported = sessionsForExport(
    [storedSession],
    [migratedLegacySession, unrecognizedLegacyRecord],
    normalizeLegacy,
    true
  );

  assert.deepEqual(exported, [
    {
      id: 'valid-session',
      name: 'Existing study',
      subject: '',
      duration: 600,
      timestamp: '2024-05-12T12:00:00.000Z',
    },
    unrecognizedLegacyRecord,
  ]);
});