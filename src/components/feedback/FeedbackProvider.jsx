import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "framer-motion";

const FeedbackContext = createContext(null);
const TOAST_TYPES = new Set(["success", "info", "warning", "error"]);

const TOAST_STYLES = {
  success: "border-emerald-500/60 bg-emerald-50 text-emerald-950 dark:bg-emerald-950 dark:text-emerald-50",
  info: "border-sky-500/60 bg-sky-50 text-sky-950 dark:bg-sky-950 dark:text-sky-50",
  warning: "border-amber-500/60 bg-amber-50 text-amber-950 dark:bg-amber-950 dark:text-amber-50",
  error: "border-red-500/60 bg-red-50 text-red-950 dark:bg-red-950 dark:text-red-50",
};

const TOAST_LABELS = {
  success: "Success",
  info: "Information",
  warning: "Warning",
  error: "Error",
};

function normalizeToast(messageOrOptions, options) {
  const isConfig =
    messageOrOptions !== null &&
    typeof messageOrOptions === "object" &&
    Object.hasOwn(messageOrOptions, "message");
  const config = isConfig
    ? messageOrOptions
    : { ...options, message: messageOrOptions };
  const type = TOAST_TYPES.has(config.type) ? config.type : "info";
  const suppliedActions = Array.isArray(config.actions)
    ? config.actions
    : config.action
      ? [config.action]
      : [];

  return {
    ...config,
    type,
    duration: config.persistent ? 0 : (config.duration ?? 6000),
    actions: suppliedActions.filter((action) => action?.label),
  };
}

