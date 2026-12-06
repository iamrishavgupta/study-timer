"use client";

import * as React from "react";
import { motion } from "motion/react";
import { formatTimerClock } from "@/lib/stats";
import { cn } from "@/lib/utils";
import type { TimerDisplayStyle, TimerMode } from "@/types/study";

interface TimerDisplayProps {
  mode: TimerMode;
  styleVariant: TimerDisplayStyle;
  displaySeconds: number;
  progressFraction: number;
  isRunning: boolean;
  pomodoroCount: number;
  cyclesBeforeLongBreak: number;
  timezone: string;
  clockFormat: "12h" | "24h";
  subject?: string;
  taskTitle?: string;
  zenMode?: boolean;
}

function formatClockTime(date: Date, timezone: string, clockFormat: "12h" | "24h") {
  try {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone: timezone || undefined,
      hour: clockFormat === "24h" ? "2-digit" : "numeric",
      minute: "2-digit",
      second: "2-digit",
      hour12: clockFormat === "12h",
    }).formatToParts(date);

    return {
      time: parts
        .filter(({ type }) => type !== "dayPeriod")
        .map(({ value }) => value)
        .join("")
        .trim(),
      period: parts.find(({ type }) => type === "dayPeriod")?.value.toUpperCase() ?? "",
    };
  } catch {
    return {
      time: date.toTimeString().slice(0, 8),
      period: "",
    };
  }
}

function formatClockDate(date: Date, timezone: string) {
  try {
    return date.toLocaleDateString(undefined, {
      timeZone: timezone || undefined,
      weekday: "long",
      month: "long",
      day: "numeric",
    });
  } catch {
    return date.toDateString();
  }
}

