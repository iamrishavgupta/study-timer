import { describe, expect, it } from "vitest";
import {
  addStudySlices,
  advancePomodoro,
  sanitizePomodoroConfig,
} from "@/features/timer/timerMath";

describe("Pomodoro & timer math", () => {
  it("transitions from focus to short break and long break after configured cycles", () => {
    const cfg = sanitizePomodoroConfig({
      work: 25,
      shortBreak: 5,
      longBreak: 15,
      cyclesBeforeLongBreak: 2,
      autoTransitionBreaks: true,
      autoTransitionFocus: true,
    });

    // Cycle 1 focus completes -> enters short break
    const step1 = advancePomodoro(
      { pomodoroTime: 25 * 60, isBreak: false, isLongBreak: false, pomodoroCount: 0 },
      25 * 60,
      cfg,
      true
    );
    expect(step1.pomodoroCount).toBe(1);
    expect(step1.isBreak).toBe(true);
    expect(step1.isLongBreak).toBe(false);
    expect(step1.pomodoroTime).toBe(5 * 60);
    expect(step1.focusSecondsConsumed).toBe(25 * 60);
    expect(step1.running).toBe(true);

    // Short break completes -> enters Cycle 2 focus
    const step2 = advancePomodoro(
      {
        pomodoroTime: step1.pomodoroTime,
        isBreak: step1.isBreak,
        isLongBreak: step1.isLongBreak,
        pomodoroCount: step1.pomodoroCount,
      },
      5 * 60,
      cfg,
      true
    );
    expect(step2.isBreak).toBe(false);
    expect(step2.pomodoroTime).toBe(25 * 60);

    // Cycle 2 focus completes -> enters long break
    const step3 = advancePomodoro(
      {
        pomodoroTime: step2.pomodoroTime,
        isBreak: step2.isBreak,
        isLongBreak: step2.isLongBreak,
        pomodoroCount: step2.pomodoroCount,
      },
      25 * 60,
      cfg,
      true
    );
    expect(step3.pomodoroCount).toBe(2);
    expect(step3.isBreak).toBe(true);
    expect(step3.isLongBreak).toBe(true);
    expect(step3.pomodoroTime).toBe(15 * 60);
  });

  it("pauses at phase boundary when auto-loop is disabled", () => {
    const cfg = sanitizePomodoroConfig({ work: 25, shortBreak: 5 });
    const res = advancePomodoro(
      { pomodoroTime: 10, isBreak: false, isLongBreak: false, pomodoroCount: 0 },
      60,
      cfg,
      false
    );
    expect(res.running).toBe(false);
    expect(res.completedFocusPhase).toBe(true);
    expect(res.focusSecondsConsumed).toBe(10);
  });

  it("accumulates only focus slices into daily durations across breaks", () => {
    const cfg = sanitizePomodoroConfig({
      work: 1,
      shortBreak: 1,
      longBreak: 5,
      cyclesBeforeLongBreak: 4,
    });
    const res = advancePomodoro(
      { pomodoroTime: 60, isBreak: false, isLongBreak: false, pomodoroCount: 0 },
      120,
      cfg,
      true
    );
    const endedAt = new Date(2026, 8, 10, 12, 2, 0).getTime();
    const totals = addStudySlices({}, endedAt, 120, res.focusSlices);
    expect(totals["2026-09-10"]).toBe(60);
  });
});
