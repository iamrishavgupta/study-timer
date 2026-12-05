import { z } from "zod";

export const timerModeSchema = z.enum([
  "stopwatch",
  "pomodoro",
  "countdown",
  "short-break",
  "long-break",
  "clock",
]);

export const sessionSchema = z.object({
  id: z.union([z.string().min(1).max(128), z.number().int().safe()]),
  name: z.string().trim().min(1, "Session name is required").max(200),
  subject: z.string().trim().max(100).default(""),
  duration: z.number().finite().min(0).max(10 * 365 * 24 * 3600),
  startedAt: z.string().optional(),
  endedAt: z.string().optional(),
  timestamp: z.string().min(1),
  timezone: z.string().max(100).optional(),
  dailyDurations: z.record(z.string(), z.number().finite().min(0)).optional(),
  storageVersion: z.number().int().optional(),
  taskId: z.string().max(128).nullable().optional(),
  subjectId: z.string().max(128).nullable().optional(),
  notes: z.string().max(2000).optional(),
  mode: timerModeSchema.optional(),
  presetId: z.string().max(128).nullable().optional(),
  isManual: z.boolean().optional(),
});

export const subtaskSchema = z.object({
  id: z.string().min(1).max(128),
  title: z.string().trim().min(1).max(200),
  completed: z.boolean(),
});

export const taskSchema = z.object({
  id: z.string().min(1).max(128),
  title: z.string().trim().min(1, "Task title is required").max(240),
  description: z.string().max(2000).default(""),
  notes: z.string().max(5000).default(""),
  subject: z.string().trim().max(100).default(""),
  subjectId: z.string().max(128).nullable().default(null),
  priority: z.enum(["low", "medium", "high", "urgent"]).default("medium"),
  estimatedMinutes: z.number().finite().min(1).max(1440).default(25),
  actualSeconds: z.number().finite().min(0).max(315360000).default(0),
  dueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().default(null),
  scheduledDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().default(null),
  scheduledStartTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).nullable().default(null),
  scheduledDurationMinutes: z.number().finite().min(5).max(720).nullable().default(null),
  subtasks: z.array(subtaskSchema).max(50).default([]),
  completed: z.boolean().default(false),
  completedAt: z.number().nullable().default(null),
  recurrence: z.enum(["none", "daily", "weekdays", "weekly", "monthly"]).default("none"),
  order: z.number().int().min(0).default(0),
  createdAt: z.number().default(() => Date.now()),
  updatedAt: z.number().default(() => Date.now()),
});

export const subjectSchema = z.object({
  id: z.string().min(1).max(128),
  name: z.string().trim().min(1, "Subject name is required").max(100),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/).default("#C8E6D5"),
  icon: z.string().min(1).max(40).default("BookOpen"),
  description: z.string().max(500).default(""),
  weeklyGoalHours: z.number().finite().min(0).max(168).default(5),
  archived: z.boolean().default(false),
  createdAt: z.number().default(() => Date.now()),
  updatedAt: z.number().default(() => Date.now()),
});

export const syllabusTopicSchema = z.object({
  id: z.string().min(1).max(128),
  title: z.string().trim().min(1).max(200),
  subjectId: z.string().max(128).nullable().default(null),
  difficulty: z.enum(["easy", "medium", "hard"]).default("medium"),
  completed: z.boolean().default(false),
  estimatedHours: z.number().finite().min(0.25).max(200).default(2),
  revisionDates: z.array(z.string()).default([]),
  lastReviewedAt: z.string().nullable().default(null),
  intervalDays: z.number().int().min(1).max(180).default(3),
});

export const examSchema = z.object({
  id: z.string().min(1).max(128),
  name: z.string().trim().min(1, "Exam name is required").max(200),
  examDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  subjectIds: z.array(z.string()).default([]),
  subjectNames: z.array(z.string()).default([]),
  targetHours: z.number().finite().min(0).max(5000).default(20),
  notes: z.string().max(2000).default(""),
  topics: z.array(syllabusTopicSchema).default([]),
  spacedRepetitionEnabled: z.boolean().default(true),
  createdAt: z.number().default(() => Date.now()),
  updatedAt: z.number().default(() => Date.now()),
});

export const backupImportSchema = z.object({
  app: z.string().optional(),
  version: z.number().optional(),
  sessions: z.array(z.unknown()).max(5000),
  dailyGoal: z.number().finite().min(60).max(24 * 3600).optional(),
  weeklyGoal: z.number().finite().min(60).max(7 * 24 * 3600).optional(),
  monthlyGoal: z.number().finite().min(60).max(31 * 24 * 3600).optional(),
  pomodoroLoop: z.boolean().optional(),
  pomodoroConfig: z.unknown().optional(),
  baselineTotal: z.number().finite().min(0).max(100 * 365 * 24 * 3600).optional(),
  tasks: z.array(z.unknown()).max(2000).optional(),
  subjects: z.array(z.unknown()).max(200).optional(),
  exams: z.array(z.unknown()).max(200).optional(),
});

export const aiStudyPlanRequestSchema = z.object({
  examName: z.string().trim().min(1).max(200),
  examDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  dailyAvailableHours: z.number().finite().min(0.5).max(16).default(2),
  subjects: z.array(z.string().trim().max(100)).max(20).default([]),
  topics: z
    .array(
      z.object({
        title: z.string().trim().min(1).max(200),
        difficulty: z.enum(["easy", "medium", "hard"]).default("medium"),
        estimatedHours: z.number().finite().min(0.25).max(200).default(2),
        completed: z.boolean().default(false),
      })
    )
    .max(100)
    .default([]),
});

export const wallpaperUploadMetaSchema = z.object({
  fileName: z.string().min(1).max(180),
  mimeType: z.enum(["image/jpeg", "image/png", "image/webp", "image/avif"]),
  sizeBytes: z.number().int().min(1).max(5 * 1024 * 1024),
});
