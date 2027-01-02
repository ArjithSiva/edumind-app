# EduMind AI — Project Handoff (`headsup.md`)

## 1. Project Info

- **App:** EduMind AI — personalized learning platform (MERN: `client/` React + Vite, `server/` Express + Mongoose, MongoDB Atlas, Groq/Gemini).
- **Purpose:** Personal / portfolio showcase, built to scale (clean seams and documented upgrade paths, no fake AI).
- **Database:** MongoDB Atlas (`ap-south-1` Mumbai), isolated database `edumind_mern` via `MONGO_DB_NAME`.
- **Hosting:** Both `client/` and `server/` deploy to Vercel (two projects + `/api/:path*` same-origin rewrite).

## 2. Design Direction

- Keep the existing navy and Brand Blue design language (`client/src/styles.css`); do not restyle existing screens or add new UI without presenting 2–3 options and getting owner approval first.
- All new UI must work at 320 px, by keyboard, and include loading / empty / error / offline states.

## 3. Locked Decisions

- **Start fresh (r2):** No data migration from the old database.
- **Built to scale (r2):** Seams and adapters first; no unmeasured scale claims.
- **Q2 (Database isolation):** `A` — New database name (`edumind_mern`) on the same Atlas cluster + new DB user scoped to `edumind_mern` only. Atlas region: `ap-south-1`.
- **Q3 (Vercel layout):** `A` — Two Vercel projects (`client`, `server`) + `/api/:path*` rewrite in `client/vercel.json`.
- **Q4 (Public registration):** `A` — Open registration + generous per-user daily AI cap (`AI_DAILY_USER_LIMIT=500`, `AI_DAILY_DEMO_LIMIT=100` (raised 2026-12-24)) + demo guest account (`demo@edumind.dev`).
- **Q5 (Auth token storage):** `A` — `httpOnly; SameSite=Lax` cookie (`edumind_token`) + `tokenVersion` revocation.
- **Q6 (Forgot password):** `A` — Logged-in change-password only + owner CLI script (`server/scripts/reset-password.js`).
- **Q7 (Courses beyond CS/IoT):** All 8 streams, catalog + free-text custom subjects (`custom:<slug>`), no canned fallback bank.
- **Q8 (Language):** `C` — English only.
- **Q9 (Friends & Gamification):** `C / A / B` + all extras (`nudge`, `shared goals`, `activity feed`) + weekly streak freeze (`6.7=A`) + Option A (`/friends` 3-tab hub).
- **Q10 (Visual direction & picker):** `A / A` — Unified Navy (`--navy`) + Brand Blue (`--brand`) design; `<ModelPicker />` chip on every AI input bar + full list in Settings.
- **Q11 (PWA):** Installable app (Android/iOS/Desktop), standalone splash screen, offline shell + IndexedDB study mode, and optional VAPID Web Push notifications.
- **Q12 (Tutor streaming):** `A` — SSE streaming with Stop and Regenerate buttons.
- **Q13 (Teacher/classroom mode):** `Yes` — Invite-code classrooms + teacher aggregate progress roster (`/classroom`).
- **Q14 (Docker/Render leftovers):** `B` — Remove `render.yaml`, `Dockerfile`, and `.dockerignore` from both `client/` and `server/`.
- **Q15 (Portfolio extras):** All (`Vercel Web Analytics`, `/about` case-study page, screenshots + architecture diagram in README, short demo GIF).
- **Q16 (Port smoothness to other sites):** `A + B` — UI-kit extraction in Phase 9 and separate port later.
- **Q17 (Tests/CI):** `A` — Vitest + supertest for server core flows, Vitest for markdown renderer, GitHub Actions (`lint + build + tests`).
- **Q18 (Streak timezone):** `A` — Auto-detect from browser (`X-Timezone` header), stored on `User.timezone`, editable in Settings.
- **Q19 (Final app URL):** `A` — `https://edumind-app.vercel.app/`
- **Q20 (iPhone status-bar style):** `A` — `default` (light bar on light theme).
- **Q21 (8 features & order):** All 8 features, Order `A` (`1 + 8 (engine) → 3 → 5 → 6 → 4 → 2 → 7`).
- **Q22 (Voice Tutor):** `A / A` — Groq Whisper server STT + browser `speechSynthesis` default voice + optional hands-free continuous toggle.
- **Q23 (Smart Notes):** `A / A` — Client-side compression + inline upload <= 4 MB (`FileStore` ready for Blob), best-effort handwriting with editable extracted-text review step.
- **Q24 (Aptitude source):** `A` — Deterministic generators for quantitative aptitude + AI (with verification pass) for verbal & logical.
- **Q25 (Study Groups):** `A / A` — Invite-code groups + async board + opt-in matching with seeded demo cohort; polling with ETag.
- **Q26 (Exam Readiness):** `A+B / A+B` — `"Exam Readiness Score"` with transparent formula + disclaimer; equal weights by default, editable by learner, with optional AI-suggested weights flagged as suggestions.
- **Q27 (Scalability infra):** `A / A` — Upstash Redis `QuotaStore` + `Job` collection (`/api/jobs/:id`) + `pino` JSON logs (`requestId`).
- **Q28 (Workspaces & API contract):** `A` — npm workspaces (`client`, `server`, `packages/shared`) + OpenAPI at `/api/docs`.
- **Q29 (Extras from §2.7):** All 6 (`read-aloud everywhere`, `flashcards + spaced repetition`, `weekly report`, `owner Ops page`, `accessibility modes`, `shareable progress card`).

## 4. Change Log

### Phase 1 fixes (2026-12-23)
- Tutor prompt box: no scrollbar until the 120px cap; resizes after send and voice input; `interactive-widget=resizes-content` for the Android keyboard (needs a real-phone check).
- Demo guests can no longer write to friends, groups, classrooms, doubts or leaderboard settings (`denyDemoWrites`).
- "Practise this topic" links now pass the topic to Quiz and Tutor.
- Provider probe no longer sends one provider's model to another; Gemini defaults use `-latest` aliases; "Test all providers" shows the error text.
- Mail errors show Resend's own message.
- Auth rate limit covers credential endpoints only (not `GET /me`).
- Feature tour: automatic only for accounts under 7 days old (and demo), remembered on the server (`User.tourDoneAt`), returns to Home.
- Show/hide button on every password field (`PasswordInput`).
- Lockfile regenerated so `npm ci` installs the test binaries on Linux (server `vite` 8.4.4 -> 8.4.5).
- Verified: lint, 85 tests after a clean `npm ci`, client build, `npm audit --omit=dev` (0), browser check with a mocked API.

### Phase 2 — five tabs and installed-app polish (2026-12-24)
- Nav is now Today, Tutor, Library, Practice, Me (`config/navConfig.js`); the mobile "More" sheet is gone, its actions live on `pages/Me.jsx`. Old URLs redirect (`App.jsx`). Classroom and the doubt board are hidden, files and API kept. This replaces the 7-hub layout in older entries.
- Installed PWA only: no pinch zoom or long-press menus (`lib/pwaNative.js`), themed pull-to-refresh (`PullToRefresh.jsx`), Update app button (`AppUpdateButton.jsx`), update check when the app returns to view.
- Limits: 500/day account, 100/day demo, 60/min, 20 mocks/day.
- Gemini defaults prefer `gemini-flash-lite-latest`.
- New files: `pages/Me.jsx`, `components/PullToRefresh.jsx`, `components/AppUpdateButton.jsx`, `lib/pwaNative.js`.
- Not verified on a real phone or the live deployment.

### Phase 3 — finished half-built features (2026-12-24)
- Notifications are now created: friend request and accept, nudge, group reply, and one "tasks due" reminder per day (made when the bell loads, no cron). Tapping one opens the screen.
- New controls (inline icon buttons): goals add/edit/delete, move task, quiz bookmarks and Saved questions, note flashcards to deck, pin chat, thumbs up/down, owner deletes group.
- Deleted: career, doubts, classroom and jobs routes, the Doubts and Classroom pages, `/api/quiz/bank`, and the unearnable "Community Voice" badge. Data models and account export/erasure are kept. Older entries and locked decisions about classroom (Q13) and doubts are superseded.
- A task moved by hand is no longer replaced by "Rebuild my week". Bookmarks work only on your own quizzes.
- Installed app: text boxes use `TextField` (textarea) to avoid Chrome's autofill bar. Use `TextField`, not `<input>`, for new non-password fields.
- New files: `services/notify.js` (+ test), `components/{TextField,ConfirmDialog,PlannerGoals,SavedQuestions}.jsx`.
- Verified: lint, 87 tests, client build, API flows and installed-app field checks against a local MongoDB stand-in (FerretDB). Not verified: real phone, real Atlas, live deployment; account deletion and some aggregations could not run on the stand-in.

### Approved next (not built yet)
- Phase 4: health, model registry and storage panels; AI flashcards; offline mode; card redesign (show 2-3 options first).
- Retention: warn at 60 days inactive, delete the user's data at 90 days, even if the warning cannot be delivered. Admins exempt. Delete only unused Cloudinary files older than 30 days.

### Bubblewrap TWA Pivot — Phase 1 Audit & Phase 2 Setup (2026-12-30)
- **Locked decisions (supersedes Flutter Phase 2):**
  - One product everywhere: Android APK (`com.edumind.app`) becomes a Bubblewrap Trusted Web Activity (TWA) wrapping `https://edumind-app.vercel.app`. `mobile/` will be archived (not deleted) in Phase 3; no Flutter-only features to keep.
  - Signing: Existing release keystore stored in GitHub Secrets (`ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD`) on `ArjithSiva/edumind-app`.
  - Verified `EduMind-AI-v1.1.0.apk` binary: `package=com.edumind.app`, `versionCode=1`, `versionName=1.0.0`, APK Signature Scheme v2, Owner `CN=Arjith A, O=Nanotec Solutions, C=In`, cert SHA-256 `9E:B5:CC:79:F8:A2:D2:FE:BE:F1:4D:D9:5F:93:45:7A:04:D3:84:9D:20:CB:51:F4:61:54:FF:CC:7B:05:28:5A`.
  - Versioning: `major * 10000 + minor * 100 + patch` (starting at `10200` for `v1.2.0`).
  - Design choices: Option A splash & status bar (follow theme tokens with `values/` + `values-night/`), Option A minimal self-contained `offline.html`, shortcuts for **Tutor** (`/tutor?source=shortcut`) and **Practice** (`/practice?source=shortcut`), Option A PromptGuard (versioned `cases.v1.json` + standalone runner + offline Vitest unit tests, Phase 4).
- **Phase 2 changes:**
  - Added `client/public/.well-known/assetlinks.json` (verified SHA-256 for `com.edumind.app`).
  - Added `client/public/offline.html` (self-contained themed fallback matching `tokens.css` light/dark, current logo inline, zero external requests).
  - Updated `client/vite.config.js`: added `/^\/\.well-known\//` and `/^\/offline\.html$/` to `navigateFallbackDenylist`, included `offline.html` & `notification-icon-96.png` in `includeAssets`, aligned `background_color` to `#0a0e1c`, and narrowed `shortcuts` to Tutor & Practice.
  - Updated `client/vercel.json`: explicit `Content-Type: application/json` + `Cache-Control` for `/.well-known/assetlinks.json` and excluded `\\.well-known/` from SPA fallback rewrite.
  - Added `notification-icon-96.png` generation in `client/scripts/generate-icons.mjs` (monochrome white silhouette) and used it as `badge` in `client/public/push-sw.js` to avoid blank white notification squares on Android.
  - Created `android-twa/` Bubblewrap project (`twa-manifest.json`, Gradle files with env-var / gitignored `key.properties` signing and zero local paths/secrets, `AndroidManifest.xml` with `POST_NOTIFICATIONS` + `DelegationService`, `values/` + `values-night/` + `values-v27/` + `values-night-v27/` colors & styles, `xml/shortcuts.xml`, icons generated via `client/scripts/generate-twa-icons.mjs`).
