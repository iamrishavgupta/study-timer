# Study Watch 2.0 — Audit & Migration Plan

## 1. Existing Application Audit (Branch: `main` @ `58618f1`)

### Architecture & Build
- **Stack**: React 18.3.1, Vite 6.0, Tailwind CSS v4 (`@tailwindcss/vite`), Framer Motion 11, Lucide React, Firebase 12.15 (`firebase/auth`, `firebase/firestore`, lazy `firebase/app-check`).
- **Entry & Routing**: Single-page application mounted in `src/main.jsx` with `ErrorBoundary`, `ThemeProvider`, `MotionConfig`, `FeedbackProvider`, `AuthProvider`, `App`, and `PwaStatus`. No client router; `App.jsx` (3,787 lines) manages fullscreen `AtmosphericFocusDashboard` vs fallback workspace view and modal panels (`overview`, `sessions`, `wallpaper`, `settings`).
- **Deployment**: `vercel.json` sets security headers (`X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`) and a Vite SPA rewrite (`/(.*) -> /index.html`).

### Firebase & Data Model (Must Be Preserved 100%)
- **Config (`src/firebase.js`)**: Project `stopwatch-2a87a`, supports `VITE_FIREBASE_*` environment variables with web app fallback config and optional `VITE_FIREBASE_APP_CHECK_SITE_KEY`. Uses `persistentLocalCache` with `persistentMultipleTabManager()`.
- **Auth (`src/AuthContext.jsx`, `src/Login.jsx`)**: Email/Password sign up & sign in, Google OAuth popup (`GoogleAuthProvider`), password reset email, reauthentication (Google popup or Email credential), and safe account deletion (`deleteUser`).
- **Firestore Schema & Rules (`firestore.rules`)**:
  - `users/{userId}` (read/create/update/delete by owner): stores `dailyGoal` (seconds), `weeklyGoal` (seconds), `pomodoroConfig` (`{ work, shortBreak }`), `pomodoroLoop` (boolean), `baselineTotal` (pre-v2 lifetime carry-over seconds), `sessionStorageVersion` (`>= 2`), `sessionMigrationCompletedAt`, `sessionMigrationCount`, `sessions` (retained v1 rollback array — never deleted by client), `timerElapsed`, `timerRunning`, `timerUpdatedAt`, `isPomodoroMode`, `pomodoroTime`, `isBreak`, `isLongBreak`, `pomodoroCount`, `pomodoroFocusElapsed`, `timerDailyDurations`, `activeTimerLease` (`{ tabId, expiresAt }`).
  - `users/{userId}/sessions/{sessionId}` (read/delete by owner; create/update requires `validSession()`): `id` (string | int), `name` (string <= 200), `subject` (string <= 100), `duration` (number 0..315360000), `timestamp` (ISO string), plus optional `startedAt`, `endedAt`, `timezone`, `dailyDurations`, `storageVersion`.
  - **Rule Compatibility**: Existing production `firestore.rules` permits `users/{userId}` document writes and `users/{userId}/sessions/{sessionId}` with optional extra fields (`taskId`, `subjectId`, `notes`, `mode`, `presetId`). New subcollections (`/tasks`, `/subjects`, `/exams`, `/presets`, `/soundMixes`) will be added to `firestore.rules` and `storage.rules`, with an automatic fallback mirror onto `users/{userId}` / IndexedDB if a user has not yet deployed updated Firestore rules.

### Timer, Recovery & Multi-Tab Sync
- **Elapsed calculation**: Uses `performance.now()` deltas in a 250ms loop plus `visibilitychange`/`focus` catch-up, and `advancePomodoro` pure function for offline/reload phase catch-up across work & break boundaries.
- **Midnight splitting**: `addDurationToDailyTotals` and `forEachSessionDay` split active focus durations proportionally across local calendar midnight boundaries into `dailyDurations`.
- **Multi-tab lease**: `activeTimerLease` (`{ tabId, expiresAt }`, 45s TTL, renewed every 15s via `persistTimer`) enforced with a Firestore transaction (`TIMER_LEASE_HELD`) and `onSnapshot` watcher that pauses displaced tabs.
- **Recovery**: `localStorage` draft (`study-stopwatch:timer-draft:{uid}`) updated live and reconciled against Firestore `timerUpdatedAt` on load.
- **Local storage keys preserved for backward compatibility**:
  - `study-stopwatch:preferences:{uid}`
  - `study-stopwatch:timer-draft:{uid}`
  - `study-focus-wallpaper:{uid}`
  - `study-focus-tasks:{uid}`
  - `study-focus-audio:{uid}`
  - `study-stopwatch:onboarding-complete:{uid}`
  - `study-stopwatch:daily-reminder:{uid}`
  - `study-stopwatch-theme`

