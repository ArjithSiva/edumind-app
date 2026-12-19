# EduMind AI — Scalability Blueprint

EduMind AI is a personal/portfolio showcase built on free tiers with explicit adapter seams so every bottleneck has a documented upgrade step without rewriting business logic.

## Seams & Upgrade Path

| Concern | Ships First (Free Tier) | Scale Step (Adapter Already in Place) |
|---|---|---|
| **API Compute** | Stateless Express exported from `server/src/app.js` for Vercel Functions (`bom1`, Fluid compute) | Scales horizontally across instances automatically, or deploys to Fly.io / Cloud Run / Railway |
| **Database** | MongoDB Atlas M0 (`ap-south-1`, `edumind_mern`), cached connection (`maxPoolSize: 5`), indexed + paginated queries | Upgrade to M10+ dedicated cluster; route analytics reads to secondary; shard by `userId` |
| **Data Growth** | `ActivityEvent` 180-day TTL, `AiCallLog` 30-day TTL, `Notification` 60-day TTL; materialised `TopicMastery` & `DailyRollup` | Archive cold events to object storage |
| **Quotas & Leaderboards** | `QuotaStore` & `LeaderboardStore` interfaces (Mongo-atomic + Upstash Redis adapters) | Enable Upstash Redis (`UPSTASH_REDIS_REST_URL` / `TOKEN`) |
| **Long Work** | `Job` collection + `GET /api/jobs/:id` polling | Plug QStash / Vercel Queues / Inngest behind the job interface |
| **Files** | `FileStore` interface (`InlineFileStore` <= 4 MB) | Swap in Vercel Blob / S3 / R2 direct client uploads |
| **Realtime** | ETag-polled async boards (`304 Not Modified`) behind `Realtime` pattern | Swap in Ably / Pusher managed realtime |

## Honest Limits

- **Atlas M0:** ~100 ops/second and 512 MB storage ceiling.
- **Vercel Hobby:** Non-commercial; 4.5 MB request body limit.
- **Load Testing:** Run `k6 run tests/load/k6-smoke.js` against `AI_PROVIDER=mock` to measure p50/p95 latency and error rates on your target deployment. Never publish unmeasured capacity claims.
