import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { BarChart3, Cloud, Target, Timer } from 'lucide-react';
import { Button } from '@/components/ui/button';

const LEGACY_STORAGE_KEY = 'study-stopwatch:onboarding-complete';
const storageKeyFor = (userId) => `${LEGACY_STORAGE_KEY}:${userId}`;
const STEPS = [
  {
    icon: Timer,
    title: 'Track focused study time',
    text: 'Use the stopwatch for open-ended work or Pomodoro for structured focus and breaks.',
  },
  {
    icon: Target,
    title: 'Build a consistent routine',
    text: 'Set daily and weekly goals, tag subjects, and save every completed study session.',
  },
  {
    icon: BarChart3,
    title: 'Understand your progress',
    text: 'Review trends, streaks, subject totals, and your calendar activity from any device.',
  },
  {
    icon: Cloud,
    title: 'Your work is synchronized',
    text: 'Sessions save to your account while online. Local timer recovery protects recent unsaved progress if the page closes unexpectedly.',
  },
];

export function OnboardingDialog({ eligible = false, userId }) {
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState(0);
  const dialogRef = useRef(null);
  const primaryActionRef = useRef(null);

  useEffect(() => {
    if (!eligible || !userId) {
      setOpen(false);
      return;
    }
    try {
      const complete =
        localStorage.getItem(storageKeyFor(userId)) === 'true' ||
        localStorage.getItem(LEGACY_STORAGE_KEY) === 'true';
      setOpen(!complete);
    } catch {
      setOpen(true);
    }
  }, [eligible, userId]);

  const finish = useCallback(() => {
    try {
      localStorage.setItem(storageKeyFor(userId), 'true');
    } catch {
      // The dialog can still close when storage is unavailable.
    }
    setOpen(false);
  }, [userId]);

  useEffect(() => {
    if (!open) return undefined;
    const root = document.getElementById('root');
    const previouslyFocused = document.activeElement;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    root?.setAttribute('inert', '');
    const frame = requestAnimationFrame(() => primaryActionRef.current?.focus());

    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        finish();
        return;
      }
      if (event.key !== 'Tab' || !dialogRef.current) return;
      const controls = Array.from(
        dialogRef.current.querySelectorAll('button:not([disabled]), [tabindex]:not([tabindex="-1"])')
      );
      const first = controls[0];
      const last = controls[controls.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last?.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first?.focus();
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = previousOverflow;
      root?.removeAttribute('inert');
      if (previouslyFocused instanceof HTMLElement) previouslyFocused.focus();
    };
  }, [finish, open]);

  if (!open || typeof document === 'undefined') return null;
  const current = STEPS[step];
  const Icon = current.icon;

  return createPortal(
    <div className="fixed inset-0 z-[95] flex items-center justify-center bg-black/65 p-4 backdrop-blur-sm">
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="onboarding-title"
        aria-describedby="onboarding-description"
        className="w-full max-w-lg rounded-3xl border bg-background p-6 shadow-2xl sm:p-8"
      >
        <div className="mb-6 flex gap-2" aria-label={`Step ${step + 1} of ${STEPS.length}`}>
          {STEPS.map((item, index) => (
            <span
              key={item.title}
              className={`h-1.5 flex-1 rounded-full ${index <= step ? 'bg-primary' : 'bg-muted'}`}
              aria-hidden="true"
            />
          ))}
        </div>
        <p className="sr-only">Step {step + 1} of {STEPS.length}</p>
        <div className="mb-5 flex size-14 items-center justify-center rounded-2xl bg-primary/10 text-primary">
          <Icon className="size-7" aria-hidden="true" />
        </div>
        <h2 id="onboarding-title" className="text-2xl font-bold">{current.title}</h2>
        <p id="onboarding-description" className="mt-3 leading-7 text-muted-foreground">
          {current.text}
        </p>
        <div className="mt-8 flex flex-wrap items-center justify-between gap-3">
          <Button variant="ghost" onClick={finish}>Skip</Button>
          <div className="flex flex-wrap gap-2">
            {step > 0 && (
              <Button variant="outline" onClick={() => setStep((value) => value - 1)}>
                Back
              </Button>
            )}
            <Button
              ref={primaryActionRef}
              onClick={() => {
                if (step === STEPS.length - 1) finish();
                else setStep((value) => value + 1);
              }}
            >
              {step === STEPS.length - 1 ? 'Start studying' : 'Continue'}
            </Button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