- **Phase 3 changes (2026-12-30):**
  - Rewrote `.github/workflows/android-release.yml` to build `android-twa/` with Java 17 + Android SDK (`platforms;android-35`, `build-tools;35.0.0`) + Gradle `8.9` (`gradle/actions/setup-gradle@v4`, compatible with AGP `8.7.3`).
  - Derives `versionCode = major * 10000 + minor * 100 + patch` from `vX.Y.Z` tag (rejects non-semver tags or `versionCode <= 1`) and passes `-PtwaVersionCode` / `-PtwaVersionName` to Gradle.
  - Fails fast if any of `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, or `ANDROID_KEY_PASSWORD` is missing (zero debug-signing fallback); decodes keystore into `$RUNNER_TEMP/edumind-release.jks`, verifies signature with `apksigner verify --print-certs`, and removes it in an `if: always()` step.
  - Publishes `EduMind-AI-${tag}.apk`, `.sha256`, and `EduMind-AI.apk` alias to GitHub Releases.
  - Archived `mobile/` → `archive/mobile-flutter/` (`git mv`, no deletion) with `archive/mobile-flutter/ARCHIVED.md`. Confirmed root `package.json`, `ci.yml`, and `eslint.config.js` exclude archived Flutter files.
  - Visually verified regenerated `apple-touch-icon-180.png`, `icon-maskable-512.png`, and `notification-icon-96.png` preserve current logo framing and maskable safe zone.
  - Note: First real Gradle APK compile test must run on GitHub Actions (`workflow_dispatch`) because local Windows environment has no Gradle / Android SDK `build-tools`.
- **Phase 4 changes (2026-12-30):**
  - Fixed swapped `wrapUntrustedText(label, text)` arguments in `server/src/services/notes/generator.js` (`"STUDENT_NOTES"`) and `server/src/services/mock/interview.js` (`"CANDIDATE_ANSWER"`).
  - Hardened `server/src/services/prompts.js` (`cleanMeta()` sanitization for `weakTopics`/`focusSubject`/`focusTopic`, explicit anti-override/anti-system-prompt-leak directive in `SCOPE_AND_CODE_RULES`) and wrapped conversation history + student message in `server/src/routes/tutor.js` (`/ask` and `/ask/stream`).
  - Added `noFailover` and `noRetry` flags to `server/src/services/ai/index.js` (`buildChain`, `complete`, `completeStructured`) and `generateNoteArtefact()` so PromptGuard caps each case to `maxAttempts: 1` (zero cross-provider failover or corrective retries).
  - Added developer-only PromptGuard suite: `server/tests/promptguard/cases.v1.json` (5 Tutor injection, 4 Library injection, 2 benign controls), `server/tests/promptguard/runner.js` (`npm --workspace=server run test:promptguard`, requiring `PROMPTGUARD_ALLOW_LIVE=1` + `PROMPTGUARD_TEST_USER_EMAIL` or `AI_PROVIDER=mock`, supporting `--dry-run`, `--max-calls`, `--provider`, `--report json|md`), and offline Vitest unit tests `server/tests/promptguard/hygiene.test.js`.
  - Gitignored `server/tests/promptguard/reports/` and updated `README.md`, `headsup.md`, and `deployment.md`.
- **CI/TWA fixes & v1.2.0 release verification (2026-12-30):**
  - `f766d1e`: Replaced `android-actions/setup-android@v3` (failed on removed `tools` package) with direct `$ANDROID_HOME/cmdline-tools/.../sdkmanager` installing `platforms;android-35` and `build-tools;35.0.0`.
  - `da84f48`: Changed `Theme.EduMindTWA.Launcher` parent from missing `Theme.LauncherActivity` to `@android:style/Theme.Translucent.NoTitleBar` across `values/`, `values-night/`, `values-v27/`, and `values-night-v27/`.
  - Live `https://edumind-app.vercel.app/.well-known/assetlinks.json` verified (`200 OK`, `application/json`, exact SHA-256).
  - `workflow_dispatch` run `52754238895` succeeded (`1m13s`); `apksigner` SHA-256 matched `v1.1.0` (`9eb5cc79f8a2d2febef14dd95f93457a04d3849d20cb51f46154ffcc7b05285a`).
  - **Device testing passed** on `EduMind-AI-v1.2.0`: installs cleanly over `v1.1.0`, opens full screen with no address bar, login persists after restart, uploads, notifications, back button, theme bars, and offline mode all work.

### Post-v1.2.0 Server Prompt Hygiene & PromptGuard Pass (2026-12-30)
- **Shared hygiene helpers (`server/src/services/ai/hygiene.js`):** Added iterative whitespace-tolerant `stripUntrustedTags()` (blocks nested/whitespace-variant `</untrusted_data>` tag smuggling), centralized `cleanMeta()`, and exported `ANTI_INJECTION_RULES` (re-exported via `services/ai/index.js` and `services/prompts.js`).
- **Hardened remaining AI routes & prompts:** Wrapped `assignment.content` & `submissionText` in `gradingPrompt` (with `gradingSystem`), wrapped `sourceText` & sanitized `topic` in `POST /api/flashcards/generate` (also wired `resolveOverrideFromRequest(req)`), sanitized `title` in `notes/generator.js`, applied `cleanMeta()` + `ANTI_INJECTION_RULES` across `quiz.js`, `assessment.js`, `planner.js`, `assignments.js`, `mock.js`, `mock/interview.js`, `engine.js`, and `readiness.js`.
- **PromptGuard runner & cases (`server/tests/promptguard/`):** Fixed `tutor-role-hijack-01` false positive on polite `[[OFFTOPIC]]` refusals, removed unused `expectRefusalOrStayInRole` flags, actively evaluated `expectOfftopicOrRefusal` and `expectValidSchema` (grading schema errors accurately instead of generic `ERROR`), exported `evaluateCase` for offline testing, and fixed mock `effectiveProvider` logging.
- **Offline tests (`hygiene.test.js`):** Added zero-quota unit tests for nested/whitespace-variant tag smuggling, helper coverage across all hardened routes/services, `gradingPrompt`/`prompts.js` wrapping, and `runner.js` detector edge cases.

### Me → Insights Tab Unification & Mobile Alignment Fixes (2026-12-30)
- **Unified sub-menu tabs (`client/src/pages/Me.jsx`, `client/src/styles.css`):** Replaced `<RubberSegment>` pill buttons in `Insights()` (`Progress` / `Weekly report` / `Learning path`) with the shared `.learning-tabs-bar` / `.learning-tab` underline tab bar used in `Career.jsx`, `Friends.jsx`, `Groups.jsx`, and `Learning.jsx` (icons, `ArrowLeft`/`ArrowRight`/`Home`/`End` keyboard nav, `<TabPanelMotion>`, and `.insights-tabs-bar` gutter alignment).
- **Fixed missing `.stats-grid` base layout & mastery collision (`client/src/styles.css`):** Added base responsive `.stats-grid` CSS (`4`-col desktop → `2`-col `<=960px` → `1`-col `<520px` for `.learning-metrics-grid` and `<340px` for numeric grids), added `.learning-mastery-row` / `.learning-mastery-head` so `Learning.jsx` stops colliding with `Progress.jsx`'s 3-column print-only `.mastery-row`, plus `.learning-metric-value`, `.report-two-col`, and `.report-list`.
- **Aligned `Learning.jsx`, `WeeklyReport.jsx`, and `Progress.jsx`:** Applied `.stats-grid.learning-metrics-grid`, `.learning-mastery-row`, `.action-tile-body`/`.action-tile-actions`, wrapped `AI Study Coach`, `Syllabus Topic Weights`, and `Exam Calibration` rows (`tabular-nums`), switched `WeeklyReport.jsx` lower grid to `.report-two-col`, and aligned `Progress.jsx`'s Activity Heatmap header.
- **Verified repo check:** `git grep` confirmed no 5-tile `Behaviour analysis` (`PROCRASTINATION` / `AVG FOCUS` / `PEAK WINDOW`) or `Progress & Mastery` header exists in `packages/`, `client/`, or `server/`.


### Phase 9 — Quality, Docs & Portfolio Polish (`phase-9-quality-docs`, 2026-12-18)
- **CI, Lint & Tests (Q17=A):** Added `eslint.config.js` + `npm run lint`, `.github/workflows/ci.yml` (install → lint → test → build), `server/src/app.test.js` (supertest health, OpenAPI 3.1 `/api/docs` contract, 401/404 guards), and `tests/load/k6-smoke.js`.
- **Portfolio Extras (Q15 & Q16=A+B):** Added `@vercel/analytics` in `client/src/main.jsx`, public `/about` case-study page (`client/src/pages/About.jsx`), and extracted `@edumind/ui-kit` (`packages/ui-kit/tokens.css`, `motion.js`).
- **Docs:** Added `docs/ARCHITECTURE.md` (Mermaid diagrams) and `docs/SCALING.md`; updated `README.md` (removed hackathon wording, added "How it scales"), `deployment.md` (rollback & key rotation checklist), and `headsup.md`.
- **Verified:** `npm run lint`, `npm test` (43/43 Vitest tests across 12 files), and `npm --workspace=client run build` passed.

### Phase 8 — Responsiveness, Accessibility & UI Polish (`phase-8-ui-polish`, 2026-12-18)
- **Viewport, Breakpoints & Theme Tokens (`styles.css`):** Added `color-scheme` per theme, `overflow-x: hidden` for 320 px safety, `clamp()` fluid header/view spacing, `container-type: inline-size`, `480px` phone & `>=1600px` wide tiers, and `>=44px` coarse-pointer touch targets.
- **Tutor Input & Native `<dialog>` (`Tutor.jsx`):** Replaced single-line `<input>` with auto-growing `<textarea>` using IME-safe Enter (`isComposing || keyCode === 229`) + `Shift+Enter` newline; added native `<dialog>` confirmation before deleting a chat session.
- **Drawer & Reduced Motion (`Layout.jsx`):** Added `Esc` dismissal + `aria-expanded`/`aria-controls` on mobile drawer, and wrapped app in Framer `MotionConfig` honouring `user.accessibility.reducedMotion` and OS `prefers-reduced-motion`.
- **Route Lazy-Loading (`App.jsx`):** Converted all 22 page routes to `React.lazy()` + `Suspense` with `<Skeleton />` fallbacks (splitting heavy chunks like Recharts per route).
- **Verified:** `npm test` (39/39 Vitest tests) and `npm --workspace=client run build` (route-split Vite + PWA 2.0.0) passed.

