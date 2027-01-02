# EduMind AI

A personalized learning platform that rebuilds your study plan from how you actually perform. Quiz badly on recursion and recursion moves to the top of tomorrow's plan — automatically.

```
client/          React + Vite       → deploys to Vercel (/api/* rewritten same-origin)
server/          Node + Express     → deploys to Vercel Functions (bom1, Fluid compute)
packages/shared/ Zod schemas + OpenAPI 3.1 spec (/api/docs)
packages/ui-kit/ Extracted navy/violet design tokens + Framer Motion presets
                 MongoDB (Mongoose) → MongoDB Atlas (edumind_mern, ap-south-1)
```

---

## What's in it

| Feature | What it does |
|---|---|
| **Dashboard** | Streak, study hours, overall score, activity feed, weak-topic callouts |
| **AI Tutor** | Chat tutor that knows your year, subjects and weak topics. Saved sessions, voice input (Groq Whisper), Read Aloud, and optional hands-free mode. |
| **Quiz Generator** | AI-written MCQs, True/False, Numerical, and Assertion-Reason questions across all streams. Graded server-side with explanations. |
| **Study Planner** | Goals and tasks. One button rebuilds the week around your lowest scores. |
| **Progress Dashboard** | Trend line, subject bars, weak areas, habit tracking |
| **My Learning & Readiness** | Behaviour Analyzer (mastery, pace, consistency, AI study coach) + Exam Readiness Score with editable/AI-suggested weights and backward revision planner |
| **Friends & Gamification** | Add friends by username/invite code/email, Duo Streaks, weekly friends & opt-in global leaderboards, 15 badges, nudges, shared goals, and Focus Mode |
| **Study Groups & Matching** | Invite-code study groups, ETag-polled async boards, moderation/reporting, and deterministic opt-in study partner matching |
| **Mock Interview & Exam** | Deterministic quantitative aptitude, AI-verified verbal/logical, timed exam runner, and adaptive technical/HR rubric interviews |
| **Smart Notes Generator** | Upload PDFs, scans, or pasted notes → review extracted text → generate summaries, key points, glossary, flashcards, and exam questions with `sourceRef` |
| **Flashcards & Focus Timer** | SM-2 spaced-repetition deck (`/flashcards`) + Pomodoro Focus Timer logging real study minutes |
| **Weekly Report & Share Card** | Printable 7-day learning report (`/report`), 12-week activity heatmap, and opt-in public progress card (`/share/:slug`) |
| **Notifications & Owner Ops** | Bell alerts for friend requests, nudges, group replies and due study tasks; `Ctrl/Cmd+K` command palette, accessibility modes, and owner Ops dashboard (`/ops`) |
| **Career Guidance** | Curated role-skill taxonomy, deterministic gap analysis & role comparison, versioned 4/8/12-week roadmaps with milestones and portfolio projects |
| **Assignment Generator** | Full briefs with objectives, graded tasks and a marking scheme. Export as `.md`. |
| **Study controls** | Add, edit and delete goals; move tasks; bookmark quiz questions into a saved bank; add note flashcards to the deck; pin chats and rate answers |

Plus JWT auth, light/dark mode, and a seeded demo dataset.

**The loop that matters:** score under 60% on a quiz → the server writes a revision task into your planner at priority 1 → it appears as today's focus on the dashboard. Nothing else in the app does this, and it's the thing worth showing judges.

---

## Navigation

Five sections, the same on desktop and phone: **Today** (overview, planner, assignments), **Tutor**, **Library** (notes, flashcards), **Practice** (mock, quiz) and **Me** (insights, career, friends, groups, settings). Ask doubts in the Tutor. Old links redirect.

## Installed app behaviour

- Only in the installed PWA: no pinch zoom, no long-press menu on buttons and links, and a themed pull-to-refresh. The browser website behaves as normal.
- Text boxes are one-line textareas (`components/TextField.jsx`), so Chrome on Android does not show its password / card / address bar above the keyboard. Sign-in email and password fields stay normal so password managers work.
- **Me → Update app** (also in Settings) clears the cached app and loads the latest deployment. You stay signed in. A new icon or app name still needs a reinstall.

