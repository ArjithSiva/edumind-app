import express from "express";
import cors from "cors";
import helmet from "helmet";
import rateLimit from "express-rate-limit";
import mongoose from "mongoose";
import { buildOpenApiSpec } from "@edumind/shared/openapi";

import { getConfig } from "./config/index.js";
import { ensureMongo, connectMongo } from "./lib/mongo.js";
import { requestLogger } from "./lib/logger.js";
import { protect } from "./middleware/auth.js";
import { notFound, errorHandler } from "./middleware/error.js";
import { activeProvider, activeModel, aiConfigured, livePing, resolveOverrideFromRequest } from "./services/ai.js";
import { createRateLimitStore } from "./services/rateLimitStore.js";

import authRoutes from "./routes/auth.js";
import tutorRoutes from "./routes/tutor.js";
import quizRoutes from "./routes/quiz.js";
import plannerRoutes from "./routes/planner.js";
import progressRoutes from "./routes/progress.js";
import assignmentRoutes from "./routes/assignments.js";
import assessmentRoutes from "./routes/assessment.js";
import modelRoutes from "./routes/models.js";
import catalogRoutes from "./routes/catalog.js";
import engineRoutes from "./routes/engine.js";
import readinessRoutes from "./routes/readiness.js";
import friendsRoutes from "./routes/friends.js";
import gamificationRoutes from "./routes/gamification.js";
import mockRoutes from "./routes/mock.js";
import roadmapRoutes from "./routes/roadmap.js";
import notesRoutes from "./routes/notes.js";
import voiceRoutes from "./routes/voice.js";
import groupsRoutes from "./routes/groups.js";
import focusRoutes from "./routes/focus.js";
import flashcardsRoutes from "./routes/flashcards.js";
import notificationsRoutes from "./routes/notifications.js";
import reportRoutes from "./routes/report.js";
import opsRoutes from "./routes/ops.js";
import shareRoutes from "./routes/share.js";
import mediaRoutes from "./routes/media.js";
import cronRoutes from "./routes/cron.js";

const config = getConfig();

const app = express();
app.set("trust proxy", 1);
app.use(helmet());

/* ----------------------------------------------------------------- CORS */
const origins = config.CLIENT_URL.split(",").map((s) => s.trim()).filter(Boolean);
const vercelSlug = config.CLIENT_VERCEL_PROJECT.trim().replace(/[^a-z0-9-]/gi, "");
const vercelScope = config.CLIENT_VERCEL_SCOPE.trim().replace(/[^a-z0-9-]/gi, "");
const vercelPreviewRe = vercelSlug
  ? vercelScope
    ? new RegExp(`^${vercelSlug}(?:-[a-z0-9-]+-${vercelScope})?\\.vercel\\.app$`, "i")
    : new RegExp(`^${vercelSlug}\\.vercel\\.app$`, "i")
  : null;

app.use(cors({
  origin(origin, cb) {
    if (!origin) return cb(null, true);
    if (origins.includes(origin)) return cb(null, true);
    if (vercelPreviewRe) {
      try {
        if (vercelPreviewRe.test(new URL(origin).hostname)) return cb(null, true);
      } catch { /* invalid origin */ }
    }
    const err = new Error(`Origin ${origin} is not allowed by CORS`);
    err.status = 403;
    cb(err);
  },
  credentials: true,
}));

// Smart Notes uploads arrive as base64 JSON; allow a larger body on that route only
// (Vercel caps request bodies at ~4.5 MB, so stay under it).
app.use("/api/notes", express.json({ limit: "4mb" }));
app.use(express.json({ limit: "1mb" }));
app.use(requestLogger);

/* ---------------------------------------------------------- rate limits */
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 40,
  standardHeaders: true,
  legacyHeaders: false,
  store: createRateLimitStore({ prefix: "rl:auth:", windowMs: 15 * 60 * 1000 }),
  message: { message: "Too many attempts. Wait 15 minutes and try again." },
});
app.use("/api/auth", ensureMongo);
// Only credential and account-creating endpoints are limited. Limiting every
// /api/auth call also counted GET /me, which locked out shared networks.
app.use(
  ["login", "register", "demo", "password", "email", "forgot-password", "reset-password", "verify-email"].map((p) => `/api/auth/${p}`),
  authLimiter
);

/* -------------------------------------------------------------- health & docs */
app.get("/", (_req, res) => res.json({ name: "EduMind AI API", version: "1.0.0", docs: "/api/docs" }));

