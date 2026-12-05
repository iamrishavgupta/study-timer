"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { AnimatePresence, motion } from "motion/react";
import { WifiOff, RefreshCw } from "lucide-react";

let registrationPromise: Promise<ServiceWorkerRegistration | null> | undefined;
const updateListeners = new Set<(reg: ServiceWorkerRegistration) => void>();

function announceUpdate(registration: ServiceWorkerRegistration) {
  updateListeners.forEach((listener) => listener(registration));
}

function watchForUpdates(registration: ServiceWorkerRegistration) {
  if (registration.waiting && navigator.serviceWorker.controller) {
    announceUpdate(registration);
  }
  registration.addEventListener("updatefound", () => {
    const worker = registration.installing;
    worker?.addEventListener("statechange", () => {
      if (worker.state === "installed" && navigator.serviceWorker.controller) {
        announceUpdate(registration);
      }
    });
  });
  return registration;
}

function registerServiceWorker(onUpdate: (reg: ServiceWorkerRegistration) => void) {
  if (
    typeof window === "undefined" ||
    process.env.NODE_ENV !== "production" ||
    !("serviceWorker" in navigator)
  ) {
    return () => {};
  }

  updateListeners.add(onUpdate);
  if (!registrationPromise) {
    registrationPromise = navigator.serviceWorker
      .register("/sw.js")
      .then(watchForUpdates)
      .catch((error) => {
        console.error("Service worker registration failed:", error);
        return null;
      });
  } else {
    registrationPromise.then((reg) => {
      if (reg?.waiting) onUpdate(reg);
    });
  }

  return () => {
    updateListeners.delete(onUpdate);
  };
}

const subscribeOnline = (cb: () => void) => {
  window.addEventListener("online", cb);
  window.addEventListener("offline", cb);
  return () => {
    window.removeEventListener("online", cb);
    window.removeEventListener("offline", cb);
  };
};

export function PwaStatus() {
  const isOnline = useSyncExternalStore(
    subscribeOnline,
    () => navigator.onLine,
    () => true
  );
  const [updateRegistration, setUpdateRegistration] =
    useState<ServiceWorkerRegistration | null>(null);
  const refreshing = useRef(false);

  useEffect(() => {
    const handleControllerChange = () => {
      if (refreshing.current) window.location.reload();
    };

    navigator.serviceWorker?.addEventListener("controllerchange", handleControllerChange);
    const unregister = registerServiceWorker(setUpdateRegistration);

    return () => {
      navigator.serviceWorker?.removeEventListener("controllerchange", handleControllerChange);
      unregister();
    };
  }, []);

  const applyUpdate = () => {
    refreshing.current = true;
    updateRegistration?.waiting?.postMessage({ type: "SKIP_WAITING" });
  };

  return (
    <aside
      aria-label="Connectivity and application updates"
      className="pointer-events-none fixed bottom-[max(4.75rem,calc(env(safe-area-inset-bottom)+4.25rem))] right-[max(1rem,env(safe-area-inset-right))] z-[75] flex max-w-[calc(100vw-2rem)] flex-col items-end gap-2 md:bottom-[max(1rem,env(safe-area-inset-bottom))]"
    >
      <AnimatePresence initial={false}>
        {!isOnline && (
          <motion.div
            key="offline-pill"
            role="status"
            aria-live="polite"
            initial={{ opacity: 0, y: 10, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.96 }}
            className="glass-panel-elevated flex items-center gap-2 rounded-full border-[#E7C5A4]/35 px-3.5 py-2 text-xs font-medium text-[#F4F5F2]"
          >
            <WifiOff className="size-3.5 text-[#E7C5A4]" />
            <span>Offline · Saved locally, syncs on reconnect</span>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence initial={false}>
        {updateRegistration && (
          <motion.button
            key="pwa-update-btn"
            type="button"
            onClick={applyUpdate}
            initial={{ opacity: 0, y: 10, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.96 }}
            className="glass-panel-elevated pointer-events-auto flex cursor-pointer items-center gap-2 rounded-full border-[var(--sw-accent,#C8E6D5)]/40 px-4 py-2 text-xs font-semibold text-white hover:bg-white/10"
          >
            <RefreshCw className="size-3.5 text-[var(--sw-accent,#C8E6D5)]" />
            <span>Update available · Reload</span>
          </motion.button>
        )}
      </AnimatePresence>
    </aside>
  );
}