export function TimerDisplay({
  mode,
  styleVariant,
  displaySeconds,
  progressFraction,
  isRunning,
  pomodoroCount,
  cyclesBeforeLongBreak,
  timezone,
  clockFormat,
  subject,
  taskTitle,
  zenMode = false,
}: TimerDisplayProps) {
  const [now, setNow] = React.useState(() => new Date());

  React.useEffect(() => {
    if (mode !== "clock") return undefined;
    const id = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(id);
  }, [mode]);

  const clock = formatClockTime(now, timezone, clockFormat);
  const formatted = mode === "clock" ? clock.time : formatTimerClock(displaySeconds);
  const clampedProgress = Math.max(0, Math.min(1, progressFraction));

  const modeLabel =
    mode === "stopwatch"
      ? "Stopwatch"
      : mode === "pomodoro"
        ? `Pomodoro · Cycle ${(pomodoroCount % Math.max(1, cyclesBeforeLongBreak)) + 1} of ${cyclesBeforeLongBreak}`
        : mode === "short-break"
          ? "Short break"
          : mode === "long-break"
            ? "Long break"
            : mode === "countdown"
              ? "Focus countdown"
              : formatClockDate(now, timezone);

  const statusText =
    mode === "clock" ? modeLabel : `${modeLabel} · ${isRunning ? "Focusing" : "Ready"}`;

  if (styleVariant === "circular" && mode !== "clock") {
    const r = 132;
    const circumference = 2 * Math.PI * r;
    const dashOffset = circumference * (1 - clampedProgress);
    return (
      <div className="flex max-w-full flex-col items-center px-2">
        {(subject || taskTitle) && (
          <div className="mb-3 flex max-w-full flex-wrap items-center justify-center gap-2 sm:mb-4 [@media(max-height:520px)]:mb-2">
            {subject && (
              <span className="glass-pill rounded-full px-3 py-1 text-xs font-medium text-[var(--sw-accent,#C8E6D5)]">
                {subject}
              </span>
            )}
            {taskTitle && !zenMode && (
              <span className="max-w-[min(18rem,76vw)] truncate rounded-full bg-white/[0.06] px-3 py-1 text-xs text-white/80">
                {taskTitle}
              </span>
            )}
          </div>
        )}

        <div className="relative flex size-[min(74vw,46dvh,19.5rem)] items-center justify-center sm:size-[min(22rem,52dvh)]">
          <svg
            viewBox="0 0 300 300"
            className="size-full -rotate-90 drop-shadow-[0_14px_34px_rgba(0,0,0,0.45)]"
            aria-hidden="true"
          >
            <circle
              cx="150"
              cy="150"
              r={r}
              fill="rgba(14, 17, 20, 0.28)"
              stroke="rgba(244, 245, 242, 0.14)"
              strokeWidth="4"
            />
            <motion.circle
              cx="150"
              cy="150"
              r={r}
              fill="none"
              stroke="var(--sw-accent, #C8E6D5)"
              strokeWidth="5"
              strokeLinecap="round"
              strokeDasharray={circumference}
              animate={{ strokeDashoffset: dashOffset }}
              transition={{ duration: 0.35, ease: "easeOut" }}
            />
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center px-6 text-center">
            <output
              role="timer"
              aria-live="off"
              className="tabular-nums text-[clamp(2.6rem,9vw,4.35rem)] font-light tracking-tight text-[#F4F5F2] drop-shadow-[0_6px_24px_rgba(0,0,0,0.5)]"
            >
              {formatted}
            </output>
            <p className="mt-2 text-xs font-medium text-white/65">{statusText}</p>
          </div>
        </div>
      </div>
    );
  }

  if (styleVariant === "flip" && mode !== "clock") {
    const groups = formatted.split(":");
    return (
      <div className="flex max-w-full flex-col items-center px-2">
        {(subject || taskTitle) && (
          <div className="mb-3 flex max-w-full flex-wrap items-center justify-center gap-2 sm:mb-4 [@media(max-height:520px)]:mb-2">
            {subject && (
              <span className="glass-pill rounded-full px-3 py-1 text-xs font-medium text-[var(--sw-accent,#C8E6D5)]">
                {subject}
              </span>
            )}
            {taskTitle && !zenMode && (
              <span className="max-w-[min(18rem,76vw)] truncate rounded-full bg-white/[0.06] px-3 py-1 text-xs text-white/80">
                {taskTitle}
              </span>
            )}
          </div>
        )}
        <output
          role="timer"
          aria-live="off"
          className="flex items-center gap-1.5 sm:gap-3"
        >
          {groups.map((part, idx) => (
            <React.Fragment key={idx}>
              <div className="glass-panel-elevated relative flex min-w-[3.75rem] items-center justify-center overflow-hidden rounded-2xl px-2.5 py-3 sm:min-w-[6.75rem] sm:px-6 sm:py-6">
                <span className="tabular-nums text-[clamp(1.85rem,min(8.5vw,16dvh),5.25rem)] font-light leading-none tracking-tight text-[#F4F5F2]">
                  {part}
                </span>
                <div
                  className="pointer-events-none absolute inset-x-0 top-1/2 h-px bg-black/45 shadow-[0_1px_0_rgba(255,255,255,0.08)]"
                  aria-hidden="true"
                />
              </div>
              {idx < groups.length - 1 && (
                <span className="text-2xl font-light text-white/45 sm:text-5xl">:</span>
              )}
            </React.Fragment>
          ))}
        </output>
        <p className="mt-3 text-xs font-medium text-white/70 sm:mt-4 [@media(max-height:520px)]:mt-2">{statusText}</p>
      </div>
    );
  }

  return (
    <div className="flex max-w-full flex-col items-center px-2 text-center">
      {(subject || taskTitle) && mode !== "clock" && (
        <div className="mb-3 flex max-w-full flex-wrap items-center justify-center gap-2 sm:mb-4 [@media(max-height:520px)]:mb-2">
          {subject && (
            <span className="glass-pill rounded-full px-3 py-1 text-xs font-medium text-[var(--sw-accent,#C8E6D5)]">
              {subject}
            </span>
          )}
          {taskTitle && !zenMode && (
            <span className="max-w-[min(18rem,76vw)] truncate rounded-full bg-white/[0.08] px-3 py-1 text-xs text-white/85">
              {taskTitle}
            </span>
          )}
        </div>
      )}

      <div className="relative inline-flex max-w-full items-baseline justify-center">
        <output
          role={mode === "clock" ? "status" : "timer"}
          aria-live="off"
          aria-label={mode === "clock" ? `${clock.time} ${clock.period}` : undefined}
          className={cn(
            "tabular-nums select-none leading-none tracking-tight text-[#F4F5F2] drop-shadow-[0_10px_36px_rgba(0,0,0,0.52)]",
            styleVariant === "typography"
              ? "text-[clamp(2.85rem,min(13.5vw,18dvh),9.5rem)] font-extralight"
              : "text-[clamp(2.65rem,min(12vw,16.5dvh),8.25rem)] font-light"
          )}
        >
          {formatted}
        </output>
        {mode === "clock" && clock.period && (
          <span className="ml-2 font-mono text-base font-medium text-white/70 sm:text-2xl">
            {clock.period}
          </span>
        )}
      </div>

      {/* Minimal progress hairline */}
      {styleVariant === "minimal" && mode !== "clock" && mode !== "stopwatch" && (
        <div className="mt-3 h-1 w-40 max-w-full overflow-hidden rounded-full bg-white/15 sm:mt-4 sm:w-64 [@media(max-height:520px)]:mt-2">
          <div
            className="h-full rounded-full bg-[var(--sw-accent,#C8E6D5)] transition-[width] duration-300"
            style={{ width: `${Math.round(clampedProgress * 100)}%` }}
          />
        </div>
      )}

      <p className="mt-3.5 text-xs font-medium tracking-wide text-white/70 sm:text-sm">
        {statusText}
      </p>
    </div>
  );
}
