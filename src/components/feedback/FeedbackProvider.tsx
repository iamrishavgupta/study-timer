"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "motion/react";
import { X } from "lucide-react";

export type ToastType = "success" | "info" | "warning" | "error";

export interface ToastAction {
  label: string;
  pendingLabel?: string;
  disabled?: boolean;
  dismiss?: boolean;
  onClick?: (toast: ToastItem) => void | Promise<void>;
}

export interface ToastOptions {
  title?: string;
  message?: React.ReactNode;
  type?: ToastType;
  duration?: number;
  persistent?: boolean;
  action?: ToastAction;
  actions?: ToastAction[];
}

export interface ToastItem extends ToastOptions {
  id: string;
  type: ToastType;
  duration: number;
  actions: ToastAction[];
}

export interface ConfirmOptions {
  title?: string;
  message?: React.ReactNode;
  description?: React.ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  cancelAriaLabel?: string;
  ariaLabel?: string;
  destructive?: boolean;
}

export interface PromptOptions extends ConfirmOptions {
  defaultValue?: string;
  inputLabel?: string;
  inputAriaLabel?: string;
  placeholder?: string;
  type?: string;
  autoComplete?: string;
  required?: boolean;
  requiredText?: string;
  validationText?: string;
  validate?: (value: string) => boolean | string | undefined;
}

interface ModalRequest {
  id: string;
  kind: "confirm" | "prompt";
  options: PromptOptions;
  resolve: (value: unknown) => void;
}

interface FeedbackContextValue {
  toast: (messageOrOptions: string | ToastOptions, options?: ToastOptions) => string;
  success: (message: string, options?: ToastOptions) => string;
  info: (message: string, options?: ToastOptions) => string;
  warning: (message: string, options?: ToastOptions) => string;
  error: (message: string, options?: ToastOptions) => string;
  dismiss: (id: string) => void;
  clearToasts: () => void;
  confirm: (options?: ConfirmOptions) => Promise<boolean>;
  prompt: (options?: PromptOptions) => Promise<string | null>;
  isOnline: boolean;
}

const FeedbackContext = createContext<FeedbackContextValue | null>(null);
const TOAST_TYPES = new Set<ToastType>(["success", "info", "warning", "error"]);

const TOAST_STYLES: Record<ToastType, string> = {
  success: "border-[#C8E6D5]/35 bg-[#121917]/92 text-[#F4F5F2]",
  info: "border-white/15 bg-[#191E23]/92 text-[#F4F5F2]",
  warning: "border-[#E7C5A4]/40 bg-[#1F1A14]/92 text-[#F4F5F2]",
  error: "border-red-400/40 bg-[#231517]/92 text-[#F4F5F2]",
};

const TOAST_LABELS: Record<ToastType, string> = {
  success: "Success",
  info: "Notice",
  warning: "Attention",
  error: "Error",
};

function normalizeToast(
  messageOrOptions: string | ToastOptions,
  options: ToastOptions = {}
): Omit<ToastItem, "id"> {
  const isConfig =
    messageOrOptions !== null &&
    typeof messageOrOptions === "object" &&
    "message" in messageOrOptions;
  const config: ToastOptions = isConfig
    ? (messageOrOptions as ToastOptions)
    : { ...options, message: messageOrOptions as React.ReactNode };
  const type = config.type && TOAST_TYPES.has(config.type) ? config.type : "info";
  const suppliedActions = Array.isArray(config.actions)
    ? config.actions
    : config.action
      ? [config.action]
      : [];

  return {
    ...config,
    type,
    duration: config.persistent ? 0 : (config.duration ?? 5500),
    actions: suppliedActions.filter((action) => Boolean(action?.label)),
  };
}