## AI limits

Defaults: 500 requests/day per account, 100/day for demo, 60/minute, 20 mock sessions/day. Override with `AI_DAILY_USER_LIMIT`, `AI_DAILY_DEMO_LIMIT`, `AI_RATE_LIMIT_PER_MIN`, `MOCK_DAILY_SESSION_LIMIT`. Your Groq/Gemini plan limits still apply on top.

## Error handling & AI availability

EduMind never serves canned or fake AI answers. If an AI provider fails or is unconfigured, the server returns `503` with `code: "AI_UNAVAILABLE"` so the UI can show an honest error and retry.

---

## How it scales

- **Adapter seams first:** `QuotaStore` & `LeaderboardStore` (Mongo-atomic + Upstash Redis), `FileStore` (`InlineFileStore` → Vercel Blob/S3), `Job` polling, and `AI` provider registry with circuit breakers.
- **O(1) Learning Engine:** `recordActivity()` updates materialised `TopicMastery`, `DailyRollup`, and `UserStats` in one `bulkWrite` while raw events expire on a 180-day TTL.
- **Honest limits & docs:** See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md), [docs/SCALING.md](docs/SCALING.md), and the in-app `/about` case-study page.

---

## Step 1 — Get the code running locally

You need **Node 18+** and a **MongoDB Atlas** account (both free).

```bash
git clone <your-repo-url> edumind-app
cd edumind-app
```

## Step 2 — MongoDB Atlas (free M0 cluster, isolated database)

