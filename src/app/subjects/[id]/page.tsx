"use client";

import * as React from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import {
  Bar,
  BarChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { ArrowLeft, CheckCircle2, Circle, Play } from "lucide-react";
import { WorkspaceShell } from "@/components/navigation/WorkspaceShell";
import { SubjectIconGlyph } from "@/app/subjects/page";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { useStudyStore } from "@/stores/useStudyStore";
import { formatDuration, getWeeklyData, sumWeekSessions } from "@/lib/stats";

export default function SubjectDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const subjects = useStudyStore((s) => s.subjects);
  const sessions = useStudyStore((s) => s.sessions);
  const tasks = useStudyStore((s) => s.tasks);
  const toggleTaskComplete = useStudyStore((s) => s.toggleTaskComplete);
  const selectTaskForTimer = useStudyStore((s) => s.selectTaskForTimer);
  const setSessionSubject = useStudyStore((s) => s.setSessionSubject);

  const subject = subjects.find((s) => s.id === params.id);

  const subjectSessions = React.useMemo(() => {
    if (!subject) return [];
    const target = subject.name.trim().toLowerCase();
    return sessions
      .filter((s) => s.subjectId === subject.id || s.subject.trim().toLowerCase() === target)
      .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
  }, [subject, sessions]);

  const subjectTasks = React.useMemo(() => {
    if (!subject) return [];
    const target = subject.name.trim().toLowerCase();
    return tasks.filter(
      (t) => t.subjectId === subject.id || t.subject.trim().toLowerCase() === target
    );
  }, [subject, tasks]);

  const weeklyData = React.useMemo(() => getWeeklyData(subjectSessions), [subjectSessions]);

  if (!subject) {
    return (
      <WorkspaceShell title="Subject not found">
        <EmptyState
          icon={<ArrowLeft className="size-5" />}
          title="Subject unavailable"
          description="This subject may have been removed."
          action={
            <Button asChild size="sm" variant="secondary">
              <Link href="/subjects">Back to Subjects</Link>
            </Button>
          }
        />
      </WorkspaceShell>
    );
  }

  const totalSeconds = subjectSessions.reduce((sum, s) => sum + s.duration, 0);
  const weekSeconds = sumWeekSessions(subjectSessions);
  const pendingTasks = subjectTasks.filter((t) => !t.completed);
  const completedTasks = subjectTasks.filter((t) => t.completed);

  return (
    <WorkspaceShell
      title={subject.name}
      subtitle={subject.description || "Subject analytics, active tasks, and recent sessions"}
      actions={
        <div className="flex items-center gap-2">
          <Button asChild size="sm" variant="outline">
            <Link href="/subjects">
              <ArrowLeft className="size-3.5" />
              All subjects
            </Link>
          </Button>
          <Button
            size="sm"
            onClick={() => {
              setSessionSubject(subject.name);
              router.push("/");
            }}
          >
            <Play className="size-3.5 fill-current" />
            Study {subject.name}
          </Button>
        </div>
      }
    >
      <div className="space-y-5">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Card>
            <CardContent className="flex items-center gap-3 p-4">
              <div
                className="flex size-10 items-center justify-center rounded-xl text-[#090C0F]"
                style={{ backgroundColor: subject.color }}
              >
                <SubjectIconGlyph name={subject.icon} className="size-5" />
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Total study time</p>
                <p className="font-mono text-xl font-semibold">{formatDuration(totalSeconds)}</p>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-4">
              <p className="text-xs text-muted-foreground">This week</p>
              <p className="mt-1 font-mono text-xl font-semibold">
                {formatDuration(weekSeconds)} / {subject.weeklyGoalHours}h
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-4">
              <p className="text-xs text-muted-foreground">Completed sessions</p>
              <p className="mt-1 font-mono text-xl font-semibold">{subjectSessions.length}</p>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-4">
              <p className="text-xs text-muted-foreground">Tasks</p>
              <p className="mt-1 font-mono text-xl font-semibold">
                {pendingTasks.length} pending · {completedTasks.length} done
              </p>
            </CardContent>
          </Card>
        </div>

        {/* Weekly chart */}
        <Card>
          <CardHeader>
            <CardTitle>Weekly rhythm for {subject.name}</CardTitle>
          </CardHeader>
          <CardContent className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={weeklyData}>
                <XAxis dataKey="fullLabel" stroke="#9CA6AD" fontSize={11} tickLine={false} axisLine={false} />
                <YAxis stroke="#9CA6AD" fontSize={11} tickLine={false} axisLine={false} unit="h" />
                <Tooltip
                  contentStyle={{
                    background: "#191E23",
                    border: "1px solid rgba(255,255,255,0.12)",
                    borderRadius: "12px",
                    fontSize: "12px",
                  }}
                />
                <Bar dataKey="hours" fill={subject.color} radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        {/* Tasks & Sessions split */}
        <div className="grid gap-4 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle>Tasks ({subjectTasks.length})</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              {subjectTasks.length === 0 ? (
                <p className="py-4 text-xs text-muted-foreground">No tasks tagged with {subject.name}.</p>
              ) : (
                subjectTasks.map((task) => (
                  <div
                    key={task.id}
                    className="flex items-center justify-between gap-2 rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2"
                  >
                    <button
                      type="button"
                      onClick={() => toggleTaskComplete(task.id)}
                      className="flex min-w-0 flex-1 cursor-pointer items-center gap-2 text-left"
                    >
                      {task.completed ? (
                        <CheckCircle2 className="size-4 shrink-0 text-[var(--sw-accent,#C8E6D5)]" />
                      ) : (
                        <Circle className="size-4 shrink-0 text-muted-foreground" />
                      )}
                      <span
                        className={`truncate text-xs font-medium ${
                          task.completed ? "line-through text-muted-foreground" : "text-foreground"
                        }`}
                      >
                        {task.title}
                      </span>
                    </button>
                    {!task.completed && (
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => {
                          selectTaskForTimer(task);
                          router.push("/");
                        }}
                      >
                        <Play className="size-3 fill-current" />
                      </Button>
                    )}
                  </div>
                ))
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Recent activity</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              {subjectSessions.length === 0 ? (
                <p className="py-4 text-xs text-muted-foreground">No completed sessions yet.</p>
              ) : (
                subjectSessions.slice(0, 10).map((s) => (
                  <div
                    key={String(s.id)}
                    className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-xs font-medium">{s.name}</p>
                      <p className="text-[10px] text-muted-foreground">
                        {new Date(s.timestamp).toLocaleString()}
                      </p>
                    </div>
                    <span className="font-mono text-xs font-semibold tabular-nums">
                      {formatDuration(s.duration)}
                    </span>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </WorkspaceShell>
  );
}
