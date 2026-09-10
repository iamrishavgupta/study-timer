import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { activateServiceWorkerUpdate, registerServiceWorker } from '@/lib/pwa'

const actionClass = 'min-h-10 rounded-lg border border-border bg-background px-4 py-2 text-xs font-semibold transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background'

export function PwaStatus() {
  const [isOnline, setIsOnline] = useState(() => navigator.onLine)
  const [updateRegistration, setUpdateRegistration] = useState(null)
  const refreshing = useRef(false)

  useEffect(() => {
    const handleOnline = () => setIsOnline(true)
    const handleOffline = () => setIsOnline(false)
    const handleControllerChange = () => {
      if (refreshing.current) window.location.reload()
    }

    window.addEventListener('online', handleOnline)
    window.addEventListener('offline', handleOffline)
    navigator.serviceWorker?.addEventListener('controllerchange', handleControllerChange)
    const unregisterUpdateListener = registerServiceWorker(setUpdateRegistration)

    return () => {
      window.removeEventListener('online', handleOnline)
      window.removeEventListener('offline', handleOffline)
      navigator.serviceWorker?.removeEventListener('controllerchange', handleControllerChange)
      unregisterUpdateListener()
    }
  }, [])

  function applyUpdate() {
    refreshing.current = true
    activateServiceWorkerUpdate(updateRegistration)
  }

  return (
    <aside
      aria-label="Application status"
      className="pointer-events-none fixed bottom-[max(1rem,env(safe-area-inset-bottom))] right-[max(1rem,env(safe-area-inset-right))] z-[90] flex max-w-[calc(100vw-2rem)] flex-col items-end gap-2"
    >
      <AnimatePresence initial={false}>
        {!isOnline && (
          <motion.p
            key="offline-status"
            role="status"
            aria-live="polite"
            initial={{ opacity: 0, y: 12, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.97 }}
            transition={{ type: 'spring', stiffness: 340, damping: 28 }}
            className="rounded-lg border border-destructive/40 bg-card px-3 py-2 text-xs font-medium text-card-foreground shadow-lg"
          >
            <span aria-hidden="true" className="mr-2 inline-block size-2 rounded-full bg-destructive" />
            Offline · Timer and sessions stay on this device and sync when you reconnect.
          </motion.p>
        )}
      </AnimatePresence>

      <AnimatePresence initial={false}>
        {updateRegistration && (
          <motion.div
            key="pwa-update"
            initial={{ opacity: 0, y: 12, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.97 }}
            transition={{ type: 'spring', stiffness: 340, damping: 28 }}
            className="pointer-events-auto flex flex-wrap justify-end gap-2 rounded-lg border border-border bg-card p-2 shadow-lg"
          >
            <button type="button" className={actionClass} onClick={applyUpdate}>
              Update available — reload
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </aside>
  )
}