1. Sign up at [mongodb.com/atlas](https://www.mongodb.com/cloud/atlas/register)
2. **Create** → **M0 Free** → pick the region closest to you (e.g. `ap-south-1` Mumbai) → Create
3. **Database Access** → Add New Database User → username + password → **Specific Privileges**: `readWrite` on database `edumind_mern` **only** (never grant "Read and write to any database")
4. **Network Access** → Add IP Address → **Allow Access from Anywhere** (`0.0.0.0/0`)
5. **Database** → Connect → Drivers → copy the connection string

It looks like `mongodb+srv://USER:PASS@cluster0.xxxxx.mongodb.net/?retryWrites=true&w=majority`.
Replace `<password>` with the real password and insert `/edumind_mern` before the `?` (and set `MONGO_DB_NAME=edumind_mern`). See [deployment.md](deployment.md) for details.

## Step 3 — Get a free AI API key

EduMind routes tasks across **Groq** (fast chat) and **Google Gemini** (structured JSON for quizzes, plans, roadmaps, assignments), with automatic failover and a live model picker on every AI screen.

| Provider | Where | Notes |
|---|---|---|
| **Groq** | [console.groq.com/keys](https://console.groq.com/keys) | Free, no card, very fast. Models are discovered dynamically from `/openai/v1/models`. |
| **Google Gemini** | [aistudio.google.com/apikey](https://aistudio.google.com/apikey) | Free tier, no card. Models are discovered dynamically from `/v1beta/models`. |
| **OpenRouter** | [openrouter.ai/keys](https://openrouter.ai/keys) | Optional third fallback. |

Set `GROQ_API_KEY` and/or `GEMINI_API_KEY` in `server/.env`. Use `AI_PROVIDER=mock` in tests or offline demos.

> Never commit a key. `.env` is gitignored. If you ever paste one into a public repo, revoke it immediately — scanners find them within minutes.

## Step 4 — Run the backend

```bash
cd server
npm install
cp .env.example .env
```

Edit `.env`:

```bash
MONGO_URI=mongodb+srv://...          # from step 2
MONGO_DB_NAME=edumind_mern
JWT_SECRET=<run: openssl rand -hex 32>
AI_PROVIDER=groq
GROQ_API_KEY=gsk_...                 # from step 3
CLIENT_URL=http://localhost:5173
```

Load the demo dataset (requires `--confirm` and a database name starting with `edumind`), then start:

```bash
npm run seed -- --confirm    # wipes EduMind collections and repopulates deterministically
npm run dev
```

To empty EduMind collections without reseeding:

```bash
npm run db:reset -- --confirm
```

You should see `EduMind API listening on :5000` and `AI provider: groq (key present)`.

Check it: <http://localhost:5000/api/health>

## Step 5 — Run the frontend

```bash
cd ../client
npm install
npm run dev
```

Open <http://localhost:5173>. Leave `VITE_API_URL` unset locally — Vite proxies `/api` to port 5000.

**Demo account:** Click **Try demo account** on `/login` (or use `demo@edumind.dev` / `edumind123`). Every demo login creates a fresh, isolated ephemeral session with a session-only cookie so Tutor chats and edits never leak across devices. Expired demo sessions are cleaned up automatically.

---

## Step 6 — Deploy to Vercel (Client + Server)

See [deployment.md](deployment.md) for the full Vercel two-project setup (`server/` on `bom1`, `client/` with `/api/:path*` rewrite), environment variables, `db:indexes` / `db:migrate`, and live verification checklist.

---


## Verifying it worked

1. `https://your-server.vercel.app/api/health` → `{"status":"ok", ...}`
2. `https://your-server.vercel.app/api/ready` → `{"status":"ready","db":"edumind_mern", ...}`
3. Open the Vercel client URL, sign in with the demo account
4. Go to **Settings** — it shows API status, which provider is active, and whether the key is live
5. Generate a quiz. If an error appears, verify `GROQ_API_KEY` / `GEMINI_API_KEY` in Vercel Environment Variables.

---

## Demo script (four minutes)

1. **Dashboard** — point at the weak-topic callout. "This wasn't configured; it's computed from twelve quiz attempts."
2. **AI Tutor** — ask something off-script. Judges assume demos are canned; this proves it isn't.
3. **Quiz Generator** — generate on Recursion, **deliberately answer badly**.
4. **Watch the result screen** — a blue banner says a revision task was added to today's plan.
5. **Planner** — the task is there, marked *Auto*, at the top.
6. **Progress** — the new attempt is on the trend line and dragged the subject average down.
7. **Toggle dark mode** on the way out.

Steps 3–5 are the pitch. Everything else is table stakes.

---

## Install as an app (PWA)

EduMind AI can be installed on your phone or desktop from `https://edumind-app.vercel.app/`:

- **Android (Chrome):** Menu → **Install app** (or tap the Dashboard install banner). Launches standalone with the EduMind book logo icon, Tutor & Practice app shortcuts, and offline read-only access to your saved dashboard, planner, and progress.
- **Android APK (Bubblewrap TWA — current live `v1.2.0`):** The `android-twa/` project wraps `https://edumind-app.vercel.app` as package `com.edumind.app` with theme-aware splash/status bars, notification delegation, monochrome notification icon, Digital Asset Links (`/.well-known/assetlinks.json`), and a precached `/offline.html` fallback asset. Built and published via `.github/workflows/android-release.yml` (using `versionCode = major * 10000 + minor * 100 + patch`). Verified on-device (`v1.2.0`, installs over Flutter `v1.1.0`, full screen with no address bar). The former Flutter prototype is archived at `archive/mobile-flutter/`.
- **Native Flutter Android App (in progress on branch `flutter-app`, targeting `app-v2.0.0`):** Being built from scratch in `mobile/` with Material 3 (Light/Dark + offline bundled `Plus Jakarta Sans`, `Inter`, and `JetBrains Mono`), `flutter_riverpod`, `go_router`, `dio` (cookie-to-Bearer auth), and `flutter_math_fork` LaTeX rendering. Keeps `com.edumind.app`, `versionCode >= 20000`, and the same release signing key via `.github/workflows/flutter-release.yml`.
- **iPhone / iPad (Safari):** Tap **Share** → **Add to Home Screen**. *(Note: iOS installed web apps use separate storage from Safari, so you'll sign in once inside the installed app.)*
- **Desktop (Chrome / Edge):** Click the install icon in the address bar.

---

## Common problems

| Symptom | Cause |
|---|---|
| `Network Error` in the browser | `/api/:path*` rewrite in `client/vercel.json` points to the wrong server URL, or `VITE_API_URL` is misconfigured |
| CORS error in the console | `CLIENT_URL` on the Vercel server project doesn't match your Vercel client URL exactly |
| `503 AI_UNAVAILABLE` | AI provider key missing, invalid, or rate-limited — check Vercel Function logs for `[ai]` errors |
| `MongoServerError: bad auth` | Password not substituted, or special characters need URL-encoding |
| Login works, everything else 401 | `JWT_SECRET` changed between deploys, invalidating tokens. Sign in again. |
| Settings → Test connection says "Sign in required" | `/api/health/ai-check` now needs a signed-in session (it makes a real AI call) |
| Blank page on refresh at `/quiz` | `vercel.json` rewrites missing — it's included, check Root Directory is `client` |

---

## Project structure

```
server/src/
  models/index.js       All Mongoose schemas
  services/ai.js        Pluggable provider layer (groq | gemini | openrouter | mock)
  services/prompts.js   Prompt builders (returns 503 AI_UNAVAILABLE if provider fails)
  routes/               auth, tutor, quiz, planner, progress, roadmap, assignments, ...
  seed/dataset.js          The demo data — edit this to change what is seeded
  seed/guard.js            Safety guard (--confirm + edumind* DB name check)
  seed/reset.js            Guarded collection reset (npm run db:reset -- --confirm)
  seed/seed.js             Wipe and repopulate EduMind collections
  seed/syntheticActivity.js Deterministic 8-week activity generator

client/src/
  context/              AuthContext (JWT), ThemeContext (dark mode)
  components/ui.jsx     Shared primitives + the markdown renderer
  components/Layout.jsx Sidebar, topbar, mobile drawer
  pages/                One file per screen
  styles.css            All design tokens — both themes live here
```

## Security notes

- Passwords hashed with bcrypt (`minlength: 8`), never returned by any endpoint (`select: false`)
- Auth tokens stored in `httpOnly; SameSite=Lax` cookies with `tokenVersion` revocation (change-password / sign-out-everywhere invalidates older sessions)
- Owner password-reset CLI: `node server/scripts/reset-password.js <email> <newPassword>`
- `helmet` security headers, `zod` request validation, and `JWT_SECRET` boot validation
- Quiz answer keys are stripped before questions reach the browser — grading is server-side only, so you can't read the answers out of devtools
- Serverless-safe rate limiting on auth (40 per 15 min), `ai-check` (5 per min), and user-keyed AI routes (`AI_RATE_LIMIT_PER_MIN`, plus daily caps `AI_DAILY_USER_LIMIT` / `AI_DAILY_DEMO_LIMIT`), backed by Upstash Redis when configured or atomic MongoDB buckets (`RateLimitBucket` / `AiQuota`) otherwise
- Model output is HTML-escaped before rendering, so a prompt injection can't inject markup
- Untrusted inputs (`STUDENT_NOTES`, `CANDIDATE_ANSWER`, `STUDENT_MESSAGE`, `CONVERSATION_HISTORY`) are wrapped via `wrapUntrustedText(label, text)` with delimiter escaping and anti-override/anti-leak system rules
- **PromptGuard (developer tests):** `npm --workspace=server run test:promptguard -- --dry-run` validates the versioned injection suite (`server/tests/promptguard/cases.v1.json`) for Tutor and Library without burning AI quota; live runs require `PROMPTGUARD_ALLOW_LIVE=1` and `PROMPTGUARD_TEST_USER_EMAIL`. Offline hygiene unit tests (`server/tests/promptguard/hygiene.test.js`) run inside `npm test`.
- Every route scopes queries to `req.user._id` — one account can't read another's data

## Editing the demo data

`server/src/seed/dataset.js` is the single source of truth. The attempt history is shaped so Recursion (40%) and SQL Joins (55%) read as the weak topics, which is what drives the planner narrative. Change the scores there and every screen follows.

Re-run `npm run seed -- --confirm` after editing.

## Notes on email and AI keys
- **Email without your own domain:** set `MAIL_FROM=onboarding@resend.dev`. Resend then delivers only to your Resend account's address. Other recipients need a verified domain; `vercel.app` cannot be verified.
- **Gemini `403 free tier is not available for this project`:** this comes from Google, not the app. Use a key from a different AI Studio project, or enable billing.
- **Demo accounts** are read-only for friends and groups.