function Toast({ toast, onDismiss }) {
  const [paused, setPaused] = useState(false);
  const [pendingAction, setPendingAction] = useState(null);
  const remainingTime = useRef(toast.duration);

  useEffect(() => {
    if (paused || !Number.isFinite(toast.duration) || toast.duration <= 0) {
      return undefined;
    }

    const startedAt = Date.now();
    const timer = window.setTimeout(
      () => onDismiss(toast.id),
      Math.max(remainingTime.current, 0),
    );

    return () => {
      window.clearTimeout(timer);
      remainingTime.current = Math.max(
        0,
        remainingTime.current - (Date.now() - startedAt),
      );
    };
  }, [onDismiss, paused, toast.duration, toast.id]);

  const runAction = async (action, index) => {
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
      initial={{ opacity: 0, x: 28, scale: 0.96 }}
      animate={{ opacity: 1, x: 0, scale: 1 }}
      exit={{ opacity: 0, x: 24, scale: 0.96 }}
      transition={{ type: "spring", stiffness: 360, damping: 30 }}
      className={`pointer-events-auto w-full rounded-xl border p-4 shadow-lg ${TOAST_STYLES[toast.type]}`}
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
          <p className="text-xs font-bold uppercase tracking-wide opacity-75">
            {toast.title || TOAST_LABELS[toast.type]}
          </p>
          <div className="mt-1 break-words text-sm leading-5">{toast.message}</div>
          {toast.actions.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-2">
              {toast.actions.map((action, index) => (
                <button
                  key={`${action.label}-${index}`}
                  type="button"
                  className="min-h-9 rounded-md border border-current/25 bg-background/20 px-3 py-1 text-xs font-semibold outline-none transition-colors hover:bg-background/35 focus-visible:ring-2 focus-visible:ring-current disabled:cursor-wait disabled:opacity-60"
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
          className="-m-1 rounded-md p-1 text-xl leading-none opacity-70 outline-none hover:opacity-100 focus-visible:ring-2 focus-visible:ring-current"
          aria-label={`Dismiss ${TOAST_LABELS[toast.type].toLowerCase()} notification`}
          onClick={() => onDismiss(toast.id)}
        >
          <span aria-hidden="true">×</span>
        </button>
      </div>
    </motion.li>
  );
}

function FeedbackModal({ request, onResolve }) {
  const { kind, options } = request;
  const [value, setValue] = useState(options.defaultValue ?? "");
  const [error, setError] = useState("");
  const dialogRef = useRef(null);
  const firstControlRef = useRef(null);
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
    const root = document.getElementById("root");
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    root?.setAttribute("inert", "");
    const frame = window.requestAnimationFrame(() => firstControlRef.current?.focus());

    const handleKeyDown = (event) => {
      if (event.key === "Escape" && !options.destructive) {
        event.preventDefault();
        onResolve(request.id, cancelValue);
        return;
      }

      if (event.key !== "Tab" || !dialogRef.current) return;
      const controls = Array.from(
        dialogRef.current.querySelectorAll(
          'button:not([disabled]), input:not([disabled]), textarea:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])',
        ),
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
      root?.removeAttribute("inert");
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
              : (options.validationText ?? "Please enter a valid value."),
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

  const submit = (event) => {
    event.preventDefault();
    if (isPrompt && !validatePrompt()) return;
    onResolve(request.id, isPrompt ? value : true);
  };

  const describedBy = [description ? descriptionId : null, error ? errorId : null]
    .filter(Boolean)
    .join(" ") || undefined;

  return (
    <motion.div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 p-4 backdrop-blur-[2px]"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.18 }}
      onMouseDown={(event) => {
        if (!options.destructive && event.target === event.currentTarget) {
          onResolve(request.id, cancelValue);
        }
      }}
    >
      <motion.form
        ref={dialogRef}
        className="w-full max-w-md rounded-2xl border border-border bg-background p-6 text-foreground shadow-2xl"
        initial={{ opacity: 0, y: 18, scale: 0.96 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 12, scale: 0.97 }}
        transition={{ type: "spring", stiffness: 340, damping: 28 }}
        role="dialog"
        aria-modal="true"
        aria-label={options.ariaLabel}
        aria-labelledby={options.ariaLabel ? undefined : titleId}
        aria-describedby={describedBy}
        tabIndex={-1}
        noValidate
        onSubmit={submit}
      >
        <h2 id={titleId} className="text-lg font-bold leading-6">
          {title}
        </h2>
        {description && (
          <div id={descriptionId} className="mt-2 text-sm leading-6 text-muted-foreground">
            {description}
          </div>
        )}

        {isPrompt && (
          <div className="mt-5">
            <label htmlFor={inputId} className="mb-2 block text-sm font-semibold">
              {options.inputLabel ?? "Value"}
              {options.required && (
                <span className="ml-1 text-destructive" aria-hidden="true">*</span>
              )}
            </label>
            <input
              ref={firstControlRef}
              id={inputId}
              className="h-10 w-full rounded-lg border border-input bg-transparent px-3 text-sm outline-none focus:border-ring focus:ring-2 focus:ring-ring/40 aria-[invalid=true]:border-destructive aria-[invalid=true]:ring-destructive/30"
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
            {options.required && !error && options.requiredText && (
              <p className="mt-1.5 text-xs text-muted-foreground">{options.requiredText}</p>
            )}
            {error && (
              <p id={errorId} className="mt-1.5 text-sm font-medium text-destructive" role="alert">
                {error}
              </p>
            )}
          </div>
        )}

        <div className="mt-6 flex flex-row-reverse flex-wrap gap-3">
          <button
            type="submit"
            ref={isPrompt ? undefined : firstControlRef}
            className={`min-h-10 rounded-lg px-5 py-2 text-sm font-semibold outline-none transition-colors focus-visible:ring-2 focus-visible:ring-offset-2 ${
              options.destructive
                ? "bg-destructive text-white hover:bg-destructive/90 focus-visible:ring-destructive"
                : "bg-primary text-primary-foreground hover:bg-primary/90 focus-visible:ring-ring"
            }`}
          >
            {options.confirmLabel ?? (isPrompt ? "Submit" : "Confirm")}
          </button>
          <button
            type="button"
            className="min-h-10 rounded-lg border border-border bg-background px-5 py-2 text-sm font-semibold outline-none transition-colors hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring"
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

export function FeedbackProvider({
  children,
  maxVisibleToasts = 3,
}) {
  const [toasts, setToasts] = useState([]);
  const [modalQueue, setModalQueue] = useState([]);
  const [isOnline, setIsOnline] = useState(() =>
    typeof navigator === "undefined" ? true : navigator.onLine,
  );
  const nextId = useRef(1);
  const modalQueueRef = useRef([]);

  useEffect(() => {
    const markOnline = () => setIsOnline(true);
    const markOffline = () => setIsOnline(false);
    window.addEventListener("online", markOnline);
    window.addEventListener("offline", markOffline);
    return () => {
      window.removeEventListener("online", markOnline);
      window.removeEventListener("offline", markOffline);
    };
  }, []);

  useEffect(
    () => () => {
      modalQueueRef.current.forEach((request) => {
        request.resolve(request.kind === "prompt" ? null : false);
      });
      modalQueueRef.current = [];
    },
    [],
  );

  const dismiss = useCallback((id) => {
    setToasts((current) => current.filter((toast) => toast.id !== id));
  }, []);

  const clearToasts = useCallback(() => setToasts([]), []);

  const toast = useCallback((messageOrOptions, options = {}) => {
    const id = `feedback-toast-${nextId.current++}`;
    const normalized = normalizeToast(messageOrOptions, options);
    setToasts((current) => [...current, { ...normalized, id }]);
    return id;
  }, []);

  const success = useCallback(
    (message, options = {}) => toast(message, { ...options, type: "success" }),
    [toast],
  );
  const info = useCallback(
    (message, options = {}) => toast(message, { ...options, type: "info" }),
    [toast],
  );
  const warning = useCallback(
    (message, options = {}) => toast(message, { ...options, type: "warning" }),
    [toast],
  );
  const error = useCallback(
    (message, options = {}) => toast(message, { ...options, type: "error" }),
    [toast],
  );

  const enqueueModal = useCallback((kind, options = {}) => {
    return new Promise((resolve) => {
      const request = {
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
    (options = {}) => enqueueModal("confirm", options),
    [enqueueModal],
  );
  const prompt = useCallback(
    (options = {}) => enqueueModal("prompt", options),
    [enqueueModal],
  );

  const resolveModal = useCallback((id, result) => {
    const current = modalQueueRef.current[0];
    if (!current || current.id !== id) return;
    const nextQueue = modalQueueRef.current.slice(1);
    modalQueueRef.current = nextQueue;
    setModalQueue(nextQueue);
    current.resolve(result);
  }, []);

  const value = useMemo(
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
    [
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
    ],
  );

  const visibleLimit = Math.max(1, Math.floor(maxVisibleToasts) || 1);
  const activeToasts = toasts.slice(0, visibleLimit);
  const activeModal = modalQueue[0];

  return (
    <FeedbackContext.Provider value={value}>
      {children}
      <ol
        className="pointer-events-none fixed right-[max(1rem,env(safe-area-inset-right))] top-[max(1rem,env(safe-area-inset-top))] z-[80] flex w-[min(24rem,calc(100vw-2rem))] flex-col gap-3"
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
          document.body,
        )}
    </FeedbackContext.Provider>
  );
}

// Kept beside its provider so this infrastructure remains a single drop-in module.
// eslint-disable-next-line react-refresh/only-export-components
export function useFeedback() {
  const context = useContext(FeedbackContext);
  if (!context) {
    throw new Error("useFeedback must be used within a FeedbackProvider.");
  }
  return context;
}