function Toast({
  toast,
  onDismiss,
}: {
  toast: ToastItem;
  onDismiss: (id: string) => void;
}) {
  const [paused, setPaused] = useState(false);
  const [pendingAction, setPendingAction] = useState<number | null>(null);
  const remainingTime = useRef(toast.duration);

  useEffect(() => {
    if (paused || !Number.isFinite(toast.duration) || toast.duration <= 0) {
      return undefined;
    }

    const startedAt = Date.now();
    const timer = window.setTimeout(
      () => onDismiss(toast.id),
      Math.max(remainingTime.current, 0)
    );

    return () => {
      window.clearTimeout(timer);
      remainingTime.current = Math.max(
        0,
        remainingTime.current - (Date.now() - startedAt)
      );
    };
  }, [onDismiss, paused, toast.duration, toast.id]);

  const runAction = async (action: ToastAction, index: number) => {
    if (pendingAction !== null) return;
    setPendingAction(index);
    try {
      await action.onClick?.(toast);
      if (action.dismiss !== false) onDismiss(toast.id);
    } finally {
      setPendingAction(null);
    }
  };

  const urgent = toast.type === "error" || toast.type === "warning";

  return (
    <motion.li
      layout
      initial={{ opacity: 0, y: -12, scale: 0.96 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: -10, scale: 0.96 }}
      transition={{ type: "spring", stiffness: 360, damping: 30 }}
      className={`pointer-events-auto w-full rounded-2xl border p-4 shadow-2xl backdrop-blur-xl ${TOAST_STYLES[toast.type]}`}
      role={urgent ? "alert" : "status"}
      aria-atomic="true"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocusCapture={() => setPaused(true)}
      onBlurCapture={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setPaused(false);
      }}
    >
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <p className="text-[11px] font-semibold tracking-wide text-white/60">
            {toast.title || TOAST_LABELS[toast.type]}
          </p>
          <div className="mt-1 break-words text-sm leading-5 text-white/95">
            {toast.message}
          </div>
          {toast.actions.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-2">
              {toast.actions.map((action, index) => (
                <button
                  key={`${action.label}-${index}`}
                  type="button"
                  className="min-h-8 rounded-lg border border-white/20 bg-white/10 px-3 py-1 text-xs font-semibold text-white outline-none transition-colors hover:bg-white/20 focus-visible:ring-2 focus-visible:ring-[var(--sw-accent,#C8E6D5)] disabled:cursor-wait disabled:opacity-60"
                  disabled={pendingAction !== null || action.disabled}
                  onClick={() => runAction(action, index)}
                >
                  {pendingAction === index
                    ? (action.pendingLabel ?? "Working…")
                    : action.label}
                </button>
              ))}
            </div>
          )}
        </div>
        <button
          type="button"
          className="-m-1 inline-flex size-7 items-center justify-center rounded-lg text-white/55 outline-none transition hover:bg-white/10 hover:text-white focus-visible:ring-2 focus-visible:ring-[var(--sw-accent,#C8E6D5)]"
          aria-label={`Dismiss ${TOAST_LABELS[toast.type].toLowerCase()} notification`}
          onClick={() => onDismiss(toast.id)}
        >
          <X className="size-4" />
        </button>
      </div>
    </motion.li>
  );
}

