"use client";

import * as React from "react";
import { createPortal } from "react-dom";
import { Pause, Play, RotateCcw, Save } from "lucide-react";
import { formatTimerClock } from "@/lib/stats";
import type { TimerMode } from "@/types/study";

const MINI_TIMER_STYLES = `
  :root { color-scheme: dark; }
  * { box-sizing: border-box; }
  html, body, #focus-mini-root { width: 100%; height: 100%; margin: 0; }
  body { overflow: hidden; background: #090C0F; color: #F4F5F2; font-family: system-ui, -apple-system, sans-serif; }
  button { border: 0; font: inherit; }
  .shell { display: flex; width: 100%; height: 100%; flex-direction: column; align-items: center; justify-content: center; padding: 16px; background: radial-gradient(circle at 50% 0%, #191E23 0%, #0E1114 65%, #090C0F 100%); }
  .kicker { color: #9CA6AD; font-size: 10px; font-weight: 600; letter-spacing: 0.14em; text-transform: uppercase; }
  .time { margin-top: 6px; font-size: clamp(32px, 14vw, 52px); font-weight: 300; font-variant-numeric: tabular-nums; line-height: 1; }
  .controls { display: flex; align-items: center; gap: 10px; margin-top: 12px; }
  .btn { display: inline-flex; align-items: center; justify-content: center; width: 34px; height: 34px; border-radius: 999px; border: 1px solid rgba(244,245,242,0.16); background: rgba(255,255,255,0.06); color: #F4F5F2; cursor: pointer; }
  .btn-primary { width: auto; padding: 0 14px; background: #C8E6D5; color: #090C0F; font-size: 12px; font-weight: 600; border: none; }
  svg { width: 14px; height: 14px; }
`;

interface DocumentPiPWindow {
  documentPictureInPicture?: {
    requestWindow: (opts: { width: number; height: number }) => Promise<Window>;
  };
}

export function useMiniTimerPiP() {
  const miniWindowRef = React.useRef<Window | null>(null);
  const [miniContainer, setMiniContainer] = React.useState<HTMLElement | null>(null);
  const [pipError, setPipError] = React.useState("");

  React.useEffect(() => {
    return () => {
      miniWindowRef.current?.close();
    };
  }, []);

  const openMiniTimer = React.useCallback(async () => {
    setPipError("");
    if (miniWindowRef.current && !miniWindowRef.current.closed) {
      miniWindowRef.current.focus();
      return true;
    }
    const pip = (window as unknown as DocumentPiPWindow).documentPictureInPicture;
    if (!pip?.requestWindow) {
      setPipError("Picture-in-Picture mini timer requires a Chromium desktop browser.");
      return false;
    }

    try {
      const win = await pip.requestWindow({ width: 340, height: 210 });
      win.document.title = "Study Watch Mini";
      const style = win.document.createElement("style");
      style.textContent = MINI_TIMER_STYLES;
      const root = win.document.createElement("div");
      root.id = "focus-mini-root";
      win.document.head.append(style);
      win.document.body.append(root);
      miniWindowRef.current = win;
      setMiniContainer(root);
      win.addEventListener(
        "pagehide",
        () => {
          miniWindowRef.current = null;
          setMiniContainer(null);
        },
        { once: true }
      );
      return true;
    } catch {
      setPipError("Mini timer could not be opened.");
      return false;
    }
  }, []);

  return { miniContainer, pipError, openMiniTimer };
}

export function MiniTimerPortal({
  container,
  mode,
  displaySeconds,
  isRunning,
  subject,
  onToggle,
  onReset,
  onSave,
}: {
  container: HTMLElement | null;
  mode: TimerMode;
  displaySeconds: number;
  isRunning: boolean;
  subject?: string;
  onToggle: () => void;
  onReset: () => void;
  onSave: () => void;
}) {
  if (!container) return null;

  return createPortal(
    <main className="shell">
      <div className="kicker">{subject || mode.replace("-", " ")}</div>
      <output className="time" role="timer" aria-live="off">
        {formatTimerClock(displaySeconds, true)}
      </output>
      {mode !== "clock" && (
        <div className="controls">
          <button type="button" className="btn" onClick={onReset} aria-label="Reset">
            <RotateCcw />
          </button>
          <button
            type="button"
            className="btn btn-primary"
            onClick={onToggle}
            aria-label={isRunning ? "Pause" : "Start"}
          >
            {isRunning ? <Pause /> : <Play />}
          </button>
          <button type="button" className="btn" onClick={onSave} aria-label="Save">
            <Save />
          </button>
        </div>
      )}
    </main>,
    container
  );
}