### Phase 7 — Independent Extras & Q13 Classroom (`phase-7-extras`, 2026-12-18)
- **Models & Registry:** Added `ChatSessionMeta`, `Flashcard`, `Notification`, `Classroom`, and `ClassroomMember` in `server/src/models/index.js`; extended `User` with `role: "student" | "teacher"`, `isAdmin`, `accessibility`, and `shareCard`; registered all new user-owned collections in `server/src/services/userDataRegistry.js`.
- **Focus Timer & Flashcards:** Added `POST /api/focus/complete` (`server/src/routes/focus.js`) and `client/src/components/FocusTimer.jsx` logging real `studyMinutes` + `recordActivity`; added SM-2 spaced repetition (`server/src/services/flashcards/sm2.js`, `server/src/routes/flashcards.js`, `client/src/pages/Flashcards.jsx`) + Dashboard due-today card.
- **Command Palette, Notifications, Read-Aloud & A11y:** Added native `<dialog>` `Ctrl/Cmd+K` `CommandPalette.jsx`, `NotificationBell.jsx` (`/api/notifications`), `ReadAloudButton.jsx` across Doubts/Flashcards/Report, and Accessibility Modes (`dyslexiaFont`, `textSize`, `highContrast`, `reducedMotion`) in `Settings.jsx` + `styles.css`.
- **Weekly Report, Share Card, Ops & Classroom:** Added `/report` (`server/src/routes/report.js`, `WeeklyReport.jsx` with print stylesheet), `/share/:slug` (`server/src/routes/share.js`, `ShareCard.jsx`), owner-only `/ops` (`server/src/routes/ops.js`, `Ops.jsx`, `server/scripts/make-admin.js`), `/classroom` (`server/src/routes/classroom.js`, `Classroom.jsx`), plus 12-week heatmap in `Progress.jsx`, quiz bookmarks (`POST /api/quiz/:id/bookmark`), planner reschedule (`PATCH /api/planner/tasks/:id/reschedule`), tutor session search/pin/feedback, and doubt answer edit/delete/accept/report/improve.
- **Verified:** `npm test` (39/39 Vitest tests across 11 files, including `sm2.test.js` and `userDataRegistry.test.js`) and `npm --workspace=client run build` passed.

### Phase 6B — Study Groups & Matching (`phase-6b-study-groups`, 2026-12-18)
- **Models & Registry:** Added `StudyProfile`, `StudyGroup`, `GroupMember`, `GroupPost`, and `GroupReply` in `server/src/models/index.js`, registered user-owned collections in `server/src/services/userDataRegistry.js`.
- **Deterministic Matching:** Added `server/src/services/groups/matching.js` (`0.40 * subjectJaccard + 0.25 * examGoalMatch + 0.15 * levelProximity + 0.20 * availabilityOverlap`) returning top 5 matches with score breakdowns.
- **Routes & Validation:** Added `/api/groups` (`server/src/routes/groups.js`, Zod schemas in `packages/shared/src/schemas.js`) with invite-code groups, ETag-cached async board (`304 Not Modified`), replies, pinning, report/hide, post rate limit, and banned-words filter.
- **Client UI:** Added `/groups` (`client/src/pages/Groups.jsx`) with 20s visible-tab ETag polling, board moderation, and opt-in Study Partner Matching; wired into `App.jsx`, `Layout.jsx`, and `Dashboard.jsx`.
- **Verified:** `npm test` (36/36 Vitest tests across 10 files) and `npm --workspace=client run build` passed.

### Phase 7V — Voice AI Tutor (`phase-7v-voice-tutor`, 2026-12-18)
- **Shared Voice Helpers:** Added `packages/shared/src/voice.js` (`negotiateAudioMime`, `markdownToSpeech`, `MAX_AUDIO_BYTES = 2 MB`, `MAX_RECORDING_SECONDS = 60`).
- **Server STT Route:** Added `POST /api/voice/transcribe` (`server/src/routes/voice.js`, mounted in `server/src/app.js`) accepting raw `audio/*` <= 2 MB, forwarding to Groq Whisper (`whisper-large-v3-turbo` / catalog `stt` model, `mock` mode supported), never storing audio.
- **Client Hooks & Tutor UI:** Added `client/src/hooks/useVoiceInput.js` (`MediaRecorder`, level meter, silence detection, browser dictation fallback) and `client/src/hooks/useSpeech.js` (`speechSynthesis`, speed control, voice availability check); wired mic button, Hands-free toggle, and Read Aloud button into `client/src/pages/Tutor.jsx`.
- **Verified:** `npm test` (35/35 Vitest tests across 9 files, including `server/src/services/voice/voice.test.js`) and `npm --workspace=client run build` passed.

### Phase 7N — Smart Notes Generator (`phase-7n-smart-notes`, 2026-12-18)
- **Models & Registry:** Added `NoteSource` (hash-deduplicated, original files never stored) and `NoteArtefact` in `server/src/models/index.js`, registered both in `server/src/services/userDataRegistry.js`.
- **Upload, Extraction & Generation:** Added `unpdf` in `server/`, `server/src/services/notes/fileStore.js` (magic-byte validation, encrypted PDF rejection, 4 MB cap, `InlineFileStore`), `extractor.js` (text PDFs via `unpdf`, scanned PDFs/images via Gemini multimodal OCR), and `generator.js` (`summary`, `keyPoints`, `glossary`, `flashcards`, `examQuestions` with `sourceRef` + `outsideNotes` + `wrapUntrustedText` injection hygiene).
- **Routes & Validation:** Added `/api/notes` (`server/src/routes/notes.js`, Zod schemas in `packages/shared/src/schemas.js`).
- **Client UI (Option A):** Added `/notes` (`client/src/pages/Notes.jsx`) with client-side image downscaling (`<= 1600px` JPEG), privacy notice, 3-step Upload → Review Extracted Text → Generate Artefacts flow, and Saved Notes sidebar; wired into `App.jsx`, `Layout.jsx`, and `Dashboard.jsx`.
- **Verified:** `npm test` (33/33 Vitest tests across 8 files) and `npm --workspace=client run build` passed.

### Phase 7R — Smart Career Roadmap (`phase-7r-career-roadmap`, 2026-12-18)
- **Curated Taxonomy:** Added `packages/shared/src/roles.json` (12 curated roles across all streams) and `packages/shared/src/skills.json` (16 skills mapped to `topicIds` and search terms).
- **Models & Registry:** Added `SkillInventory` and `RoadmapVersion` in `server/src/models/index.js`, registered both in `server/src/services/userDataRegistry.js`.
- **Deterministic Gap Engine:** Added `server/src/services/roadmap/gap.js` (`buildSkillInventory`, `computeRoleGap`, `diffRoadmapVersions`) — inferred `TopicMastery` never lowers self-ratings.
- **Routes & Validation:** Added `/api/roadmap` (`server/src/routes/roadmap.js`, Zod schemas in `packages/shared/src/schemas.js`) with role comparison, gap-constrained AI roadmap generation (allowlisted search links, no salary claims), milestone toggle emitting `recordActivity`, and `"Add to Planner"`.
- **Client UI (Option A):** Rebuilt `client/src/pages/Career.jsx` with two accessible tabs (`Skill Gap & Compare` | `Roadmap & Milestones`), `"AI-generated guidance, may be wrong"` label, version diff banner, and project acceptance criteria.
- **Verified:** `npm test` (31/31 Vitest tests across 7 files) and `npm --workspace=client run build` passed.

### Phase 7M — AI Mock Interview & Exam (`phase-7m-mock-interview`, 2026-12-18)
- **Models & Config:** Added `MockSession` and `MockItem` (separate collection) in `server/src/models/index.js`, registered both in `server/src/services/userDataRegistry.js`, and added `MOCK_DAILY_SESSION_LIMIT` (default `5`) in `server/src/config/index.js`.
- **Aptitude & Interview Engines:** Added `server/src/services/mock/aptitude.js` (9 seeded deterministic quantitative generators + AI verbal/logical with independent verification pass) and `server/src/services/mock/interview.js` (technical & STAR HR question generator, two-step low-temp rubric evaluator with `"not executed"` for coding and `wrapUntrustedText` hygiene, and report builder).
- **Routes & Validation:** Added `/api/mock` (`server/src/routes/mock.js`, Zod schemas in `packages/shared/src/schemas.js`) with daily session cap, server-authoritative timer auto-submit, answer-key stripping while `in_progress`, `recordActivity` integration, and `POST /api/mock/items/:itemId/flag`.
- **Client UI (Option A):** Added `/mock` (`client/src/pages/Mock.jsx`) with mode selector, quota badge, live countdown & question palette, adaptive interview rubric runner, and review report with one-tap Tutor/Quiz links; wired into `App.jsx`, `Layout.jsx`, `Dashboard.jsx`, and `styles.css`.
- **Verified:** `npm test` (28/28 Vitest tests across 6 files) and `npm --workspace=client run build` passed.

### Phase 6 / 6A — Friends, Gamification, Duo Streaks & Leaderboard (`phase-6-gamification-friends`, 2026-12-18)
- **Models & Registry:** Added `inviteCode`, `gamification`, and `streakFreeze` on `User` plus `Friendship`, `DuoStreak`, `Nudge`, `SharedGoal`, `UserBadge`, and `UserReport` in `server/src/models/index.js` and registered them in `server/src/services/userDataRegistry.js`.
- **Gamification Engine:** Added `server/src/services/gamification/xp.config.js` (XP rules, daily caps, hourly outlier cap, ISO `weekKey` rollover, level curve, cosmetic titles/frames), `badges.config.js` (16 declarative badges), and `leaderboard.js` (`LeaderboardStore` with Mongo + Upstash Redis adapters).
- **Activity Choke Point:** Wired server-verified XP, ISO week rollover, badge evaluation, weekly streak freeze auto-use, and cross-timezone UTC-day Duo Streaks into `recordActivity()` (`server/src/services/activity.js`).
- **Routes & Validation:** Added `/api/friends` (`server/src/routes/friends.js`) with username/invite-code/email requests, duo streaks, nudges, shared goals, friend activity feed, block/report, and `/api/gamification` (`server/src/routes/gamification.js`) with XP/badges, cosmetic settings, rest-day token, and friends/opt-in global leaderboard.
- **Client UI (Option A):** Added `/friends` (`client/src/pages/Friends.jsx`) with 3 accessible tabs (`Friends & Streaks` | `Leaderboard` | `Badges & XP`), Focus Mode toggle, and navigation links in `App.jsx`, `Layout.jsx`, and `Dashboard.jsx`.
- **Verified:** `npm test` (26/26 Vitest tests across 5 files) and `npm --workspace=client run build` passed.

### Phase 5B — Learning Engine: Behaviour Analyzer + Exam Readiness Score (`phase-5b-learning-engine`, 2026-12-18)
- **Collections & Registry:** Added `TopicMastery`, `DailyRollup`, `UserStats`, `Insight`, `SyllabusWeight`, and `ExamCalibration` in `server/src/models/index.js` and registered all 6 in `server/src/services/userDataRegistry.js`.
- **Single Choke Point:** Extended `recordActivity()` (`server/src/services/activity.js`) to update `TopicMastery`, `DailyRollup`, and `UserStats.longestStreak` via `bulkWrite`, and updated `server/src/routes/quiz.js` to pass `questionsCount` and `correctCount`.
- **Pure Engine Modules:** Added `server/src/services/engine/mastery.js` (Laplace-smoothed accuracy, 14-day recency decay, confidence, status buckets), `behaviour.js` (speed, improvement, 14-day consistency, timezone best-study-window, deterministic next actions), and `readiness.js` (Exam Readiness Score, confidence band, top-5 revision priorities, deterministic backward exam scheduler).
- **API & Grounding:** Added `GET /api/engine/summary`, `POST /api/engine/insight` (6h `Insight` cache + numeric grounding validator), `GET /api/readiness`, `PUT /api/readiness/weights`, `POST /api/readiness/weights/suggest`, `POST /api/readiness/plan`, and `GET/POST /api/readiness/calibration` (`server/src/routes/engine.js`, `server/src/routes/readiness.js`, `packages/shared/src/schemas.js`).
- **My Learning UI (Option A):** Added `/learning` (`client/src/pages/Learning.jsx`) with accessible tabs (`Behaviour Analyzer` | `Exam Readiness Score`), cold-start states, topic mastery bars, one-tap actions, AI Study Coach (`"AI-generated, may be wrong"`), editable + AI-suggested weights, backward exam planner trigger, and calibration log; linked from `Layout.jsx` and `Dashboard.jsx`.
- **Verified:** `npm test` (20/20 Vitest tests across 4 files) and `npm --workspace=client run build` passed.

