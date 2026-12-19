# EduMind AI — Audit, Decisions & Implementation Plan (Revision 2)

Written for the Antigravity agent. Source of truth for the MERN variant (`client/` React+Vite, `server/` Express+Mongoose, MongoDB Atlas, Groq/Gemini).
Owner: Arjith. Usage: **personal project + portfolio.** It will not see real traffic, so do not buy or provision capacity — but it must be **built to scale** (clean seams, a documented upgrade path, measured evidence), because the app is a showcase of how the owner builds software. Keep free-tier ceilings in mind; do not over-engineer beyond the seams in §2.6.

> **Revision 2 (2026-12-18).** New in this revision: feasibility review of 8 new feature ideas (§2.4), the shared Learning Engine (§2.5), a scalability blueprint (§2.6), extra features and rejected ideas (§2.7), a Vercel re-check (§2.1b), a code-cleanup list (§1.8), sources and what was not verified (§2.8), questions Q21–Q29, Phase 5B (Learning Engine), Phase 6A/6B (gamification, study groups), and a rebuilt Phase 7. **Locked in r2:** (1) start fresh — old data is abandoned, no migration; (2) the app must stay open to scaling. Everything marked **(r2)** is new or changed.

---

## 0. Agent operating rules (read first, obey always)

1. **Findings first, code second.** Work one phase at a time. At the end of each phase, stop, summarise what changed, and wait for the owner to say "go" for the next phase.
2. **Ask before guessing.** Section 3 lists open questions. Do not start any phase whose questions are still unanswered. If something not listed is ambiguous (especially design), ask — do not guess.
3. **Design changes need approval.** Before building any new UI (model picker, friends page, chat input, etc.) present 2–3 options with your recommendation and wait for a choice. Do not restyle existing screens unasked.
4. **Recommendation + alternatives.** When you suggest anything, give your pick and the other options so the owner can choose.
5. **Follow saved decisions.** Once a question is answered (Section 3), treat it as a locked decision. If a task conflicts with a locked decision, say so before changing anything.
6. **Docs on every change.** Update `README.md` with every change. Keep `HEADSUP.md` (project info, design direction, decisions, change log, file list) current so a later chat can resume. Create and maintain `deployment.md` (it does not exist yet).
7. **Verify, don't trust docs.** Provider docs have lied about callable models before (see `HEADSUP.md` §2). Anything model-related is only "working" after a live call succeeds.
8. **Use `modern-web-guidance`** before any HTML/CSS/client-JS work (Section 9 lists relevant guide IDs): `npx -y modern-web-guidance@latest search "<query>" --skill-version 2026_10_12-dacb5911` then `retrieve "<id>"`.
9. **One git branch per phase**, commit after each task, never push to `main` without the owner's go-ahead.
10. Never commit secrets. Never run `npm run seed` against a database you haven't confirmed is the EduMind-only database (see Phase 0).
11. **Built to scale (r2).** Every new module sits behind a small interface (quota store, leaderboard store, file store, job queue, AI provider, realtime) with the simple implementation first and a documented second adapter. No module may assume one server instance, in-process memory or local disk. Never state a scale number that was not measured (§2.6).
12. **No fake AI (r2).** Canned or seeded content is never shown as an AI answer. If every provider fails, show an honest error with Retry. Anything AI-graded or AI-predicted carries a visible "AI-generated, may be wrong" label and a way to flag it.
13. **Definition of done for every feature (r2):** works at 320 px and by keyboard; loading / empty / error / offline states; inputs and outputs validated with `zod`; every query indexed (`explain()` checked) and paginated; events recorded through `recordActivity`; its collections registered in the `userDataRegistry` (export + delete); quota-aware; tested with the `mock` AI provider; README / `headsup.md` / `deployment.md` updated.
14. **Never delete data you did not create (r2).** The Atlas cluster is shared with other projects. "Start fresh" means a new database name; old collections are removed only after the owner confirms each one belongs to EduMind (Phase 0.8).

---

## 1. Findings from reading the repo

Severity: 🔴 fix first · 🟠 should fix · 🟡 polish. Line numbers are from the zip as received.

### 1.1 The "omelette" and "always shows code" problems

| # | Sev | Finding | Where |
|---|---|---|---|
| A1 | 🔴 | Tutor system prompt **mandates** step 3 "one short runnable code example in a fenced block" for every answer, so non-code questions get invented code. There is no scope rule at all, so "how to make an omelette" is answered happily. | `server/src/services/prompts.js` `tutorSystem` (lines ~46-61) |
| A2 | 🟠 | Doubt-answer prompt also has no scope guard and nudges code ("include a code example if it helps"). | `prompts.js` `doubtAnswerPrompt` |
| A3 | 🟠 | The offline fallback bank is CS-only and always shows code, so off-topic or non-CS questions get a loop/recursion answer when AI fails. | `prompts.js` `fallbackTutorAnswer`, `TUTOR_FALLBACK` |
| A4 | 🟠 | `max_tokens: 1400` on every provider. A 10-question quiz, a 14-day plan or 4 career roles can exceed that, truncating the JSON; `completeJSON` then throws and the app **silently serves the fallback**. | `server/src/services/ai.js` lines ~86, 107, 134 |
| A5 | 🟡 | Reasoning models (Qwen3.x, gpt-oss) may emit thinking output. Verify what Groq returns for each and strip/hide it (`reasoning_format` / `include_reasoning` / `reasoning_effort` params differ per model — check the live docs and test). | `ai.js` groq provider |

**Required behaviour after the fix**
- Tutor answers only study/learning/academic/career-skill questions. Off-topic (cooking, celebrity gossip, etc.) → one polite sentence declining + a suggestion of what it *can* help with, **no resources attached, not saved as a topic, no code**.
- Code is shown **only** when the question is about programming/CS/electronics-code. Maths, science, aptitude, language, commerce etc. get worked steps, formulas, tables, diagrams-in-text — whatever suits the subject.
- Implementation (recommended, single call to save requests): the system prompt defines the scope and tells the model to start an off-topic reply with the exact marker `[[OFFTOPIC]]`. The route strips the marker, sets `source: "offtopic"`, skips `resourcesFor()`, and the UI renders a neutral card. Add a cheap server-side pre-check (very short / empty / obvious spam) so no request is spent on junk.
- Replace "never use headings / always under 250 words" with an adaptive rule: short for simple questions, structured for multi-part ones.
- Fallback bank: either make it course-aware (Question Q7) or when the question is off-topic/non-CS return the polite decline, not a recursion lesson.

### 1.2 Database isolation ("shows other users from that cluster")

| # | Sev | Finding | Where |
|---|---|---|---|
| D1 | 🔴 | `connectDB()` passes no `dbName`. If `MONGO_URI` has no `/dbname` path, Mongoose uses the default `test` database — the same place other projects on the cluster live — so collections named `users`, `tasks`, etc. mix with other apps. | `server/src/config/db.js` line 10 |
| D2 | 🔴 | `seed.js` runs `User.deleteMany({})` and wipes **every** collection it knows. Run against a shared database, it deletes other projects' users. | `server/src/seed/seed.js` lines 19-26 |
| D3 | 🟠 | README tells you to create the Atlas user with "Read and write to any database" — one leaked URI exposes every project on the cluster. | `README.md` Step 2 |
| D4 | 🟠 | Doubt Forum is global by design (`Doubt.find(filter)` over all users), so anyone in that DB is visible. Fine for a community feature, wrong if the DB is shared. | `server/src/routes/doubts.js` |

**Fix:** dedicated database name via `MONGO_DB_NAME` (default `edumind_mern`) passed as `dbName` and also encoded in the URI; a **new Atlas DB user scoped to that one database** (readWrite on `edumind_mern` only); `seed.js` refuses to run unless the connected DB name starts with `edumind` and `--confirm` is passed, and prints the target DB name before wiping. Log `host/dbName` at boot (already half-there).

**Fresh start (locked, r2):** the owner is fine deleting all existing EduMind data, so there is **no migration script** (old 0.4 removed). The new `edumind_mern` database starts empty and is filled by the rewritten seed (Phase 0.9). Fresh start also means the schema can be redesigned freely now (Phase 5B collections) — do it before real users exist, and add a migration runner (2.12) so later changes are safe.

### 1.3 AI layer

| # | Sev | Finding | Where |
|---|---|---|---|
| M1 | 🔴 | Model list is **hardcoded** (3 Groq models) and the picker only exists in Settings; it is Groq-only. Gemini has no model override at all (`gemini()` ignores the `model` arg). | `ai.js` `AVAILABLE_MODELS` (~167), `providers.gemini` (~94-97) |
| M2 | 🟠 | Only the single `AI_PROVIDER` is ever used; there is no failover when it 429s/404s. | `ai.js` `complete()` (~219) |
| M3 | 🟠 | Default Gemini model `gemini-2.0-flash` is old; the models list endpoint still returns deprecated models, and docs now list the 3.x Flash family. Do not hardcode — discover and live-test. | `ai.js` lines ~97, ~196; `.env.example` |
| M4 | 🟠 | `render.yaml` still sets `GROQ_MODEL=qwen/qwen3.6-27b`, which 404s on this account. A Blueprint sync overwrites the working value. | `server/render.yaml` last line |
| M5 | 🟡 | Hackathon-specific copy ("satisfies the track requirement", "Qwen — default") is baked into model notes, README and comments. For a portfolio piece this should be neutral. | `ai.js`, `README.md`, `.env.example`, Settings |

### 1.4 Security & correctness (kept proportionate — this is a personal/portfolio app, but the URL will be public)

| # | Sev | Finding | Where |
|---|---|---|---|
| S1 | 🔴 | AI rate limiter keys on the **client-supplied** `X-AI-Model` header. Sending a random header value each time gives a fresh bucket → the limiter is bypassable and anyone can burn **your** Groq/Gemini key. | `server/src/server.js` lines 52-55 |
| S2 | 🔴 | `/api/planner` and `/api/doubts` call the AI but are not in the limiter list. | `server.js` line 57 |
| S3 | 🟠 | Registration is open to anyone and each account can trigger AI calls. For a public portfolio, add a per-user daily AI cap (small, e.g. 30–50 calls) + `REGISTRATION_OPEN` env switch. (Owner said high limits are unnecessary — this is about *protecting* the key, not raising limits.) | `routes/auth.js` |
| S4 | 🟠 | CORS allows **any** `*.vercel.app` origin. Restrict to your own project's production + preview hostnames. | `server.js` line 33 |
| S5 | 🟠 | Doubt search builds `new RegExp(req.query.q, "i")` from raw input → regex injection / ReDoS. Escape it (or use a text index). | `doubts.js` lines ~15-18 |
| S6 | 🟠 | Answer upvote increments unlimited times by the same user. Needs a `voters` array and one vote per user. | `doubts.js` upvote route |
| S7 | 🟠 | No `helmet`, no request validation (use `zod`), `JWT_SECRET` not checked at boot, password minimum is 6, `PUT /me` accepts unbounded `subjects` array/strings that flow into prompts. | `server.js`, `auth.js` |
| S8 | 🟡 | JWT in `localStorage` (XSS-readable), no revocation. Cookie option depends on Question Q5. Add `tokenVersion` on User so password change / "log out everywhere" invalidates old tokens. | `api.js`, `middleware/auth.js` |
| S9 | 🟡 | Markdown renderer escapes HTML first (good) and only allows `http(s)` links (good). Keep; add a unit test so it never regresses. | `client/src/components/ui.jsx` |

### 1.5 Streak, study time, and other logic bugs

| # | Sev | Finding | Where |
|---|---|---|---|
| L1 | 🔴 | **Streak only updates on `/login`.** Someone who stays signed in (7-day JWT) and uses the app daily never extends it. It should be activity-based (quiz, tutor question, task done, assignment, doubt). | `routes/auth.js` lines 56-64 |
| L2 | 🔴 | Streak day boundary uses `toDateString()` in the **server's** timezone (UTC on Render/Vercel). For an IST user the "day" flips at 05:30 AM. Use the user's timezone (browser sends `Intl.DateTimeFormat().resolvedOptions().timeZone`, stored on the user) or at least an `X-Client-Date` local date. | `auth.js` |
| L3 | 🟠 | `studyMinutes` only increases when a planner task is ticked complete, so "Study hours" is not real time tracking. Add a focus timer (Phase 7) that logs actual minutes. | `routes/planner.js` line ~119 |
| L4 | 🟡 | `role: "teacher"` exists in the schema and is unused. Either build it (out of scope unless Q13 says yes) or remove it. | `models/index.js` |

### 1.6 Frontend quality

| # | Sev | Finding | Where |
|---|---|---|---|
| F1 | 🟠 | Settings has `<label>` nested inside `<label className="field">` throughout (invalid HTML, double label announcements). | `client/src/pages/Settings.jsx` |
| F2 | 🟠 | Chat panel height `calc(100vh - 136px)` breaks on mobile browsers with collapsing toolbars; use dynamic viewport units. | `Tutor.jsx` line ~156 |
| F3 | 🟠 | Mobile drawer: scrim click only — no Esc, no focus management, no `aria-expanded`/inert background. | `Layout.jsx`, `styles.css` |
| F4 | 🟠 | Only three breakpoints (1080/860/760); tables, the planner grid and the chat input row (`select` + topic + input) are cramped on phones. | `styles.css` ~463-481 |
| F5 | 🟠 | Delete-chat has no confirmation. | `Tutor.jsx` `deleteSession` |
| F6 | 🟡 | Chat input is a single-line `<input>`; no multi-line, no Shift+Enter, no IME-safe Enter. | `Tutor.jsx` |
| F7 | 🟡 | All pages imported eagerly in `App.jsx`; lazy-load routes (Recharts is the heavy one) — already chunked, just not deferred per route. | `App.jsx` |
| F8 | 🟡 | `HEADSUP.md` is uppercase and describes Enter/Render-era state; `deployment.md` missing. | repo root |

