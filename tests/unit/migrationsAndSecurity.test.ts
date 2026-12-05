import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import {
  deriveSubjectsFromHistory,
  migrateLegacyLocalTasks,
  normalizeSessionForDisplay,
  sessionFingerprint,
} from "@/features/migrations/dataMigrations";
import {
  aiStudyPlanRequestSchema,
  sessionSchema,
  wallpaperUploadMetaSchema,
} from "@/schemas/study";
import { getYouTubeEmbedUrl } from "@/components/audio/AmbientMixerPanel";
import { POST as generateStudyPlanPost } from "@/app/api/ai/study-plan/route";
import { WALLPAPERS } from "@/lib/wallpapers";

describe("Migrations, Security & Validation", () => {
  it("migrates legacy v1 localStorage tasks safely without data loss", () => {
    localStorage.setItem(
      "study-focus-tasks:test-user",
      JSON.stringify([
        {
          id: "t1",
          title: "Read Chapter 7",
          subject: "History",
          targetSeconds: 45 * 60,
          dateKey: "2026-09-10",
          completed: false,
          createdAt: 1000,
        },
      ])
    );

    const migrated = migrateLegacyLocalTasks("test-user");
    expect(migrated).toHaveLength(1);
    expect(migrated[0]).toMatchObject({
      id: "t1",
      title: "Read Chapter 7",
      subject: "History",
      estimatedMinutes: 45,
      actualSeconds: 0,
      dueDate: "2026-09-10",
      completed: false,
    });
  });

  it("derives unique subjects from session and task history without duplicating", () => {
    const subjects = deriveSubjectsFromHistory(
      [],
      [{ id: "1", name: "S1", subject: "Physics", duration: 600, timestamp: new Date().toISOString() }],
      [
        {
          id: "t1",
          title: "Task",
          description: "",
          notes: "",
          subject: "physics",
          subjectId: null,
          priority: "medium",
          estimatedMinutes: 25,
          actualSeconds: 0,
          dueDate: null,
          scheduledDate: null,
          scheduledStartTime: null,
          scheduledDurationMinutes: null,
          subtasks: [],
          completed: false,
          completedAt: null,
          recurrence: "none",
          order: 0,
          createdAt: 1,
          updatedAt: 1,
        },
      ]
    );
    expect(subjects).toHaveLength(1);
    expect(subjects[0].name).toBe("Physics");
  });

  it("fingerprints identical sessions regardless of internal storage keys", () => {
    const a = { id: "1", name: "Math", subject: "Algebra", duration: 1500, timestamp: "2026-01-01T10:00:00.000Z", __storageId: "s1" };
    const b = { id: "1", name: "Math", subject: "Algebra", duration: 1500, timestamp: "2026-01-01T10:00:00.000Z", storageVersion: 2 };
    expect(sessionFingerprint(a)).toBe(sessionFingerprint(b));
    expect(normalizeSessionForDisplay(a)?.duration).toBe(1500);
  });

  it("rejects invalid file uploads and unsafe YouTube URLs", () => {
    expect(
      wallpaperUploadMetaSchema.safeParse({
        fileName: "shell.svg",
        mimeType: "image/svg+xml",
        sizeBytes: 1000,
      }).success
    ).toBe(false);

    expect(
      wallpaperUploadMetaSchema.safeParse({
        fileName: "photo.jpg",
        mimeType: "image/jpeg",
        sizeBytes: 10 * 1024 * 1024,
      }).success
    ).toBe(false);

    expect(getYouTubeEmbedUrl("javascript:alert(1)")).toBeNull();
    expect(getYouTubeEmbedUrl("https://evil.example.com/watch?v=123")).toBeNull();
    expect(getYouTubeEmbedUrl("https://music.youtube.com/watch?v=jfKfPfyJRdk")).toContain(
      "https://www.youtube-nocookie.com/embed/jfKfPfyJRdk"
    );
  });

  it("validates sessions and returns deterministic rule-based study plans from API", async () => {
    expect(
      sessionSchema.safeParse({
        id: "ok",
        name: "Focus",
        subject: "CS",
        duration: -5,
        timestamp: new Date().toISOString(),
      }).success
    ).toBe(false);

    const payload = {
      examName: "Algorithms Final",
      examDate: "2026-12-20",
      dailyAvailableHours: 3,
      subjects: ["Computer Science"],
      topics: [
        { title: "Dynamic Programming", difficulty: "hard" as const, estimatedHours: 4, completed: false },
        { title: "Sorting", difficulty: "easy" as const, estimatedHours: 1, completed: true },
      ],
    };
    expect(aiStudyPlanRequestSchema.safeParse(payload).success).toBe(true);

    const req = new Request("http://localhost/api/ai/study-plan", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const res = await generateStudyPlanPost(req);
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.source).toBe("rule-based");
    expect(data.schedule).toHaveLength(1);
    expect(data.schedule[0].title).toContain("Dynamic Programming");
  });

  it("enforces owner isolation in firestore.rules and storage.rules and maps every wallpaper asset", () => {
    const firestoreRules = fs.readFileSync(path.resolve(process.cwd(), "firestore.rules"), "utf8");
    const storageRules = fs.readFileSync(path.resolve(process.cwd(), "storage.rules"), "utf8");
    expect(firestoreRules).toContain("owns(userId)");
    expect(firestoreRules).toContain("validSession()");
    expect(firestoreRules).toContain("validTask()");
    expect(storageRules).toContain("request.auth.uid == userId");

    WALLPAPERS.forEach((wp) => {
      const rel = decodeURIComponent(wp.src.replace(/^\//, ""));
      expect(fs.existsSync(path.resolve(process.cwd(), "public", rel))).toBe(true);
    });
  });
});