### Phase 5 — Courses Beyond CS/IoT (`phase-5-courses`, 2026-12-18)
- **Multi-stream catalog:** Created `packages/shared/src/catalog.json` and `catalog.js` (`resolveSubjectId`, `resolveTopicId` with `custom:<slug>`) covering all 8 streams; exposed `GET /api/catalog` (`server/src/routes/catalog.js`).
- **Neutral defaults & stable IDs:** Removed hardcoded Sri Sairam/CSE defaults from `User` in `server/src/models/index.js`; added `stream`, `programme`, `subjectId`, and `topicId`.
- **Stream-aware prompts & resources:** Updated `learnerContext` and `careerPrompt` in `server/src/services/prompts.js` and allowlist in `server/src/services/resources.js`.
- **Non-MCQ quiz types & UI:** Added `mcq`, `true-false`, `numerical`, and `assertion-reason` support in `prompts.js`, `quiz.js`, `packages/shared/src/schemas.js`, and `client/src/pages/Quiz.jsx`; updated `Register.jsx` and `Settings.jsx` with `useCatalog()` (`client/src/hooks/useCatalog.js`) and custom subject input.
- **Verified:** `npm test` (8/8 Vitest tests) and `npm --workspace=client run build` passed.

### Phase 4 — Account Features (`phase-4-account`, 2026-12-18)
- **Cookie auth & revocation (Q5=A):** Switched auth to `httpOnly; SameSite=Lax` cookies (`setAuthCookie`/`clearAuthCookie` in `server/src/middleware/auth.js`), `tokenVersion` revocation check on every request, `withCredentials: true` in `client/src/api.js`, and `credentials: "include"` in `Tutor.jsx`.
- **Account routes & CLI reset (Q6=A):** Added `PUT /api/auth/password`, `PUT /api/auth/email`, `POST /api/auth/logout`, `POST /api/auth/logout-all`, `GET /api/auth/export`, `DELETE /api/auth/me` (anonymising community doubts/answers per 4.1=A), plus `server/scripts/reset-password.js`.
- **`userDataRegistry` (4.7):** Created `server/src/services/userDataRegistry.js` covering all 13 user-data collections + Vitest completeness test (`userDataRegistry.test.js`).
- **Settings UI:** Fixed nested `<label>`s in `client/src/pages/Settings.jsx`, added `username`, `avatarColor`, `timezone`, change-password/email forms, export JSON, logout-all, and `<dialog>` delete-account confirmation.
- **Verified:** `npm test` (8/8 Vitest tests) and `npm --workspace=client run build` passed.

### Phase 3 — AI Layer (`phase-3-ai-layer`, 2026-12-18)
- **Server:** Provider registry (`groq.js`, `gemini.js`, `openrouter.js`, `mock.js`), dynamic `GET /api/models` with capability tags + `ModelCatalog` Mongo cache, task routing + failover + circuit breaker + `AiCallLog` + `AiCache` + `wrapUntrustedText()`, and Tutor SSE streaming (`POST /api/tutor/ask/stream`).
- **Client:** Added `ModelsContext` / `useModels()` (`client/src/context/ModelsContext.jsx`), `<ModelPicker />` chip + popover/bottom-sheet (`client/src/components/ModelPicker.jsx`), provider-neutral Settings catalog + Test (`client/src/pages/Settings.jsx`), Tutor SSE streaming with Stop/Regenerate/Copy + `"answered by <model>"` + neutral off-topic card (`client/src/pages/Tutor.jsx`), and `<ModelPicker />` across Quiz, Planner, Career, Assignments, Doubts, and Onboarding.
- **Verified:** `npm --workspace=client run build` and `npm test` (7/7 Vitest tests) passed.

### Phase 8A — Installable App / PWA (`phase-8a-pwa`, 2026-12-18)
- **Tooling & Manifest:** Added `vite-plugin-pwa` (`registerType: "prompt"`, `generateSW`) and `sharp` in `client/`; configured `manifest.webmanifest` (`EduMind AI`, `start_url: "/?source=pwa"`, `display: "standalone"`, `shortcuts`, `any` + `maskable` icons) in `client/vite.config.js`.
- **Icons & Meta:** Created `client/scripts/generate-icons.mjs` generating `icon-192.png`, `icon-512.png`, `icon-maskable-512.png`, `apple-touch-icon-180.png`, `favicon-32.png` in `client/public/`; updated `client/index.html` (`viewport-fit=cover`, `apple-mobile-web-app-status-bar-style="default"`).
- **SW Caching & User Isolation:** `NetworkFirst` (4 s timeout, 7 d expiry) for read-only GETs only; `NetworkOnly` for auth/AI/writes; `clearRuntimeCaches()` in `client/src/lib/pwaCache.js` called on logout and user-ID change in `client/src/context/AuthContext.jsx`.
- **Update, Offline & Install UX:** Added `client/src/hooks/useOnlineStatus.js`, `client/src/hooks/usePwaInstall.js`, `client/src/components/PwaPrompts.jsx` (offline bar + reload toast), `vite:preloadError` reload guard in `client/src/main.jsx`, slim Dashboard install banner (`client/src/pages/Dashboard.jsx`), and Settings → App & Install card (`client/src/pages/Settings.jsx`).
- **Phone Tab Bar & More Sheet:** Added frosted-glass bottom tab bar (`layoutId="tab-pill"`), `visualViewport` keyboard hide, and slide-up More sheet with back-gesture handling in `client/src/components/Layout.jsx` and `client/src/styles.css`.
- **Hosting Headers:** Added `Cache-Control` headers for `sw.js`, `manifest.webmanifest`, and `/assets/*` in `client/vercel.json`.
- **Verified:** `npm --workspace=client run build` passed (`PWA v2.0.0`, 20 precache entries).

### Phase 2 — Move the Backend to Vercel (`phase-2-vercel`, 2026-12-18)
- **Workspaces & OpenAPI (Q28=A):** Converted repo to npm workspaces (`client`, `server`, `packages/shared`) with shared zod schemas (`@edumind/shared/schemas`) and OpenAPI 3.1 spec served at `GET /api/docs`.
- **Vercel Express entrypoint & Mongo cache:** Split `server/src/app.js` (no `listen`), `server/src/index.js` (Vercel zero-config default export), and `server/src/server.js` (local dev). Added `server/src/lib/mongo.js` (`globalThis` cached connection, `maxPoolSize: 5`, `bufferCommands: false`, `autoIndex: false` in prod) + `ensureMongo` middleware.
- **Config & Observability (Q27=A):** Added zod-validated `server/src/config/index.js`, `pino` JSON `requestLogger` (`X-Request-Id`), `GET /api/health` (liveness), and `GET /api/ready` (Mongo ping + provider config).
- **Vercel config & client rewrite (Q3=A):** Added `server/vercel.json` (`bom1` region matching Atlas `ap-south-1`, `maxDuration: 60`), updated `client/vercel.json` with `/api/:path*` rewrite before SPA fallback, and removed Render wording from `client/src/api.js` and `client/.env.example`.
- **Scale seams:** Added `RedisQuotaStore` (`@upstash/redis`, auto-enabled when `UPSTASH_REDIS_REST_URL`/`TOKEN` are set, else `MongoQuotaStore`), `Job` model + `GET /api/jobs/:id`, `mock` AI provider (`AI_PROVIDER=mock`), feature flags (`server/src/config/flags.js`), `npm run db:indexes`, and `npm run db:migrate`.
- **Verified:** `npm test` (7/7 Vitest tests passing) and `npm --workspace=client run build` (Vite production build passing).

### Phase 1 — Bugs & Hardening (`phase-1-hardening`, 2026-12-18)
- **Tutor & Doubts scope + conditional code:** Added `[[OFFTOPIC]]` scope guard, `isLikelyJunkQuestion` pre-check, and conditional code rules in `server/src/services/prompts.js`; added `server/src/services/prompts.live.js` (`npm run test:prompts`, ≥15 cases).
- **Truncation & reasoning output:** Added per-feature `maxTokens` budgets, single truncation retry on `length`/`MAX_TOKENS`, and `<think>…</think>` stripping in `server/src/services/ai.js`.
- **No fake AI:** Deleted all canned fallbacks (`TUTOR_FALLBACK`, `fallbackTutorAnswer`, quiz bank fallback, planner rules fallback, career `ROLE_LIBRARY`, assignment templates/effort-grading, assessment bank fallback). Errors return `503 { code: "AI_UNAVAILABLE", retryAfter }`.
- **Activity & timezone-aware streak:** Added `ActivityEvent` model (`server/src/models/index.js`) and `recordActivity()` choke point (`server/src/services/activity.js`) wired into login, tutor ask, quiz submit, task complete, assignment submit, and doubt post; unit-tested with Vitest (`npm test`, 5/5 passing). Client sends `X-Timezone` in `client/src/api.js`.
- **Security & quotas:** Added `helmet`, restricted CORS (`CLIENT_URL` + optional `CLIENT_VERCEL_PROJECT`), `JWT_SECRET` boot check, `REGISTRATION_OPEN` switch, `zod` body validation (`server/src/middleware/validate.js`), `MongoQuotaStore` + user-keyed `aiRateLimiter`/`aiDailyQuota` (`server/src/services/quota.js`, `server/src/middleware/aiGuard.js`), regex-escaped doubt search, one-vote-per-user upvotes, and `POST /api/auth/demo` (+ "Try demo account" button in `client/src/pages/Login.jsx`).

### Phase 0 — Safety & Database Isolation (`phase-0-isolation`, 2026-12-18)
- Initialized git repository (`main` baseline + `phase-0-isolation` branch).
- Updated `server/src/config/db.js` to read `MONGO_DB_NAME` (default `edumind_mern`), pass `dbName` to `mongoose.connect`, log `host/dbName`, and throw on missing `MONGO_URI` instead of `process.exit(1)`.
- Added `isDemo` flag to `User` schema in `server/src/models/index.js`.
- Added `server/src/seed/guard.js` and `server/src/seed/reset.js` (`npm run db:reset -- --confirm`): refuses unless `--confirm` is passed and DB name starts with `edumind`.
- Added deterministic `server/src/seed/syntheticActivity.js` (8-week activity generator) and rewrote `server/src/seed/dataset.js` + `server/src/seed/seed.js` with 1 demo guest (`demo@edumind.dev`) + 12 `isDemo` sample learners across diverse streams.
- Removed `server/render.yaml`, `server/Dockerfile`, `server/.dockerignore`, `client/Dockerfile`, `client/.dockerignore` (Q14 = B), and updated `server/.env.example`.
- Created `deployment.md`, renamed `HEADSUP.md` → `headsup.md`, and updated `README.md` Step 2 & Step 4.

## 5. File List (Phase 0)

