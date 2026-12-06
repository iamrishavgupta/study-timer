"use client";

import * as React from "react";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import {
  CheckCircle2,
  Clock,
  Flame,
  Lightbulb,
  Target,
  TrendingUp,
  Award,
} from "lucide-react";
import { WorkspaceShell } from "@/components/navigation/WorkspaceShell";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { CalendarHeatmap } from "@/components/analytics/CalendarHeatmap";
import { useStudyStore } from "@/stores/useStudyStore";
import {
  dateKey,
  formatDuration,
  getDailyTotals,
  getFactualInsights,
  getLongestStreak,
  getStreak,
  getUniqueSubjects,
  sumAllSessions,
  sumMonthSessions,
  sumTodaySessions,
  sumWeekSessions,
} from "@/lib/stats";
import { cn } from "@/lib/utils";

const InsightsCharts = dynamic(
  () => import("@/components/analytics/InsightsCharts").then((m) => m.InsightsCharts),
  {
    ssr: false,
    loading: () => (
      <div className="grid gap-4 lg:grid-cols-2">
        <Skeleton className="h-72 rounded-2xl" />
        <Skeleton className="h-72 rounded-2xl" />
      </div>
    ),
  }
);

type RangePreset = "today" | "7d" | "30d" | "month" | "year" | "all" | "custom";