function FeedbackModal({
  request,
  onResolve,
}: {
  request: ModalRequest;
  onResolve: (id: string, result: unknown) => void;
}) {
  const { kind, options } = request;
  const [value, setValue] = useState(options.defaultValue ?? "");
  const [error, setError] = useState("");
  const dialogRef = useRef<HTMLFormElement>(null);
  const firstControlRef = useRef<HTMLInputElement & HTMLButtonElement>(null);
  const titleId = useId();
  const descriptionId = useId();
  const inputId = useId();
  const errorId = useId();
  const isPrompt = kind === "prompt";
  const cancelValue = isPrompt ? null : false;
  const title = options.title ?? (isPrompt ? "Input required" : "Confirm action");
  const description = options.message ?? options.description;

  useEffect(() => {
    const previouslyFocused = document.activeElement;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const frame = window.requestAnimationFrame(() => firstControlRef.current?.focus());

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !options.destructive) {
        event.preventDefault();
        onResolve(request.id, cancelValue);
        return;
      }

      if (event.key !== "Tab" || !dialogRef.current) return;
      const controls = Array.from(
        dialogRef.current.querySelectorAll<HTMLElement>(
          'button:not([disabled]), input:not([disabled]), textarea:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])'
        )
      );
      if (controls.length === 0) {
        event.preventDefault();
        dialogRef.current.focus();
        return;
      }

      const first = controls[0];
      const last = controls[controls.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    return () => {
      window.cancelAnimationFrame(frame);
      document.removeEventListener("keydown", handleKeyDown);
      document.body.style.overflow = previousOverflow;
      if (previouslyFocused instanceof HTMLElement) previouslyFocused.focus();
    };
  }, [cancelValue, onResolve, options.destructive, request.id]);

  const validatePrompt = () => {
    if (options.required && !String(value).trim()) {
      setError(options.requiredText ?? "This field is required.");
      return false;
    }
    if (typeof options.validate === "function") {
      try {
        const result = options.validate(value);
        if (result !== true && result !== undefined) {
          setError(
            typeof result === "string"
              ? result
              : (options.validationText ?? "Please enter a valid value.")
          );
          return false;
        }
      } catch {
        setError(options.validationText ?? "Please enter a valid value.");
        return false;
      }
    }
    setError("");
    return true;
  };

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    if (isPrompt && !validatePrompt()) return;
    onResolve(request.id, isPrompt ? value : true);
  };

  const describedBy =
    [description ? descriptionId : null, error ? errorId : null]
      .filter(Boolean)
      .join(" ") || undefined;

  return (
    <motion.div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.16 }}
      onMouseDown={(event) => {
        if (!options.destructive && event.target === event.currentTarget) {
          onResolve(request.id, cancelValue);
        }
      }}
    >
      <motion.form
        ref={dialogRef}
        className="glass-panel-elevated w-full max-w-md rounded-2xl p-6 text-foreground shadow-2xl"
        initial={{ opacity: 0, y: 16, scale: 0.96 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 12, scale: 0.97 }}
        transition={{ type: "spring", stiffness: 360, damping: 28 }}
        role="dialog"
        aria-modal="true"
        aria-label={options.ariaLabel}
        aria-labelledby={options.ariaLabel ? undefined : titleId}
        aria-describedby={describedBy}
        tabIndex={-1}
        noValidate
        onSubmit={submit}
      >
        <h2 id={titleId} className="text-lg font-semibold leading-6">
          {title}
        </h2>
        {description && (
          <div id={descriptionId} className="mt-2 text-sm leading-6 text-muted-foreground">
            {description}
          </div>
        )}

        {isPrompt && (
          <div className="mt-5">
            <label htmlFor={inputId} className="mb-2 block text-xs font-semibold text-foreground/85">
              {options.inputLabel ?? "Value"}
              {options.required && (
                <span className="ml-1 text-destructive" aria-hidden="true">
                  *
                </span>
              )}
            </label>
            <input
              ref={firstControlRef as React.RefObject<HTMLInputElement>}
              id={inputId}
              className="h-10 w-full rounded-xl border border-input bg-white/[0.04] px-3.5 text-sm outline-none focus:border-[var(--sw-accent,#C8E6D5)]/60 focus:ring-2 focus:ring-[var(--sw-accent,#C8E6D5)]/25"
              type={options.type ?? "text"}
              value={value}
              placeholder={options.placeholder}
              autoComplete={options.autoComplete}
              required={options.required}
              aria-required={options.required || undefined}
              aria-invalid={Boolean(error)}
              aria-describedby={error ? errorId : undefined}
              aria-label={options.inputAriaLabel ?? options.inputLabel ?? "Value"}
              onChange={(event) => {
                setValue(event.target.value);
                if (error) setError("");
              }}
            />
            {error && (
              <p id={errorId} className="mt-1.5 text-xs font-medium text-destructive" role="alert">
                {error}
              </p>
            )}
          </div>
        )}

        <div className="mt-6 flex flex-row-reverse flex-wrap gap-3">
          <button
            type="submit"
            ref={isPrompt ? undefined : (firstControlRef as React.RefObject<HTMLButtonElement>)}
            className={`min-h-10 cursor-pointer rounded-xl px-5 py-2 text-sm font-semibold outline-none transition-colors focus-visible:ring-2 focus-visible:ring-offset-2 ${
              options.destructive
                ? "bg-destructive text-white hover:bg-destructive/90 focus-visible:ring-destructive"
                : "bg-[var(--sw-accent,#C8E6D5)] text-[#090C0F] hover:brightness-105 focus-visible:ring-[var(--sw-accent,#C8E6D5)]"
            }`}
          >
            {options.confirmLabel ?? (isPrompt ? "Submit" : "Confirm")}
          </button>
          <button
            type="button"
            className="min-h-10 cursor-pointer rounded-xl border border-border bg-white/[0.04] px-5 py-2 text-sm font-medium outline-none transition-colors hover:bg-white/[0.09] focus-visible:ring-2 focus-visible:ring-[var(--sw-accent,#C8E6D5)]"
            aria-label={options.cancelAriaLabel ?? options.cancelLabel ?? "Cancel"}
            onClick={() => onResolve(request.id, cancelValue)}
          >
            {options.cancelLabel ?? "Cancel"}
          </button>
        </div>
      </motion.form>
    </motion.div>
  );
}

const subscribeOnline = (callback: () => void) => {
  window.addEventListener("online", callback);
  window.addEventListener("offline", callback);
  return () => {
    window.removeEventListener("online", callback);
    window.removeEventListener("offline", callback);
  };
};