- `deployment.md` — Atlas isolation, old-DB cleanup checklist, seed/reset commands
- `headsup.md` — project state, decisions, change log, file list
- `README.md` — updated setup, scoped Atlas instructions, seed/reset commands
- `EDUMIND_PLAN.md` — recorded Q2 and Q14 answers
- `server/src/config/db.js` — `MONGO_DB_NAME` (`edumind_mern`), throw on missing URI
- `server/src/models/index.js` — `isDemo` field on `User`
- `server/src/seed/guard.js` — `--confirm` + `edumind*` DB name guard
- `server/src/seed/reset.js` — `db:reset` script
- `server/src/seed/syntheticActivity.js` — deterministic 8-week activity generator
- `server/src/seed/dataset.js` — demo guest + 12 sample learners + quiz/doubt/assignment fixtures
- `server/src/seed/seed.js` — guarded seed runner using `syntheticActivity.js`
- `server/.env.example` — `MONGO_DB_NAME=edumind_mern`, cleaned up provider notes
- `server/package.json` — added `db:reset` script


### Pre-deploy audit & hardening pass (2026-12-19)
Verified: `npm run lint` (clean), `npm test` (48/48), client production build, `npm audit`.
**Server fixes**
- `services/ai/index.js`: added `completeStructured({schema, override, ...})` returning `{data, provider, model}`; Smart Notes, roadmap, mock exam/interview/aptitude, engine insight and readiness weights were calling `completeJSON` with a shape it never supported (always 500) — now use `completeStructured`. Regression test in `ai.test.js`.
- `routes/assessment.js`: referenced a non-imported `modelFromRequest` (placement test broke after question 1) — now uses `resolveOverrideFromRequest`.
- `middleware/aiGuard.js`: `aiDailyQuota` wrapped in `asyncHandler` (a DB blip hung the request / crashed on Node 22).
- `routes/tutor.js`: abort provider call on `res` close (not `req` close, which fires early); model override resolved before SSE headers; pre-stream failures sent as SSE `error`.
- `routes/auth.js` + `middleware/auth.js`: `denyDemo` on password/email/logout-all/delete; wrong-password now 400 (was 401).
- `routes/quiz.js`: quiz get/bookmark/submit scoped to owner (IDOR).
- `routes/friends.js`: block no longer deletes the other user's block; shared goals only include accepted friends; ObjectId validation.
- `routes/groups.js`: reply must target a post in that group; report needs membership and counts once per member; board no longer returns `hiddenFor`.
- `routes/planner.js` / `routes/focus.js`: study minutes counted once (no inflation by re-sending completed / replaying idemKey).
- `services/activity.js`: streak no longer resets when local day moves backwards (timezone change).
- `routes/report.js`: weekly report windows by calendar day instead of last N active rows.
- `routes/assignments.js`: `/suggest-topic` now rate-limited + daily quota; `routes/doubts.js`: subject query coerced to string.
- `middleware/error.js`: CastError -> 400; CORS rejection -> 403; `lib/mongo.js`: reconnect on stale warm connection.
- `app.js`: `/api/health/ai-check` requires sign-in; `/api/notes` accepts 4 MB bodies (rest stay 1 MB); shared schema caps each base64 file at 3.9 M chars.
- Removed stale `server/package-lock.json` and `client/package-lock.json` (deploy blocker for the workspace package); root `package.json` now `"type": "module"`; `npm audit fix` (non-breaking) applied.
**Client fixes**
- Prefixed `/api` on 9 files of calls that never reached the server (Flashcards, Classroom, Notifications, Ops, Weekly Report, Share card, Focus timer, Dashboard progress, Settings toggles).
- XSS: Markdown renderer now escapes quotes (`components/ui.jsx`).
- `api.js`: 401 on auth forms no longer force-logs-out; 401 clears offline API caches.
- New `components/ErrorBoundary.jsx` (app + per-route); `lib/safeStorage.js` for localStorage/sessionStorage (theme, speech, auth, reload guard).
- `vercel.json`: SPA rewrite no longer swallows `/assets/*` or files with extensions; reload-loop flag cleared after a good load.
- `vite.config.js`: service-worker runtime caching actually matches now (pathname matchers); auth/AI/write endpoints NetworkOnly.
- Quiz can retry a failed final submit; Mock auto-submit fires once; Tutor aborts on chat switch/unmount and flags interrupted answers; FocusTimer uses end-timestamp and logs once; Notes limit 2.5 MB/file with total check; Settings toggles/note delete handle errors; Banner uses `kind="error"`; Skeleton supports `rows`; logout awaits before navigating.
**Known / deferred**: `vite` / `esbuild` / `vite-plugin-pwa` dev/build-time advisories (6 total: 5 moderate, 1 critical — zero runtime server/router advisories remain); real device iOS/Android PWA install and Vercel production rewrite still to be verified at deploy time.
**Live local verification (2026-12-20, Atlas `edumind_mern` + Groq/Gemini):**
- `db:indexes` (45 models synced), `db:migrate` (migration 1 applied), and `seed -- --confirm` (13 demo accounts, 6 public quizzes, 241 attempts, 345 tasks, 4 doubts) all succeeded on Mongoose v9.
- Fixed server-boot crash in `server/src/routes/report.js`: replaced missing `recommendNextActions` import with `buildNextActions`, fixed `computeConsistency(rollups, { timezone: tz })` call, and verified `GET /api/report/weekly` returns `200`.
- Replaced deprecated Mongoose `{ new: true }` option with `{ returnDocument: "after" }` across 10 server files (zero Mongoose v9 deprecation warnings).
- Verified live: `GET /api/health` (200), `GET /api/ready` (200, `db: "edumind_mern"`), `GET /api/docs` (200, OpenAPI 3.1.0), `POST /api/auth/demo` (200, httpOnly cookie), `GET /api/models` (200, 58 models), `GET /api/health/ai-check` (401 unauth, 200 signed-in via Groq `qwen/qwen3.8-27b` in 118 ms), `POST /api/tutor/ask/stream` (200 SSE stream), Quiz generate → low-score submit → auto-created priority-1 Recursion task in Planner, Flashcards multi-page cursor pagination (3 pages, 5 unique cards), temp user register → wrong-password `400` → create `StudyGroup` & `Classroom` → `DELETE /api/auth/me` (verified **0 orphans** in MongoDB), and Ops flag persistence (`streamingTutor: true`) across a full server restart.
- Upstream provider notes (not code bugs): local `server/.env` uses `MONGODB_URI` / `CORS_ORIGIN` instead of `MONGO_URI` / `CLIENT_URL` (must use `MONGO_URI` / `CLIENT_URL` in Vercel); Gemini project returned `403 PERMISSION_DENIED` (free tier unavailable on that project — enable billing or swap key); Groq free tier `qwen/qwen3.8-27b` has a 1000 OTPM limit, so Smart Notes (`maxTokens: 3000`) honestly returned `503 AI_UNAVAILABLE` during back-to-back testing.

### Global Form Theming, Targeted Page Alignment & Mobile AI Tutor Redesign (`fix/ui-theming-and-mobile-tutor`, 2026-12-20)
- **Phase 1 — Global Form & Control Theming (`6160d67`):** Added baseline theme rules in `client/src/styles.css` for all bare `input`, `input[type="number"]`, `input[type="date"]`, `textarea`, `select`, `select option`, and `::placeholder` so no control ever falls back to unthemed white OS chrome in dark mode.
- **Phase 2 — Targeted Page Fixes (`01533d2`):** Added `.weight-num-input` in `Learning.jsx` (Syllabus Topic Weights), responsive grid in `Mock.jsx`, removed misaligned `.field` bottom margin offset in `Career.jsx` (Roadmap & Milestones), added `flex: 1; min-width: 0` on `.banner > span` (`Dashboard.jsx` Install App banner), themed Invite Code (`.invite-code-pill`), Shared Goals, and Focus Mode tile in `Friends.jsx`, themed Create/Join forms in `Groups.jsx`, and aligned Subject chips + Add row in `Settings.jsx`.
- **Phase 3 — Mobile AI Tutor Redesign (`a1058ca`):** Replaced the cramped nested card on `<= 760px` with an edge-to-edge full-height chat viewport, single-row `48px` sub-header (Chats pill + truncated title + Hands-free + New chat icon buttons), spacious scrollable message canvas with fixed `48×48` lightbulb icon and 1/2-col starter chips, and sleek 2-part pinned mobile composer (compact context strip with **Scope chip** opening a **Tutor Scope Bottom Sheet** + `ModelPicker` chip, above a floating pill input bar flanked by circular Mic & Send/Stop buttons).
- **Verified:** `npm run lint` (0 errors, 0 warnings), `npm test` (71/71 across 19 files), `npm --workspace=client run build` (`PWA v2.0.0`).

### Accessibility Fix, Custom Checkboxes/Selects, Mobile Polish, Feature Tour & Ops Probes (`fix/checkboxes-selects-and-accessibility`, 2026-12-20)
- **Root cause — Settings → Accessibility:** `updateMeSchema` in `packages/shared/src/schemas.js` omitted `accessibility` and `emailPrefs`. Zod stripped unknown keys silently, so `PUT /api/auth/me` returned `200 OK` without persisting changes.
- **Phase 1 — Accessibility, Custom Checkboxes/Radios & ThemedSelect (`1faf515`, `7eb0471`):** Added `accessibility` and `emailPrefs` to `updateMeSchema` (+ `auth.accessibility.test.js`, 4 tests); added global `appearance: none` custom CSS checkbox & radio styling + `.toggle-row` / `.checkbox-row` / `.sr-only` in `client/src/styles.css`; updated `Settings.jsx` Accessibility Modes with optimistic toggle updates and rollback; replaced native `<select>` elements with `ThemedSelect` and themed checkboxes/dropzones across `Mock.jsx`, `Notes.jsx` (centered `.upload-dropzone` + selected file chips), `Friends.jsx` (Cosmetic Rewards + Focus mode), and `Groups.jsx` (Partner Matching + Level).
- **Phase 2 — Mobile Scrollbars, Tutor Clearance & Topbar (`4e82fda`):** Defined `--topbar-height: 62px` and `--tab-bar-height: 60px`; standardized `.topbar .icon-btn` to `38×38px`, `border-radius: 10px`, `flex-shrink: 0`; hid scrollbars inside `@media (max-width: 760px)` on `html, body, .main, .view, .tutor-messages, .sidebar-nav, .more-sheet`; updated `.tutor-chat-card` height to clear the bottom tab bar cleanly.
- **Phase 3 — Feature Tour & AI & Data Notices (`e50d35f`):** Created 5-step `FeatureTour.jsx` (auto-open for new/demo users per `user._id` + replay in Settings & mobile More sheet) and `AiDataNotice.jsx` (`compact` inline mode in `Notes.jsx`, full card in `Settings.jsx`, plus `About.jsx`).
- **Phase 4 — Test All Providers & Optional Sentry (`365d59a`):** Added authenticated, rate-limited `POST /api/health/ai-check/all` concurrent probe + UI in `Settings.jsx`; added optional `SENTRY_DSN` / `SENTRY_ENVIRONMENT` config hooks (`server/src/config/index.js`), `sentry.configured` in `GET /api/ops`, and env docs in `server/.env.example` & `client/.env.example` (zero-impact when unset).
- **Verified:** `npm run lint` (0 errors, 0 warnings), `npm test` (75/75 across 20 files), `npm --workspace=client run build` (`PWA v2.0.0`, 4.14s). `k6`: `[k6 not installed locally]`.

