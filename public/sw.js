const CACHE_PREFIX = 'study-stopwatch-'
const CACHE_NAME = `${CACHE_PREFIX}v4`
const SHELL_URL = '/index.html'
const APP_SHELL = [
  '/',
  SHELL_URL,
  '/manifest.webmanifest',
  '/favicon.svg',
  '/study.png',
  '/sound/rain.mp3',
  '/sound/ocean.mp3',
  '/sound/nature.mp3',
  '/sound/cafe.mp3',
  '/bg/7.png',
  '/bg/wallpapers/forest-cabin.jpg',
  '/bg/wallpapers/moss-and-oak.jpg',
  '/bg/wallpapers/deep-green.jpg',
  '/bg/wallpapers/winter-window.jpg',
  '/bg/wallpapers/amber-library.jpg',
  '/bg/wallpapers/quiet-cafe.jpg',
  '/bg/wallpapers/midnight-books.jpg',
  '/bg/wallpapers/golden-study.jpg',
  '/bg/wallpapers/rainy-window.jpg',
  '/bg/wallpapers/blue-hour.jpg',
  '/bg/wallpapers/city-lights.jpg',
  '/bg/wallpapers/northern-night.jpg',
  '/bg/wallpapers/moonlit-desk.jpg',
  '/bg/wallpapers/rose-dawn.jpg',
  '/bg/wallpapers/solar%20orbit.jpg',
  '/bg/wallpapers/lavender-dusk.jpg',
  '/bg/wallpapers/sage-studio.jpg',
  '/bg/wallpapers/cloudy-morning.jpg',
  '/bg/wallpapers/terracotta-room.jpg',
  '/bg/wallpapers/soft-peach.jpg',
]
const STATIC_DESTINATIONS = new Set(['audio', 'font', 'image', 'manifest', 'script', 'style'])
const BLOCKED_HOST = /(^|\.)(?:googleapis\.com|google\.com|gstatic\.com|firebaseio\.com|firebaseapp\.com|firebasedatabase\.app)$/i

async function precacheApp() {
  const cache = await caches.open(CACHE_NAME)
  await cache.addAll(APP_SHELL)

  const shell = await fetch(SHELL_URL, { cache: 'reload' })
  if (!shell.ok) return
  await cache.put(SHELL_URL, shell.clone())
  const html = await shell.text()
  const buildAssets = [...html.matchAll(/\b(?:href|src)="([^"]+)"/g)]
    .map((match) => new URL(match[1], self.location.origin))
    .filter((url) => url.origin === self.location.origin)
    .map((url) => url.pathname)
  await cache.addAll([...new Set(buildAssets)])
}

self.addEventListener('install', (event) => {
  event.waitUntil(precacheApp())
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
