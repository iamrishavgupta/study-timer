const CACHE_PREFIX = 'study-stopwatch-'
const CACHE_NAME = `${CACHE_PREFIX}v2`
const SHELL_URL = '/index.html'
const APP_SHELL = ['/', SHELL_URL, '/manifest.webmanifest', '/favicon.svg', '/study.png']
const STATIC_DESTINATIONS = new Set(['font', 'image', 'manifest', 'script', 'style'])
const BLOCKED_HOST = /(^|\.)(?:googleapis\.com|google\.com|gstatic\.com|firebaseio\.com|firebaseapp\.com|firebasedatabase\.app)$/i

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.addAll(APP_SHELL)))
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys
          .filter((key) => key.startsWith(CACHE_PREFIX) && key !== CACHE_NAME)
          .map((key) => caches.delete(key)),
      ))
      .then(() => self.clients.claim()),
  )
})

self.addEventListener('message', (event) => {
  if (event.data?.type === 'SKIP_WAITING') self.skipWaiting()
})

async function networkFirstNavigation(request) {
  const cache = await caches.open(CACHE_NAME)
  try {
    const response = await fetch(request)
    if (response.ok && response.type === 'basic') await cache.put(SHELL_URL, response.clone())
    return response
  } catch {
    return (await cache.match(request)) || (await cache.match(SHELL_URL)) || Response.error()
  }
}

async function cacheFirstStatic(request) {
  const cache = await caches.open(CACHE_NAME)
  const cached = await cache.match(request)
  if (cached) return cached
  const response = await fetch(request)
  if (response.ok && response.type === 'basic') await cache.put(request, response.clone())
  return response
}

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return
  const url = new URL(event.request.url)
  if (BLOCKED_HOST.test(url.hostname) || url.origin !== self.location.origin) return
  if (event.request.mode === 'navigate') event.respondWith(networkFirstNavigation(event.request))
  else if (url.pathname !== '/sw.js' && STATIC_DESTINATIONS.has(event.request.destination)) {
    event.respondWith(cacheFirstStatic(event.request))
  }
})