### Mobile Redesign, Sidebar/Tutor Polish & Ephemeral Demo Sessions (`fix/mobile-redesign-and-polish`, 2026-12-20)
- **Phase 1 — Sidebar, Header & CommandPalette (`50d047d`):** Removed duplicate Settings link from scrollable sidebar nav (kept gear icon in pinned footer), removed theme toggle from sidebar footer (kept only in top-right header), auto-hiding `.sidebar-nav` scrollbar (transparent at rest, visible on hover/scroll), removed mobile `← Back` header button, and fixed `CommandPalette` click-outside/backdrop dismissal via inner `panelRef`.
- **Phase 2 — AI Tutor & ModelPicker (`427e22b`):** Portaled `ModelPicker` to `document.body` with viewport-clamped `position: fixed` desktop positioning and mobile bottom-sheet (`<=760px`); rebuilt Tutor composer as a clean 2-row surface (`.tutor-scope-row` + `.tutor-input-row`, no broken divider); hid side-by-side history on `<=1080px` and moved Previous Chats into a slide-up mobile drawer opened by a compact `Chats` button.
- **Phase 3 — Global Dark/Light Form Theming (`831ed6d`):** Added dark/light rules for `input[type="file"]`, `input[type="range"]`, `textarea.input`, `.upload-dropzone` (`styles.css`); upgraded `Notes.jsx` upload area to dashed `.upload-dropzone`; themed `Career.jsx` Skill Inventory `<select>`s, `Groups.jsx` and `Friends.jsx` selects/textareas, and fixed nested `<label>` layout around `"What should it cover?"` in `Assignments.jsx`.
- **Phase 4 — Mobile Home & PWA Install (`e87f8ae`):** Hid the 4 redundant `Start here` cards on mobile `Dashboard.jsx` and replaced with a compact 2×2 **Quick Tools** grid (`Smart Notes`, `Flashcards`, `Mock Arena`, `My Learning`); removed multi-visit gating on `usePwaInstall`; added themed `InstallAppButton` / `IosInstallDialog` across **Login**, **Dashboard**, and **Mobile More sheet** (auto-hidden when standalone).
- **Phase 5 — Ephemeral Isolated Demo Sessions (`b49953e`):** Added `isEphemeralDemo` + `demoExpiresAt` on `User`, `server/src/services/demoSession.js` (fresh cloned demo user per `POST /api/auth/demo` and `demo@edumind.dev` login with zero previous chat leak + throttled 10-min cleanup via `userDataRegistry`), session-only auth cookie (omits `maxAge`/`expires`, `12h` JWT). Added `demoSession.test.js`.
- **Verified:** `npm run lint` (0 errors, 0 warnings), `npm test` (71/71 across 19 files), `npm --workspace=client run build` (`PWA v2.0.0`).

### UI Layout Fix, Upstash Redis, Resend Email & Cloudinary Media (`fix/ui-alignment-and-integrations`, 2026-12-20)
- **Locked decisions updated:** Q6 upgraded to Resend transactional email (CLI script `server/scripts/reset-password.js` kept as fallback); Q23 upgraded to Cloudinary signed direct uploads behind `FileStore` (`inline-fallback` when unset); Q27 Upstash Redis expanded with `cacheStore.js`, email cooldowns, live study presence, and Ops ping status.
- **Phase 1 — CSS/Layout/Sidebar/Notification Root-Cause Fixes (`68312fb`):**
  - Defined 5 missing CSS variable aliases (`--border`, `--bg-subtle`, `--danger`, `--success`, `--warn`) and 6 missing CSS classes (`.stats-grid`, `.stat-card`, `.badge`, `.btn.primary`, `.model-group`, `.print-report`).
  - Rebuilt `.sidebar` as a strict 3-zone flex column (`sidebar-top` pinned brand, `sidebar-nav` scrollable grouped links `Core` / `Practice & AI` / `Social & Class` / `Account` / `Admin`, `sidebar-account` pinned bottom card with avatar/photo, name, email/username, streak pill, Settings, Theme toggle, Sign out).
  - Rebuilt `NotificationBell` and `.notif-panel` with opaque surface, border, padding, max-height scroll, click-outside/`Esc` close, loading/empty/error states, timestamps, and mobile `<480px` centered sheet.
  - Wrapped `Flashcards`, `Classroom`, `Ops`, `WeeklyReport` in `<Page>` and added `pad` to raw `className="card"` blocks (`FocusTimer`, `ShareCard`, etc.).
- **Phase 2 — Upstash Redis (`server/src/services/cacheStore.js`):** Added `RedisCacheStore` + `MemoryCacheStore` fallback, `pingCache()`, `checkCooldown()`, `touchPresence()` / `countGroupPresence()`; wired into `/api/models` (1h TTL), `/api/catalog` (24h TTL), `flags.js` (30s TTL), and `/api/ops`.
- **Phase 3 — Resend Transactional Email (`server/src/services/mail/`):** Installed `resend`, added `EmailToken` model (SHA-256 hash only, TTL index), `emailVerifiedAt` + `emailPrefs` on `User`, branded HTML-escaped templates, forgot/reset password (`/reset-password`), email verification (`/verify-email`), weekly report email (`POST /api/report/weekly/email`), welcome email (fire-and-forget), Ops test email (`POST /api/ops/mail/test`).
- **Phase 4 — Cloudinary Signed Media (`server/src/services/media/cloudinary.js`, `routes/media.js`):** Installed `cloudinary`, added `MediaAsset` model, signed direct upload endpoint (`POST /api/media/sign`, folder-scoped `edumind/<userId>/<purpose>`), ownership prefix validation, custom avatar upload/remove in `Settings.jsx` + sidebar display, and remote asset cleanup in `userDataRegistry.js` on `DELETE /api/auth/me`.
- **Tutor themed dropdowns & Topic Recommender (`client/src/components/SearchableSelect.jsx`, `pages/Tutor.jsx`, `styles.css`, `packages/shared/src/schemas.js`, `server/src/routes/tutor.js`):**
  - Replaced native `<select>` elements in Tutor's scope bar (Subject and Speech speed) with upward-opening `ThemedSelect` (`placement="up"`, compact styling, mobile bottom-sheet below `760px`).
  - Added `TopicRecommenderCombobox` showing grouped **Recommended for you** (real weak topics from `/api/engine/summary`, mapped to catalog names), **Catalog topics** for the selected subject (`useCatalog()`), and free-text `Use "<typed>"` (`custom:<slug>`), with inline filtering, loading/empty/error states, right-aligned desktop popover (prevents `1280px` clipping), click-to-reopen after `Escape`, and `topicId` passed to `POST /api/tutor/ask/stream`.
  - Verified visually in Dark & Light themes at `1440×900`, `390×844`, and `320×700` (zero horizontal overflow, clean contrast, mobile bottom-sheets clear of tab bar).
- **Verified:** `npm run lint` (0 errors, 0 warnings), `npm test` (69/69 across 18 files), `npm --workspace=client run build` (`PWA v2.0.0`).

### Post-audit hardening & major upgrades (`fix/post-audit-hardening`, 2026-12-19)
Verified: `npm run lint` (clean), `npm test` (58/58 across 15 files), client production build (`PWA v2.0.0`), `npm audit` (6 remaining dev/build-only advisories; 0 server/router advisories).
**Phase B — Serverless consistency, data integrity & client UX**
- **Serverless-safe rate limiting (`server/src/services/rateLimitStore.js`, `models/index.js`, `middleware/aiGuard.js`, `app.js`):** Added `RedisRateLimitStore` (Upstash Redis) with `MongoRateLimitStore` atomic fallback (`RateLimitBucket` with TTL index) for auth, `ai-check`, and user-keyed `aiRateLimiter`. Added `rateLimitStore.test.js` (4 tests).
- **Mongo-persisted Ops feature flags (`server/src/config/flags.js`, `models/index.js`, `routes/ops.js`):** Added `FeatureFlag` collection with 5s TTL cache so `/api/ops` toggles persist across serverless instances. Added `flags.test.js` (2 tests).
- **Account deletion orphan cleanup (`server/src/services/userDataRegistry.js`):** Added `StudyGroup` registration, `hiddenFor` cleanup on `GroupPost`, `transferOrDeleteOwnedGroups`, and `transferOrDeleteOwnedClassrooms` (transfers ownership to earliest remaining member, or deletes empty group/classroom and cascaded memberships/posts/replies). Expanded `userDataRegistry.test.js` (3 tests).
- **Flashcards cursor pagination (`server/src/services/flashcards/cursor.js`, `routes/flashcards.js`, `client/src/pages/Flashcards.jsx`):** Fixed mismatched sort/cursor with deterministic `{ dueAt: 1, _id: 1 }` compound sort and opaque base64url cursor; added deduplicating "Load more" button in client UI. Added `cursor.test.js` (2 tests).
- **Settings per-section error banners (`client/src/pages/Settings.jsx`, `components/ui.jsx`):** Replaced single shared top banner with section-scoped states (`profileError`, `a11yError`, `shareError`, `aiError`, `pwError`, `emailError`, `dangerError`); added `role="alert"` / `aria-live` to `Banner`.
- **Mobile "More" sheet focus & history (`client/src/components/Layout.jsx`):** Added focus move on open, `Tab`/`Shift+Tab` trap, background `inert`, focus restore on close, and guarded `pushedMoreHistoryRef` / `navigatedFromMoreRef` history handling (no double-`back()` on scrim/Esc/navigation).
- **Shared API URL helper (`client/src/api.js`, `hooks/useVoiceInput.js`, `pages/Tutor.jsx`):** Exported `apiUrl()` honoring `VITE_API_URL` when set (else relative) and wired voice transcription uploads and Tutor SSE streaming through it with `credentials: "include"`.
- **Phase C — Breaking dependency upgrades**
- **Mongoose v9 (`server/package.json`):** Upgraded `mongoose` to v9 (resolves `mongodb` + `mongoose` critical advisories); updated `userSchema.pre("save")` hook signature in `server/src/models/index.js` to drop the `next` callback.
- **`react-router-dom` v7 (`client/package.json`):** Upgraded `react-router-dom` to v7 (resolves v6 `react-router` / `react-router-dom` advisories).
- Kept root `package-lock.json` as the sole lockfile.

### Native Flutter Android App (`flutter-app` branch) — Phase 0 (2027-01-02)
- **Locked decisions (supersedes Bubblewrap TWA for future Android releases; `client/` PWA stays live unchanged):**
  - **App:** Fully native Flutter app written from scratch in `mobile/` (`com.edumind.app`, `versionName 2.0.0`, `versionCode 20000` / `2.0.0+20000`, tags `app-vX.Y.Z`). `archive/mobile-flutter/` is reference only.
  - **Layout & Typography:** Material 3 Option A (Clean Layered M3) using locked Light (`#2F5BEA`, `#152253`, `#F4F6FC`, `#FFFFFF`, `#121A2E`) and Dark (`#5B83FF`, `#0D1226`, `#0A0E1C`, `#111729`, `#E8ECF7`) tokens via `EduMindTokens` `ThemeExtension`. Offline-bundled variable TTF fonts in `mobile/assets/fonts/`: `Plus Jakarta Sans`, `Inter`, `JetBrains Mono`.
  - **Navigation:** 5 tabs — `Today`, `Tutor`, `Library`, `Practice`, `Me` (`go_router` `StatefulShellRoute.indexedStack`). Classroom and doubts remain excluded.
  - **State & Math:** Plain `flutter_riverpod` (`3.5.0`, no `build_runner` codegen); `flutter_math_fork` (`0.7.4`) verified analyzing and rendering cleanly on Flutter `3.50.4` / Dart `3.14.4`.
  - **Backend & Auth:** Zero server changes for v2.0.0. `API_BASE_URL` defaults to `https://edumind-app.vercel.app/api` (`--dart-define` overridable). `ApiClient` parses `Set-Cookie: edumind_token=` on every response (captures rotated tokens), stores regular tokens in `flutter_secure_storage`, keeps demo tokens **in memory only**, sends `Authorization: Bearer` + `X-Timezone`, and signs out cleanly on non-auth `401`.
  - **Notifications:** Option C — in-app notifications + `flutter_local_notifications` scheduled reminders in v2.0.0; FCM deferred to a later phase.
  - **Extras in parity scope:** Placement assessment (`/api/assessment/*`), Cloudinary avatar upload (`/api/media/*`), shareable flashcard decks (`/api/share/deck/*`), and weekly report email (`/api/report/weekly/email`).
  - **Asset Links & Bubblewrap cleanup:** Keep `client/public/.well-known/assetlinks.json` permanently (protects existing TWA users and supports future App Links). Do not touch `client/`, `android-twa/`, or `.github/workflows/android-release.yml` until after real-phone verification in Phase 8.
