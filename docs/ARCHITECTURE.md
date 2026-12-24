# EduMind AI — Architecture

## 1. Request & Deployment Topology

```mermaid
flowchart LR
  U[Browser / Installed PWA] -->|Same-origin /api/*| VC[Vercel Client Project]
  VC -->|/api/:path* rewrite| VS[Vercel Server Function - bom1]
  VS --> M[(MongoDB Atlas - ap-south-1\nedumind_mern)]
  VS --> R[(Upstash Redis\nQuotaStore & Leaderboard)]
  VS --> G[Groq API\nChat & Whisper STT]
  VS --> GM[Google Gemini API\nStructured JSON & OCR]
  VS --> OR[OpenRouter\nFallback]
```

## 2. Learning Engine Write Path (`recordActivity`)

```mermaid
flowchart TD
  A[Quiz / Tutor / Focus / Flashcard / Task / Doubt] --> B[recordActivity]
  B --> C[ActivityEvent\nidempotent on idemKey, 180d TTL]
  B --> D[TopicMastery\nO(1) upsert]
  B --> E[DailyRollup\nheatmap & minutes]
  B --> F[UserStats & UserBadge\nXP, ISO weekKey, badges]
  B --> G[DuoStreak & Streak\nuser timezone]
```

## 3. AI Routing & Failover

- **Dynamic Discovery (`GET /api/models`):** Queries Groq `/openai/v1/models` and Gemini `/v1beta/models`, tags capabilities (`chat`, `json`, `vision`, `pdf`, `stt`, `tts`), and caches in `ModelCatalog`.
- **Task Routing:** Routes `tutor`/`doubts`/`stt` to Groq and `quiz`/`planner`/`career`/`notes`/`mock` to Gemini with `responseSchema`, honouring user overrides from `<ModelPicker />`.
- **Resilience:** Circuit breaker per `(provider, model)` + automatic failover + `mock` provider (`AI_PROVIDER=mock`) for CI and load tests. No canned fallbacks (`503 AI_UNAVAILABLE`).
