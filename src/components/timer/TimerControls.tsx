"use client";

import * as React from "react";
import {
  Check,
  FastForward,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Save,
  SlidersHorizontal,
} from "lucide-react";
import { cn } from "@/lib/utils";
import type { TimerMode } from "@/types/study";

interface TimerControlsProps {
  mode: TimerMode;
  isRunning: boolean;
  hasUnsavedProgress: boolean;
  isBreak: boolean;
  isSaving: boolean;
  hidden?: boolean;
  onToggle: () => void;
  onReset: () => void;
  onFinishSave: () => void;
  onSkipBreak: () => void;
  onOpenPresets: () => void;
  onOpenManualEntry: () => void;
}

export function TimerControls({
  mode,
  isRunning,
  hasUnsavedProgress,
  isBreak,
  isSaving,
  hidden = false,
  onToggle,
  onReset,
  onFinishSave,
  onSkipBreak,
  onOpenPresets,
  onOpenManualEntry,
}: TimerControlsProps) {
  if (mode === "clock") {
    return (
      <div
        className={cn(
          "mt-5 flex items-center justify-center gap-2 transition-opacity duration-500",
          hidden ? "pointer-events-none opacity-0" : "opacity-100"
        )}
      >
        <button
          type="button"
          onClick={onOpenPresets}
          className="glass-pill inline-flex h-10 cursor-pointer items-center gap-2 rounded-full px-4 text-xs font-medium text-white/85 transition-colors hover:border-white/25 hover:text-white"
        >
          <SlidersHorizontal className="size-3.5" />
          <span>Focus Presets</span>
        </button>
      </div>
    );
  }

  return (
    <div
      className={cn(
        "mt-4 flex max-w-full flex-wrap items-center justify-center gap-2 transition-opacity duration-500 sm:mt-6 sm:gap-2.5 [@media(max-height:520px)]:mt-2.5",
        hidden ? "pointer-events-none opacity-0" : "opacity-100"
      )}
    >
      {hasUnsavedProgress && (
        <button
          type="button"
          onClick={onReset}
          className="glass-pill inline-flex size-11 cursor-pointer items-center justify-center rounded-full text-white/80 transition hover:border-white/30 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--sw-accent,#C8E6D5)]"
          title="Reset timer (R)"
          aria-label="Reset timer"
        >
          <RotateCcw className="size-4" />
        </button>
      )}

      <button
        type="button"
        onClick={onToggle}
        className="inline-flex h-11 min-w-[7rem] cursor-pointer items-center justify-center gap-1.5 rounded-full bg-[var(--sw-accent,#C8E6D5)] px-4 text-xs font-semibold text-[#090C0F] shadow-[0_12px_32px_rgba(0,0,0,0.35)] transition-transform hover:brightness-105 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white sm:h-12 sm:min-w-[8.5rem] sm:gap-2 sm:px-6 sm:text-sm [@media(max-height:520px)]:h-10"
        title={isRunning ? "Pause (Space)" : "Start (Space)"}
        aria-label={isRunning ? "Pause timer" : "Start timer"}
      >
        {isRunning ? (
          <>
            <Pause className="size-4 fill-current" />
            <span>Pause</span>
          </>
        ) : (
          <>
            <Play className="size-4 fill-current" />
            <span>{hasUnsavedProgress ? "Resume" : "Start focus"}</span>
          </>
        )}
      </button>

      {isBreak && (
        <button
          type="button"
          onClick={onSkipBreak}
          className="glass-pill inline-flex h-11 cursor-pointer items-center gap-1.5 rounded-full px-4 text-xs font-medium text-white/85 transition hover:border-white/30 hover:text-white"
          title="Skip break"
        >
          <FastForward className="size-3.5" />
          <span>Skip break</span>
        </button>
      )}

      {hasUnsavedProgress && (
        <button
          type="button"
          onClick={onFinishSave}
          disabled={isSaving}
          className="glass-pill inline-flex h-11 cursor-pointer items-center gap-1.5 rounded-full border-[var(--sw-accent,#C8E6D5)]/40 px-4 text-xs font-semibold text-[var(--sw-accent,#C8E6D5)] transition hover:bg-white/[0.1] disabled:opacity-50"
          title="Finish & save study session"
          aria-label="Finish and save study session"
        >
          {isSaving ? <Check className="size-3.5 animate-pulse" /> : <Save className="size-3.5" />}
          <span>{isSaving ? "Saving…" : "Finish"}</span>
        </button>
      )}

      {!hasUnsavedProgress && (
        <>
          <button
            type="button"
            onClick={onOpenPresets}
            className="glass-pill inline-flex h-11 cursor-pointer items-center gap-1.5 rounded-full px-3 text-xs font-medium text-white/80 transition hover:border-white/25 hover:text-white sm:px-4"
            title="Presets & Timer Settings"
          >
            <SlidersHorizontal className="size-3.5" />
            <span>Presets</span>
          </button>
          <button
            type="button"
            onClick={onOpenManualEntry}
            className="glass-pill inline-flex size-11 cursor-pointer items-center justify-center rounded-full text-white/75 transition hover:border-white/25 hover:text-white"
            title="Log manual study time"
            aria-label="Log manual study time"
          >
            <Plus className="size-4" />
          </button>
        </>
      )}
    </div>
  );
}
