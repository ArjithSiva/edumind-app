import { Router } from "express";
import { updateOpsFlagSchema } from "@edumind/shared/schemas";
import { protect } from "../middleware/auth.js";
import { validateBody } from "../middleware/validate.js";
import { AiCallLog, AiQuota, Job, User, Quiz, Attempt, Flashcard, NoteSource, PushSubscription, MediaAsset } from "../models/index.js";
import { getAllFlagsAsync, setFlagOverrideAsync } from "../config/flags.js";
import { activeProvider, activeModel, aiConfigured, AI_ROUTES } from "../services/ai.js";
import { isPushConfigured } from "../services/push.js";
import { pingCache } from "../services/cacheStore.js";
import { getMailStatus, sendMail } from "../services/mail/index.js";
import { testEmailTemplate } from "../services/mail/templates.js";
import { getMediaStatus } from "../services/media/cloudinary.js";
import { getConfig } from "../config/index.js";

const router = Router();
router.use(protect);

function requireAdmin(req, res, next) {
  if (!req.user?.isAdmin) {
    return res.status(403).json({ message: "Owner Ops access required" });
  }
  next();
}

router.use(requireAdmin);

function percentile(sorted, p) {
  if (!sorted.length) return 0;
  const idx = Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length));
  return sorted[idx];
}

router.get("/", async (_req, res, next) => {
  try {
    const since = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const d30 = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
    const d60 = new Date(Date.now() - 60 * 24 * 60 * 60 * 1000);
    const d90 = new Date(Date.now() - 90 * 24 * 60 * 60 * 1000);
    const [
      logs,
      jobCounts,
      users,
      quizzes,
      attempts,
      flashcards,
      notes,
      pushSubscriptions,
      quotaAgg,
      oldAssets,
      activeAvatarIds,
      warn60Count,
      delete90Count,
    ] = await Promise.all([
      AiCallLog.find({ ts: { $gte: since } }).select("provider outcome latencyMs").sort({ ts: -1 }).limit(2000).lean(),
      Job.aggregate([{ $group: { _id: "$status", count: { $sum: 1 } } }]),
      User.countDocuments(),
      Quiz.countDocuments(),
      Attempt.countDocuments(),
      Flashcard.countDocuments(),
      NoteSource.countDocuments(),
      PushSubscription.countDocuments(),
      AiQuota.aggregate([{ $group: { _id: "$day", totalCalls: { $sum: "$count" } } }, { $sort: { _id: -1 } }, { $limit: 7 }]),
      MediaAsset.find({ createdAt: { $lt: d30 } }).select("publicId purpose bytes createdAt").limit(200).lean(),
      User.distinct("avatarPublicId", { avatarPublicId: { $ne: "" } }),
      User.countDocuments({
        isAdmin: { $ne: true },
        isDemo: { $ne: true },
        $or: [{ lastActiveDate: { $lt: d60, $gte: d90 } }, { lastActiveDate: null, createdAt: { $lt: d60, $gte: d90 } }],
      }),
      User.countDocuments({
        isAdmin: { $ne: true },
        isDemo: { $ne: true },
        $or: [{ lastActiveDate: { $lt: d90 } }, { lastActiveDate: null, createdAt: { $lt: d90 } }],
      }),
    ]);

    const avatarSet = new Set(activeAvatarIds || []);
    const unusedAssets = oldAssets.filter((a) => !avatarSet.has(a.publicId));

    const latencies = logs.map((l) => Number(l.latencyMs) || 0).sort((a, b) => a - b);
    const errorCount = logs.filter((l) => l.outcome && l.outcome !== "ok" && l.outcome !== "success").length;
    const byProvider = {};
    for (const l of logs) {
      const p = l.provider || "unknown";
      if (!byProvider[p]) byProvider[p] = { total: 0, errors: 0 };
      byProvider[p].total += 1;
      if (l.outcome && l.outcome !== "ok" && l.outcome !== "success") byProvider[p].errors += 1;
    }

    res.json({
      providerHealth: {
        activeProvider: activeProvider(),
        activeModel: activeModel(),
        aiConfigured: aiConfigured(),
        byProvider,
      },
      latency24h: {
        count: logs.length,
        p50Ms: percentile(latencies, 50),
        p95Ms: percentile(latencies, 95),
        errorRate: logs.length ? Math.round((errorCount / logs.length) * 1000) / 10 : 0,
      },
      jobs: Object.fromEntries(jobCounts.map((j) => [j._id, j.count])),
      collections: { users, quizzes, attempts, flashcards, notes, pushSubscriptions },
      push: { configured: isPushConfigured(), subscriptions: pushSubscriptions },
      fallbackOrder: {
        tutor: `${AI_ROUTES.tutor.primary} → ${AI_ROUTES.tutor.fallback}`,
        quiz: `${AI_ROUTES.quiz.primary} → ${AI_ROUTES.quiz.fallback}`,
        notes: `${AI_ROUTES.notes.primary} → ${AI_ROUTES.notes.fallback}`,
      },
      retentionDryRun: {
        mode: "dry-run-only",
        warn60Days: warn60Count,
        delete90Days: delete90Count,
        adminsExempt: true,
      },
      mediaUnusedPreview: {
        mode: "dry-run-only",
        count: unusedAssets.length,
        sample: unusedAssets.slice(0, 10),
      },
      quotaLast7Days: quotaAgg,
      cache: await pingCache(),
      mail: getMailStatus(),
      media: getMediaStatus(),
      sentry: { configured: Boolean(getConfig().SENTRY_DSN) },
      flags: await getAllFlagsAsync(),
    });
  } catch (err) {
    next(err);
  }
});

router.patch("/flags", validateBody(updateOpsFlagSchema), async (req, res, next) => {
  try {
    const { name, enabled } = req.body;
    const ok = await setFlagOverrideAsync(name, enabled, { updatedBy: req.user?._id || null });
    if (!ok) return res.status(404).json({ message: "Unknown flag" });
    res.json({ flags: await getAllFlagsAsync({ force: true }) });
  } catch (err) {
    next(err);
  }
});

router.post("/mail/test", async (req, res, next) => {
  try {
    const to = String(req.body?.to || req.user?.email || "").trim();
    if (!to || !to.includes("@")) {
      return res.status(400).json({ message: "Provide a valid recipient email." });
    }
    const result = await sendMail({
      to,
      ...testEmailTemplate({ sentAt: new Date().toISOString() }),
    });
    res.json({ ok: true, id: result.id, provider: result.provider });
  } catch (err) {
    res.status(err?.status || 502).json({ code: err?.code || "MAIL_ERROR", message: err?.message || "Failed to send test email." });
  }
});

export default router;