app.get("/api/health", (_req, res) => res.json({
  status: "ok",
  uptime: Math.round(process.uptime()),
  aiProvider: activeProvider(),
  aiModel: activeModel(),
  aiConfigured: aiConfigured(),
  timestamp: new Date().toISOString(),
}));

app.get("/api/ready", async (_req, res) => {
  try {
    await connectMongo();
    await mongoose.connection.db.admin().ping();
    res.json({
      status: "ready",
      db: mongoose.connection.name,
      providers: {
        groq: Boolean(config.GROQ_API_KEY),
        gemini: Boolean(config.GEMINI_API_KEY),
        openrouter: Boolean(config.OPENROUTER_API_KEY),
      },
    });
  } catch (err) {
    res.status(503).json({ status: "not_ready", message: err.message });
  }
});

const openApiSpec = buildOpenApiSpec();
app.get("/api/docs", (_req, res) => res.json(openApiSpec));

const aiCheckLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 5,
  standardHeaders: true,
  legacyHeaders: false,
  store: createRateLimitStore({ prefix: "rl:aicheck:", windowMs: 60 * 1000 }),
  message: { message: "Too many connection tests. Wait a minute and try again." },
});
// Signed-in users only: it makes a real (billable) upstream call with a caller-chosen model.
app.get("/api/health/ai-check", ensureMongo, protect, aiCheckLimiter, async (req, res, next) => {
  try {
    const override = req.query.model
      ? { provider: req.query.provider || undefined, model: String(req.query.model) }
      : await resolveOverrideFromRequest(req);
    const result = await livePing({
      force: req.query.force === "1",
      provider: override.provider,
      model: override.model,
    });
    res.json(result);
  } catch (err) {
    next(err);
  }
});

// Concurrent probe against all configured AI providers (never exposes API keys).
app.post("/api/health/ai-check/all", ensureMongo, protect, aiCheckLimiter, async (_req, res, next) => {
  try {
    const candidates = [
      { id: "groq", configured: Boolean(config.GROQ_API_KEY) },
      { id: "gemini", configured: Boolean(config.GEMINI_API_KEY) },
      { id: "openrouter", configured: Boolean(config.OPENROUTER_API_KEY) },
    ];
    if (activeProvider() === "mock") {
      candidates.push({ id: "mock", configured: true });
    }
    const checkedAt = new Date().toISOString();
    const providers = await Promise.all(
      candidates.map(async (c) => {
        if (!c.configured) {
          return { id: c.id, configured: false, status: "unconfigured", model: null, latencyMs: null, checkedAt };
        }
        try {
          const r = await livePing({ force: true, provider: c.id });
          return {
            id: c.id,
            configured: true,
            status: r.ok ? "ok" : "failing",
            model: r.model || null,
            latencyMs: r.latencyMs ?? null,
            ...(r.error ? { error: r.error } : {}),
            checkedAt,
          };
        } catch (err) {
          return {
            id: c.id,
            configured: true,
            status: "failing",
            model: null,
            latencyMs: null,
            error: err?.message || "Probe failed",
            checkedAt,
          };
        }
      })
    );
    res.json({ checkedAt, providers });
  } catch (err) {
    next(err);
  }
});

/* -------------------------------------------------------------- routes */
app.use(ensureMongo);

app.use("/api/auth", authRoutes);
app.use("/api/tutor", tutorRoutes);
app.use("/api/quiz", quizRoutes);
app.use("/api/planner", plannerRoutes);
app.use("/api/progress", progressRoutes);
app.use("/api/assignments", assignmentRoutes);
app.use("/api/assessment", assessmentRoutes);
app.use("/api/models", modelRoutes);
app.use("/api/catalog", catalogRoutes);
app.use("/api/engine", engineRoutes);
app.use("/api/readiness", readinessRoutes);
app.use("/api/friends", friendsRoutes);
app.use("/api/gamification", gamificationRoutes);
app.use("/api/mock", mockRoutes);
app.use("/api/roadmap", roadmapRoutes);
app.use("/api/notes", notesRoutes);
app.use("/api/voice", voiceRoutes);
app.use("/api/groups", groupsRoutes);
app.use("/api/focus", focusRoutes);
app.use("/api/flashcards", flashcardsRoutes);
app.use("/api/notifications", notificationsRoutes);
app.use("/api/report", reportRoutes);
app.use("/api/ops", opsRoutes);
app.use("/api/share", shareRoutes);
app.use("/api/media", mediaRoutes);
app.use("/api/cron", cronRoutes);

app.use(notFound);
app.use(errorHandler);

export default app;