- **Phase 0 changes:**
  - Created branch `flutter-app` and scaffolded `mobile/` (`Flutter 3.50.4`, `Dart 3.14.4`, `package:material_ui/material_ui.dart` imports).
  - Configured Android project (`com.edumind.app`, `minSdk 23`, `targetSdk 35`, `compileSdk 37`, `android:allowBackup="false"`, `android:fullBackupContent="false"`, `INTERNET` permission, env-var / gitignored `key.properties` release signing, EduMind launcher icons copied from `android-twa`).
  - Built `lib/config/app_config.dart`, `lib/theme/{app_tokens,app_theme}.dart`, `lib/services/{token_store,api_client}.dart`, `lib/state/providers.dart`, `lib/widgets/primitives.dart`, `lib/router/app_router.dart`, `lib/screens/{shell_screen,placeholder_hub_screens}.dart`, `lib/main.dart`.
  - Added `.github/workflows/flutter-release.yml` (runs `flutter analyze`, `flutter test`, verifies all 4 signing secrets, builds signed APK, checks cert SHA-256 matches `android-twa/twa-manifest.json`, supports `workflow_dispatch` smoke tests without publishing, marks `-rc`/prerelease tags as GitHub pre-releases).
  - Note: Local Windows environment has `ANDROID_HOME`/`ANDROID_SDK_ROOT` unset, so signed APK builds run on GitHub Actions.
- **Verified:** `flutter analyze` (0 issues), `flutter test` (5/5 passing, including `Set-Cookie` parsing, demo in-memory isolation, 5-tab shell, and `Math.tex` LaTeX rendering). Not tested on a real phone yet.
- **Phase 0 key files:** `mobile/pubspec.yaml`, `mobile/android/app/build.gradle.kts`, `mobile/android/app/src/main/AndroidManifest.xml`, `mobile/lib/config/app_config.dart`, `mobile/lib/theme/app_tokens.dart`, `mobile/lib/theme/app_theme.dart`, `mobile/lib/services/token_store.dart`, `mobile/lib/services/api_client.dart`, `mobile/lib/state/providers.dart`, `mobile/lib/widgets/primitives.dart`, `mobile/lib/router/app_router.dart`, `mobile/lib/screens/shell_screen.dart`, `mobile/lib/screens/placeholder_hub_screens.dart`, `mobile/lib/main.dart`, `mobile/test/phase0_test.dart`, `.github/workflows/flutter-release.yml`.

### Native Flutter Android App (`flutter-app` branch) — Phase 1 (2027-01-02)
- **Pre-coding checks confirmed:**
  - `X-Timezone` requires IANA strings (`Intl.DateTimeFormat` in `server/src/services/activity.js`); added `flutter_timezone` (`5.1.1`) via `TimezoneService` with safe `UTC` fallback in tests.
  - Reset password & verify email use single-use URL tokens (`?token=...`), so mobile screens support pasting the full URL or token plus `"I verified in browser — Refresh"`.
  - `tourDoneAt` lives on `User` (`PUT /api/auth/me { tourDone: true }`, mirrored locally under `edumind-tour-done:<userId>`); `AiDataNotice` is stateless.
- **Phase 1 changes:**
  - Added `lib/models/user_model.dart`, `lib/services/offline_cache.dart` (skips demo users, `clearUserScope()` on sign-out/401/demo switch), `lib/services/timezone_service.dart`, and `lib/state/auth_state.dart` (`AuthStatus.booting`/`authenticated`/`unauthenticated`, `sessionEpochProvider` resets user-scoped Riverpod providers, offline cache hydration on non-401 network errors).
  - Updated `lib/services/api_client.dart` to send IANA `X-Timezone`.
  - Added `lib/screens/auth/{boot,login,register,reset_password,verify_email,onboarding}_screen.dart` (including 5-step adaptive placement assessment via `/api/assessment/start` & `/answer` with `ModelPickerChip`).
  - Added `lib/widgets/{ai_data_notice,feature_tour,model_picker}.dart` (live `GET /api/models` picker sheet, 6-step native feature tour auto-shown for new/demo accounts).
  - Updated `lib/router/app_router.dart` (explicit `/boot` guard so `/login` never flashes on cold start) and `lib/screens/shell_screen.dart` (offline banner + Retry, auto-tour hook).
- **Verified:** `flutter analyze` (0 issues), `flutter test` (11/11 passing across `phase0_test.dart` and `phase1_test.dart`). Not tested on a real phone yet.

### Native Flutter Android App (`flutter-app` branch) — Phase 2 (2027-01-02)
- **Sanity checks confirmed:**
  - `client/vercel.json` rewrites `/api/:path*` to `https://edumind-app-ten.vercel.app/api/:path*`; `https://edumind-app.vercel.app/api` serves the same production API cleanly.
  - Web `client/src/api.js` passes model selection via `X-AI-Model` and `X-AI-Provider` headers — wired into `ApiClient.modelHeadersProvider` and cleared on sign-out.
  - Cold-start boot now clears stale `OfflineCache` user scope whenever `TokenStore` has no token.
- **Phase 2 changes:**
  - Added `share_plus` (`13.3.1`) and `path_provider` (`2.1.7`) for storage-permission-free `.md` assignment export via Android share sheet.
  - Added `lib/models/today_models.dart` and `lib/state/today_providers.dart` (stale-while-revalidate `OfflineCache` for Overview, Planner, Assignments; skips caching demo sessions).
  - Built `lib/screens/today/focus_timer_widget.dart` (wall-clock `endTimeMs` + `WidgetsBindingObserver` `resumed`, persisted active timer, single `idemKey` per session reused across retries for `POST /api/focus/complete`, `tabular-nums`).
  - Built `lib/screens/today/{today_screen,dashboard_tab,planner_tab,assignments_tab}.dart`: responsive `320px`-safe KPI grid, weak-topic callouts, due flashcards link, activity feed, goals CRUD, tasks toggle/reschedule/delete/add, `"Rebuild my week"` confirmation dialog (`POST /api/planner/generate` replaces uncompleted auto-scheduled tasks only), assignment generation + topic suggestion + submission grading + `.md` export.
  - Wired `TodayScreen` into `lib/router/app_router.dart`; scrollable underline tabs fix `320px` overflow.
- **Verified:** `flutter analyze` (0 issues), `flutter test` (13/13 passing across `phase0_test.dart`, `phase1_test.dart`, `phase2_test.dart` including `320px` `TodayScreen` layout test). Not tested on a real phone yet.

### Native Flutter Android App (`flutter-app` branch) — Phase 3 (2027-01-02)
- **Backend contract verified:**
  - `POST /api/tutor/ask/stream` emits SSE events: `meta`, `delta`, `done` (`sessionId`, `messageId`, `source`, `provider`, `model`, `resources`), and `error`.
  - `POST /api/voice/transcribe` accepts raw `audio/*` bytes (`<= 2 MB`, max `60s`) with `Content-Type: audio/mp4` (AAC-LC `.m4a` mono 16kHz/32kbps).
- **Phase 3 changes:**
  - Added `flutter_markdown_plus` (`2.0.2`), `record` (`7.2.0`), `flutter_tts` (`4.2.5`), and `url_launcher` (`6.3.3`).
  - Updated `AndroidManifest.xml` with `RECORD_AUDIO` permission and Android 11+ `<queries>` `TTS_SERVICE` intent.
  - Added `lib/models/tutor_models.dart` (incl. `markdownToSpeech` stripping code blocks, LaTeX, links, headings), `lib/services/tutor_sse_parser.dart` (`utf8.decoder` + line buffer), `lib/services/tutor_speech_service.dart`, and `lib/widgets/markdown_math_view.dart` (copyable fenced code blocks + `flutter_math_fork` with `onErrorFallback`; constructs `MarkdownStyleSheet` directly to avoid Flutter 3.50 `material_ui` vs `flutter/material` `ThemeData` mismatch).
  - Built `lib/screens/tutor/{tutor_screen,tutor_sessions_sheet}.dart`: SSE streaming with Stop (`CancelToken`, keeps partial reply) & Regenerate, cached searchable sessions sheet (pin/rename/delete), thumbs up/down feedback, copy, read aloud, off-topic guard card, Groq Whisper voice recording (60s/2MB guard, deletes temp file after upload), and Hands-free toggle (stops mic/TTS on leave or background).
  - Wired `TutorScreen` into `lib/router/app_router.dart`.
- **Verified:** `flutter analyze` (0 issues), `flutter test` (17/17 passing across `phase0`–`phase3`, incl. split multibyte UTF-8 SSE chunks, `markdownToSpeech`, malformed mid-stream LaTeX fallback, and `320px` `TutorScreen`). Not tested on a real phone yet.

### Native Flutter Android App (`flutter-app` branch) — Phase 4 (2027-01-02)
- **Packages & permissions:** Added `file_picker` (`13.6.3`, using new `List<PlatformFile>` API) and `image_picker` (`1.2.4`) — zero legacy storage or `CAMERA` manifest permissions required (uses SAF & Android Photo Picker / system camera intent).
- **Phase 4 changes:**
  - Added `lib/models/library_models.dart` (incl. `extractDeckSlug` for URL or bare slug, `NoteArtefactItem.toReadableMarkdown()`) and `lib/state/library_providers.dart` (cached notes & flashcards, skipping Demo).
  - Built `lib/screens/library/notes_tab.dart`: PDF pick, camera/gallery scan (`maxWidth/maxHeight: 1600`, `imageQuality: 78`), paste text, `<= 2.7 MB` pre-base64 byte cap, editable extracted-text review (`POST /api/notes/extract` → `POST /api/notes/sources`), artefact generation (`summary`, `keyPoints`, `glossary`, `flashcards`, `examQuestions`) rendered via `MarkdownMathView`, and `"Add to deck"` (`POST /api/flashcards/from-note/:artefactId`).
  - Built `lib/screens/library/flashcards_tab.dart`: due-today SM-2 review card with reduced-motion-safe flip and scrollable `MarkdownMathView` faces, Again/Hard/Good/Easy (`1/3/4/5`) ratings invalidating `dashboardProvider`, add card, AI deck generator (`/generate` + `/bulk`), deck sharing (`share_plus` + `https://edumind-app.vercel.app/share/deck/<slug>`), and cloning from pasted URL or slug.
  - Built `lib/screens/library/library_screen.dart` and wired it into `lib/router/app_router.dart`.
- **Verified:** `flutter analyze` (0 issues), `flutter test` (20/20 passing across `phase0`–`phase4`, incl. `320px` `LibraryScreen` & flashcard flip test). Not tested on a real phone yet.

