# EduMind AI — Deployment & Database Guide

## 1. MongoDB Atlas Isolation (Owner Steps — Phase 0)

Because the Atlas cluster is shared with other projects, EduMind uses its own dedicated database (`edumind_mern`) and a database user scoped strictly to that database.

1. **Create a scoped database user:**
   - In MongoDB Atlas → **Database Access** → **Add New Database User**.
   - Authentication Method: **Password**.
   - Database User Privileges: **Specific Privileges** → `readWrite` on database `edumind_mern` **only**.
   - **Never** grant `readWriteAnyDatabase` ("Read and write to any database").
2. **Rotate old credentials:**
   - If any other project uses an old "any database" user, update its URI or rotate/delete that user in Atlas.
3. **Network Access:**
   - Atlas → **Network Access** → **Add IP Address** → `0.0.0.0/0` (required for Vercel Functions, whose outbound IPs are not fixed).
4. **Region:**
   - Atlas cluster region: `ap-south-1` (Mumbai).
   - Vercel Function region (Phase 2): `bom1` (Mumbai) to minimize DB round-trip latency.
5. **Update environment variables:**
   - Set `MONGO_URI` with `/edumind_mern` in the path and `MONGO_DB_NAME=edumind_mern` in `server/.env` (and in Vercel env vars in Phase 2).

## 2. Old Database Cleanup (Manual Verification Only)

EduMind previously wrote to the cluster's default database without an explicit `dbName`. To avoid touching other projects' data:

- **Safest path:** Leave the old database untouched and start fresh in `edumind_mern` (no data migration).
- If you want to clean up the old database manually in **Atlas → Browse Collections**, verify each collection belongs to EduMind and nothing else before deleting. EduMind used these 9 collection names:
  - `users`
  - `chatmessages`
  - `quizzes`
  - `attempts`
  - `goals`
  - `tasks`
  - `assignments`
  - `doubts`
  - `careerplans`

## 3. Database Seed & Reset Commands

Both scripts refuse to run unless `--confirm` is passed **and** the connected database name starts with `edumind`:

```bash
cd server
npm run seed -- --confirm       # Wipes EduMind collections and seeds demo guest + 12 sample learners
npm run db:reset -- --confirm   # Empties EduMind collections only
```

## 4. Hosting on Vercel (Two Projects, Same-Origin `/api` Rewrite)

The repo is an npm-workspaces monorepo (`client`, `server`, `packages/shared`) with **one lockfile at the repo root**.
Do not add `package-lock.json` files inside `client/` or `server/` — a nested lockfile makes Vercel install only that
folder and `@edumind/shared` then fails to resolve (this was removed in the pre-deploy audit).

### 4.1 Server project (`server/`)

1. Vercel → **Add New → Project** → import the repo → **Root Directory = `server`**.
2. Keep **"Include source files outside of the Root Directory"** switched ON (default) — the server imports `packages/shared`.
3. Framework Preset: **Express** (or Other). `server/vercel.json` sets region `bom1` and `maxDuration: 60`.
4. Environment variables (Production + Preview):
   - `NODE_ENV=production`
   - `MONGO_URI` (ends with `/edumind_mern`, scoped DB user) and `MONGO_DB_NAME=edumind_mern`
   - `JWT_SECRET` (32+ random chars: `openssl rand -hex 32`)
   - `CLIENT_URL` = your **client** URL exactly, no trailing slash, e.g. `https://edumind-app.vercel.app`
   - `CLIENT_VERCEL_PROJECT` (optional, for client preview URLs)
   - `AI_PROVIDER=groq`, `GROQ_API_KEY`, `GEMINI_API_KEY` (optional `OPENROUTER_API_KEY`)
   - Optional `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` (shared rate limits, quotas, caching, leaderboards, presence; Mongo fallback when unset)
   - Optional `MAIL_PROVIDER=resend`, `MAIL_API_KEY`, `MAIL_FROM` (forgot/reset password, email verification, weekly report email, welcome email; disabled cleanly when unset)
   - Optional `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` (or `CLOUDINARY_URL`) for signed direct uploads (avatars, notes, attachments; inline fallback when unset). **Important:** In Cloudinary → Settings → Security, enable *"PDF and ZIP files delivery"* if you upload PDFs via Cloudinary.
5. Deploy. Note the URL Vercel gives it (e.g. `https://edumind-api.vercel.app`).
6. If the build says it cannot find `@edumind/shared`, set **Install Command** to `cd .. && npm ci` (Project → Settings → Build & Development).

### 4.2 One-time database setup (from your computer)

Production has `autoIndex` off, so indexes (including unique ones for email/username) must be created once:

```bash
cd server
cp .env.example .env        # fill MONGO_URI + MONGO_DB_NAME + JWT_SECRET
npm run db:indexes
npm run db:migrate
npm run seed -- --confirm   # creates the demo account (demo@edumind.dev / edumind123) + sample learners
```

Skip `seed` if you do not want demo data — but then the **Try demo account** button returns an error.

### 4.3 Client project (`client/`)

1. Edit `client/vercel.json`: set the `/api/:path*` destination to the **server URL from 4.1** and commit/push.
2. Vercel → **Add New → Project** → same repo → **Root Directory = `client`** (Vite auto-detected).
3. Leave `VITE_API_URL` **unset** (browser talks same-origin through the rewrite, so the auth cookie works).
4. Deploy, then add the client URL to the server's `CLIENT_URL` if you have not yet, and **redeploy the server**.

### 4.4 Live-test checklist

