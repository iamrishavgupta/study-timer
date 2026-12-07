const CACHE_PREFIX = 'study-watch-';
const CACHE_NAME = `${CACHE_PREFIX}v2-4`;
const APP_ROUTES = [
  '/',
  '/planner',
  '/calendar',
  '/subjects',
  '/insights',
  '/sessions',
  '/exams',
  '/atmosphere',
  '/settings',
  '/login',
  '/welcome',
];
const STATIC_ASSETS = [
  '/manifest.webmanifest',
  '/favicon.svg',
  '/favicon-32.png',
  '/favicon-48.png',
  '/icon-192.png',
  '/icon-512.png',
  '/apple-touch-icon.png',
  '/logo-mark.svg',
  '/logo-mark.png',
  '/logo-full-dark.png',
  '/sound/rain.mp3',
  '/sound/ocean.mp3',
  '/sound/nature.mp3',
  '/sound/cafe.mp3',
  '/bg/7.png',
  '/bg/wallpapers/amber-library.jpg',
  '/bg/wallpapers/blue-hour.jpg',
  '/bg/wallpapers/city-lights.jpg',
  '/bg/wallpapers/cloudy-morning.jpg',
  '/bg/wallpapers/deep-green.jpg',
  '/bg/wallpapers/forest-cabin.jpg',
  '/bg/wallpapers/golden-study.jpg',
  '/bg/wallpapers/lavender-dusk.jpg',
  '/bg/wallpapers/midnight-books.jpg',
  '/bg/wallpapers/moonlit-desk.jpg',
  '/bg/wallpapers/moss-and-oak.jpg',
  '/bg/wallpapers/northern-night.jpg',
  '/bg/wallpapers/quiet-cafe.jpg',
  '/bg/wallpapers/rainy-window.jpg',
  '/bg/wallpapers/rose-dawn.jpg',
  '/bg/wallpapers/sage-studio.jpg',
  '/bg/wallpapers/soft-peach.jpg',
  '/bg/wallpapers/solar%20orbit.jpg',
  '/bg/wallpapers/terracotta-room.jpg',
  '/bg/wallpapers/winter-window.jpg',
];
const STATIC_DESTINATIONS = new Set(['audio', 'font', 'image', 'manifest', 'script', 'style']);
const BLOCKED_HOST =
  /(^|\.)(?:googleapis\.com|google\.com|gstatic\.com|firebaseio\.com|firebaseapp\.com|firebasedatabase\.app)$/i;

async function precacheApp() {
  const cache = await caches.open(CACHE_NAME);
  await Promise.allSettled(
    [...APP_ROUTES, ...STATIC_ASSETS].map((url) =>
      cache.add(url).catch(() => undefined)
    )
  );
}

self.addEventListener('install', (event) => {
  event.waitUntil(precacheApp());
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key.startsWith(CACHE_PREFIX) && key !== CACHE_NAME)
            .map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('message', (event) => {
  if (event.data?.type === 'SKIP_WAITING') self.skipWaiting();
});

async function networkFirstNavigation(request) {
  const cache = await caches.open(CACHE_NAME);
  try {
    const response = await fetch(request);
    if (response.ok && response.type === 'basic') {
      await cache.put(request, response.clone());
    }
    return response;
  } catch {
    return (
      (await cache.match(request)) ||
      (await cache.match('/')) ||
      Response.error()
    );
  }
}

async function cacheFirstStatic(request, url) {
  const cache = await caches.open(CACHE_NAME);
  const cached = await cache.match(request);
  if (cached) return cached;
  try {
    const response = await fetch(request);
    if (response.ok && response.type === 'basic') {
      await cache.put(request, response.clone());
    }
    return response;
  } catch {
    if (url.pathname === '/_next/image') {
      const targetUrl = url.searchParams.get('url');
      if (targetUrl) {
        const directCached = await cache.match(targetUrl);
        if (directCached) return directCached;
      }
    }
    return Response.error();
  }
}

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  if (BLOCKED_HOST.test(url.hostname) || url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/api/')) return;

  if (event.request.mode === 'navigate') {
    event.respondWith(networkFirstNavigation(event.request));
  } else if (
    url.pathname !== '/sw.js' &&
    (STATIC_DESTINATIONS.has(event.request.destination) ||
      url.pathname.startsWith('/_next/static/'))
  ) {
    event.respondWith(cacheFirstStatic(event.request, url));
  }
});
