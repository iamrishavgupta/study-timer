"use client";

import * as React from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { BarChart3 } from "lucide-react";
import {
  formatDuration,
  getDayOfWeekDistribution,
  getDurationDistribution,
  getHourOfDayDistribution,
  getMonthlySeries,
  getSubjectBreakdown,
  getWeeklyData,
} from "@/lib/stats";
import type { StudySession, StudyTask, Subject } from "@/types/study";

const PALETTE = ["#C8E6D5", "#E7C5A4", "#B8ADE3", "#A5C4D4", "#E8BC82", "#D8948E"];

const TOOLTIP_STYLE: React.CSSProperties = {
  background: "#191E23",
  border: "1px solid rgba(244, 245, 242, 0.14)",
  borderRadius: "12px",
  color: "#F4F5F2",
  fontSize: "12px",
};

export function InsightsCharts({
  sessions,
  tasks,
  subjects,
  dailyGoal,
  weeklyGoal,
  monthlyGoal,
  todayTime,
  weekTime,
  monthTime,
  reduceMotion,
}: {
  sessions: StudySession[];
  tasks: StudyTask[];
  subjects: Subject[];
  dailyGoal: number;
  weeklyGoal: number;
  monthlyGoal: number;
  todayTime: number;
  weekTime: number;
  monthTime: number;
  reduceMotion: boolean;
}) {
  const anim = !reduceMotion;

  const weeklyData = React.useMemo(() => getWeeklyData(sessions), [sessions]);
  const monthlySeries = React.useMemo(() => getMonthlySeries(sessions, 30), [sessions]);
  const subjectBreakdown = React.useMemo(() => getSubjectBreakdown(sessions), [sessions]);
  const hourDist = React.useMemo(() => getHourOfDayDistribution(sessions), [sessions]);
  const dowDist = React.useMemo(() => getDayOfWeekDistribution(sessions), [sessions]);
  const durationDist = React.useMemo(() => getDurationDistribution(sessions), [sessions]);

  const plannedVsActual = React.useMemo(() => {
    const map = new Map<string, { name: string; plannedMin: number; actualMin: number }>();
    tasks.forEach((t) => {
      const key = t.subject || "General";
      const cur = map.get(key) || { name: key, plannedMin: 0, actualMin: 0 };
      cur.plannedMin += t.estimatedMinutes || 0;
      cur.actualMin += Math.round((t.actualSeconds || 0) / 60);
      map.set(key, cur);
    });
    return [...map.values()].slice(0, 6);
  }, [tasks]);

  const goalChartData = React.useMemo(
    () => [
      {
        name: "Daily",
        pct: dailyGoal > 0 ? Math.min(100, Math.round((todayTime / dailyGoal) * 100)) : 0,
      },
      {
        name: "Weekly",
        pct: weeklyGoal > 0 ? Math.min(100, Math.round((weekTime / weeklyGoal) * 100)) : 0,
      },
      {
        name: "Monthly",
        pct: monthlyGoal > 0 ? Math.min(100, Math.round((monthTime / monthlyGoal) * 100)) : 0,
      },
    ],
    [dailyGoal, weeklyGoal, monthlyGoal, todayTime, weekTime, monthTime]
  );

  const subjectColors = React.useMemo(() => {
    const map = new Map<string, string>();
    subjects.forEach((s) => map.set(s.name.toLowerCase(), s.color));
    return map;
  }, [subjects]);

  if (sessions.length === 0) {
    return (
      <EmptyState
        icon={<BarChart3 className="size-5" />}
        title="No recorded study data in this filter"
        description="Complete a focus session or adjust your date and subject filters to see real charts and trends."
      />
    );
  }

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      {/* Weekly Study Bar Chart */}
      <Card className="min-w-0">
        <CardHeader>
          <CardTitle>Weekly Study Volume</CardTitle>
          <CardDescription>Hours logged per day across the current Monday–Sunday week</CardDescription>
        </CardHeader>
        <CardContent className="h-64">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={weeklyData}>
              <CartesianGrid stroke="rgba(255,255,255,0.06)" vertical={false} />
              <XAxis dataKey="fullLabel" stroke="#9CA6AD" fontSize={11} tickLine={false} axisLine={false} />
              <YAxis stroke="#9CA6AD" fontSize={11} tickLine={false} axisLine={false} unit="h" />
              <Tooltip
                contentStyle={TOOLTIP_STYLE}
                formatter={(val) => [`${val ?? 0}h`, "Focused"]}
              />
              <Bar dataKey="hours" radius={[6, 6, 0, 0]} isAnimationActive={anim}>
                {weeklyData.map((entry) => (
                  <Cell
                    key={entry.key}
                    fill={entry.isToday ? "#C8E6D5" : "rgba(200, 230, 213, 0.42)"}
                  />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </CardContent>
      </Card>

      {/* 30-Day Study Activity Line/Area Chart */}
      <Card className="min-w-0">
        <CardHeader>
          <CardTitle>30-Day Activity Trend</CardTitle>
          <CardDescription>Daily focus minutes over the past 30 days</CardDescription>
        </CardHeader>
        <CardContent className="h-64">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={monthlySeries}>
              <defs>
                <linearGradient id="swTrendFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#E7C5A4" stopOpacity={0.35} />
                  <stop offset="95%" stopColor="#E7C5A4" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid stroke="rgba(255,255,255,0.06)" vertical={false} />
              <XAxis dataKey="label" stroke="#9CA6AD" fontSize={10} tickLine={false} axisLine={false} minTickGap={22} />
              <YAxis stroke="#9CA6AD" fontSize={11} tickLine={false} axisLine={false} unit="m" />
              <Tooltip contentStyle={TOOLTIP_STYLE} formatter={(val) => [`${val ?? 0}m`, "Study time"]} />
              <Area
                type="monotone"
                dataKey="minutes"
                stroke="#E7C5A4"
                strokeWidth={2}
                fill="url(#swTrendFill)"
                isAnimationActive={anim}
              />
            </AreaChart>
          </ResponsiveContainer>
        </CardContent>
      </Card>

      {/* Subject Distribution Donut */}
      <Card className="min-w-0">
        <CardHeader>
          <CardTitle>Subject Distribution</CardTitle>
          <CardDescription>Share of focus time across subjects</CardDescription>
        </CardHeader>
        <CardContent className="h-64">
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie
                data={subjectBreakdown}
                dataKey="value"
                nameKey="name"
                innerRadius={56}
                outerRadius={88}
                paddingAngle={2}
                isAnimationActive={anim}
              >
                {subjectBreakdown.map((item, idx) => (
                  <Cell
                    key={item.name}
                    fill={
                      subjectColors.get(item.name.toLowerCase()) ||
                      PALETTE[idx % PALETTE.length]
                    }
                  />
                ))}
              </Pie>
              <Tooltip
                contentStyle={TOOLTIP_STYLE}
                formatter={(val) => [formatDuration(Number(val ?? 0)), "Time"]}
              />
              <Legend wrapperStyle={{ fontSize: "11px" }} />
            </PieChart>
          </ResponsiveContainer>
        </CardContent>
      </Card>

      {/* Hour of Day Rhythm */}
      <Card className="min-w-0">
        <CardHeader>
          <CardTitle>Hour-of-Day Rhythm</CardTitle>
          <CardDescription>Total minutes studied by start hour</CardDescription>
        </CardHeader>
        <CardContent className="h-64">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={hourDist}>
              <CartesianGrid stroke="rgba(255,255,255,0.06)" vertical={false} />
              <XAxis dataKey="hour" stroke="#9CA6AD" fontSize={10} tickLine={false} axisLine={false} />
              <YAxis stroke="#9CA6AD" fontSize={11} tickLine={false} axisLine={false} unit="m" />
              <Tooltip
                contentStyle={TOOLTIP_STYLE}
                labelFormatter={(h) => `${String(h).padStart(2, "0")}:00`}
                formatter={(val) => [`${val ?? 0}m`, "Studied"]}
              />
              <Bar dataKey="minutes" fill="#B8ADE3" radius={[4, 4, 0, 0]} isAnimationActive={anim} />
            </BarChart>
          </ResponsiveContainer>
        </CardContent>
      </Card>

      {/* Day of Week Activity */}
      <Card className="min-w-0">
        <CardHeader>
          <CardTitle>Day-of-Week Consistency</CardTitle>
          <CardDescription>Cumulative study hours by weekday</CardDescription>
        </CardHeader>
        <CardContent className="h-60">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={dowDist}>
              <CartesianGrid stroke="rgba(255,255,255,0.06)" vertical={false} />
              <XAxis dataKey="day" stroke="#9CA6AD" fontSize={11} tickLine={false} axisLine={false} />
              <YAxis stroke="#9CA6AD" fontSize={11} tickLine={false} axisLine={false} unit="h" />
              <Tooltip contentStyle={TOOLTIP_STYLE} formatter={(val) => [`${val ?? 0}h`, "Hours"]} />
              <Bar dataKey="hours" fill="#A5C4D4" radius={[6, 6, 0, 0]} isAnimationActive={anim} />
            </BarChart>
          </ResponsiveContainer>
        </CardContent>
      </Card>

      {/* Session Duration Distribution */}
      <Card className="min-w-0">
        <CardHeader>
          <CardTitle>Session Length Distribution</CardTitle>
          <CardDescription>Frequency of short vs deep study blocks</CardDescription>
        </CardHeader>
        <CardContent className="h-60">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={durationDist}>
              <CartesianGrid stroke="rgba(255,255,255,0.06)" vertical={false} />
              <XAxis dataKey="label" stroke="#9CA6AD" fontSize={11} tickLine={false} axisLine={false} />
              <YAxis stroke="#9CA6AD" fontSize={11} tickLine={false} axisLine={false} allowDecimals={false} />
              <Tooltip contentStyle={TOOLTIP_STYLE} />
              <Bar dataKey="count" fill="#C8E6D5" radius={[6, 6, 0, 0]} isAnimationActive={anim} />
            </BarChart>
          </ResponsiveContainer>
        </CardContent>
      </Card>

      {/* Goal Completion Chart */}
      <Card className="min-w-0">
        <CardHeader>
          <CardTitle>Goal Completion</CardTitle>
          <CardDescription>Percentage of your daily, weekly, and monthly targets</CardDescription>
        </CardHeader>
        <CardContent className="h-56">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={goalChartData} layout="vertical">
              <CartesianGrid stroke="rgba(255,255,255,0.06)" horizontal={false} />
              <XAxis type="number" domain={[0, 100]} stroke="#9CA6AD" fontSize={11} unit="%" />
              <YAxis type="category" dataKey="name" stroke="#9CA6AD" fontSize={11} width={68} tickLine={false} axisLine={false} />
              <Tooltip contentStyle={TOOLTIP_STYLE} formatter={(val) => [`${val ?? 0}%`, "Goal"]} />
              <Bar dataKey="pct" fill="#C8E6D5" radius={[0, 6, 6, 0]} isAnimationActive={anim} />
            </BarChart>
          </ResponsiveContainer>
        </CardContent>
      </Card>

      {/* Planned vs Actual Study Time */}
      {plannedVsActual.length > 0 && (
        <Card className="min-w-0">
          <CardHeader>
            <CardTitle>Planned vs Actual Study Time</CardTitle>
            <CardDescription>Estimated task minutes compared with logged task focus time</CardDescription>
          </CardHeader>
          <CardContent className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={plannedVsActual}>
                <CartesianGrid stroke="rgba(255,255,255,0.06)" vertical={false} />
                <XAxis dataKey="name" stroke="#9CA6AD" fontSize={11} tickLine={false} axisLine={false} />
                <YAxis stroke="#9CA6AD" fontSize={11} tickLine={false} axisLine={false} unit="m" />
                <Tooltip contentStyle={TOOLTIP_STYLE} />
                <Legend wrapperStyle={{ fontSize: "11px" }} />
                <Bar dataKey="plannedMin" name="Planned (m)" fill="rgba(231, 197, 164, 0.55)" radius={[4, 4, 0, 0]} isAnimationActive={anim} />
                <Bar dataKey="actualMin" name="Actual (m)" fill="#C8E6D5" radius={[4, 4, 0, 0]} isAnimationActive={anim} />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