export default function InsightsPage() {
  const router = useRouter();
  const sessions = useStudyStore((s) => s.sessions);
  const baselineTotal = useStudyStore((s) => s.baselineTotal);
  const tasks = useStudyStore((s) => s.tasks);
  const subjects = useStudyStore((s) => s.subjects);
  const dailyGoal = useStudyStore((s) => s.dailyGoal);
  const weeklyGoal = useStudyStore((s) => s.weeklyGoal);
  const monthlyGoal = useStudyStore((s) => s.monthlyGoal);
  const preferences = useStudyStore((s) => s.preferences);

  const [range, setRange] = React.useState<RangePreset>("all");
  const [subjectFilter, setSubjectFilter] = React.useState("all");
  const [customFrom, setCustomFrom] = React.useState("");
  const [customTo, setCustomTo] = React.useState("");

  const subjectOptions = React.useMemo(
    () => [...new Set([...subjects.map((s) => s.name), ...getUniqueSubjects(sessions)])],
    [subjects, sessions]
  );

  const filteredSessions = React.useMemo(() => {
    const now = new Date();
    const today = dateKey(now);
    const startOfMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-01`;
    const startOfYear = `${now.getFullYear()}-01-01`;
    const sevenDaysAgo = new Date(now);
    sevenDaysAgo.setDate(now.getDate() - 6);
    const thirtyDaysAgo = new Date(now);
    thirtyDaysAgo.setDate(now.getDate() - 29);

    return sessions.filter((s) => {
      if (subjectFilter !== "all") {
        const subj = s.subject.trim() || "Untagged";
        if (subj !== subjectFilter) return false;
      }
      const dKey = dateKey(s.timestamp);
      if (range === "today") return dKey === today;
      if (range === "7d") return dKey >= dateKey(sevenDaysAgo);
      if (range === "30d") return dKey >= dateKey(thirtyDaysAgo);
      if (range === "month") return dKey >= startOfMonth;
      if (range === "year") return dKey >= startOfYear;
      if (range === "custom") {
        if (customFrom && dKey < customFrom) return false;
        if (customTo && dKey > customTo) return false;
      }
      return true;
    });
  }, [sessions, range, subjectFilter, customFrom, customTo]);

  const now = React.useMemo(() => new Date(), []);
  const todayTime = React.useMemo(() => sumTodaySessions(filteredSessions, now), [filteredSessions, now]);
  const weekTime = React.useMemo(() => sumWeekSessions(filteredSessions, now), [filteredSessions, now]);
  const monthTime = React.useMemo(() => sumMonthSessions(filteredSessions, now), [filteredSessions, now]);
  const allTime = React.useMemo(
    () =>
      sumAllSessions(filteredSessions) +
      (range === "all" && subjectFilter === "all" ? baselineTotal : 0),
    [filteredSessions, baselineTotal, range, subjectFilter]
  );

  const currentStreak = React.useMemo(() => getStreak(sessions), [sessions]);
  const longestStreak = React.useMemo(() => getLongestStreak(sessions), [sessions]);
  const activeDaysCount = React.useMemo(
    () => Object.values(getDailyTotals(filteredSessions)).filter((v) => v > 0).length,
    [filteredSessions]
  );
  const avgDailySeconds = activeDaysCount > 0 ? Math.round(sumAllSessions(filteredSessions) / activeDaysCount) : 0;
  const avgSessionSeconds =
    filteredSessions.length > 0
      ? Math.round(sumAllSessions(filteredSessions) / filteredSessions.length)
      : 0;
  const completedTasksCount = tasks.filter((t) => t.completed).length;

  const dailyPct = dailyGoal > 0 ? Math.round((todayTime / dailyGoal) * 100) : 0;
  const weeklyPct = weeklyGoal > 0 ? Math.round((weekTime / weeklyGoal) * 100) : 0;

  const factualInsights = React.useMemo(
    () => getFactualInsights(filteredSessions, now),
    [filteredSessions, now]
  );

  const statsCards = [
    { label: "Today", value: formatDuration(todayTime), sub: `${dailyPct}% of daily goal`, icon: Clock },
    { label: "This Week", value: formatDuration(weekTime), sub: `${weeklyPct}% of weekly goal`, icon: TrendingUp },
    { label: "This Month", value: formatDuration(monthTime), sub: "Current calendar month", icon: Target },
    { label: "All Time", value: formatDuration(allTime), sub: `${filteredSessions.length} sessions`, icon: Award },
    { label: "Current Streak", value: `${currentStreak}d`, sub: `Longest: ${longestStreak}d`, icon: Flame },
    { label: "Avg Daily", value: formatDuration(avgDailySeconds), sub: `${activeDaysCount} active day(s)`, icon: Clock },
    { label: "Avg Session", value: formatDuration(avgSessionSeconds), sub: "Mean block length", icon: Target },
    { label: "Completed Tasks", value: String(completedTasksCount), sub: `${tasks.length} total planned`, icon: CheckCircle2 },
  ];

  return (
    <WorkspaceShell
      title="Insights & Analytics"
      subtitle="Factual focus trends, subject breakdown, and consistency derived strictly from your recorded sessions."
    >
      <div className="space-y-5">
        {/* Filter Bar */}
        <div className="glass-panel flex flex-wrap items-center justify-between gap-3 rounded-2xl p-3.5">
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                ["today", "Today"],
                ["7d", "Last 7 days"],
                ["30d", "Last 30 days"],
                ["month", "This month"],
                ["year", "This year"],
                ["all", "All time"],
                ["custom", "Custom"],
              ] as Array<[RangePreset, string]>
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setRange(key)}
                className={cn(
                  "cursor-pointer rounded-full border px-3 py-1 text-xs font-medium transition-colors",
                  range === key
                    ? "border-[var(--sw-accent,#C8E6D5)]/50 bg-[var(--sw-accent,#C8E6D5)] text-[#090C0F]"
                    : "border-white/10 bg-white/[0.03] text-muted-foreground hover:text-foreground"
                )}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {range === "custom" && (
              <>
                <Input
                  type="date"
                  value={customFrom}
                  onChange={(e) => setCustomFrom(e.target.value)}
                  className="h-8 w-36 text-xs"
                  aria-label="From date"
                />
                <Input
                  type="date"
                  value={customTo}
                  onChange={(e) => setCustomTo(e.target.value)}
                  className="h-8 w-36 text-xs"
                  aria-label="To date"
                />
              </>
            )}
            <select
              value={subjectFilter}
              onChange={(e) => setSubjectFilter(e.target.value)}
              aria-label="Filter analytics by subject"
              className="h-8 rounded-xl border border-input bg-background px-3 text-xs text-foreground outline-none"
            >
              <option value="all">All subjects</option>
              {subjectOptions.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
              <option value="Untagged">Untagged</option>
            </select>
          </div>
        </div>

        {/* Linear-inspired Bento KPIs */}
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {statsCards.map((item) => {
            const Icon = item.icon;
            return (
              <Card key={item.label}>
                <CardContent className="flex items-start justify-between gap-3 p-4">
                  <div>
                    <p className="text-xs text-muted-foreground">{item.label}</p>
                    <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-foreground">
                      {item.value}
                    </p>
                    <p className="mt-1 text-[11px] text-muted-foreground">{item.sub}</p>
                  </div>
                  <div className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-white/[0.06] text-[var(--sw-accent,#C8E6D5)]">
                    <Icon className="size-4" />
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>

        {/* Factual Insights Summary */}
        {factualInsights.length > 0 && (
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Lightbulb className="size-4 text-[#E7C5A4]" />
                Recorded Study Observations
              </CardTitle>
            </CardHeader>
            <CardContent className="grid gap-2.5 sm:grid-cols-2">
              {factualInsights.map((insight, idx) => (
                <div
                  key={idx}
                  className="rounded-xl border border-white/10 bg-white/[0.03] px-3.5 py-2.5 text-xs leading-relaxed text-foreground/90"
                >
                  {insight}
                </div>
              ))}
            </CardContent>
          </Card>
        )}

        {/* Recharts Bento Grid */}
        <InsightsCharts
          sessions={filteredSessions}
          tasks={tasks}
          subjects={subjects}
          dailyGoal={dailyGoal}
          weeklyGoal={weeklyGoal}
          monthlyGoal={monthlyGoal}
          todayTime={todayTime}
          weekTime={weekTime}
          monthTime={monthTime}
          reduceMotion={preferences.reducedMotion === "reduce" || preferences.lowPerformanceMode}
        />

        {/* GitHub-inspired Heatmap */}
        <CalendarHeatmap
          sessions={sessions}
          onSelectDate={(selectedKey) => {
            router.push(`/sessions?date=${selectedKey}`);
          }}
        />
      </div>
    </WorkspaceShell>
  );
}
