import { describe, expect, it } from "vitest";
import {
  addDurationToDailyTotals,
  dateKey,
  getDailyTotals,
  getFactualInsights,
  getLongestStreak,
  getStreak,
  sanitizeDailyDurations,
  sumAllSessions,
} from "@/lib/stats";
import { sessionsForExport, sessionsToCsv } from "@/services/firebase/sessionStore";

describe("Study statistics & legacy compatibility", () => {
  it("counts legacy timestamp-only sessions without requiring v2 fields", () => {
    const completedAt = new Date(2024, 4, 12, 18, 30);
    const legacySession = {
      id: 1715538600000,
      name: "Legacy Session",
      subject: "",
      duration: 2700,
      timestamp: completedAt.toISOString(),
    };

    expect(sumAllSessions([legacySession])).toBe(2700);
    expect(getDailyTotals([legacySession])).toEqual({
      [dateKey(completedAt)]: 2700,
    });
  });

  it("splits active study time across local midnight", () => {
    const start = new Date(2026, 8, 8, 23, 30);
    const end = new Date(2026, 8, 9, 0, 30);
    const totals = addDurationToDailyTotals({}, start, end, 3600);

    expect(totals).toEqual({
      "2026-09-08": 1800,
      "2026-09-09": 1800,
    });
  });

  it("keeps resumed study periods on the exact days they occurred", () => {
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
      id: "multi-day",
      name: "Resumed Session",
      subject: "Physics",
      duration: 7200,
      dailyDurations,
      startedAt: new Date(2026, 8, 9, 8).toISOString(),
      endedAt: new Date(2026, 8, 9, 10).toISOString(),
      timestamp: new Date(2026, 8, 9, 10).toISOString(),
    };

    expect(getDailyTotals([session])).toEqual({
      "2026-09-07": 3600,
      "2026-09-09": 3600,
    });
    expect(sumAllSessions([session])).toBe(7200);
  });

  it("rejects invalid date keys and negative durations", () => {
    expect(
      sanitizeDailyDurations({
        "2026-02-29": 60,
        "2026-02-28": 120,
        invalid: 30,
        "2026-03-01": -1,
      })
    ).toEqual({ "2026-02-28": 120 });
  });

  it("computes current and longest streaks accurately", () => {
    const today = new Date(2026, 8, 10, 12, 0);
    const sessions = [
      { id: "1", name: "A", subject: "Math", duration: 1200, timestamp: new Date(2026, 8, 10, 10).toISOString() },
      { id: "2", name: "B", subject: "Math", duration: 1200, timestamp: new Date(2026, 8, 9, 10).toISOString() },
      { id: "3", name: "C", subject: "Math", duration: 1200, timestamp: new Date(2026, 8, 8, 10).toISOString() },
      { id: "4", name: "D", subject: "Math", duration: 1200, timestamp: new Date(2026, 8, 1, 10).toISOString() },
    ];
    expect(getStreak(sessions, today)).toBe(3);
    expect(getLongestStreak(sessions)).toBe(3);
    expect(getFactualInsights(sessions, today).length).toBeGreaterThan(0);
  });

  it("preserves unrecognized legacy records in backups without duplicating migrated ones", () => {
    const storedSession = {
      __storageId: "stored-session",
      id: "valid-session",
      name: "Existing study",
      subject: "",
      duration: 600,
      timestamp: "2024-05-12T12:00:00.000Z",
    };
    const migratedLegacySession = { ...storedSession, __storageId: undefined };
    const unrecognizedLegacyRecord = { id: "old-format", elapsedSeconds: 300 };
    const normalizeLegacy = (session: unknown) =>
      typeof (session as { duration?: number })?.duration === "number"
        ? (session as typeof storedSession)
        : null;

    const exported = sessionsForExport(
      [storedSession],
      [migratedLegacySession, unrecognizedLegacyRecord],
      normalizeLegacy,
      true
    );

    expect(exported).toEqual([
      {
        id: "valid-session",
        name: "Existing study",
        subject: "",
        duration: 600,
        timestamp: "2024-05-12T12:00:00.000Z",
      },
      unrecognizedLegacyRecord,
    ]);

    const csv = sessionsToCsv([storedSession]);
    expect(csv).toContain("Existing study");
    expect(csv).toContain("600");
  });
});