### Existing Assets & Features Audited
- **Wallpapers (`public/bg/7.png` + 20 files in `public/bg/wallpapers/*.jpg`)**: Visual audit of every file revealed several mismatched filenames/labels (e.g., `sage-studio.jpg` is a night city video-editing desk; `cloudy-morning.jpg` and `deep-green.jpg` are sunlit anime meadows; `solar orbit.jpg` is a candlelit astrophysics desk; `lavender-dusk.jpg` is a minimal warm-lit desk). Existing `id` and `src` paths are preserved for preference compatibility while display titles, categories, moods, and adaptive color palettes are corrected to match actual imagery.
- **Audio (`public/sound/`)**: `rain.mp3`, `ocean.mp3`, `nature.mp3`, `cafe.mp3` + YouTube nocookie embed player (`getYouTubeEmbedUrl`).
- **Mini Timer**: Document Picture-in-Picture (`window.documentPictureInPicture.requestWindow`) with fallback handling when unsupported.
- **Auto-hide controls**: 4-second idle fade while timer runs, restored on pointer or keyboard activity.
- **Data export/import**: JSON v2 export (sessions + local device state), CSV with UTF-8 BOM, printable PDF report window, validated JSON import with duplicate occurrence counting (`sessionFingerprint`).
- **Tests**: `test/stats.test.js` and `test/compatibility.test.js` (6 Node tests passing).

---

## 2. Target Study Watch 2.0 Architecture (Next.js App Router + TypeScript)

### Branch & Recovery Safety
- Working branch: `study-watch-v2` (branched from `main` at `58618f1`).
- `main` remains untouched until all unit, integration, E2E, lint, type-check, and production build checks pass.

### Directory Structure (`src/`)
- `src/app/` — Next.js App Router pages:
  - `/` — Immersive focus workspace (instant load, guest or signed-in)
  - `/welcome` — Optional Dusk-style cinematic product landing page (GSAP + ScrollTrigger + Lenis) without blocking returning users at `/`
  - `/planner` — Study planner (Today, Upcoming, Inbox, Overdue, Completed, Weekly planning, dnd-kit reordering)
  - `/calendar` — Daily, Weekly, Monthly, and Agenda calendar with time blocking & drag/resize scheduling
  - `/subjects` & `/subjects/[id]` — Subject management and per-subject analytics detail pages
  - `/insights` — Linear-inspired bento analytics workspace (Recharts + GitHub heatmap + factual insights)
  - `/sessions` — Session history table/cards, search, filter, edit, delete with undo, manual entry, CSV/JSON/PDF export & validated import
  - `/exams` — Exam countdowns, syllabus topic tracker, difficulty, spaced-repetition revision & rule-based plan generator
  - `/atmosphere` — Full Atmosphere Studio gallery, adaptive palette engine, custom uploads, animated weather/light layers, and 12-channel Howler.js + Web Audio sound mixer
  - `/settings` — Organized preferences, timer presets, goals, notifications, performance/battery modes, account, sync diagnostics, and danger zone
  - `/login` — Atmospheric Glass authentication screen + guest-to-account data merge flow
  - `/api/health` & `/api/ai/study-plan` — Server-side Next.js Route Handlers with Zod validation
- `src/components/` — Modular UI primitives (`ui/`), `layout/`, `navigation/`, `timer/`, `planner/`, `calendar/`, `analytics/`, `atmosphere/`, `audio/`, `settings/`, `command/`
- `src/features/` — Domain logic (`authentication/`, `timer/`, `tasks/`, `subjects/`, `sessions/`, `goals/`, `exams/`, `synchronization/`, `migrations/`)
- `src/stores/` — Zustand stores (`useTimerStore`, `useWorkspaceStore`, `useUiStore`, `useAudioStore`)
- `src/services/` — `firebase/` (Auth, Firestore, Storage, rules-aware sync), `storage/` (Dexie IndexedDB + legacy `localStorage` migration), `audio/` (Howler.js + procedural Web Audio engine)
- `src/schemas/` & `src/types/` — Strict TypeScript interfaces and Zod validation schemas
- `src/styles/` — Atmospheric Glass design tokens & adaptive wallpaper theme engine
- `tests/` — Vitest unit/integration tests + Playwright E2E tests

### Key Migration Guarantees
1. **Env vars**: Support `NEXT_PUBLIC_FIREBASE_*` and preserve project fallback values from v1 `src/firebase.js`.
2. **Legacy data migration**: Automatically reads v1 `localStorage` (`study-focus-tasks:{uid}`, `study-stopwatch:preferences:{uid}`, `study-focus-wallpaper:{uid}`, `study-focus-audio:{uid}`, `study-stopwatch:timer-draft:{uid}`) and Firestore `users/{uid}` + `users/{uid}/sessions/*` into typed v2 structures idempotently without mutating or deleting v1 rollback data.
3. **Guest mode + merge**: Users can study immediately without signing in (persisted in Dexie/localStorage); upon signing in or registering, local guest sessions/tasks/subjects/exams can be safely merged into their Firestore account without duplicating records.
4. **Pure timestamp timer accuracy**: Elapsed time uses epoch timestamps (`startedEpochMs` / `lastSyncedEpochMs`) + `performance.now()` monotonic clock rather than `setInterval` ticks alone, completely decoupled from Framer Motion / GSAP animations.
5. **Vercel & PWA**: Update `vercel.json` for Next.js App Router (remove Vite SPA rewrite) and upgrade `public/sw.js` + `public/manifest.webmanifest` for offline shell, wallpaper, and audio caching.
