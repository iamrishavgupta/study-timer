import { beforeEach, describe, expect, it, vi } from "vitest";
import { useStudyStore } from "@/stores/useStudyStore";

describe("StudyStore timer, task tracking, undo & import integration", () => {
  beforeEach(async () => {
    localStorage.clear();
    await useStudyStore.getState().hydrateForGuest();
  });

  it("runs timestamp-accurate stopwatch, saves linked task time, and supports undo", async () => {
    const store = useStudyStore.getState();
    const task = store.addTask({
      title: "Solve Differential Equations",
      subject: "Mathematics",
      estimatedMinutes: 30,
    });
    store.selectTaskForTimer(task);
    store.setMode("stopwatch");

    const started = await useStudyStore.getState().startTimer();
    expect(started).toBe(true);
    expect(useStudyStore.getState().isRunning).toBe(true);

    // Simulate 1500 seconds (25 minutes) passing using Date.now()
    const realNow = Date.now();
    const dateSpy = vi.spyOn(Date, "now").mockReturnValue(realNow + 1500 * 1000);
    useStudyStore.getState().tickTimer();
    dateSpy.mockRestore();

    expect(useStudyStore.getState().time).toBeGreaterThanOrEqual(1500);
    useStudyStore.getState().pauseTimer();
    expect(useStudyStore.getState().isRunning).toBe(false);

    const saved = await useStudyStore.getState().saveCurrentSession({
      name: "Differential Equations Practice",
      subject: "Mathematics",
    });
    expect(saved).not.toBeNull();
    expect(saved?.taskId).toBe(task.id);
    expect(useStudyStore.getState().sessions).toHaveLength(1);

    const updatedTask = useStudyStore.getState().tasks.find((t) => t.id === task.id);
    expect(updatedTask?.actualSeconds).toBeGreaterThanOrEqual(1500);

    // Undo save cleanly reverts session & task duration
    const undone = await useStudyStore.getState().undoLastSavedSession();
    expect(undone).toBe(true);
    expect(useStudyStore.getState().sessions).toHaveLength(0);
    expect(useStudyStore.getState().tasks.find((t) => t.id === task.id)?.actualSeconds).toBe(0);
  });

  it("handles countdown completion and prevents duplicate imports", async () => {
    const store = useStudyStore.getState();
    store.setMode("countdown");
    store.setCountdownMinutes(1);
    await store.startTimer();

    const realNow = Date.now();
    const spy = vi.spyOn(Date, "now").mockReturnValue(realNow + 60 * 1000);
    useStudyStore.getState().tickTimer();
    spy.mockRestore();

    // Countdown completed & auto-saved (await async store flush)
    await vi.waitFor(() => {
      expect(useStudyStore.getState().sessions).toHaveLength(1);
      expect(useStudyStore.getState().countdownRemainingSeconds).toBe(60);
    });

    // Import backup deduplication check
    const backup = useStudyStore.getState().exportBackupJson();
    const importResult = await useStudyStore.getState().importSessionsJson(backup);
    expect(importResult.added).toBe(0);
    expect(importResult.skipped).toBe(1);
  });

  it("edits and deletes sessions with undo recovery", async () => {
    const store = useStudyStore.getState();
    const created = await store.addManualSession({
      name: "Biology Reading",
      subject: "Biology",
      durationMinutes: 40,
      dateIso: new Date().toISOString(),
      notes: "Cell mitosis",
    });
    expect(created).not.toBeNull();

    await useStudyStore.getState().updateSession(created!, {
      name: "Biology Reading Revised",
      subject: "Biology",
      notes: "Mitosis & meiosis",
    });
    expect(useStudyStore.getState().sessions[0].name).toBe("Biology Reading Revised");

    await useStudyStore.getState().deleteSession(useStudyStore.getState().sessions[0]);
    expect(useStudyStore.getState().sessions).toHaveLength(0);

    await useStudyStore.getState().undoLastDeletedSession();
    expect(useStudyStore.getState().sessions).toHaveLength(1);
    expect(useStudyStore.getState().sessions[0].name).toBe("Biology Reading Revised");
  });
});