export function FeedbackProvider({
  children,
  maxVisibleToasts = 3,
}: {
  children: React.ReactNode;
  maxVisibleToasts?: number;
}) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [modalQueue, setModalQueue] = useState<ModalRequest[]>([]);
  const isOnline = useSyncExternalStore(
    subscribeOnline,
    () => navigator.onLine,
    () => true
  );
  const nextId = useRef(1);
  const modalQueueRef = useRef<ModalRequest[]>([]);

  useEffect(
    () => () => {
      modalQueueRef.current.forEach((request) => {
        request.resolve(request.kind === "prompt" ? null : false);
      });
      modalQueueRef.current = [];
    },
    []
  );

  const dismiss = useCallback((id: string) => {
    setToasts((current) => current.filter((toast) => toast.id !== id));
  }, []);

  const clearToasts = useCallback(() => setToasts([]), []);

  const toast = useCallback((messageOrOptions: string | ToastOptions, options: ToastOptions = {}) => {
    const id = `feedback-toast-${nextId.current++}`;
    const normalized = normalizeToast(messageOrOptions, options);
    setToasts((current) => [...current, { ...normalized, id }]);
    return id;
  }, []);

  const success = useCallback(
    (message: string, options: ToastOptions = {}) => toast(message, { ...options, type: "success" }),
    [toast]
  );
  const info = useCallback(
    (message: string, options: ToastOptions = {}) => toast(message, { ...options, type: "info" }),
    [toast]
  );
  const warning = useCallback(
    (message: string, options: ToastOptions = {}) => toast(message, { ...options, type: "warning" }),
    [toast]
  );
  const error = useCallback(
    (message: string, options: ToastOptions = {}) => toast(message, { ...options, type: "error" }),
    [toast]
  );

  const enqueueModal = useCallback((kind: "confirm" | "prompt", options: PromptOptions = {}) => {
    return new Promise<unknown>((resolve) => {
      const request: ModalRequest = {
        id: `feedback-modal-${nextId.current++}`,
        kind,
        options,
        resolve,
      };
      const nextQueue = [...modalQueueRef.current, request];
      modalQueueRef.current = nextQueue;
      setModalQueue(nextQueue);
    });
  }, []);

  const confirm = useCallback(
    (options: ConfirmOptions = {}) => enqueueModal("confirm", options) as Promise<boolean>,
    [enqueueModal]
  );
  const prompt = useCallback(
    (options: PromptOptions = {}) => enqueueModal("prompt", options) as Promise<string | null>,
    [enqueueModal]
  );

  const resolveModal = useCallback((id: string, result: unknown) => {
    const current = modalQueueRef.current[0];
    if (!current || current.id !== id) return;
    const nextQueue = modalQueueRef.current.slice(1);
    modalQueueRef.current = nextQueue;
    setModalQueue(nextQueue);
    current.resolve(result);
  }, []);

  const value = useMemo<FeedbackContextValue>(
    () => ({
      toast,
      success,
      info,
      warning,
      error,
      dismiss,
      clearToasts,
      confirm,
      prompt,
      isOnline,
    }),
    [toast, success, info, warning, error, dismiss, clearToasts, confirm, prompt, isOnline]
  );

  const visibleLimit = Math.max(1, Math.floor(maxVisibleToasts) || 1);
  const activeToasts = toasts.slice(0, visibleLimit);
  const activeModal = modalQueue[0];

  return (
    <FeedbackContext.Provider value={value}>
      {children}
      <ol
        className="pointer-events-none fixed right-[max(1rem,env(safe-area-inset-right))] top-[max(1rem,env(safe-area-inset-top))] z-[80] flex w-[min(24rem,calc(100vw-2rem))] flex-col gap-2.5"
        aria-label="Notifications"
      >
        <AnimatePresence initial={false}>
          {activeToasts.map((item) => (
            <Toast key={item.id} toast={item} onDismiss={dismiss} />
          ))}
        </AnimatePresence>
      </ol>
      {typeof document !== "undefined" &&
        createPortal(
          <AnimatePresence mode="wait" initial={false}>
            {activeModal && (
              <FeedbackModal
                key={activeModal.id}
                request={activeModal}
                onResolve={resolveModal}
              />
            )}
          </AnimatePresence>,
          document.body
        )}
    </FeedbackContext.Provider>
  );
}

export function useFeedback(): FeedbackContextValue {
  const context = useContext(FeedbackContext);
  if (!context) {
    throw new Error("useFeedback must be used within a FeedbackProvider.");
  }
  return context;
}
