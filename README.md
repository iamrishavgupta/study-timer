# Study Watch 2.0

**Find your focus.**

Study Watch 2.0 is a calm, atmospheric study and productivity workspace built with **Next.js App Router**, **TypeScript**, **Tailwind CSS v4**, **Atmospheric Glass** UI, **Motion**, **GSAP**, **Lenis**, **Recharts**, **Howler.js**, **dnd-kit**, **cmdk**, **Dexie**, and **Firebase** (Authentication, Cloud Firestore, and Storage).

---

## Architecture & Routes

| Route | Purpose |
| --- | --- |
| `/` | Immersive focus workspace: fullscreen wallpaper backdrop, timestamp-accurate timer (`Stopwatch`, `Pomodoro`, `Countdown`, `Short break`, `Long break`, `Clock`), Zen mode, floating utility dock, collapsible progress & Today’s Plan widgets, and Picture-in-Picture mini timer |
| `/planner` | Study planner with Today, Upcoming, Inbox, Overdue, Weekly Planning, and Completed views; drag-and-drop reordering (`dnd-kit`); subtasks; recurrence; task-linked focus sessions |
| `/calendar` | Daily, Weekly, Monthly, and Agenda study calendar with drag-and-drop time blocking, resizable blocks, exams, revision reminders, and completed sessions |
| `/subjects` & `/subjects/[id]` | Subject management with custom colors, Lucide icons, weekly targets, and per-subject analytics |
| `/insights` | Linear-inspired analytics workspace with Recharts visualizations, factual study observations, date/subject filters, and a GitHub-style study activity heatmap |
| `/sessions` | Searchable, filterable, sortable session history with notes, inline editing, undoable deletion, manual entry, CSV/JSON/PDF export, and validated duplicate-safe JSON import |
| `/exams` | Exam preparation with countdowns, syllabus difficulty tracking, spaced-repetition review intervals, and rule-based study plan generation |
| `/atmosphere` | Atmosphere Studio with 21 visually audited study scenes, adaptive color palettes, custom wallpaper uploads, environmental layers, and a 12-channel ambient sound mixer + YouTube Music embed |
| `/settings` | Organized preferences across General, Appearance, Timer, Goals, Notifications, Performance, Account & Sync, and Data/Danger Zone |
| `/login` | Firebase Email/Password & Google OAuth authentication + password reset + guest continuation |
| `/welcome` | Optional Dusk-inspired product overview page powered by GSAP ScrollTrigger and Lenis |

---

## Technology Stack

- **Core**: Next.js 16 (App Router), React 19, TypeScript (`strict: true`), Tailwind CSS v4, Radix UI primitives
- **State & Persistence**: Zustand, Dexie (IndexedDB offline persistence), `localStorage` recovery drafts, Firebase Auth, Cloud Firestore (`persistentLocalCache`), Firebase Storage
- **Validation & Forms**: Zod, React Hook Form (`@hookform/resolvers`)
- **Motion & Interaction**: Motion (`motion/react`), GSAP + ScrollTrigger, Lenis, `@dnd-kit/core` + `@dnd-kit/sortable`, `cmdk`
- **Audio & Visualization**: Howler.js + Web Audio procedural synthesis, Recharts, Lucide React, `date-fns`
- **Testing**: Vitest, Testing Library, Playwright

---

## Installation & Local Development

### Prerequisites
- Node.js 20+ (tested on Node 24)
- A Firebase project with **Authentication** (Email/Password + Google) and **Cloud Firestore** enabled

### Setup

```bash
git clone https://github.com/iamrishavgupta/study-timer.git
cd study-timer
npm install
cp .env.example .env.local
```

### Environment Variables

Configure `.env.local` (or Vercel Environment Variables):

```bash
# Public Firebase Web App config (preserved fallback defaults exist in src/services/firebase/config.ts)
NEXT_PUBLIC_FIREBASE_API_KEY=
NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN=
NEXT_PUBLIC_FIREBASE_PROJECT_ID=
NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET=
NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID=
NEXT_PUBLIC_FIREBASE_APP_ID=

# Optional: Firebase Storage cross-device wallpaper sync (requires Blaze plan; defaults to local IndexedDB on Spark $0 plan)
NEXT_PUBLIC_FIREBASE_STORAGE_ENABLED=false

# Optional Firebase App Check
NEXT_PUBLIC_FIREBASE_APP_CHECK_SITE_KEY=

# Optional server-only AI endpoint keys (never exposed to client)
GEMINI_API_KEY=
OPENAI_API_KEY=
```

### Run Locally

```bash
npm run dev       # Start Next.js development server on http://localhost:3000
npm run build     # Build production Next.js bundle
npm run start     # Serve production build
```

---

## Data Migration & Backward Compatibility

Study Watch 2.0 is designed for a zero-data-loss upgrade from v1:

1. **Firestore Users & Sessions**:
   - Reads existing `users/{uid}` documents (`dailyGoal`, `weeklyGoal`, `pomodoroConfig`, `pomodoroLoop`, `baselineTotal`, `sessionStorageVersion`, `activeTimerLease`) and `users/{uid}/sessions/{storageId}` subcollections cleanly.
   - Automatically migrates any unmigrated v1 `users/{uid}.sessions` array into `users/{uid}/sessions/*` without deleting the legacy rollback array.
   - All v2 sessions include required v1 fields (`id`, `name`, `subject`, `duration`, `timestamp`) so they remain compatible with both v1 and updated Firestore rules.
2. **Local Storage & Tasks**:
   - Automatically migrates `study-focus-tasks:{uid}`, `study-stopwatch:preferences:{uid}`, `study-focus-wallpaper:{uid}`, `study-focus-audio:{uid}`, and `study-stopwatch:timer-draft:{uid}` into typed v2 records and Dexie IndexedDB.
3. **Guest Mode & Account Merge**:
   - Users can study immediately without signing in. When signing in on a device that holds guest sessions or tasks, Study Watch prompts to merge them safely into the Firebase account without creating duplicates.
4. **Deploying Updated Security Rules**:
   - Updated Firestore rules for tasks, subjects, exams, presets, and sound mixes are in `firestore.rules`.
   - Deploy via Firebase CLI on the Spark ($0/mo) plan:
     ```bash
     firebase deploy --only firestore:rules --project stopwatch-2a87a
     ```
   - Custom wallpaper uploads default to instant local IndexedDB storage (no Firebase Storage bucket required). If you upgrade to Blaze and set `NEXT_PUBLIC_FIREBASE_STORAGE_ENABLED=true`, you can also deploy `storage.rules`.
   - Until rules are deployed, Study Watch automatically falls back to `users/{uid}.v2Workspace` and local IndexedDB for new entities so no user loses data.

---

## Testing & Verification

```bash
npm run typecheck   # Strict TypeScript check (tsc --noEmit)
npm run lint        # ESLint (eslint-config-next)
npm test            # Vitest unit & integration tests (timer math, stats, migrations, security, store)
npm run test:e2e    # Playwright end-to-end tests across Desktop & Mobile viewports
npm run build       # Production Next.js build verification
```

---

## Deployment (Vercel)

1. Push the `study-watch-v2` (or merged `main`) branch to GitHub.
2. Import or redeploy in Vercel — `vercel.json` is configured with `"framework": "nextjs"` and security headers.
3. Add your `NEXT_PUBLIC_FIREBASE_*` environment variables in Vercel Project Settings.
4. Verify your Vercel domain is listed under **Firebase Console → Authentication → Settings → Authorized domains**.
5. Deploy updated `firestore.rules` via Firebase CLI (or Firebase Console → Firestore → Rules).
