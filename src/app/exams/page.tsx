"use client";

import * as React from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import {
  Calendar,
  CheckCircle2,
  Circle,
  GraduationCap,
  Plus,
  RefreshCw,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import { WorkspaceShell } from "@/components/navigation/WorkspaceShell";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Textarea } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { EmptyState } from "@/components/ui/empty-state";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useStudyStore } from "@/stores/useStudyStore";
import { useFeedback } from "@/components/feedback/FeedbackProvider";
import { dateKey, formatDuration } from "@/lib/stats";
import { cn, createId } from "@/lib/utils";
import type { Exam, SyllabusTopic, TopicDifficulty } from "@/types/study";

const examFormSchema = z.object({
  name: z.string().trim().min(1, "Exam name is required").max(200),
  examDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Valid date required"),
  targetHours: z.coerce.number().min(1).max(2000),
  notes: z.string().max(2000),
});

type ExamFormValues = z.infer<typeof examFormSchema>;

export default function ExamsPage() {
  const feedback = useFeedback();
  const exams = useStudyStore((s) => s.exams);
  const subjects = useStudyStore((s) => s.subjects);
  const sessions = useStudyStore((s) => s.sessions);
  const addExam = useStudyStore((s) => s.addExam);
  const deleteExam = useStudyStore((s) => s.deleteExam);
  const toggleExamTopic = useStudyStore((s) => s.toggleExamTopic);
  const recordTopicRevision = useStudyStore((s) => s.recordTopicRevision);
  const generateExamStudyTasks = useStudyStore((s) => s.generateExamStudyTasks);

  const [createOpen, setCreateOpen] = React.useState(false);
  const [selectedSubjectNames, setSelectedSubjectNames] = React.useState<string[]>([]);
  const [spacedRepetition, setSpacedRepetition] = React.useState(true);
  const [draftTopics, setDraftTopics] = React.useState<SyllabusTopic[]>([]);
  const [topicTitle, setTopicTitle] = React.useState("");
  const [topicDiff, setTopicDiff] = React.useState<TopicDifficulty>("medium");
  const [topicHours, setTopicHours] = React.useState(2);
  const [dailyHoursInput, setDailyHoursInput] = React.useState<Record<string, number>>({});

  const defaultExamDate = React.useMemo(() => {
    const d = new Date();
    d.setDate(d.getDate() + 21);
    return dateKey(d);
  }, []);

  const form = useForm<ExamFormValues>({
    resolver: zodResolver(examFormSchema) as never,
    defaultValues: {
      name: "",
      examDate: defaultExamDate,
      targetHours: 24,
      notes: "",
    },
  });

  const addDraftTopic = () => {
    if (!topicTitle.trim()) return;
    setDraftTopics((prev) => [
      ...prev,
      {
        id: createId("topic"),
        title: topicTitle.trim().slice(0, 200),
        subjectId: null,
        difficulty: topicDiff,
        completed: false,
        estimatedHours: Math.max(0.5, Math.min(100, topicHours)),
        revisionDates: spacedRepetition ? [dateKey(new Date())] : [],
        lastReviewedAt: null,
        intervalDays: 1,
      },
    ]);
    setTopicTitle("");
  };

  const handleCreateExam = (values: ExamFormValues) => {
    const matchedIds = subjects
      .filter((s) => selectedSubjectNames.includes(s.name))
      .map((s) => s.id);
    addExam({
      name: values.name,
      examDate: values.examDate,
      subjectIds: matchedIds,
      subjectNames: selectedSubjectNames,
      targetHours: values.targetHours,
      notes: values.notes,
      topics: draftTopics,
      spacedRepetitionEnabled: spacedRepetition,
    });
    form.reset({ name: "", examDate: defaultExamDate, targetHours: 24, notes: "" });
    setDraftTopics([]);
    setSelectedSubjectNames([]);
    setCreateOpen(false);
    feedback.success(`Added exam “${values.name}”.`);
  };

  const handleGeneratePlan = (exam: Exam) => {
    const daily = dailyHoursInput[exam.id] || 2;
    const created = generateExamStudyTasks(exam.id, daily);
    if (created === 0) {
      feedback.info("All syllabus topics for this exam are already completed.");
    } else {
      feedback.success(
        `Generated ${created} rule-based study block(s) into your Planner and Calendar.`
      );
    }
  };

  const todayMs = new Date().setHours(0, 0, 0, 0);

  return (
    <WorkspaceShell
      title="Exam Preparation"
      subtitle="Track syllabus coverage, spaced-repetition revisions, and generate balanced preparation schedules."
      actions={
        <Button size="sm" onClick={() => setCreateOpen(true)}>
          <Plus className="size-4" />
          Add exam
        </Button>
      }
    >
      {exams.length === 0 ? (
        <EmptyState
          icon={<GraduationCap className="size-5" />}
          title="No upcoming exams tracked"
          description="Add an exam with syllabus topics and target hours to get countdowns, revision intervals, and rule-based study schedules."
          action={
            <Button size="sm" onClick={() => setCreateOpen(true)}>
              <Plus className="size-4" />
              Add your first exam
            </Button>
          }
        />
      ) : (
        <div className="space-y-5">
          {exams.map((exam) => {
            const examMs = new Date(`${exam.examDate}T00:00:00`).getTime();
            const daysLeft = Math.ceil((examMs - todayMs) / 86400000);
            const totalTopics = exam.topics.length;
            const completedTopics = exam.topics.filter((t) => t.completed).length;
            const syllabusPct =
              totalTopics > 0 ? Math.round((completedTopics / totalTopics) * 100) : 0;

            const recordedSeconds = sessions
              .filter(
                (s) =>
                  exam.subjectNames.some(
                    (name) => name.toLowerCase() === s.subject.trim().toLowerCase()
                  ) || s.name.toLowerCase().includes(exam.name.toLowerCase())
              )
              .reduce((sum, s) => sum + s.duration, 0);

            return (
              <Card key={exam.id}>
                <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <CardTitle className="text-lg">{exam.name}</CardTitle>
                      <Badge variant={daysLeft <= 7 ? "warning" : "accent"}>
                        {daysLeft > 0
                          ? `${daysLeft} day${daysLeft === 1 ? "" : "s"} left`
                          : daysLeft === 0
                            ? "Exam today"
                            : "Completed"}
                      </Badge>
                      {exam.spacedRepetitionEnabled && (
                        <Badge variant="subtle">Spaced repetition on</Badge>
                      )}
                    </div>
                    <CardDescription className="mt-1 flex flex-wrap items-center gap-3">
                      <span className="inline-flex items-center gap-1">
                        <Calendar className="size-3.5" />
                        {exam.examDate}
                      </span>
                      <span>
                        Prep logged: {formatDuration(recordedSeconds)} / {exam.targetHours}h target
                      </span>
                      <span>
                        Syllabus: {completedTopics}/{totalTopics} topics ({syllabusPct}%)
                      </span>
                    </CardDescription>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <div className="flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.03] px-2.5 py-1">
                      <span className="text-[11px] text-muted-foreground">Daily hrs</span>
                      <input
                        type="number"
                        min={0.5}
                        max={12}
                        step={0.5}
                        value={dailyHoursInput[exam.id] ?? 2}
                        onChange={(e) =>
                          setDailyHoursInput((prev) => ({
                            ...prev,
                            [exam.id]: Number(e.target.value) || 2,
                          }))
                        }
                        className="w-12 bg-transparent text-center font-mono text-xs outline-none"
                      />
                    </div>
                    <Button size="sm" variant="secondary" onClick={() => handleGeneratePlan(exam)}>
                      <Sparkles className="size-3.5" />
                      Generate plan
                    </Button>
                    <Button
                      size="icon-sm"
                      variant="ghost"
                      onClick={() => deleteExam(exam.id)}
                      className="hover:text-destructive"
                      aria-label={`Delete ${exam.name}`}
                    >
                      <Trash2 className="size-4" />
                    </Button>
                  </div>
                </CardHeader>

                <CardContent className="space-y-4">
                  {/* Syllabus completion bar */}
                  <div className="h-2 w-full overflow-hidden rounded-full bg-white/10">
                    <div
                      className="h-full rounded-full bg-[var(--sw-accent,#C8E6D5)] transition-[width] duration-300"
                      style={{ width: `${syllabusPct}%` }}
                    />
                  </div>

                  {exam.topics.length === 0 ? (
                    <p className="text-xs text-muted-foreground">No syllabus topics added.</p>
                  ) : (
                    <div className="grid gap-2 md:grid-cols-2">
                      {exam.topics.map((topic) => {
                        const nextRevision =
                          topic.revisionDates[topic.revisionDates.length - 1] || null;
                        return (
                          <div
                            key={topic.id}
                            className="flex items-center justify-between gap-2 rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2.5"
                          >
                            <button
                              type="button"
                              onClick={() => toggleExamTopic(exam.id, topic.id)}
                              className="flex min-w-0 flex-1 cursor-pointer items-center gap-2.5 text-left"
                            >
                              {topic.completed ? (
                                <CheckCircle2 className="size-4 shrink-0 text-[var(--sw-accent,#C8E6D5)]" />
                              ) : (
                                <Circle className="size-4 shrink-0 text-muted-foreground" />
                              )}
                              <div className="min-w-0">
                                <p
                                  className={cn(
                                    "truncate text-xs font-medium",
                                    topic.completed
                                      ? "line-through text-muted-foreground"
                                      : "text-foreground"
                                  )}
                                >
                                  {topic.title}
                                </p>
                                <p className="text-[10px] text-muted-foreground">
                                  {topic.difficulty} · {topic.estimatedHours}h
                                  {nextRevision ? ` · Next rev: ${nextRevision}` : ""}
                                </p>
                              </div>
                            </button>

                            {exam.spacedRepetitionEnabled && (
                              <Button
                                size="sm"
                                variant="ghost"
                                onClick={() => {
                                  recordTopicRevision(exam.id, topic.id);
                                  feedback.success(
                                    `Logged review for “${topic.title}”. Next interval scheduled.`
                                  );
                                }}
                                title="Log spaced repetition review"
                              >
                                <RefreshCw className="size-3" />
                                Reviewed
                              </Button>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {/* Create Exam Dialog */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="max-w-xl">
          <DialogHeader>
            <DialogTitle>Add upcoming exam</DialogTitle>
            <DialogDescription>
              Set your target date, syllabus topics, and spaced repetition schedule.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={form.handleSubmit(handleCreateExam)} className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="exam-name">Exam name</Label>
                <Input id="exam-name" {...form.register("name")} placeholder="e.g. Organic Chemistry Midterm" />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="exam-date">Exam date</Label>
                <Input id="exam-date" type="date" {...form.register("examDate")} />
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="exam-hours">Target prep hours</Label>
                <Input id="exam-hours" type="number" min={1} max={2000} {...form.register("targetHours")} />
              </div>
              <div className="flex items-center justify-between rounded-xl border border-white/10 px-3 py-2">
                <span className="text-xs font-medium">Spaced repetition</span>
                <Switch checked={spacedRepetition} onCheckedChange={setSpacedRepetition} />
              </div>
            </div>

            {subjects.length > 0 && (
              <div className="space-y-1.5">
                <Label>Associated subjects</Label>
                <div className="flex flex-wrap gap-1.5">
                  {subjects.map((s) => {
                    const active = selectedSubjectNames.includes(s.name);
                    return (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() =>
                          setSelectedSubjectNames((prev) =>
                            active ? prev.filter((n) => n !== s.name) : [...prev, s.name]
                          )
                        }
                        className={cn(
                          "cursor-pointer rounded-full border px-3 py-1 text-xs",
                          active
                            ? "border-[var(--sw-accent,#C8E6D5)] bg-[var(--sw-accent-tint,rgba(200,230,213,0.16))] text-[var(--sw-accent,#C8E6D5)]"
                            : "border-white/10 text-muted-foreground"
                        )}
                      >
                        {s.name}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="space-y-2 border-t border-white/10 pt-3">
              <Label>Syllabus topics</Label>
              <div className="grid grid-cols-[1fr_5.5rem_4.5rem_auto] gap-2">
                <Input
                  value={topicTitle}
                  onChange={(e) => setTopicTitle(e.target.value)}
                  placeholder="Topic title…"
                  className="h-9 text-xs"
                />
                <select
                  value={topicDiff}
                  onChange={(e) => setTopicDiff(e.target.value as TopicDifficulty)}
                  className="h-9 rounded-xl border border-input bg-background px-2 text-xs"
                >
                  <option value="easy">Easy</option>
                  <option value="medium">Medium</option>
                  <option value="hard">Hard</option>
                </select>
                <Input
                  type="number"
                  min={0.5}
                  max={50}
                  step={0.5}
                  value={topicHours}
                  onChange={(e) => setTopicHours(Number(e.target.value) || 2)}
                  className="h-9 text-center font-mono text-xs"
                  title="Estimated hours"
                />
                <Button type="button" size="sm" variant="secondary" onClick={addDraftTopic}>
                  Add
                </Button>
              </div>
              {draftTopics.length > 0 && (
                <ul className="max-h-36 space-y-1.5 overflow-y-auto">
                  {draftTopics.map((t) => (
                    <li
                      key={t.id}
                      className="flex items-center justify-between rounded-lg border border-white/10 px-3 py-1.5 text-xs"
                    >
                      <span>
                        {t.title} ({t.difficulty} · {t.estimatedHours}h)
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setDraftTopics((prev) => prev.filter((item) => item.id !== t.id))
                        }
                        className="cursor-pointer text-muted-foreground hover:text-destructive"
                      >
                        <X className="size-3.5" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="exam-notes">Exam notes</Label>
              <Textarea id="exam-notes" {...form.register("notes")} placeholder="Format, weightage, room…" />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="ghost" onClick={() => setCreateOpen(false)}>
                Cancel
              </Button>
              <Button type="submit">Create exam</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </WorkspaceShell>
  );
}