### 1.7 Things that are already good (keep them)
Server-side quiz grading with answers never sent to the browser; trusted-host allowlist for AI-suggested URLs; live AI health check; consistent design tokens + dark mode set before first paint; skeleton loaders; the "weak score → auto revision task" loop. Do not rewrite these.

### 1.8 (r2) Unwanted code and segments to remove or replace

Built from the §1 findings, **not from a fresh read of every file**. Phase 0.10 must turn this into a confirmed list (with `knip` / `depcheck` output) and get the owner's approval before anything is deleted.

| # | Remove / replace | Why | Where (from audit) | Phase |
|---|---|---|---|---|
| C1 | `role: "teacher"` and any teacher-only branches | unused; teacher mode is out of scope (Q13) | `models/index.js` | 0 |
| C2 | `render.yaml`, Render keep-alive / "server is sleeping" wording in `errMsg`, Render sections of README | backend moves to Vercel (Q14) | `server/render.yaml`, `client/src/api.js`, README | 0 / 2 |
| C3 | Hardcoded `AVAILABLE_MODELS`, `GROQ_MODEL` env, Qwen-specific logic (`effectiveIsQwen`), "track requirement" notes | replaced by the dynamic catalogue | `ai.js`, `Settings.jsx`, `.env.example` | 3 |
| C4 | Single `AI_PROVIDER` switch and the monolithic `ai.js` | provider registry + routing + failover | `services/ai.js` | 3 |
| C5 | CS-only offline fallback bank (`fallbackTutorAnswer`, `TUTOR_FALLBACK`) and any canned quiz / plan / career fallbacks | fake AI answers; wrong for non-CS; violates rule 12 | `prompts.js`, `ai.js` | 1 |
| C6 | `detectTopicKeyword` CS regex; CS-only curated resources as default | replaced by catalogue topic ids | `prompts.js`, `resources.js` | 5 |
| C7 | In-memory `aiLimiter` and `livePing` cache | per-instance on Vercel → `QuotaStore` / cache adapter | `server.js`, AI health route | 1 / 2 |
| C8 | `app.listen()` / `process.exit()` in `db.js` and `server.js` | serverless needs an exported app | `db.js`, `server.js` | 2 |
| C9 | Default `institution: "Sri Sairam…"`, `department: "CSE (IoT)"`, CS-only `SUBJECTS` in Settings / Register / Onboarding | neutral defaults (demo users keep theirs) | `models/index.js`, pages | 5 |
| C10 | Hackathon wording (M5) | portfolio-neutral | UI strings, README, comments | 1 |
| C11 | Nested `<label>`s (F1), `100vh` hacks, the phone drawer once the tab bar exists | replaced | `Settings.jsx`, `styles.css`, `Layout.jsx` | 8 / 8A |
| C12 | Old seed that wipes everything with CS-only users | rewritten for the fresh start | `seed.js` | 0 |
| C13 | Unused deps / exports / files | run `npx depcheck` and `npx knip`; report, do not auto-delete | both packages | 0 and 9.7 |
| C14 | `HEADSUP.md` (uppercase, Enter-era content) | becomes `headsup.md`, rewritten | repo root | 0 |

---

## 2. Findings on your questions

### 2.1 Vercel for the backend (instead of Render)

**Yes, it's fine for this app**, and it removes the cold-start pain: Render's free web services spin down after 15 minutes without traffic and take about a minute to come back; Vercel Functions don't sleep that way.

What you gain: no 15-minute spin-down; one dashboard for both halves; preview deploys per branch; Express runs on Vercel with zero config (it detects the entrypoint and runs it as a Function on Fluid compute); the default function duration is 300 s, far above your 30 s AI timeout.

What you lose / must handle:
- **No long-lived process.** `app.listen()` and `process.exit()` in `db.js` must go; export the app instead. No in-process cron, no WebSockets (not used today).
- **Mongo connections.** Each instance must reuse one cached Mongoose connection (`globalThis` cache). Without it, every cold invocation reconnects and Atlas M0's connection cap can be hit. Atlas Network Access stays `0.0.0.0/0` (Vercel IPs are not fixed).
- **In-memory state is per-instance:** the `aiLimiter` counters and `livePing` cache won't be shared across instances. Acceptable at your scale; the per-user daily cap (S3) should live in MongoDB so it's real.
- **Cold start still exists** (typically around a second including the Mongo connect) but it is not a minute.
- **Streaming (SSE)** works on Vercel Functions but needs correct headers, no compression middleware, and a live test.
- **Hobby plan is non-commercial** — fine for personal/portfolio use.
- Pick a **function region near your Atlas region** (e.g. Mumbai `bom1` if Atlas is `ap-south-1`) or every request pays cross-region latency.

Recommended layout (see Q3): two Vercel projects from the same repo (`client/` and `server/`), plus a **rewrite in the client project's `vercel.json`**: `/api/:path*` → the server project URL. The browser then talks same-origin, which removes CORS, removes `VITE_API_URL`, and makes httpOnly cookies possible.

### 2.1b (r2) Is the Vercel backend still OK with the 8 new features?

**Yes — keep Vercel.** For this app Vercel is not the bottleneck; the free Atlas cluster is (its documented throughput cap is 100 operations/second, so the DB tier is the first thing to upgrade in a growth story). What the new features change is a short list of things to design around:

| Need | Fit on Vercel Functions | What to do |
|---|---|---|
| Streaming tutor + voice reply | ✅ SSE works on Fluid compute (needs a live test, no compression middleware) | 3.8 |
| Long AI calls (notes, mock evaluation) | ✅ current docs give Hobby a 300 s default and maximum with Fluid compute (older tables said 60 s — confirm in the project settings) | keep `maxDuration` at 60; anything longer becomes a job |
| Audio upload (60 s of opus ≈ <1 MB) | ✅ under the 4.5 MB request-body limit | cap at 2 MB |
| PDF / photo upload | ⚠️ 4.5 MB body limit (a 20 MiB beta exists, Node runtime only) | client-side compression for v1; direct-to-storage uploads (Vercel Blob client uploads) behind a `FileStore` interface later |
| Live group chat; Gemini Live from the server | ❌ no WebSockets on Functions | async board with polling now; managed realtime (Ably / Pusher / similar) behind a `Realtime` adapter later; Live API only client-direct with ephemeral tokens (verify) as a stretch |
| Work after the response (note processing, recalculation) | ⚠️ no long-lived process | `Job` documents + queue adapter; `waitUntil` only for tiny tasks; Hobby cron is once per day |
| Rate limits, quotas, leaderboard cache | ❌ per-instance memory is not shared | Redis (Q27) or Mongo-atomic counters behind `QuotaStore` |
| Mongo connections | ⚠️ many instances × pool size | cached connection, `maxPoolSize` ≈ 5 (2.2) |

**Portable by design:** `app.js` exports a plain Express app and the Dockerfile stays, so the same code runs on Render, Fly.io, Railway or Cloud Run with no changes. Say so in the README — it is a stronger scalability story than being tied to one host.

**Options (pick = first):** **(1) Stay on Vercel, add Redis + job queue + realtime adapters when a feature needs them** · (2) Vercel for the client, an always-on container host (Render paid / Fly / Cloud Run) for the API — only if live chat or Live API becomes a core feature · (3) back to free Render — no: the spin-down you left it for is still there.

Hobby is non-commercial (fine here). Invocation / active-CPU quotas for Hobby were **not** checked in this revision — read the Usage page after the first week.

### 2.2 Gemini vs Groq — which to use

