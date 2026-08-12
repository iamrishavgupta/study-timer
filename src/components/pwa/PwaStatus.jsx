import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { activateServiceWorkerUpdate, registerServiceWorker } from '@/lib/pwa'

const actionClass = 'glossy-button glossy-button--outline min-h-11 rounded-full px-4 py-2 text-xs font-bold transition-all duration-200 ease-out hover:-translate-y-0.5 active:translate-y-px active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background'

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
            className="rounded-2xl border border-destructive/40 bg-card/95 px-3 py-2 text-xs font-medium text-card-foreground shadow-lg backdrop-blur"
          >
            <span aria-hidden="true" className="mr-2 inline-block size-2 rounded-full bg-destructive" />
            Offline — unsaved timer progress is protected locally; cloud actions require a connection.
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
            className="pointer-events-auto flex flex-wrap justify-end gap-2 rounded-2xl border border-border bg-card/95 p-2 shadow-lg backdrop-blur"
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