- `GET <server>/api/health` → `{"status":"ok"}`; `GET <server>/api/ready` → `{"status":"ready","db":"edumind_mern"}`
- `GET <server>/api/docs` → OpenAPI JSON
- Open the client URL → **Try demo account** → Dashboard loads
- Tutor: ask a question → answer **streams in** (if it arrives all at once or never finishes, see Troubleshooting)
- Quiz generate + submit, Planner generate, Flashcards, Notes (paste text), Settings → **Test connection**
- Register a second account; change password (wrong current password must show an error, not log you out)
- Install as PWA on your phone; go offline → Dashboard still opens (read-only)
- Vercel → Functions logs: no red errors; Atlas → Metrics: connections stay low

### 4.5 Troubleshooting

| Symptom | Fix |
|---|---|
| Build: `@edumind/shared` not found | Delete any `server/package-lock.json` / `client/package-lock.json`; use Install Command `cd .. && npm ci` |
| `Network Error` / HTML returned for API calls | `client/vercel.json` rewrite destination is wrong or not redeployed |
| CORS 403 | `CLIENT_URL` on the server does not match the client URL exactly |
| Login works but next call is 401 | Cookie not same-origin: make sure `VITE_API_URL` is unset on the client |
| Tutor answer appears only at the end / stops after 60 s | Streaming buffered or `maxDuration` hit; check Function logs for the request |
| Signup says "email already exists" for a new email | You skipped `npm run db:indexes` / data from an old DB — run indexes, or `db:reset` |

Rate limiting uses Upstash Redis when `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` are set, with an atomic MongoDB fallback (`RateLimitBucket`) when unset. Ops feature-flag toggles are persisted in MongoDB (`FeatureFlag`) and cached briefly (5 s) so they apply consistently across serverless instances.

## 5. PWA Caching & Updates (Phase 8A)

- `client/vercel.json` serves `/sw.js` and `/manifest.webmanifest` with `Cache-Control: public, max-age=0, must-revalidate` so new deployments are detected immediately.
- Hashed `/assets/*` are served with `public, max-age=31536000, immutable`.
- When a new Service Worker is waiting, users see a **"New version available — Reload"** toast (`registerType: "prompt"`).
- Logging out or switching accounts clears all `edumind-api-*` runtime caches.

## 6. Owner Ops CLI (`isAdmin`)

- Grant or revoke Owner Ops (`/ops`) access via CLI only (never from UI):
  - `node server/scripts/make-admin.js <email>`
  - `node server/scripts/make-admin.js <email> --revoke`

## 7. Rollback & Key Rotation Checklist

- **Rollback:** In Vercel Dashboard → Deployments → select the previous known-good deployment → **Promote to Production**.
- **If an API key or `JWT_SECRET` is exposed:**
  1. Revoke/rotate `GROQ_API_KEY`, `GEMINI_API_KEY`, `OPENROUTER_API_KEY`, or `MONGO_URI` DB user password in the provider/Atlas console immediately.
  2. Update the rotated secret in Vercel Environment Variables and redeploy.
  3. If `JWT_SECRET` was rotated, all existing cookies are invalidated automatically; users simply sign in again.

## Phase 1 release check (2026-12-23)
1. Vercel (server project): `MAIL_FROM=onboarding@resend.dev`, a working `GEMINI_API_KEY`, and remove `GEMINI_MODEL` if it names a retired model.
2. Redeploy server, then client.
3. On a phone: type a long tutor prompt with the keyboard open; "Test all providers"; sign in as demo and try to create a group (should be refused).

## Phase 3 release check (2026-12-24)

- No new environment variables. Deploy the server and the client together: the API and the screens changed.
- Optional: run `npm run db:indexes` to add the notification de-duplication index.
- `/api/career`, `/api/doubts`, `/api/classroom`, `/api/jobs` and `/api/quiz/bank` no longer exist. Their saved data stays in MongoDB and is still exported and erased with the account.
- After deploying, on the phone: Me → Update app, then check a text box (no key / card / location bar), a friend request notification, pinning a chat and moving a task.

## Phase 4 release check (Web Push, Splash, Cron & Offline Study Mode)

1. Optional Vercel (server) environment variables:
   - `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` (generate with `npx web-push generate-vapid-keys`).
   - `CRON_SECRET` (generate with `openssl rand -hex 24`) to protect `/api/cron/daily` (daily due-task push reminders, streak-saver nudge, and expired ephemeral demo cleanup).
   - `AI_PROVIDER_TIMEOUT_MS` (optional, default `9000` ms per attempt for fast provider failover).
2. `server/vercel.json` runs `/api/cron/daily` once daily (`0 4 * * *`, Hobby-plan safe). For optional morning + evening pings on a free tier, add a GitHub Actions scheduled workflow that calls `POST <server>/api/cron/daily` with `Authorization: Bearer ${{ secrets.CRON_SECRET }}`.
3. Run `npm run db:indexes` once to create the new `Notification`, `PushSubscription`, `SharedDeck`, `ChatMessage`, `Goal`, and `Task` compound indexes.
4. Owner Ops (`/ops`) displays read-only **dry-run** previews for 60d/90d inactive accounts and >30d unused Cloudinary media. Automatic destructive cleanup stays off until a verified custom Resend domain is active.

## Phase 2 release check (2026-12-24)

1. Vercel (server): delete `AI_DAILY_USER_LIMIT`, `AI_DAILY_DEMO_LIMIT`, `AI_RATE_LIMIT_PER_MIN`, `MOCK_DAILY_SESSION_LIMIT` if set, or the old values override the new defaults.
2. Vercel (server): `CLIENT_URL=https://edumind-app.vercel.app`; `MAIL_API_KEY` must belong to the Resend account whose address receives the mail (until you own a domain).
3. Redeploy both projects, then on the phone accept "New version available" once. Later updates can use Me → Update app.
4. On the phone check: pinch and long-press do nothing in the installed app but work in the browser; pull down to refresh.