| | **Groq** | **Gemini (AI Studio)** |
|---|---|---|
| Feel | Very fast tokens/sec — chat feels instant | Fast on Flash tiers, usually slower time-to-first-token than Groq |
| Models | Open-weight (Qwen, gpt-oss, Llama…); hosted catalogue churns, models get retired/tier-gated (you've been bitten twice) | Google's own family; recent docs list a 3.x Flash line; older 2.x being phased out |
| Structured JSON | `json_object` mode guarantees *valid JSON*, not *your schema* → needs validation + retry | `responseSchema` can enforce your schema → fewer broken quizzes/plans |
| Tamil / non-English | Depends on model; test | Generally stronger multilingual — **verify with real Tamil prompts** |
| Images / PDFs | Only on specific vision models — check live | Native image/PDF input (enables "photo of my notes → quiz") |
| Free tier | No card; limits are per-model and per-day/minute | No card; limits per model/project and have changed often |
| Privacy | Check Groq terms | Free tier traffic may be used to improve Google products — check terms; don't send personal data |
| Model discovery | `GET https://api.groq.com/openai/v1/models` | `GET https://generativelanguage.googleapis.com/v1beta/models` (filter on `supportedGenerationMethods`) |

**Recommendation (Q1):** don't pick one — route by task through a small config, with the user-selectable override you asked for:
- **Tutor chat, Doubts** → Groq (snappy, streams well).
- **Quiz, Planner, Career, Assignments, Placement assessment** (structured JSON) → Gemini with `responseSchema`.
- **Tamil answers / image-based input** → Gemini.
- Automatic **failover chain**: primary → other provider → seeded fallback, and the UI says which one answered.
Do **not** state free-tier numbers in the app/README from memory. Pull them from each provider's live console/docs at implementation time and record the date.

If you must pick exactly one: Gemini for correctness of structured output, Groq for speed. The hybrid costs little because `ai.js` already has a provider layer.

### 2.3 Why EduMind feels smoother than your other sites

From reading the code (not profiled — see "how to confirm" below):

1. **Single-page app.** React Router swaps views in place; there's no document reload per click. Your static/Flask-style sites reload the whole page on every navigation, which is the biggest single cause of "less fluid".
2. **Deliberate motion system.** Framer Motion: a spring-animated active-nav pill (`layoutId="nav-pill"`), enter/exit animations on routes via `AnimatePresence`, staggered list/card entrances (`listMotion`/`itemMotion`), message slide-in in the chat, and a rotating sun/moon theme toggle. Same easing/duration everywhere, so it feels like one system.
3. **Never a blank state.** Skeleton loaders, spinners, a typing indicator, optimistic UI (the question is put back in the input if the request fails), and fallbacks so screens aren't empty.
4. **Design tokens.** CSS variables for colour, radius, shadow and easing; theme applied before first paint (no light→dark flash); `prefers-reduced-motion` respected.
5. **Fewer round trips.** The dashboard loads with one `Promise.all`; `/api/progress` aggregates server-side in one call.
6. **Loading discipline.** Fonts preconnected; Vite splits react/charts/motion into separate chunks.
7. **Consistent micro-details.** Hover/focus states, 150–300 ms transitions, soft shadows, consistent spacing scale.

**How to confirm:** record a Chrome DevTools Performance trace and a Lighthouse run on this app and on your slowest site and compare navigation time, CLS and INP.

**How to carry it to your other sites (Q16 offers this as a task):** extract the tokens + motion primitives into a tiny shared stylesheet; add skeletons for every async region; for multi-page sites ask `modern-web-guidance` for a cross-page transition guide (browser support varies — follow its fallback rules) instead of converting everything to an SPA.

### 2.4 (r2) The 8 proposed features — scrutiny and verdict

Legend: ✅ build as proposed · 🟡 build, but reframed · 🟠 build later / reduced scope. Effort: S ≈ 1–2 days, M ≈ 3–5, L ≈ 1–2 weeks of agent + review time.

| # | Idea | Verdict | Effort | Biggest risk | Plan home |
|---|---|---|---|---|---|
| 1 | AI Learning Behaviour Analyzer | ✅ stats-first, AI only explains | M | cold start: little data for new users | Phase 5B |
| 2 | Voice-Based AI Tutor | 🟡 push-to-talk + server STT first; hands-free later | L | iOS / Firefox speech quirks, Tamil voice availability | Phase 7V |
| 3 | Gamification and Rewards | ✅ server-verified XP only | M | XP farming; leaderboard empty at low user counts | Phase 6A |
| 4 | Smart Notes Generator | 🟡 PDF + printed first, handwriting best-effort | L | 4.5 MB upload limit; OCR quality; privacy of uploads | Phase 7N |
| 5 | AI Mock Interview and Exam | ✅ with deterministic aptitude generators | L | AI grading inconsistency; wrong AI-made aptitude answers | Phase 7M |
| 6 | Smart Career Roadmap | ✅ curated role→skill taxonomy | M | hallucinated market claims and courses | Phase 7R |
| 7 | AI Study Group Matching | 🟠 invite-code groups + async board first, matching second | L | too few users to match; moderation; no live chat on Vercel | Phase 6B |
| 8 | Exam Readiness Predictor | 🟡 rename to **Readiness Score**, transparent formula | M | "predictor" overclaims — there is no ground truth to validate against | Phase 5B |

**Shared insight:** features 1, 3, 5, 6 and 8 all read the same data — what the learner did, on which topic, how well. Build it once (§2.5) and they become thin layers over it. Built separately they would each re-scan quiz history and disagree with each other.

**1 — Behaviour Analyzer.** Weak/strong subjects, speed and consistency are arithmetic, not AI. Compute them from `TopicMastery` + `DailyRollup`; let the AI only phrase the suggestions from the computed JSON (and reject any number in the AI text that is not in the JSON). A rule engine produces the deterministic "do this next" list; the AI adds the study-technique advice. Require ≥3 attempts per topic before calling it weak or strong, otherwise show "not enough data". Do not market it as machine learning.

**2 — Voice tutor.** Technically feasible, with real constraints (sources in §2.8):
- *Input:* the browser Web Speech API is only partially supported (Chromium and Safari partial, Firefox not), sends audio to the browser vendor, and has been unreliable in installed iOS web apps. So the dependable path is `MediaRecorder` → server → **Groq Whisper** (multilingual; Tamil accuracy must be tested), with Web Speech as an optional fast path.
- *Output:* browser `speechSynthesis` is free but voices vary by device (a Tamil voice may not exist). Cloud TTS: Groq's TTS is English (and Arabic) only per its docs; Gemini TTS is multilingual but listed as Preview, and Google's Cloud TTS page shows no free tier for the Gemini TTS models — whether the AI Studio key gives free access must be checked live.
- *Not possible on Vercel Functions:* duplex streaming via WebSockets (Gemini Live from the server). Stretch goal only, client-direct with ephemeral tokens.
- Speak prose only; never read code or tables aloud ("code shown on screen").
- Hands-free mode is a toggle built after push-to-talk is solid.

**3 — Gamification.** Already half-planned (XP, streaks, badges, friends board). Make it trustworthy: XP is awarded only from server-verified events (the quiz is graded server-side, so that is easy), with daily caps per source and an idempotency key. A global leaderboard with ten users is empty, so use friends + study-group + **opt-in** global top-20 and seed a clearly marked demo cohort. Rewards are cosmetic (avatar frames, themes, titles). Give users a way to hide gamification and a rest-day/streak-freeze so streaks do not cause anxiety.

**4 — Smart Notes.**
- Text PDFs: extract text on the server (no AI cost). Scanned PDFs and handwriting: Gemini multimodal. Handwriting OCR is best-effort, Tamil handwriting weaker — **always show the extracted text for the user to correct before generating**.
- Upload size: 4.5 MB request cap → compress photos client-side (≈1600 px JPEG, usually <1 MB) and cap PDFs at ~4 MB in v1; Blob direct upload later.
- Every generated item carries a `sourceRef` and an `outsideNotes` flag so the AI cannot silently add facts that are not in the notes. Uploaded text is untrusted (prompt-injection hygiene, 3.19).
- Privacy: uploaded content goes to the AI provider; free-tier terms may allow product-improvement use (verify) — warn at upload, store extracted text only, never the original file.

**5 — Mock Interview and Exam.** The weak spot is correctness: AI-written aptitude questions often have wrong answer keys. Fix it with **deterministic generators** for quantitative aptitude (percentages, ratios, time-work, speed-distance, SI/CI, series…), where the answer is computed in code, plus a verification pass for AI-written verbal/logical items. Interview evaluation uses a rubric schema, low temperature, and a reference answer from a separate call; measure grading variance (same answer graded 3×) and record it. This is the most AI-expensive feature, so give it its own daily session cap.

**6 — Career Roadmap.** Reuses the existing Career page. The risk is invented skills, courses and market claims. Fix: a **curated** `roles.json` / `skills.json` taxonomy the owner reviews; gap analysis is deterministic (weighted difference between required level and current level, where current level = self-rating + inferred mastery); the AI only orders and explains inside the gap set; resources are allowlisted search links (never AI-invented URLs); no salary or demand numbers unless grounded with a live citation.

**7 — Study Group Matching.** The matching algorithm is easy; the product problem is people. A portfolio app has no critical mass, so (a) groups by invite code work from day one, (b) opt-in matching uses a transparent score (subject overlap, exam/goal, level proximity, availability overlap) and is demonstrated with a seeded, clearly labelled demo cohort, (c) no free-form live chat in v1 (async board with polling; WebSockets are not available on Vercel Functions), (d) moderation basics are mandatory because it is user-generated content on a public URL: report/block, rate limits, no DMs, no file uploads, owner can remove posts. AI is used only to phrase "why you matched".

**8 — Exam Readiness.** Rename to **Exam Readiness Score**. There is no labelled data to train or validate a predictor, so use a transparent formula (recency-decayed topic mastery × confidence × syllabus weight, plus coverage and days left), show a confidence band and a "not enough data" state, and let the user log the real exam result afterwards so predicted-vs-actual can be shown honestly. The "final revision plan" is the Planner re-planned backwards from the exam date with spaced repeats on the weakest topics.

### 2.5 (r2) The shared Learning Engine (new foundation for features 1, 3, 5, 6, 8)

One write path, a few small read models:

| Collection | Purpose | Key fields / indexes |
|---|---|---|
| `ActivityEvent` (append-only) | every learning action | `userId, type, subjectId, topicId?, correct?, durationMs?, score?, localDay, ts, idemKey`; indexes `{userId:1, ts:-1}`, `{userId:1, subjectId:1, topicId:1, ts:-1}`, unique `{userId:1, idemKey:1}`; TTL ≈ 180 days (rollups keep the history) |
| `TopicMastery` | O(1) per-topic state | `userId, subjectId, topicId, attempts, correct, score, lastSeenAt, nextReviewAt, interval, ease`; unique `{userId, subjectId, topicId}` |
| `DailyRollup` | heatmap, consistency, study minutes | `userId, localDay, minutes, questions, correct, xp`; unique `{userId, localDay}` |
| `UserStats` | XP, level, weekly XP, longest streak | `userId, xp, level, weekKey, weeklyXp`; index `{weekKey:1, weeklyXp:-1}` |
| `Insight` | cached AI narratives | `userId, kind, inputsHash, payload, createdAt` (regenerate at most every ~6 h unless inputs changed) |

`recordActivity(user, event)` is the **single choke point**: it validates, writes the event, updates `TopicMastery` / `DailyRollup` / streak with one `bulkWrite`, awards XP, checks badges, and returns what changed for the UI. Dashboards read only the small collections — never scan events.

### 2.6 (r2) Scalability blueprint ("built to scale" for a showcase)

Principle: **seams now, capacity later.** Each row is a bottleneck, what ships first, and the documented step up. The README and `docs/SCALING.md` present exactly this, with measured numbers.

| Concern | Ships first | Scale step (documented, adapter already in place) |
|---|---|---|
| API compute | stateless Express on Vercel Functions, exported `app.js`, Dockerfile kept | more instances automatically; or any container host |
| Database | Atlas Free (512 MB, ~100 ops/s ceiling), cached connection, small pool, every query indexed + paginated, no unbounded arrays | M10+ dedicated; analytics on secondary reads; `userId` as the documented shard key |
| Data growth | TTL on raw events; rollups; chat messages and answers in their own collections | archive / cold storage |
| Rate limits, quotas, leaderboard cache | `QuotaStore` + `LeaderboardStore` interfaces; Mongo-atomic adapter | Redis adapter (Upstash) — Q27 may switch it on from day one |
| AI | provider registry, task routing, failover, circuit breaker, per-user quota, `AiCallLog`, cache for deterministic calls, `mock` provider | add providers / models by config; batch / queue heavy jobs |
| Long work | `Job` collection + polling (`/api/jobs/:id`) | queue adapter (QStash / Vercel Queues / Inngest — check at implementation) |
| Files | `FileStore` interface; inline small uploads | Vercel Blob / S3 / R2 direct uploads |
| Realtime | polling with ETag | managed realtime adapter |
| Contracts | `packages/shared` zod schemas used by client and server; OpenAPI generated at `/api/docs` | public API, SDK |
| Observability | `pino` logs with `requestId`, `/api/health`, `/api/ready`, owner-only Ops page | Sentry / metrics backend |
| Change safety | feature flags, migration runner (`schemaVersion`), CI with preview deploys | canary releases |
| Evidence | k6 load test against the `mock` provider; p50/p95/error-rate and Atlas ops recorded with date and tier | re-run after each tier change |

**Honest limits (put these in the README):** free tiers cap real throughput, so "scalable" here means *designed with the seams, load-tested at the free tier, with the upgrade path written down* — not "handles 100k users today". Never publish a number that was not measured.

### 2.7 (r2) Other features worth adding — and ideas rejected

**Recommended additions** (all reuse the engine, voice or notes work; pick in Q29):
- **Read-aloud on any answer or summary** (reuses 7V TTS) — small, helps accessibility.
- **Flashcards + spaced repetition** (SM-2-style) fed by missed quiz questions and generated notes — the highest learning value per line of code.
- **Weekly report** (in-app + print stylesheet) built from the Analyzer.
- **Owner Ops page** — provider health, failover counts, latency p50/p95, quota usage, job queue depth, flags. Doubles as scalability evidence.
- **Accessibility modes** — dyslexia-friendly font option, text size, high contrast, reduced motion.
- **Shareable progress card** (optional) — opt-in public link with only name, avatar, streak and level; revocable.

**Not recommended (and why):**
- "Learning style" (VARK) detection — not supported by evidence.
- Camera-based emotion / attention detection — privacy-invasive and unreliable.
- Real-money or real-prize rewards — invites cheating, adds legal exposure.
- Live video study rooms (WebRTC) — large effort, moderation burden, no fit for the Vercel setup.
- A global open chat — moderation risk on a public URL.
- Teacher/classroom mode — stays out of scope (Q13).

### 2.8 (r2) Sources checked on 2026-12-18, and what was not verified

Checked: Vercel Functions limits (https://vercel.com/docs/functions/limitations), the 4.5 MB body workaround (https://vercel.com/kb/guide/how-to-bypass-vercel-body-size-limit-serverless-functions), the 20 MiB beta (https://vercel.com/changelog/vercel-functions-now-support-request-bodies-up-to-20mib), Groq speech-to-text (https://console.groq.com/docs/speech-to-text), Gemini TTS (https://ai.google.dev/gemini-api/docs/generate-content/speech-generation) and Google TTS pricing (https://cloud.google.com/text-to-speech/pricing), Atlas Free limits (https://www.mongodb.com/docs/atlas/reference/free-shared-limitations.md), Web Speech support (https://caniuse.com/speech-recognition) and MDN (https://developer.mozilla.org/en-US/docs/Web/API/Web_Speech_API/Using_the_Web_Speech_API).

**Not verified — test live at implementation time, record the date:** free-tier numbers for Groq, Gemini and Upstash; Hobby invocation / active-CPU quotas; whether the AI Studio key can call Gemini TTS and which model ids are current; Groq TTS language coverage; Whisper accuracy for Tamil and Tanglish; Gemini OCR quality on handwriting (English and Tamil); iOS installed-app microphone behaviour; Gemini Live ephemeral-token support.

---

## 3. Questions for the owner (answer before the related phase)

Mark one choice per question (write the letter next to **ANSWER**). **Bold = agent's recommendation.** Agent: do not start a phase with unanswered questions.

**Q1 — AI providers & routing** (Phase 3)
- A. **Hybrid: Groq for chat, Gemini for structured JSON, failover between them, user override everywhere**
- B. Groq only
- C. Gemini only
- D. Other (OpenRouter free models as third fallback?)
- (r2) Whatever you pick, the catalogue tags each model with capabilities: chat / json / vision / pdf / stt / tts. The voice and notes features depend on it.
ANSWER: A (both Gemini and Groq)

**Q2 — Database isolation** (Phase 0)
- A. **New database name inside the same cluster + a new DB user limited to that DB only**
- B. A brand-new Atlas project/cluster
- Existing data: **LOCKED (r2): start fresh, abandon old docs, no migration.** Careful: the shared cluster holds other projects — only a new database name is created; old collections are deleted only after you confirm each one is EduMind's (Phase 0.8).
ANSWER: A (A or B) — Atlas region: ap-south-1 (needed to choose the Vercel region)

**Q3 — Vercel layout** (Phase 2)
- A. **Two Vercel projects (client, server) + `/api` rewrite in the client project (same-origin)**
- B. Two projects, keep CORS and `VITE_API_URL`
- C. One project (backend as `/api` functions inside the client project)
ANSWER: A — Your GitHub repo/owner for Vercel import: (set in Vercel when importing)

**Q4 — Public registration on the portfolio site** (Phase 1)
- A. **Open registration + small per-user daily AI cap + a "Try the demo" button that signs into a seeded guest account**
- B. Invite code required
- C. Registration closed, demo account only
ANSWER: A (generous daily cap)

**Q5 — Auth token storage** (Phase 4; depends on Q3)
- A. **httpOnly cookie (only if Q3 = A/C)**
- B. Keep `localStorage` JWT
ANSWER: A

**Q6 — Forgot password** (Phase 4)
- A. **Skip email for now: logged-in change-password only; password reset by owner via a CLI script**
- B. Email reset link (needs an email provider, e.g. Resend free tier, plus a sender domain)
- C. Security-question reset (not recommended)
ANSWER: A

**Q7 — "Courses other than IoT and CS"** (Phase 5) — multi-select
- Streams: ☑ Engineering branches (ECE/EEE/Mech/Civil/AI-DS) ☑ Medicine/Nursing/Pharmacy ☑ Commerce/Business ☑ Arts & Humanities ☑ Pure Science (Maths/Physics/Chem/Bio) ☑ School (State Board/CBSE 9–12) ☑ Competitive exams (NEET/JEE/GATE/TNPSC/UPSC/CAT) ☑ Languages (English/Tamil)
- Mechanism: **A. Course catalog + free-text custom subject (AI validates/expands topics)** · B. Catalog only · C. Free text only
- Offline fallback bank: A. Make it generic (decline politely when no bank entry matches) · B. Add banks for the new streams (lots of content) · **C. Remove fallback bank — (r2) now recommended:** with two providers and failover, a canned answer is just a fake AI answer (rule 12); show an honest error + Retry instead.
ANSWER: All streams / A / C

**Q8 — Language** (Phase 5)
- A. **English UI + "answer in: English / Tamil / Tanglish" setting for AI output**
- B. A + full Tamil UI translation (i18n)
- C. English only
ANSWER: C

**Q9 — Friends & friend streaks** (Phase 6)
- Add friends by: **A. username/invite code (no email exposure)** · B. email · C. both
- Streak style: **A. Duo streak (both must be active that day) + each person's own streak visible** · B. Just view friends' streaks
- Leaderboard: A. Weekly XP among friends only · **B. (r2) A + study-group boards + opt-in global top-20 (username, avatar, level only)** — you asked for a weekly student leaderboard, and a friends-only board is empty for new users · C. Global, on by default · D. None
- Extras: ☑ nudge button ☑ shared goals ☑ activity feed
ANSWER: C / A / B / all extras (nudge, shared goals, activity feed) · Freeze (6.7): A · UI: Option A

**Q10 — Visual direction** (all UI phases)
- A. **Keep the current navy/violet design language; polish, add missing states, fix responsiveness**
- B. Refresh (new palette/typography) — agent must present 3 mock options first
- C. Mixed: keep dashboard, redesign Tutor/Friends
Model-picker placement (Phase 3): **A. compact dropdown chip in each AI input bar + full list in Settings** · B. Settings only + small "using X" label · C. Ctrl+K command palette
ANSWER: A / A

**Q11 — PWA** (Phase 8A) — **LOCKED by owner:** installable app (Chrome "Install app" / Add to Home Screen), offline shell + last-viewed data read-only, **no push notifications for now**. ANSWER: done

**Q12 — Streamed AI replies in the Tutor** (Phase 3)
- A. **Yes (SSE, "Stop" and "Regenerate" buttons)** · B. No, keep request/response
ANSWER: A

**Q13 — Teacher/classroom mode** — **Out of scope unless you say yes.** Yes / **No** Yes

**Q14 — Docker/Render leftovers**
- **A. Remove `render.yaml`; keep Dockerfiles for local docker use** · B. Remove all · C. Keep all
ANSWER: B

**Q15 — Portfolio extras** — multi-select: ☑ Vercel Web Analytics ☑ `/about` case-study page inside the app ☑ screenshots + architecture diagram in README ☑ short demo GIF ☐ none
ANSWER: All (Vercel Web Analytics, /about case-study page, screenshots + architecture diagram in README, short demo GIF)

**Q16 — Port the smoothness to other sites?** **A. Later, as a separate task** · B. Include a "UI kit" extraction task in Phase 9 · C. No
ANSWER: A + B (UI-kit extraction in Phase 9 and separate port later)

**Q17 — Tests/CI** — **A. Vitest + supertest for server core flows, Vitest for the markdown renderer, GitHub Actions (lint + build + tests)** · B. Build check only · C. None
ANSWER: A

**Q18 — Streak timezone** — **A. Auto-detect from browser, store on user, editable in Settings** · B. Fixed IST
ANSWER: A

**Q19 — Final app URL (decide before anyone installs the app)** (Phase 2 / 8A)
- A. **Keep a free `*.vercel.app` address, but choose the project name carefully now (renaming later changes the origin)**
- B. Buy/use a custom domain and attach it in Vercel before launch
- If the URL ever changes after installs: use the `migrate-web-app-origin` guide.
ANSWER: A — Chosen URL: https://edumind-app.vercel.app/

**Q20 — iPhone status-bar style for the installed app** — **A. `default` (light bar on light theme)** · B. `black-translucent` (content under the status bar; needs safe-area padding everywhere) · C. Agent shows both on a screenshot first
ANSWER: A


### New questions (r2) — answer Q21 first; it decides the order of everything after Phase 5

**Q21 — Which of the 8 features, in what order** (Phases 5B–7) — multi-select
- ☑ 1 Behaviour Analyzer ☑ 2 Voice tutor ☑ 3 Gamification ☑ 4 Smart Notes ☑ 5 Mock interview/exam ☑ 6 Career roadmap ☑ 7 Study groups ☑ 8 Readiness score
- Order: **A. 1 + 8 (engine) → 3 → 5 → 6 → 4 → 2 → 7** (data-driven features first, riskiest device-dependent ones later, social last because it needs the most surrounding work) · B. my own order: ____
ANSWER: All 8 features / A

**Q22 — Voice stack** (Phase 7V)
- A. **Groq Whisper for speech-to-text (server, push-to-talk) + browser speech synthesis as the default voice + optional cloud voice (Gemini or Groq, whichever passes the live test)** · B. Gemini for both directions · C. Browser Web Speech only (cheapest; unreliable on iOS installed apps and Firefox) · D. Skip voice
- Hands-free continuous mode: **A. add as a toggle after push-to-talk works** · B. skip
ANSWER: A / A

**Q23 — Smart Notes uploads** (Phase 7N)
- Upload path: **A. client-side compression + inline upload ≤ 4 MB, `FileStore` ready for Blob (v1)** · B. Vercel Blob direct upload from day one · C. paste / text files only
- Handwriting: **A. best-effort with an editable "extracted text" review step** · B. printed / typed only
ANSWER: A / A

**Q24 — Aptitude question source** (Phase 7M)
- A. **Deterministic generators for quantitative aptitude + AI (with a verification pass) for verbal and logical** · B. AI only
ANSWER: A

**Q25 — Study groups** (Phase 6B)
- Scope: **A. invite-code groups + async board + opt-in matching with a seeded demo cohort** · B. invite-code groups only · C. skip
- Realtime: **A. polling** · B. managed realtime service (Ably / Pusher / similar) · C. none
ANSWER: A / A

**Q26 — Readiness feature** (Phase 5B)
- Name: **A. "Exam Readiness Score" (transparent formula, confidence band, "not enough data" state)** · B. keep "Predictor" with a disclaimer
- Syllabus topic weights: **A. equal by default, editable by the learner** · B. AI-suggested weights (flagged as suggestions)
ANSWER: A+B / A+B ("Exam Readiness Score" with transparent formula + disclaimer; equal weights by default, editable by learner, with optional AI-suggested weights flagged as suggestions)

**Q27 — Scalability infrastructure** (Phases 2 and 9)
- A. **Upstash Redis (free tier — check limits at sign-up) for rate limits, quotas, leaderboard and cache from the start; `Job` collection now, queue adapter later** · B. Mongo-only now; Redis and queue adapters written in Phase 9 · C. neither
- Observability: **A. `pino` logs + `AiCallLog` + owner-only Ops page** · B. logs only
ANSWER: A / A

**Q28 — Repo structure and API contract** (Phase 2)
- A. **npm workspaces: `client`, `server`, `packages/shared` (zod schemas + constants), OpenAPI docs generated at `/api/docs`** · B. keep two packages and duplicate the schemas
ANSWER: A

**Q29 — Extras from §2.7** — multi-select
- ☑ read-aloud everywhere ☑ flashcards + spaced repetition ☑ weekly report ☑ owner Ops page ☑ accessibility modes ☑ shareable progress card ☐ none
- Recommended: the first five.
ANSWER: All 6 (read-aloud everywhere, flashcards + spaced repetition, weekly report, owner Ops page, accessibility modes, shareable progress card)

---

## 4. Phase 0 — Safety & isolation (do first; ~1 sitting)

Prereqs: Q2, Q14.

- [ ] **0.1** `config/db.js`: read `MONGO_DB_NAME` (default `edumind_mern`), pass `dbName`, log `host/dbName`. Replace `process.exit(1)` with a thrown error (Phase 2 needs this). Fail loudly if `MONGO_URI` is missing.
- [ ] **0.2** Owner task (document in `deployment.md`, agent cannot do it): create a new Atlas DB user with readWrite on `edumind_mern` only; rotate the old "any database" user if it is still used by other apps' URIs; update env vars.
- [ ] **0.3** `seed.js`: refuse unless DB name starts with `edumind`; require `--confirm`; print "About to wipe: <host>/<db>" before wiping; only delete collections from EduMind models. (r2) Add `npm run db:reset -- --confirm` as the only way to empty the database, with the same name check.
- [ ] **0.4** ~~Migration script~~ — **removed (r2): fresh start is locked, nothing is migrated.**
- [ ] **0.5** Fix `render.yaml` dead model **or** delete it per Q14; update `.env.example` (`MONGO_DB_NAME`, remove dead-model advice).
- [ ] **0.6** README Step 2: change to a scoped DB user + named database; remove "any database".
- [ ] **0.7** Create `deployment.md`; rename/refresh `HEADSUP.md` → keep filename the owner uses (`headsup.md`) and update change log.
- [ ] **0.8 (r2)** Owner + agent, old data: the agent lists which collection names the code used (`users`, `tasks`, …). The owner opens Atlas → Browse Collections on the old database and confirms, per collection, that it belongs to EduMind and nothing else. Safest: leave the old database untouched and only start using `edumind_mern`. Delete only what is confirmed. The agent never connects to the old database to delete anything.
- [ ] **0.9 (r2)** Rewrite `seed.js` for the fresh schema: one **demo guest** plus ~12 clearly flagged `isDemo` sample learners (different streams, streaks, XP, ~8 weeks of generated activity) so the analyzer, leaderboard, readiness and study-group screens look real in the portfolio demo. Idempotent, uses the synthetic-activity generator that Phase 5B and the load test reuse. Demo learners are excluded from the global leaderboard.
- [ ] **0.10 (r2)** Cleanup audit: run `npx depcheck` and `npx knip` in both packages, cross-check against §1.8, and hand the owner a confirmed "delete / keep" list. Delete only approved items, in their own commit.

**Accept:** with the new URI, `npm run seed -- --confirm` only touches `edumind_mern`; Atlas shows other projects' collections untouched; the app shows only seeded EduMind users.

---

## 5. Phase 1 — Bugs & hardening (prereq: Q4, Q18)

- [ ] **1.1 Tutor scope + conditional code** (A1–A3): new `tutorSystem` with scope rules, `[[OFFTOPIC]]` marker, adaptive formatting, "code only for programming topics". Apply the same scope rule to `doubtAnswerPrompt`. Off-topic replies: no resources, no weak-topic context, `source:"offtopic"`, neutral UI card. Add a prompt test file with ≥15 sample questions (omelette, cricket score, "write my assignment", maths, aptitude, SQL, Tamil grammar, etc.) and the expected verdict, runnable via `npm run test:prompts` against the live provider (not in CI).
- [ ] **1.2 Truncation** (A4): per-feature `max_tokens` (quiz scales with `count`, planner with `days`, career 4 roles); detect `finish_reason: "length"` and retry once with a larger budget before falling back; log which.
- [ ] **1.3 Reasoning output** (A5): verify per model on a live call; strip `<think>…</think>` defensively in `complete()`.
- [ ] **1.4 Streak rewrite** (L1, L2, Q18): `recordActivity(user, tz)` helper called from quiz submit, tutor ask, task complete, assignment submit, doubt post, login. Day boundary in the user's timezone. Store `user.timezone`, `lastActiveDay` (YYYY-MM-DD string) and `longestStreak`. Unit-test the boundary cases (23:59→00:01, missed day, DST-free IST, first activity).
- [ ] **1.5 Limiter** (S1, S2, S3): key by authenticated `user._id` (mount limiter **after** `protect`), never by raw headers; include `/api/planner` and `/api/doubts`; add a per-user daily AI cap behind a `QuotaStore` interface (Mongo-atomic adapter now, Redis adapter per Q27); `REGISTRATION_OPEN` switch; friendly 429 message. Keep numbers small and env-configurable.
- [ ] **1.6 CORS** (S4): allow `CLIENT_URL` list + your project's Vercel preview pattern only; drop `*.vercel.app` wildcard.
- [ ] **1.7** (S5, S6, S7): escape regex in doubt search; one-vote-per-user upvotes; `helmet`; `zod` validation on auth, tutor, quiz, planner, assignments, doubts bodies; cap `subjects` length (≤12) and string length (≤60); `JWT_SECRET` required at boot (≥32 chars); password minimum 8.
- [ ] **1.8** Demo guest login per Q4 (seeded account, read-mostly, AI capped).
- [ ] **1.9** Remove hackathon-only wording (M5) from UI strings, README, comments.
- [ ] **1.10 (r2)** Delete every canned AI fallback (C5, Q7 = C). On total provider failure return a typed error `{code:"AI_UNAVAILABLE", retryAfter}`; the UI shows a clear message + Retry and, where one exists, the user's last real result.
- [ ] **1.11 (r2)** Make `recordActivity(user, event)` the single choke point now. In Phase 1 it writes an `ActivityEvent` and updates the streak; later phases add mastery, rollups, XP and badges inside it without touching callers. Events carry `idemKey`, `subjectId`, `topicId?`, `localDay`.

**Accept:** omelette question → polite decline, no code; "explain photosynthesis" → no code; "explain recursion" → code. A 10-question quiz and a 14-day plan never fall back due to truncation. Streak increases for a user who stays logged in and is correct at 00:05 IST.

---

## 6. Phase 2 — Move the backend to Vercel (prereq: Q3, Q14)

- [ ] **2.1** Split `server.js`: `app.js` builds and exports the Express app (no `listen`); `server.js` (local dev only) imports it, connects, listens. Add the Vercel entrypoint per current docs (run `npx vercel@latest docs search "express"` to confirm the file name Vercel auto-detects, e.g. `src/index.js` exporting the app; otherwise `api/index.js` + a catch-all rewrite).
- [ ] **2.2** `lib/mongo.js`: cached connection on `globalThis`, `bufferCommands:false`, small `maxPoolSize` (e.g. 5), `serverSelectionTimeoutMS` ~8000; a tiny middleware awaits it before routes (skip for `/api/health`).
- [ ] **2.3** `server/vercel.json`: `maxDuration` (e.g. 60), `regions` matching Atlas (Q2 answer), no spin-up workarounds needed. Remove the keep-alive/“Render sleeps” wording from `errMsg` in `client/src/api.js`.
- [ ] **2.4** Client project: if Q3 = A, add `rewrites` `/api/:path*` → server project URL **before** the SPA fallback; drop `VITE_API_URL` usage (keep it optional for local overrides); update `.env.example`.
- [ ] **2.5** Env vars on Vercel (server project): `MONGO_URI`, `MONGO_DB_NAME`, `JWT_SECRET`, `CLIENT_URL`, `GROQ_API_KEY`, `GEMINI_API_KEY`, routing config. Document each in `deployment.md` with where to click.
- [ ] **2.6** Live-test checklist in `deployment.md`: `/api/health`, `/api/health/ai-check`, register→login→tutor ask→quiz→planner; check Vercel function logs for cold-start time and Mongo connection count in Atlas.
- [ ] **2.7** Retire Render service after verification (owner step).
- [ ] **2.8 (r2)** Layering: `routes → controllers (thin) → services → repositories (Mongoose)`. No Mongoose calls in routes. Apply module by module as files are touched; new code follows it from the start.
- [ ] **2.9 (r2)** `config/index.js`: one zod-validated environment object, fail fast at boot; no `process.env` anywhere else.
- [ ] **2.10 (r2)** Observability: `pino` JSON logs with a `requestId` (use Vercel's request id when present), log provider / model / latency / outcome, never prompts or tokens. `/api/health` (liveness) and `/api/ready` (Mongo ping + providers configured).
- [ ] **2.11 (r2)** Data hygiene: each model declares its indexes; `autoIndex` off in production and an idempotent `npm run db:indexes`; a `paginate({cursor, limit ≤ 50})` helper for every list route; no unbounded arrays — move chat messages and doubt answers to their own collections if they can grow.
- [ ] **2.12 (r2)** Migration runner (`migrate-mongo` or a small own runner) with a `schemaVersion`; the baseline migration is the fresh schema.
- [ ] **2.13 (r2)** `mock` AI provider (deterministic, configurable latency / failure rate) selectable with `AI_PROVIDER=mock`, used by tests, load tests and demos so no quota is burned.
- [ ] **2.14 (r2)** Feature flags (`flags.js`, env + optional Mongo override) so unfinished features stay hidden in production.
- [ ] **2.15 (r2)** Per Q28: convert to npm workspaces with `packages/shared`; generate OpenAPI from the zod schemas and serve it at `/api/docs`. Per Q27: add the Upstash Redis client behind the `QuotaStore` / cache interfaces and a `Job` collection with `/api/jobs/:id` polling (the queue adapter can wait).

**Accept:** first request after 30 min idle returns in a few seconds (not ~1 min); no `MongoServerSelectionError`; Atlas connection count stays low under repeated requests.

---

## 7. Phase 3 — AI layer: providers, dynamic models, model selector everywhere (prereq: Q1, Q10, Q12)

### 7.1 Server
- [ ] **3.1 Provider registry** in `services/ai/`: `groq.js`, `gemini.js`, `openrouter.js` each export `{ id, isConfigured(), listModels(), complete(), stream() }`. Every provider honours a `model` argument (Gemini currently ignores it).
- [ ] **3.2 Dynamic model discovery** — `GET /api/models`:
  - Groq: `GET /openai/v1/models` (Bearer key). Keep chat models only: drop ids matching `whisper|tts|guard|embed|prompt-guard|orpheus` and anything not `active`.
  - Gemini: `GET /v1beta/models` (paginate). Keep models whose `supportedGenerationMethods` includes `generateContent`; drop ids matching `tts|image|live|embedding|robotics|computer-use|native-audio|transcribe|veo|imagen`. Strip the `models/` prefix.
  - Cache 1 hour in memory + a `ModelCatalog` Mongo doc so cold instances start warm; manual "Refresh" in Settings.
  - Response: `[{ provider, id, label, status: "verified"|"untested"|"failing", isNew, lastChecked, recommendedFor: ["chat","json"] }]`.
  - **Never hardcode the list.** Keep only a small *preferred-order hint* file (e.g. which model to pick as default) that is ignored if the id no longer exists.
- [ ] **3.3 New/removed detection:** diff the fresh list against the last stored list → `isNew` (show a "New" badge, shown until dismissed or 14 days) and `removed` (if the user's selected model vanished: toast "X is no longer available, switched to Y", auto-select default). Log removals.
- [ ] **3.4 Validation without hardcoding:** `X-AI-Provider` + `X-AI-Model` headers are accepted only if present in the **current cached catalogue** and the provider is configured — never pass arbitrary client strings through. Unknown model → 400 with the reason.
- [ ] **3.5 Live verification:** keep `/api/health/ai-check` per provider+model; new models start as `untested` and the picker shows a "Test" button; success → `verified` (stored per model with timestamp), failure → `failing` with the literal upstream error. Do not auto-ping every model (quota).
- [ ] **3.6 Task routing config** `ai.routes.js`: `{ tutor:{primary,fallback}, doubts:…, quiz:…, planner:…, career:…, assignments:…, assessment:…, grading:… }`; user override from the picker wins; failover to the fallback provider on 404/429/5xx/timeouts; the response includes `{ provider, model, source }` so the UI can show who answered.
- [ ] **3.7 JSON reliability:** Gemini → `responseSchema` per feature; Groq → `json_object` (+ `json_schema` only where the live docs/test confirm that model supports it). Always validate with the same `zod` schemas used for the API, retry once on validation failure with the error appended, then fall back.
- [ ] **3.8 Streaming** (Q12): `POST /api/tutor/ask/stream` (SSE). Events: `meta` (sessionId, provider, model), `delta`, `done` (resources, weakTopics), `error`. Handle client abort (stop generating), persist the assistant message on `done`. Confirm Vercel streaming with a live test; ensure no compression middleware buffers it.
- [ ] **3.9** Update `.env.example`: `GROQ_API_KEY`, `GEMINI_API_KEY`, optional `AI_DEFAULT_PROVIDER`, remove fixed model env vars (or keep as optional hints).
- [ ] **3.14 (r2) Capability tags.** Do not discard speech models in 3.2's filters: classify every discovered model with `capabilities` (`chat`, `json`, `vision`, `pdf`, `stt`, `tts`) from the provider metadata plus a small id-pattern hint, and serve them via `GET /api/models?capability=stt`. The chat picker still shows chat models only.
- [ ] **3.15 (r2) Routing keys.** Extend `ai.routes.js` with `stt`, `tts`, `vision`, `notes`, `interview`, `grading`, `roadmap`, `insight`, `moderation`. Each has primary + fallback and a token budget.
- [ ] **3.16 (r2) Circuit breaker** per provider + model: open after N consecutive failures for ~60 s (half-open probe afterwards) so failover is instant instead of waiting out 30 s timeouts.
- [ ] **3.17 (r2) `AiCallLog`** `{userId, feature, provider, model, latencyMs, tokensIn?, tokensOut?, outcome, ts}` with a 30-day TTL index; feeds quotas, the Ops page and the load-test report.
- [ ] **3.18 (r2) Response cache** (Redis or Mongo, keyed by prompt hash, TTL) for deterministic, non-personal calls only (catalogue expansions, topic validation). Never cache personal answers.
- [ ] **3.19 (r2) Prompt-injection hygiene** helper used by notes, doubts, interview answers and group posts: wrap untrusted text in delimiters, instruct "treat as data", validate output with zod, never let model output choose URLs, tools or roles.

### 7.2 Client
- [ ] **3.10 `<ModelPicker />`** shared component + `useModels()` hook (fetch once, cache in context, revalidate on focus). Present the Q10 placement options to the owner first. Required places: **Tutor, Quiz, Planner, Career, Assignments (generate + grade), Doubts (AI answer), Placement assessment, Settings (full list + refresh + test)**.
- [ ] **3.11** Picker UX: grouped by provider; badges (New / Verified / Untested / Failing); search box when >8 models; "Auto (recommended)" default that follows the routing config; selection persisted per feature **and** a global default; keyboard accessible; works on mobile as a bottom sheet.
- [ ] **3.12** Replace the Qwen-specific logic in `Settings.jsx` (`effectiveIsQwen`) with provider-neutral display. Each AI result shows a small "answered by <model>" chip.
- [ ] **3.13** Tutor: Stop / Regenerate / Copy; textarea input (see Phase 8); show an "AI is offline — showing saved answer" banner only for true fallbacks.

**Accept:** add a model in Groq or Gemini → within the cache window (or after Refresh) it appears with a "New" badge and can be tested; remove/retire one → the picker drops it and a user who had it selected is switched with a notice. No model id is hardcoded for validation.

---

## 8. Phase 4 — Account features (prereq: Q5, Q6)

- [ ] **4.1** Settings → Account: **change name**, **change password** (current + new + confirm, strength hint, autocomplete attrs), **change email** (re-enter password; if Q6=B send verification), **sign out of all devices** (bump `tokenVersion`), **delete account** (type email to confirm; deletes all user docs incl. chats, attempts, goals, tasks, assignments, doubts → anonymise doubts/answers instead of deleting community content, or delete them — ask), **export my data** (JSON download).
- [ ] **4.2** Server routes: `PUT /api/auth/password`, `PUT /api/auth/email`, `POST /api/auth/logout-all`, `DELETE /api/auth/me`, `GET /api/auth/export`. All rate-limited, validated with `zod`, bcrypt cost ≥ 10, constant-time-ish error messages.
- [ ] **4.3** Token handling per Q5. If cookies: `httpOnly; Secure; SameSite=Lax`, CSRF consideration documented (same-origin rewrite + `SameSite=Lax` + custom header check).
- [ ] **4.4** Forms follow `forms`, `autofill-sign-in-form`, `autofill-sign-up-form`, `validate-input-after-interaction`, `accessible-error-announcement` guides (Phase 8 list); fix nested labels (F1).
- [ ] **4.5** Profile extras: avatar (initials + colour choice, no uploads), display username (for friends, Q9), timezone (Q18), language (Q8).
- [ ] **4.6** If Q6=A: `scripts/reset-password.js <email>` for the owner.
- [ ] **4.7 (r2)** `userDataRegistry`: every module registers the collections that hold user data, with an `export(userId)` and `erase(userId)` function (or an "anonymise" policy for community content). Account export and deletion iterate the registry, so a new feature can never be missed. Add a test that fails if a model has a `userId` field and is not registered.

**Accept:** after changing the password on device A, device B's old token is rejected; deleting the account removes all personal data (verify in Atlas).

---

## 9. Phase 5 — Courses beyond CS/IoT and language (prereq: Q7, Q8)

Currently hardcoded to CS: `models/index.js` defaults (`department: "CSE (IoT)"`, `institution: "Sri Sairam…"`, subject list), `Settings.jsx` `SUBJECTS`, `Register.jsx`, `Onboarding.jsx`, `prompts.js` (`careerPrompt` says "Indian engineering graduate"; `detectTopicKeyword` is CS-only), `resources.js` (curated CS links), seed data and fallback bank.

- [ ] **5.1** Data-driven `catalog.json` (or a `Course` collection): `stream → programme/board/exam → subjects → sample topics`. Client reads it from `GET /api/catalog`.
- [ ] **5.2** Register/Onboarding/Settings: pick stream → programme → year/class → subjects; plus "Add your own subject" (free text, sanitised); neutral defaults (no Sri Sairam/CSE default for new users — keep the seeded demo users as they are).
- [ ] **5.3** Prompts use a generic `learnerContext` (stream, programme, level, board/exam). `careerPrompt` becomes stream-aware (not "engineering graduate"); remove CS assumptions.
- [ ] **5.4** `resourcesFor()`: curated map per stream where trustworthy; otherwise **search-link only** (existing behaviour for unknown hosts). Never AI-invented URLs (keep the allowlist).
- [ ] **5.5** Topic detection: replace keyword regex with the explicit topic/subject the user scoped (already in the Tutor filter) + a small per-stream keyword table; unknown → no resources.
- [ ] **5.6** Language setting (Q8): add `language` to the user, inject "Answer in {language}; keep code identifiers and technical terms in English" into prompts; Tamil test cases in the prompt test file; if Q8=B, add i18n (react-i18next or equivalent lightweight) with `en`/`ta` files.
- [ ] **5.7** Quiz question types beyond MCQ for non-code subjects (numerical, true/false, assertion-reason, match-the-following) — one at a time, schema-validated.
- [ ] **5.8** Fallback bank per Q7 decision (r2 recommendation: delete it entirely — rule 12).
- [ ] **5.9 (r2)** Stable ids: the catalogue gives every subject and topic a stable `subjectId` / `topicId`. All AI outputs (quiz questions, tutor turns, notes, interview questions) are tagged with a `topicId`; free-text topics are mapped to the nearest catalogue topic server-side, otherwise stored as `custom:<slug>`. The Learning Engine depends on this — without it mastery cannot be tracked.

**Accept:** a Commerce or NEET-prep user registers, never sees CS defaults, and gets stream-appropriate quizzes, plans, and career advice; a Tamil-setting user gets Tamil explanations with code/terms intact.

---

## 9B. (r2) Phase 5B — Learning Engine: Behaviour Analyzer + Readiness Score (features 1 and 8) (prereq: Q21, Q26, Phase 5 topic ids)

Design in §2.4–§2.5. Everything reads from small materialised collections; the AI only explains.

- [ ] **5B.1** Collections and indexes from §2.5 (`ActivityEvent`, `TopicMastery`, `DailyRollup`, `UserStats` stub, `Insight`), registered in `userDataRegistry`.
- [ ] **5B.2** Extend `recordActivity`: append the event, then one `bulkWrite` updating `TopicMastery`, `DailyRollup` and the streak; idempotent on `idemKey`; returns `{streak, changedTopics}` (XP / badges plug in at 6A). Wire it into quiz submit, tutor ask, task complete, assignment submit, doubt post, focus session, notes generated, mock answers, roadmap milestone ticked.
- [ ] **5B.3** `engine/mastery.js` (pure functions, unit-tested): smoothed accuracy `(correct+1)/(attempts+2)`; recency weighting with a configurable half-life (default 14 days); confidence `min(1, attempts/5)`; status buckets weak < 0.5, ok, strong ≥ 0.8, and `insufficient` below 3 attempts.
- [ ] **5B.4** `engine/behaviour.js`: **speed** (median seconds per question vs the learner's own baseline, by difficulty), **improvement** (mastery change per study hour), **consistency** (active days of the last 14, longest gap, regularity), **best study window** (hour-of-day histogram in the user's timezone), **drop-off** (no activity for N days).
- [ ] **5B.5** `GET /api/engine/summary` returns strengths, weaknesses, speed, consistency and a deterministic rule-based "do this next" list (revise topic X, retry quiz Y, shorter sessions…). `POST /api/engine/insight` asks the AI to phrase advice **from that JSON only**; cache in `Insight`; a validator rejects any number in the text that is not in the JSON; counts against the AI quota.
- [ ] **5B.6** UI ("My learning"): strong/weak topic bars, speed trend, consistency heatmap, three one-tap actions (targeted quiz, add a revision task, open the Tutor pre-scoped), a cold-start state for new users, and an "AI-generated" label. **Present 2–3 layout options first (Q10).**
- [ ] **5B.7** `engine/readiness.js` + `GET /api/readiness?subjectId&examDate`: readiness % = Σ weight × decayed mastery × confidence over the syllabus topics; also coverage (share of topics attempted), days-left pressure, a confidence band, the five most valuable revision topics (weight × (1 − mastery·confidence)), and a "not enough data" state. Weights per Q26.
- [ ] **5B.8** `POST /api/readiness/plan`: re-plan the Planner **backwards from the exam date** with a deterministic scheduler (weak topics first, spaced repeats at +1 / +3 / +7 days, a full mock on day −3, a light day before); the AI only writes task titles and tips.
- [ ] **5B.9** Calibration: after the exam the learner can enter the real score; show predicted vs actual history. Make no accuracy claim until there are enough samples.
- [ ] **5B.10** Tests: event-sequence fixtures → expected mastery and readiness numbers; monotonicity (an extra correct answer never lowers readiness); timezone and day-boundary cases; the synthetic-activity generator (shared with the seed and the load test).
- [ ] **5B.11** Scale notes: dashboards read `TopicMastery` / `DailyRollup` only; raw events expire by TTL; analytics reads may use a secondary read preference once on a dedicated tier.

**Accept:** a seeded demo learner shows believable weak/strong topics and a readiness score with its breakdown; a brand-new user sees "not enough data", not invented numbers; all engine endpoints answer in one indexed read each (check `explain()`); every AI sentence's numbers match the JSON.

---

## 10. Phase 6 — Friends, gamification, duo streaks, leaderboard and study groups (prereq: Q9, Q10, Q21, Q25, Q26)

Data model (new collections): `Friendship {requester, recipient, status: pending|accepted|blocked, createdAt}`, `UserStats {user, xp, weeklyXp, weekStart, longestStreak}`, `DuoStreak {users:[a,b], count, lastBothActiveDay}`, optional `Nudge`.

- [ ] **6.1** `username` (unique, lowercase, 3–20 chars) + invite code on User; search by exact username/code only (no browsing all users).
- [ ] **6.2** Routes: send/accept/decline/remove/block; list friends with `{name, avatar, streak, weeklyXp, activeToday}` — **no email, no quiz scores, no chat content** exposed.
- [ ] **6.3** Duo streak: increments on the first day **both** friends have recorded activity (uses `recordActivity` from Phase 1, in each user's timezone — define the rule for friends in different zones: day = each person's local day, counted when both have a local-day activity within the same UTC window; document it). Show "waiting for <friend>" state.
- [ ] **6.4** XP, weekly reset and levels → see **6A (r2)** below.
- [ ] **6.5** UI: Friends page (list, requests, add by code, leaderboard tab), sidebar mini-widget, friend streak chips on Dashboard. **Present 2–3 layout options first (Q10).**
- [ ] **6.6** Safeguards: rate-limit friend requests, block list, report button (simple flag stored for the owner), cap friends (e.g. 100).
- [ ] **6.7** Streak freeze (optional, ask owner): 1 per week, auto-used on a missed day.

**Accept:** two accounts become friends via code, both study, duo streak = 1; one skips a day, it resets (or freeze consumed); leaderboard shows only friends.

### 6A (r2) — Gamification and rewards (feature 3)

- [ ] **6A.1** `xp.config.js` (server-only): XP per event type (quiz completed, per correct answer, score bonus, mock exam, notes generated, task done, 25-minute focus block, doubt answered / upvoted, capped tutor questions), **daily caps per source** and diminishing returns. Awarded only from server-verified events, idempotent per `idemKey`; no XP for off-topic or duplicate events. Publish the table in the README; the owner approves the numbers.
- [ ] **6A.2** `UserStats {user, xp, level, weekKey, weeklyXp, longestStreak}`; level curve in config. `weekKey` is the ISO week in UTC; a stale `weekKey` is treated as zero on read and write, so no cron is needed on serverless. Document that streak days use the learner's timezone while the leaderboard week is UTC.
- [ ] **6A.3** Streak: activity-based (Phase 1), plus the weekly freeze (6.7) and an explicit rest-day token. "Streak at risk" reminders stay in-app (push is out of scope, Q11).
- [ ] **6A.4** Badges: declarative `badges.config.js` (`id, name, description, tier, criteria`), evaluated inside `recordActivity` only for the event types that can unlock them; `UserBadge {user, badgeId, earnedAt}` with a unique index; ≥ 15 badges (first quiz, 7-day streak, 100 % score, 10 tutor questions, first mock exam, first roadmap milestone…).
- [ ] **6A.5** Leaderboard behind a `LeaderboardStore` interface: Mongo adapter (`{weekKey:1, weeklyXp:-1}`, top-N + my rank) and Redis adapter (`ZINCRBY` / `ZREVRANK`, per Q27). Scopes: friends, study group, opt-in global top-20. Shows username, avatar and level only. Opt-in toggle in Settings; 30–60 s cache; demo and guest accounts excluded.
- [ ] **6A.6** Rewards are cosmetic only: avatar colours / frames, themes, titles unlocked by level or badges. No real-world prizes.
- [ ] **6A.7** Abuse and ethics: server-side caps, event rate limits, an outlier rule (XP per hour above a threshold is ignored and logged), no shaming copy, celebrations respect reduced motion, a Settings switch hides all gamification ("focus mode").
- [ ] **6A.8** UI: XP bar, level chip, badge shelf, weekly leaderboard card, celebration moments. **Present 2–3 options first (Q10).**

**Accept:** quizzing repeatedly for XP stops paying out at the daily cap; a duplicate event request awards nothing; the weekly board rolls over without a cron job; hiding gamification removes every XP element.

### 6B (r2) — Study groups and matching (feature 7) (prereq: 6.1–6.2 friends done)

- [ ] **6B.1** Models: `StudyProfile`, `StudyGroup`, `GroupMember`, `GroupPost`, `GroupReply` — separate collections with `{groupId, createdAt}` indexes (no embedded growing arrays), registered in `userDataRegistry`.
- [ ] **6B.2** Groups: create (name, subject or exam, goal, schedule note), invite code, join, leave, transfer ownership, archive; size cap 6 (configurable up to 12).
- [ ] **6B.3** Matching `matching/score.js` (deterministic, unit-tested): `0.40·subject overlap (Jaccard) + 0.25·exam/goal match + 0.15·level proximity + 0.20·availability overlap`. Candidates come from an indexed query (`lookingForGroup:true`, `subjectIds`), scored in code, top 5 returned **with the score breakdown**. The AI may phrase "why you match" from that breakdown; it never decides the match.
- [ ] **6B.4** Opt-in profile (Settings → "Find study partners"): subjects / exams, goal, level, coarse availability slots; visible as username only; default OFF.
- [ ] **6B.5** Group board: posts (question / note / resource), replies, reactions, pin; markdown via the existing safe renderer; polling with ETag every ~20 s while the tab is visible (`Realtime` adapter so managed realtime can replace it, Q25). Sharing a Smart Note shares only its summary / flashcards, copied at share time — never the original upload.
- [ ] **6B.6** Peer loops: a group weekly quiz generated from the group's topic; group weekly-XP board; members' scores visible only to members who opted in.
- [ ] **6B.7** Safety: report / block / mute, owner moderation (delete post, remove member, audit log), per-user post rate limit, no DMs, no file uploads, a basic banned-words filter and an optional AI moderation pass that only flags.
- [ ] **6B.8** Privacy: members see username, avatar and level; streak and XP only if that member opts in per group. Leaving removes or anonymises shared items.
- [ ] **6B.9** Demo cohort: the seed's `isDemo` learners and two sample groups so matching and boards work in the demo; badged "Sample learner", never mixed into real leaderboards.
- [ ] **6B.10** Honest empty state: when matching finds nobody, the UI says so and offers "create a group" and "invite friends" — never fake matches.

**Accept:** two real accounts join a group by code and exchange posts; an opted-in profile returns ranked matches with a visible breakdown; a reported post is hidden from the reporter and logged for the owner; deleting an account removes or anonymises everything it posted.

---

## 11. Phase 7 — Feature tracks and learning extras (r2 rebuild; order per Q21)

Four big tracks implement the remaining feature ideas; the small items below them are independent. Every item must meet rule 13.

### 7M — AI Mock Interview and Exam (feature 5) (prereq: Q21, Q24, Phase 5B)

- [ ] **7M.1** Data: `MockSession {userId, kind: aptitude|technical|hr|exam, subjectId|roleId, config, status, startedAt, submittedAt, score, report}` and a separate `MockItem` collection (items are not embedded, so sessions cannot outgrow a document).
- [ ] **7M.2** Aptitude engine: `aptitude/generators/*.js` — deterministic, seeded generators (percentages, ratios, profit/loss, time-work, speed-distance, SI/CI, averages, number series, simple permutations) where the **answer is computed in code**. Verbal and logical items come from the AI plus a **verification pass** (a second, independent solve; mismatch → discard). Each item is tagged with a `topicId` and difficulty.
- [ ] **7M.3** Test runner: timed sections, question palette, mark-for-review, optional negative marking, **server-authoritative timer** with auto-submit, resume after a closed tab, review mode with per-question time and explanations. Answers are never sent to the client before submit (keep the existing good pattern).
- [ ] **7M.4** Technical interview: choose role or subject, level, 5–10 questions, text or voice. Loop: question → answer → rubric evaluation → next question (difficulty adapts). Rubric schema `{correctness, depth, clarity, examples, score 0–10, strengths[], gaps[], followUp?, modelAnswer}`. For coding roles, answers are typed code evaluated by the AI and labelled **"not executed"**. Final report: overall score, per-skill breakdown, three improvement actions, buttons that open the Tutor or Quiz pre-scoped to the gaps.
- [ ] **7M.5** Optional HR / behavioural round using the STAR structure.
- [ ] **7M.6** Evaluation reliability: low temperature; reference answer generated in a separate call; zod validation; the prompt-test file grades each sample answer 3× and records the score spread (record the actual figure, do not assume one); "Disagree with this grade" stores a flag for the owner; always labelled AI-graded.
- [ ] **7M.7** Voice answers through 7V when it exists. Results feed `TopicMastery` through `recordActivity`.
- [ ] **7M.8** Quotas: this is the most AI-expensive feature — own daily session cap (env-configurable) and a visible "sessions left today".

**Accept:** every deterministic aptitude answer key is verified by a unit test; an interview session ends with a rubric report; the same answer graded three times stays within the spread recorded in `headsup.md`.

### 7R — Smart Career Roadmap (feature 6) (prereq: Q21, Phase 5 catalogue)

- [ ] **7R.1** Curated `roles.json` and `skills.json` (12–20 roles to start, across the streams chosen in Q7): role → skills with weight and required level; skill → catalogue `topicIds` and search terms. The owner reviews it. The AI may *suggest* additions, shown as "suggested" and never merged silently.
- [ ] **7R.2** Skill inventory: self-rating (0–3 per skill) plus inferred level from `TopicMastery`; show both, the learner can override, and an inferred value never silently lowers a self-rating.
- [ ] **7R.3** Gap analysis (deterministic): `gap = Σ weight × max(0, required − current)`; ranked missing skills; match % per role; compare 2–3 roles side by side.
- [ ] **7R.4** Roadmap generation: the AI orders and explains **only inside the gap set** → phases (4 / 8 / 12 weeks), milestones, three projects with acceptance criteria, resources as allowlisted search links (never invented URLs). Versioned `RoadmapVersion`, regenerate monthly or when skills change, with a "what changed" view.
- [ ] **7R.5** Progress: milestone checkboxes emit events; "add to Planner" creates tasks (opt-in).
- [ ] **7R.6** No salary or demand figures unless grounded in a live, cited source; otherwise omit. Label the page AI-generated guidance.
- [ ] **7R.7** UI: **present 2–3 options first (Q10).**

**Accept:** with a CS profile and a "Backend developer" target the gap list matches a hand calculation; no skill appears that is not in the taxonomy or marked "suggested"; every link is on the allowlist.

### 7N — Smart Notes Generator (feature 4) (prereq: Q21, Q23, Phase 3)

- [ ] **7N.1** Inputs: pasted text, `.txt` / `.md`, text PDFs, photos or scans (≤5 images, ≤20 PDF pages in v1). Validate by magic bytes and size; reject encrypted or oversized files with a clear message.
- [ ] **7N.2** Client preparation: downscale and re-encode photos (≈1600 px, JPEG q≈0.8) so they normally stay under 1 MB; PDFs capped near 4 MB in v1; helpful fallback text ("paste the text instead").
- [ ] **7N.3** Extraction behind `FileStore` + `Extractor` interfaces: text PDFs → server-side text extraction (no AI cost); scanned / handwritten → Gemini multimodal OCR using a model that advertises `vision`/`pdf` and has passed the live test. **Show the extracted text for review and correction before generating.** Include Tamil and handwriting cases in the prompt tests; label handwriting "best effort".
- [ ] **7N.4** Generation, one zod-validated JSON call per artefact: summary (short / medium), key points, glossary, flashcards, exam questions (MCQ / short / long with suggested marks). Every item has `{sourceRef, outsideNotes}`; the prompt says to use only the notes and to flag anything else.
- [ ] **7N.5** Storage: `NoteSource {userId, title, subjectId?, extractedText (≤ 200 KB), pageCount, hash}` and `NoteArtefact {noteId, kind, payload}`. **Original files are not stored.** De-duplicate by hash; deleting a note deletes its artefacts.
- [ ] **7N.6** Inputs above ~8 pages or more than one image run as a `Job` with polling and progress; small inputs run inline.
- [ ] **7N.7** Hooks: flashcards → spaced-repetition queue (7.2); exam questions → "practise these" quiz mode; summary → share to a study group (6B.5).
- [ ] **7N.8** Safety and privacy: uploaded text is untrusted (3.19); page and size caps; rate limits; an upload notice saying the content is sent to the AI provider and that free-tier terms may allow product-improvement use (verify at implementation).
- [ ] **7N.9** Later (Q23 = B): Vercel Blob client uploads behind `FileStore` for larger files.

**Accept:** a typed PDF and a phone photo of printed notes both produce a reviewed text, a summary and ten exam questions; every question points to its source; an injection sentence inside a PDF ("ignore previous instructions…") has no effect.

### 7V — Voice AI Tutor (feature 2) (prereq: Q21, Q22, Phase 3 streaming)

- [ ] **7V.1** `useVoiceInput()`: `MediaRecorder` with mime negotiation (webm/opus, mp4 on Safari), a permission explainer, tap-to-talk or hold-to-talk, level meter, 60 s max, cancel. Uploads to `POST /api/voice/transcribe` (multipart, ≤ 2 MB enforced on both sides).
- [ ] **7V.2** Server speech-to-text: Groq Whisper (model id from the live catalogue, `stt` capability; test turbo vs v3), language hint from the user's language setting (English / Tamil), returns text plus detected language. Audio is never stored. Counted against an `stt` quota (seconds per day).
- [ ] **7V.3** Optional fast path: browser dictation via `SpeechRecognition` / `webkitSpeechRecognition` when feature-detected, labelled "Browser dictation". Support is partial and audio goes to the browser vendor, so server STT stays the default.
- [ ] **7V.4** Transcript confirm: the text lands in the input for editing before sending (default); an "auto-send" toggle exists for hands-free.
- [ ] **7V.5** Voice replies, `useSpeech()`: default is the browser's `speechSynthesis` (zero cost; check `getVoices()`; if there is no voice for the chosen language say so and stay in text). Optional cloud voice through `POST /api/voice/speak` using whichever `tts` model passes the live test for that language (Groq's TTS is English/Arabic per its docs; Gemini TTS is multilingual but Preview).
- [ ] **7V.6** Spoken-text transformer: strip markdown and tables; replace code blocks with "code shown on screen"; speak sentence by sentence as the SSE stream arrives; Stop button, speed control, remembered voice.
- [ ] **7V.7** Hands-free mode (toggle): auto re-listen after a reply, simple silence detection (≈1.2 s ends a turn), barge-in (tapping the mic stops speech), auto-exit after ~2 minutes idle, an always-visible "listening" indicator, optional screen wake-lock when supported.
- [ ] **7V.8** Edge cases: mic denied or missing, iOS audio must start from a user gesture, background tab, Bluetooth switching, offline ("Needs internet"). The service worker never caches `/api/voice/*`.
- [ ] **7V.9** Reuse: spoken answers in Mock Interview (7M) and a read-aloud button on any answer (7.13).
- [ ] **7V.10** Out of scope: real-time duplex voice through a server WebSocket (not supported on Vercel Functions). Stretch: client-direct Gemini Live with ephemeral tokens — check current docs first.
- [ ] **7V.11** Tests: mime negotiation, the markdown→speech transformer, STT quota. Manual device matrix recorded in `headsup.md`: Android Chrome, the installed Android app, iOS Safari, the installed iPhone app, desktop Chrome / Edge / Firefox — including one Tamil sentence and one Tanglish sentence.

**Accept:** on the owner's Android phone, hold-to-talk transcribes a question, the Tutor answers in text, and the reply is spoken without reading code aloud; if the browser has no voice for the language the app says so instead of failing silently.

### Independent extras

- [ ] **7.1 Focus timer (Pomodoro)** that logs real `studyMinutes` and counts as activity — fixes L3.
- [ ] **7.2 Flashcards + spaced repetition** (SM-2-style) from missed quiz questions and generated notes; `Flashcard {user, front, back, topicId, ease, interval, due}`; a "due today" card on the Dashboard.
- [ ] **7.3 Quiz upgrades:** timed mode, retry-only-wrong, bookmarks, per-question time (feeds the engine), "explain this answer" opening the Tutor pre-scoped.
- [ ] **7.5 Planner:** calendar / week view, drag to reschedule, exam countdown wired to 5B.8, in-app reminders only.
- [ ] **7.6 Progress:** activity heatmap (from `DailyRollup`), weekly summary, mastery trend, print / PDF report.
- [ ] **7.7 Tutor extras:** follow-up chips, "simpler / deeper", Socratic mode, thumbs feedback stored for the owner, chat search / rename / pin. (Voice moved to 7V.)
- [ ] **7.9 Command palette** (Ctrl / Cmd + K): navigate, new chat, start quiz, switch model, toggle theme.
- [ ] **7.10 Notification centre** (in-app only).
- [ ] **7.11 Doubt Forum:** pagination, edit / delete own answers, accepted answer, report / flag, "improve my question" helper.
- [ ] **7.12 Teacher / classroom mode:** out of scope (Q13).
- [ ] **7.13 (r2)** Read-aloud button on any answer or summary (reuses 7V.5–7V.6).
- [ ] **7.14 (r2)** Weekly report: in-app + print stylesheet, built from `engine/summary`.
- [ ] **7.15 (r2)** Owner Ops page (`isAdmin` set by script, never by the UI): provider health and failover counts, `AiCallLog` latency p50 / p95 and error rate, quota usage, job-queue depth, collection sizes, feature-flag toggles.
- [ ] **7.16 (r2)** Accessibility modes: dyslexia-friendly font, text size, high contrast, reduced motion.
- [ ] **7.17 (r2, optional)** Shareable progress card: opt-in public link with an unguessable id; name, avatar, streak and level only; revocable.

Skills the agent may consult for pedagogy: `retrieval-practice-generator`, `spaced-practice-scheduler`, `progressive-hint-ladder`, `confidence-calibration-check`, `srl-session-wrapper`, `ai-feedback-design-principles`, `adaptive-hint-sequence-designer`, `learning-analytics-interpretation-guide`.

---

## 12. Phase 8 — Responsiveness, accessibility, UI polish (prereq: Q10)

Use `modern-web-guidance` (search → retrieve → follow its fallback rules). Relevant guide IDs found while auditing:

`responsive-design`, `css-layout`, `size-aware-styling`, `form-factor-adaptation`, `navigation-drawer`, `navbar`, `dialog`, `light-dismiss-a-dialog`, `platform-controls-dismiss-dialog`, `prevent-page-scroll-under-modal-dialog`, `forms`, `autofill-sign-in-form`, `autofill-sign-up-form`, `validate-input-after-interaction`, `accessible-error-announcement`, `ime-safe-enter-submit`, `form-fields-automatically-fit-contents`, `scroll-target-on-load`, `dark-mode`, `dark-mode-toggle`, `color`, `responsive-table`, `single-line-overflow`, `respect-os-text-scale`, `accessibility`, `html`, `css`.

- [ ] **8.1 Viewport/layout:** replace `100vh` usage (sidebar, `.app`, Tutor panel) with dynamic viewport units; fluid type/spacing via `clamp()`; add a 480px phone tier and a ≥1600px wide tier; container queries for cards that live in different column widths.
- [ ] **8.2 Mobile drawer (only for non-phone narrow layouts; phones use the bottom tab bar from 8A.10):** Esc to close, focus moves in and returns, background `inert`, `aria-expanded`/`aria-controls`, swipe-to-close optional, body scroll lock (F3).
- [ ] **8.3 Chat input:** auto-growing `<textarea>`, Enter sends, Shift+Enter newline, IME-safe (F6); scope selector moves into a compact row/popover on phones (F4); model chip from Phase 3.
- [ ] **8.4 Dialogs:** use native `<dialog>` for confirmations (delete chat, delete account) with Esc/back dismissal and scroll lock (F5).
- [ ] **8.5 Forms:** fix nested labels (F1), proper `autocomplete`/`inputmode`/`enterkeyhint`, validation shown after interaction, errors announced to screen readers.
- [ ] **8.6 Tables/charts on mobile:** responsive tables, Recharts containers with `ResponsiveContainer`, horizontal scroll with visible affordance, minimum 44px touch targets.
- [ ] **8.7 Theme:** `color-scheme` + browser UI theming (scrollbars/form controls), ensure contrast ≥ AA in both themes (run the `design:accessibility-review` skill), forced-colors check, respect OS text scale.
- [ ] **8.8 Performance:** route-level `React.lazy` + Suspense with skeleton fallbacks (F7), prefetch likely next route on hover/idle, font `display=swap` + preload, defer Recharts, measure with Lighthouse before/after and record numbers in `headsup.md`.
- [ ] **8.9 States:** every list/panel gets loading, empty, error and offline states; toasts for save/failed; consistent `Banner` usage.
- [ ] **8.10 Reduced motion:** keep `prefers-reduced-motion`; also make Framer transitions honour it (`useReducedMotion`).
- [ ] **8.11** Run `design:design-critique` and `design:accessibility-review` on the final screens and fix findings.

**Accept:** Lighthouse mobile ≥ 90 for Performance/Accessibility/Best Practices on Dashboard, Tutor and Quiz; no horizontal scroll at 320 px; whole app usable by keyboard only.

---

## 12A. Phase 8A — Installable app (PWA): installs from Chrome and shows up like a normal app

**Locked by the owner:** install + offline only (no push for now) · bottom tab bar + "More" sheet on phones · reuse the "E" monogram for the icon, name "EduMind AI" · offline = app shell + last-viewed data, read-only.
**Recommended timing:** right after Phase 2 (once the site is deployed on its final Vercel URL), so the owner can install it on his phone early. Prereq: Q19 (final domain).

What "installed" means on each platform (so expectations are right):
- **Android + Chrome:** menu → Install app. Chrome creates a WebAPK; it appears in the app drawer/home screen, launches in its own window without browser UI, shows in the app switcher, and shares storage with Chrome (stays logged in).
- **iPhone/iPad (iOS 16.4+):** Share → Add to Home Screen (works from Safari and, on 16.4+, other browsers). The installed app has its **own storage → logs in separately**. No `beforeinstallprompt` event exists on iOS, so the app must show manual instructions.
- **Desktop Chrome/Edge:** address-bar install icon; opens as a window.
- Chromium installability needs a manifest with `name`/`short_name`, 192px and 512px icons, `start_url`, `display`, and no `prefer_related_applications: true`. Chrome's own install *prompt* still looks for a service worker with a real `fetch` handler, so ship a real one. Lighthouse's PWA category is deprecated — verify installability in DevTools instead.

### Tasks
- [ ] **8A.1 Tooling:** add `vite-plugin-pwa` (Workbox). Use `registerType: "prompt"` (no silent updates), `generateSW`, and set `devOptions.enabled` only when testing. Pin the version; read its current docs before configuring.
- [ ] **8A.2 Manifest** (served as `/manifest.webmanifest`, `application/manifest+json`):
  - `name: "EduMind AI"`, `short_name: "EduMind"`, `id: "/"`, `start_url: "/?source=pwa"`, `scope: "/"`, `display: "standalone"`, `display_override: ["standalone","minimal-ui"]`, `orientation: "any"`, `lang: "en"`, `categories: ["education","productivity"]`, `description`.
  - `theme_color: "#152253"` (matches the existing `<meta name="theme-color">`), `background_color` = the dark navy used on first paint (splash screen colour on Android). Keep `ThemeContext`'s runtime `theme-color` meta updates.
  - `icons`: 192 and 512 (`purpose: "any"`), plus a separate 512 **maskable** icon (logo inside the central ~80% safe zone). Never combine `"any maskable"` in one entry.
  - `shortcuts` (long-press app icon on Android): "Ask the tutor" → `/tutor?source=shortcut`, "Start a quiz" → `/quiz?source=shortcut`, "Today's plan" → `/planner?source=shortcut`, each with an icon.
  - `screenshots`: one wide (≈1280×720) and one narrow (≈540×960) generated from the running app via a Playwright script — gives the richer install dialog. Use the seeded demo user so no real data appears.
- [ ] **8A.3 Icons:** script `client/scripts/generate-icons.mjs` (uses `sharp`, devDependency) renders from `client/public/favicon.svg` → `icon-192.png`, `icon-512.png`, `icon-maskable-512.png`, `apple-touch-icon-180.png`, `favicon-32.png`. **Show the generated icons to the owner and wait for approval** (maskable cropping often needs a tweak).
- [ ] **8A.4 `client/index.html`:** `<link rel="manifest">`, `<link rel="apple-touch-icon">`, `mobile-web-app-capable` + `apple-mobile-web-app-capable`, `apple-mobile-web-app-title="EduMind"`, `apple-mobile-web-app-status-bar-style` (ask the owner: default / black-translucent), `viewport` with `viewport-fit=cover`. Keep the pre-paint theme script.
- [ ] **8A.5 Service worker caching rules** (be strict — a wrong rule leaks data or serves stale logins):
  | What | Strategy |
  |---|---|
  | Build assets (hashed JS/CSS), icons, manifest | Precache |
  | Navigations | App-shell fallback to `index.html`, **denylist `/api/`** |
  | Fonts | Self-host via `@fontsource` (better offline, privacy and speed) → precache; remove the Google Fonts `<link>`s |
  | Read-only API GETs (`/api/progress`, `/api/planner`, `/api/tutor/sessions*`, `/api/quiz/history/all`, `/api/catalog`, `/api/doubts` list) | NetworkFirst, ~4 s network timeout, small max entries, 7-day expiry |
  | `/api/auth/*`, all POST/PUT/PATCH/DELETE, `/api/tutor/ask*`, quiz generate/submit, planner generate, career, assignments generate/grade, health/ai-check, `/api/models` | **Never cached** |
  - **(r2) New endpoints:** never cache `/api/voice/*`, `/api/notes/*` (uploads and generation), `/api/mock/*` writes, `/api/jobs/*`; NetworkFirst for read-only `/api/engine/summary`, `/api/readiness`, `/api/roadmap`, `/api/leaderboard`, `/api/badges`.
  - **User isolation:** runtime caches are keyed by URL only (auth is a header), so **delete all runtime caches on logout and whenever the logged-in user id changes**. Add a test for it. Otherwise user B on a shared device could see user A's cached dashboard.
- [ ] **8A.6 Update flow:** when a new SW is waiting show a toast "New version available — Reload" (persistent-toast pattern); on accept call `skipWaiting` + reload once. Handle stale-chunk errors (`vite:preloadError`) with a single guarded reload. Show app version + build time in Settings → About.
- [ ] **8A.7 Offline UX:** `useOnlineStatus()` hook; slim offline banner (not a blocking page); AI/generate buttons disabled with "Needs internet" tooltip text; cached screens show a small "Saved copy · updated {timeAgo}" chip; dedicated offline fallback screen when something was never cached; no queued writes (owner chose read-only).
- [ ] **8A.8 Install UX** (follow the `install-web-app` guide): capture `beforeinstallprompt` (Chromium); show an **Install** card in Settings → App and a dismissible banner after the owner-approved trigger (suggest: after the first completed quiz or 2nd visit), snooze 14 days when dismissed; on iOS Safari (no event) show a short "Share → Add to Home Screen" instruction sheet; hide every install UI when already running standalone (`matchMedia("(display-mode: standalone)")` or `navigator.standalone`); handle `appinstalled` with a thank-you toast. **Present 2–3 visual options for the banner/card first.**
- [ ] **8A.9 App-feel polish (pure CSS/meta, no redesign):** `env(safe-area-inset-*)` padding for the header and tab bar; `100dvh`; `overscroll-behavior` on the app shell where it helps; `-webkit-tap-highlight-color: transparent`; `touch-action: manipulation`; inputs ≥16 px font so iOS doesn't zoom; hover styles inside `@media (hover: hover)`; ≥44 px targets; `user-select: none` on chrome only (never on answers or code).
- [ ] **8A.10 Bottom tab bar + More sheet (phones, ≤760 px):**
  - Tabs: Home, Tutor, Quiz, Planner, Progress. **More** opens a bottom sheet: Career, Assignments, Doubt Forum, Friends (when built), Settings, Sign out. The streak card moves to Home / the More sheet.
  - Reuse the existing active-pill spring animation for consistency; tab bar hides while the on-screen keyboard is open in the Tutor (check `interactive-widget` viewport behaviour and `visualViewport`).
  - Desktop/tablet keep the sidebar. The old phone drawer is removed (Phase 8.2 then only applies to mid-width layouts if any).
  - **Present 2–3 tab-bar styling options with a recommendation before building** (design rule).
- [ ] **8A.11 Standalone navigation:** no browser back button exists in the installed window → every non-root screen needs a visible back control; bottom sheets and dialogs push a history entry so the system/back gesture closes them first; verify the Android back gesture never exits unexpectedly from a root tab (see `stack-drill-down` guide).
- [ ] **8A.12 Hosting headers (`client/vercel.json`):** `sw.js` and `manifest.webmanifest` → `Cache-Control: public, max-age=0, must-revalidate`; hashed assets → `public, max-age=31536000, immutable`; ensure the `/api/:path*` rewrite comes **before** the SPA fallback, and that static files (`sw.js`, manifest, icons) are not swallowed by the fallback.
- [ ] **8A.13 Origin warning:** an installed app is bound to its origin. Fix the final URL first (Q19). If it must change later, use the `migrate-web-app-origin` guide — do not just tell users to reinstall.
- [ ] **8A.14 Docs:** README "Install as an app" (Android, iPhone, desktop steps + screenshots + the iOS separate-login note); `deployment.md` (headers, update behaviour, how to bust caches); `headsup.md` change log.
- [ ] **8A.15 Test checklist (record results in `headsup.md`):**
  - Chrome DevTools → Application → Manifest shows no installability errors; Service Workers shows activated; Cache Storage contains only the expected entries.
  - Real Android phone: Chrome → Install app → icon in the app drawer, opens standalone with the correct splash/theme colour, shortcuts appear on long-press, airplane mode opens the app with the saved Dashboard/Planner/Progress, AI buttons show "Needs internet".
  - iPhone: Add to Home Screen → opens standalone, safe areas correct, instruction sheet shown in Safari only.
  - Deploy a new version while the old one is installed → update toast appears → reload gives the new version.
  - Log out → Cache Storage runtime caches are empty; log in as another user → no data from the previous user.
  - Tab bar: no overlap with the iOS home indicator or Android gesture bar; Tutor input stays visible with the keyboard open.
- [ ] **8A.16 Explicitly out of scope now (owner decision):** web push / streak reminders / friend nudges, background sync, offline writes, Play Store listing. If push is wanted later: Web Push + VAPID, and note Vercel Hobby cron is limited to once per day with imprecise timing, so use a free GitHub Actions schedule calling a secret-protected endpoint instead.

**Accept:** the owner installs it from Chrome on his phone and it appears in the app drawer with the "E" icon, launches full-screen with the bottom tab bar, opens offline with last-viewed data, shows an update prompt after a redeploy, and a logout leaves no cached personal data.

---

## 13. Phase 9 — Quality, docs, portfolio polish (prereq: Q15, Q16, Q17)

- [ ] **9.1** Tests per Q17: auth flows, streak boundaries, limiter keying, model catalogue filtering (fixtures of real Groq/Gemini list responses), markdown renderer XSS cases, JSON-schema validators.
- [ ] **9.2** ESLint + Prettier configs; `npm run lint`; GitHub Actions: install → lint → test → build for both packages.
- [ ] **9.3** README rewrite: what it is, screenshots/GIF, architecture diagram (Mermaid), AI routing explained, local setup, env table, deploy-on-Vercel steps, limits & privacy note. Drop hackathon wording.
- [ ] **9.4** `deployment.md`: exact Vercel + Atlas + provider-console steps, env var table, verification checklist, rollback, "key rotated?" checklist.
- [ ] **9.5** `headsup.md`: current state, locked decisions (copy answered Section 3), change log, file list, how to resume.
- [ ] **9.6** Optional (Q15): Web Analytics, `/about` page, demo GIF; optional UI-kit extraction (Q16).
- [ ] **9.7** Final sweep: secrets scan, unused deps (`npx depcheck`), remove dead code/comments referencing Enter/Render/Qwen-only.
- [ ] **9.8 (r2) Load test:** k6 scripts (login, dashboard, tutor ask, quiz, leaderboard, notes job) run against the `mock` AI provider. Record p50 / p95 latency, error rate and Atlas operations/second **with the date and the tier**; identify the first bottleneck, fix it, re-run, and write both results down.
- [ ] **9.9 (r2) Failure drills:** disable a provider, break a model id, exhaust a quota, kill the Redis connection — each must degrade gracefully (failover, honest error, no 500 storm). Record the outcomes.
- [ ] **9.10 (r2)** `docs/ARCHITECTURE.md` (Mermaid: client → rewrite → Function → Mongo / Redis / providers; the engine write path; AI routing) and `docs/SCALING.md` (the §2.6 table with measured numbers, honest limits, and the step-by-step upgrade path).
- [ ] **9.11 (r2)** OpenAPI served at `/api/docs`; a contract test that fails when a route and its zod schema drift apart.
- [ ] **9.12 (r2)** Security pass for the new surfaces: upload validation, audio size limits, prompt-injection tests, group moderation paths, leaderboard abuse, the `userDataRegistry` completeness test.
- [ ] **9.13 (r2)** README "How it scales" section: three bullets, one diagram, one results table, link to `docs/SCALING.md`.

---

## 14. Locked decisions so far (from the owner)

- Personal/portfolio use only; no need for higher request limits or scaling work.
- Backend goes on **Vercel** (to avoid Render spin-up).
- **Installable app (PWA)**: install + offline only (no push); offline = app shell + last-viewed data, read-only; phone navigation = **bottom tab bar (Home, Tutor, Quiz, Planner, Progress) + "More" sheet**; icon = reuse the "E" monogram, name "EduMind AI". Styling of the tab bar and install banner still needs owner approval of 2–3 options.
- Wants: separate DB from the shared cluster; model selector in the Tutor and other AI areas; model lists that pick up added/removed Groq and Gemini models; change password/name; friends + friend streaks; courses beyond IoT/CS; no unwanted code in answers; responsiveness; this plan file for Antigravity.
- **(r2)** Start fresh: all existing EduMind data is abandoned, no migration. Only a new database name is created on the shared cluster; old collections are deleted only after per-collection confirmation.
- **(r2)** The app must stay open to scaling: seams and adapters now, measured evidence later (§2.6); no unmeasured scale claims.
- **(r2)** Vercel stays the backend host (§2.1b); the Express app stays portable (Dockerfile kept).
- **(r2)** Eight new feature ideas reviewed (§2.4); which ones ship, and in what order, is Q21.
- Everything else: see Section 3 — unanswered until the owner fills in the ANSWER lines.

## 15. Suggested order

Phase 0 → 1 → 2 (secure, correct, deployed on Vercel, scalability seams) → **8A (installable app, so it can be on your phone early)** → 3 (AI layer) → 4 → 5 → **5B (Learning Engine: features 1 + 8)** → **6 / 6A (friends + gamification: feature 3)** → **7M (mock: 5)** → **7R (roadmap: 6)** → **7N (notes: 4)** → **7V (voice: 2)** → **6B (study groups: 7)** → 8 (UI pass; every new screen already meets the 320 px rule from rule 13) → 7 extras (pick) → 9 (quality + scale evidence).
Default order for the eight features is Q21 option A; change it there, not here. Stop after every phase for owner approval.

---

## 16. What else to do (beyond the code)

**Owner-only tasks (the agent cannot do these — it should remind you at the right phase):**
- [ ] Atlas: create the scoped DB user, switch both apps' env vars, then delete or rotate the old "any database" user. Check whether the free cluster has automatic backups; if not, schedule a periodic export (`mongodump` or a script) of the `edumind_mern` database.
- [ ] Provider consoles: create **separate API keys for production and local dev**, and set usage alerts. Rotate any key that was ever pasted into a chat, zip or screenshot.
- [ ] Vercel: create the two projects, add env vars, set the function region to match Atlas, decide the final domain **before** telling anyone to install the app (Q19).
- [ ] GitHub: protect `main`, add repo description/topics, enable secret scanning, keep `EDUMIND_PLAN.md`, `headsup.md` and `deployment.md` in the repo (or `docs/`).
- [ ] Test on your real phone and a second device after Phase 8A.
- [ ] **(r2)** Old data: in Atlas → Browse Collections, check each old collection and confirm it is EduMind's before deleting anything. Other projects on the cluster may use the same names (`users`, `tasks`). If unsure, leave the old database alone.
- [ ] **(r2)** If Q27 = A: create an Upstash Redis database (check the free-tier limits at sign-up) and add its REST URL and token to the Vercel env vars. Later, if wanted: Vercel Blob (uploads) or a managed realtime service (group chat).
- [ ] **(r2)** Before enabling voice and notes uploads: read each provider's terms for audio and image / PDF input (retention, training use) and make sure the "AI & data" notice says it plainly.
- [ ] **(r2)** Read the Vercel Usage page after the first week (invocations, active CPU) and note the numbers in `headsup.md`.
- [ ] After Phases 3 and 8A are live: add EduMind to the portfolio site, resume and LinkedIn Projects with the real stack (React + Vite, Express on Vercel, MongoDB Atlas, Groq + Gemini routing, installable PWA) and a link to the live demo and the demo login.

**Small additions worth doing (agent can take these after Phase 9 if wanted):**
- [ ] A short **"AI & data" notice** (footer/Settings): which provider receives what text, that free-tier Gemini traffic may be used by Google to improve products, no personal data should be typed in, how to delete the account.
- [ ] Error monitoring: Vercel logs are enough to start; Sentry free tier only if you want alerts.
- [ ] A 60–90 s screen-recorded demo (phone + desktop) and 4–5 clean screenshots for the README, generated against the seeded demo user.
- [ ] `docs/ARCHITECTURE.md` with a Mermaid diagram: client → rewrite → Vercel Function → Mongo, plus the AI routing/failover diagram.
- [ ] A weekly "provider health" check page in Settings (Test all configured providers) so a retired model is noticed before a recruiter does.
- [ ] Optional: extract the motion/tokens kit for your other sites (Q16).

**How to run Antigravity on this plan without it going off the rails:**
1. Put `EDUMIND_PLAN.md` in the repo root and paste the kickoff prompt (see `ANTIGRAVITY_PROMPT.md`).
2. One phase per conversation and one git branch per phase (`phase-0-isolation`, `phase-1-hardening`, …); commit after each task; merge only after you've tested.
3. Fill in the ANSWER lines for the phase's questions first; paste the filled-in file back into the repo.
4. After each phase make it print: what changed, files touched, how it verified (build/tests/live calls), what it did **not** verify, and the docs it updated.