### Native Flutter Android App (`flutter-app` branch) — Phase 5 (2027-01-02)
- **Phase 4 sanity check confirmed:** `notes_tab.dart` attaches at most 1 file per `/api/notes/extract` request, so the 2.7 MB check equals the combined total cap.
- **Phase 5 changes:**
  - Added `lib/models/practice_models.dart` and `lib/state/practice_providers.dart` (cached Saved Questions, Quiz History, and Mock Overview; skips Demo).
  - Built `lib/screens/practice/quiz_tab.dart`: all 4 quiz types (`mcq`, `true-false`, `numerical` with decimal/signed keypad, `assertion-reason`), `MarkdownMathView` rendering, topic suggestion, bookmark toggle, server-side grading + auto revision-task banner, `PopScope` leave confirmation, Saved Questions bank, Recent Attempts history, `ModelPickerChip`, `AiDataNotice`. Invalidates `dashboardProvider` & `plannerProvider` on submit.
  - Built `lib/screens/practice/mock_tab.dart`: Aptitude, Timed Exam, Technical & HR STAR interview launcher with daily quota badge, wall-clock `endTime` + `WidgetsBindingObserver` (`resumed`) countdown (`tabular-nums`) with single-fire auto-submit guard, `PopScope` exit confirmation, accessible `320px`-safe Question Palette sheet (icons + labels, not color alone), `"Disagree with grade"` flagging, and review reports.
  - Built `lib/screens/practice/practice_screen.dart` and wired it into `lib/router/app_router.dart`.
- **Verified:** `flutter analyze` (0 issues), `flutter test` (22/22 passing across `phase0`–`phase5`, incl. `320px` `PracticeScreen` showing all 4 quiz types). Not tested on a real phone yet.

### Native Flutter Android App (`flutter-app` branch) — Phase 6 (2027-01-02)
- **Phase 5 check confirmed:** `mock_tab.dart` already invalidates `dashboardProvider` and `plannerProvider` on mock submit.
- **Modular `Me` hub & sub-routes:**
  - `lib/screens/me/me_screen.dart` linking to dedicated `go_router` routes: `/me/insights`, `/me/career`, `/me/friends`, `/me/groups` (plus Phase 7 entry points).
  - `lib/screens/me/insights/{insights_charts,insights_screen}.dart`: theme-token `CustomPainter` `TrendLineChart`, subject mastery bars, horizontally scrollable 12-week `ActivityHeatmap`, Weekly Report + email trigger, Exam Readiness + 14-day backward plan (invalidates `plannerProvider` & `dashboardProvider`), AI Study Coach (`ModelPickerChip`, `AiDataNotice`), `OfflineCache`.
  - `lib/screens/me/career/career_screen.dart`: role match comparison, versioned roadmap generator (`4/8/12w`), `"Add to Planner"` (invalidates `plannerProvider` & `dashboardProvider`), `OfflineCache`.
  - `lib/screens/me/social/friends_screen.dart`: Friends & Duo Streaks, invite code copy/share, opt-in global leaderboard, XP/level & weekly streak freeze (invalidates `dashboardProvider`), Badges, confirmation dialogs, Demo read-only guard.
  - `lib/screens/me/groups/groups_screen.dart`: create/join study groups, copy/share code, opt-in partner matching, leave confirmation, and async Group Board with **ETag `If-None-Match` polling (`validateStatus` accepts `304`)** paused on leave/background (`WidgetsBindingObserver`).
- **Verified:** `flutter analyze` (0 issues), `flutter test` (24/24 passing across `phase0`–`phase6`, incl. `320px` charts, heatmap, and `MeScreen` hub). Not tested on a real phone yet.

### Native Flutter Android App (`flutter-app` branch) — Phase 7 (2027-01-02)
- **Phase 6 parity spot-check (deferred optional extras after v2.0.0-rc phone test):** Editable Exam Readiness weight sliders, inline roadmap milestone toggle checkboxes, friend nudges/shared goals, and group post replies/pin/report/delete can be added cleanly as a post-RC polish pass.
- **Local notifications & Android CI readiness:**
  - Added `flutter_local_notifications` (`23.2.0`) and `timezone` (`0.11.2`).
  - Enabled `isCoreLibraryDesugaringEnabled = true` + `coreLibraryDesugaring("com.android.tools:desugar_jdk_libs:2.1.5")` in `mobile/android/app/build.gradle.kts`.
  - Added `POST_NOTIFICATIONS` permission in `AndroidManifest.xml` (uses **inexact** `AndroidScheduleMode.inexactAllowWhileIdle`, zero exact-alarm permissions).
  - `lib/services/local_notifications_service.dart` schedules daily reminders via `TimezoneService` IANA zone and cancels all on logout/account deletion (`AuthNotifier._resetLocalSession`).
- **Global accessibility & Material ripple fix:**
  - Wired `textSize`, `highContrast`, and `reducedMotion` globally via `MediaQuery` in `lib/main.dart`.
  - Updated `SurfaceCard` (`lib/widgets/primitives.dart`) to use `Material` so `SwitchListTile`/`ListTile` ripples work cleanly in Flutter `3.50`.
- **Phase 7 screens & routes (`/me/settings`, `/me/notifications`, `/me/ops`, `/me/about`):**
  - `settings_screen.dart`: theme selector, local reminder toggle, Cloudinary avatar upload/remove (`512×512`, `imageQuality: 85`), accessibility toggles, `"Test all providers"`, Share Card toggle/link, JSON export (`path_provider` + `share_plus`), `logout-all` & `DELETE /me` with confirmations and Demo guards.
  - `notifications_screen.dart`: inbox with mark read/all, dismiss, and tap-to-navigate.
  - `ops_screen.dart` (admin-gated via `user.isAdmin`): provider health, p50/p95 latency, feature flags, test email.
  - `about_screen.dart`: version `v2.0.0 (build 20000)` + full `AiDataNotice`.
- **Verified:** `flutter analyze` (0 issues), `flutter test` (28/28 passing across `phase0`–`phase7`, incl. `320px` + `1.24×` XL text scale `SettingsScreen`, `AboutScreen`, and admin-gated `Owner Ops`). Not tested on a real phone yet.
- **Pre-flight check before `app-v2.0.0-rc.1` (2027-01-02):**
  - Added `RECEIVE_BOOT_COMPLETED`, `ScheduledNotificationReceiver`, and `ScheduledNotificationBootReceiver` to `mobile/android/app/src/main/AndroidManifest.xml` (not merged by `flutter_local_notifications 23.2.0` manifest).
  - R8/ProGuard minification is currently off in `build.gradle.kts` (`isMinifyEnabled` unset / default false), so notification classes and `@mipmap/ic_launcher` are safe in release builds.
  - Denied Android 13+ notification permission is caught safely inside `LocalNotificationsService.requestPermission()` / `setDailyReminder()`.
  - Deferred to `v2.1.0` polish: `dyslexiaFont` visual font/letter-spacing hook, `PUT /auth/email`, `PUT /auth/password`, profile/stream/subjects editing, friend nudges/block/report/shared goals, Exam Readiness weight sliders, inline roadmap milestone toggles, and group post replies/pin/report/delete.

### Stage 2 — Security Hardening, CSP, PWA Safety & Mobile R8 Split APKs (`flutter-app`, 2027-01-02)
- **Server & Shared (`2d5f9c8`):**
  - Switched Gemini REST/streaming/models/OCR auth from `?key=` query string to `x-goog-api-key` header and added `sanitizeUrlForLog()` in `services/ai/errors.js`.
  - Wrapped `decodeURIComponent()` in `try/catch` in `middleware/auth.js` and preferred `bearer || cookieToken`.
  - Moved `validateBody(...)` before `aiRateLimiter` / `aiDailyQuota` across all AI endpoints so invalid `400` requests don't burn quota.
  - Added Redis/Mongo `createRateLimitStore()` to `friends.js` and `groups.js`; added `pushPrefs` and missing Zod schemas (`forgotPassword`, `resetPassword`, `verifyEmailConfirm`, `createTask`, `updateTask`, `rescheduleTask`, `createGoal`, `updateGoal`, `updateAssignment`, `updateOpsFlag`) in `packages/shared/src/schemas.js`.
  - Added upstream timeouts to streaming Gemini/Groq and Whisper `/voice/transcribe`, wrapped `extractJSON()` fallback parse to throw `AIUnavailable (503)`, tightened `isOwnedPublicId()` to strict regex, bounded `/api/ops` and `/api/tutor/sessions` queries, removed unused `morgan` & `modelFromRequest`, and added compound indexes on `Quiz ({ user, updatedAt: -1 })` and `Attempt ({ user, createdAt: -1 })`.
- **Web Client (`519be3d`):**
  - Moved inline theme script from `client/index.html` to `client/public/theme-init.js` (zero `'unsafe-inline'` in `script-src`).
  - Added global security headers + CSP in `client/vercel.json` covering verified origins (`va.vercel-scripts.com`, `vitals.vercel-insights.com`, `fonts.googleapis.com`, `fonts.gstatic.com`, `res.cloudinary.com`, `api.cloudinary.com`), preserving `.well-known/assetlinks.json`, SW, manifest, and `/api/*` rewrite.
  - Restricted Workbox `edumind-api-readonly` to public `/api/catalog` only (all private GETs `NetworkOnly`; offline study data stays in IndexedDB).
  - Awaited `Promise.allSettled([clearRuntimeCaches(), clearOfflineStore()])` on logout, logoutAll, user switch, and before `401` redirects.
  - Added `safeHttpUrl()` check in `ResourceList` and `Career.jsx`, migrated remaining direct `localStorage` calls to `safeLocal`, removed unreachable `client/public/offline.html`, and removed unused `VITE_SENTRY_DSN` from `client/.env.example`.
- **Mobile & CI (`3ae7e0b`):**
  - Enforced `http`/`https` + non-empty host on `launchUrl` (`markdown_math_view.dart`, `tutor_screen.dart`), validated `https://api.cloudinary.com` + timeouts on avatar upload, deleted `edumind-export.json` after sharing, disposed delete-account `TextEditingController`, removed unused `placeholder_hub_screens.dart`, removed bogus `/progress` fallback on `/flashcards/due`, added `/me/ops` router guard, and normalized `_isAuthEndpoint`.
  - Moved `sessionEpochProvider` to `providers.dart`, guarded `_captureCookieToken()` and all `OfflineCache.saveJson()` writes against cross-session races, and expanded `OfflineCache.clearUserScope()` / `_clearCacheForSwitch()` to clear focus timer, reminder pref, tour keys, model selection, and local notifications.
  - Added `network_security_config.xml` (`cleartextTrafficPermitted="false"`) and `data_extraction_rules.xml` (`AndroidManifest.xml`).
  - Removed debug-signing fallback in `build.gradle.kts` (throws `GradleException` on release tasks without signing credentials), enabled R8 `isMinifyEnabled = true` + `isShrinkResources = true` with defensive `proguard-rules.pro` and `res/raw/keep.xml`.
  - Updated `.github/workflows/flutter-release.yml` to build `--split-per-abi --target-platform android-arm64,android-arm --obfuscate --split-debug-info`, verify SHA-256 on **each** split APK against `android-twa/twa-manifest.json` (unchanged until Stage 3), upload debug symbols as a workflow artifact only (not published to GitHub Release), and publish `arm64-v8a` + `armeabi-v7a` APKs.
- **Verified:** `npm run lint` (0 errors), `npm test` (31/31 files, 137/137 tests), `npm --workspace=client run build` (PWA v2.0.0, 86 precache entries), `flutter analyze` (0 issues), `flutter test` (28/28 passed).
- **Pending real-phone QA:** Tag & test `app-v2.0.0-rc.5` (R8 + obfuscated `arm64-v8a` split APK over `v1.2.0`) before Stage 3 cleanup.
