"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { BarChart3, Cloud, Target, Timer } from "lucide-react";
import { StudyWatchLogo } from "@/components/brand/StudyWatchLogo";
import { Button } from "@/components/ui/button";
import { useStudyStore } from "@/stores/useStudyStore";

const LEGACY_STORAGE_KEY = "study-stopwatch:onboarding-complete";
const storageKeyFor = (userId: string) => `${LEGACY_STORAGE_KEY}:${userId}`;
const emptySubscribe = () => () => {};

const STEPS = [
  {
    icon: Timer,
    title: "Track focused study time",
    text: "Switch effortlessly between Stopwatch, Pomodoro cycles, custom countdowns, and ambient clock views.",
  },
  {
    icon: Target,
    title: "Build a steady study routine",
    text: "Plan tasks, link subjects, set flexible daily or weekly goals, and track progress without clutter.",
  },
  {
    icon: BarChart3,
    title: "Understand your patterns",
    text: "Explore real insights, hourly rhythms, subject breakdowns, and your yearly study heatmap.",
  },
  {
    icon: Cloud,
    title: "Synced and resilient",
    text: "Sessions synchronize across devices when online and stay safe locally if your browser closes or drops connection.",
  },
];

export function OnboardingDialog() {
  const showOnboarding = useStudyStore((s) => s.showOnboarding);
  const uid = useStudyStore((s) => s.uid);
  const isGuest = useStudyStore((s) => s.isGuest);
  const dismissOnboarding = useStudyStore((s) => s.dismissOnboarding);

  const [dismissedLocally, setDismissedLocally] = useState(false);
  const [step, setStep] = useState(0);
  const primaryActionRef = useRef<HTMLButtonElement>(null);

  const alreadyCompleted = useSyncExternalStore(
    emptySubscribe,
    () => {
      if (!uid) return true;
      try {
        return (
          localStorage.getItem(storageKeyFor(uid)) === "true" ||
          localStorage.getItem(LEGACY_STORAGE_KEY) === "true"
        );
      } catch {
        return false;
      }
    },
    () => true
  );

  const open = showOnboarding && !isGuest && Boolean(uid) && !alreadyCompleted && !dismissedLocally;

  const finish = useCallback(() => {
    try {
      if (uid) localStorage.setItem(storageKeyFor(uid), "true");
    } catch {
      // Ignore storage error.
    }
    setDismissedLocally(true);
    dismissOnboarding();
  }, [uid, dismissOnboarding]);

  useEffect(() => {
    if (!open) return undefined;
    const frame = requestAnimationFrame(() => primaryActionRef.current?.focus());
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        finish();
      }
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [finish, open]);

  if (!open || typeof document === "undefined") return null;
  const current = STEPS[step];
  const Icon = current.icon;

  return createPortal(
    <div className="fixed inset-0 z-[95] flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="onboarding-title"
        aria-describedby="onboarding-description"
        className="glass-panel-elevated w-full max-w-lg rounded-3xl p-6 shadow-2xl sm:p-8"
      >
        <div className="mb-6 flex gap-2" aria-label={`Step ${step + 1} of ${STEPS.length}`}>
          {STEPS.map((item, index) => (
            <span
              key={item.title}
              className={`h-1.5 flex-1 rounded-full ${
                index <= step ? "bg-[var(--sw-accent,#C8E6D5)]" : "bg-white/10"
              }`}
              aria-hidden="true"
            />
          ))}
        </div>
        {step === 0 ? (
          <div className="mb-5 flex items-center gap-3">
            <StudyWatchLogo variant="mark" markClassName="size-12" />
            <div>
              <p className="text-sm font-semibold tracking-tight text-foreground">
                Study <span className="text-[#9FC4A2]">Watch</span>
              </p>
              <p className="text-[11px] text-muted-foreground">Find your focus.</p>
            </div>
          </div>
        ) : (
          <div className="mb-5 flex size-12 items-center justify-center rounded-2xl bg-[var(--sw-accent-tint,rgba(200,230,213,0.14))] text-[var(--sw-accent,#C8E6D5)]">
            <Icon className="size-6" aria-hidden="true" />
          </div>
        )}
        <h2 id="onboarding-title" className="text-xl font-semibold tracking-tight">
          {current.title}
        </h2>
        <p id="onboarding-description" className="mt-2.5 text-sm leading-relaxed text-muted-foreground">
          {current.text}
        </p>
        <div className="mt-8 flex flex-wrap items-center justify-between gap-3">
          <Button variant="ghost" onClick={finish}>
            Skip
          </Button>
          <div className="flex flex-wrap gap-2">
            {step > 0 && (
              <Button variant="outline" onClick={() => setStep((v) => v - 1)}>
                Back
              </Button>
            )}
            <Button
              ref={primaryActionRef}
              onClick={() => {
                if (step === STEPS.length - 1) finish();
                else setStep((v) => v + 1);
              }}
            >
              {step === STEPS.length - 1 ? "Start studying" : "Continue"}
            </Button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
