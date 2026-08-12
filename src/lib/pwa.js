let registrationPromise
const updateListeners = new Set()

function announceUpdate(registration) {
  updateListeners.forEach((listener) => listener(registration))
}

function watchForUpdates(registration) {
  if (registration.waiting && navigator.serviceWorker.controller) {
    announceUpdate(registration)
  }

  registration.addEventListener('updatefound', () => {
    const worker = registration.installing
    worker?.addEventListener('statechange', () => {
      if (worker.state === 'installed' && navigator.serviceWorker.controller) {
        announceUpdate(registration)
      }
    })
  })

  return registration
}

export function registerServiceWorker(onUpdate) {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return () => {}

  updateListeners.add(onUpdate)
  if (!registrationPromise) {
    registrationPromise = navigator.serviceWorker
      .register('/sw.js')
      .then(watchForUpdates)
      .catch((error) => {
        console.error('Service worker registration failed', error)
        return null
      })
  } else {
    registrationPromise.then((registration) => {
      if (registration?.waiting) onUpdate(registration)
    })
  }

  return () => updateListeners.delete(onUpdate)
}

export function activateServiceWorkerUpdate(registration) {
  registration?.waiting?.postMessage({ type: 'SKIP_WAITING' })
}
