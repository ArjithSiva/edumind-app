import { Router } from "express";
import { careerGenerateSchema } from "@edumind/shared/schemas";
import { CareerPlan, Attempt } from "../models/index.js";
import { protect } from "../middleware/auth.js";
import { aiRateLimiter, aiDailyQuota } from "../middleware/aiGuard.js";
import { validateBody } from "../middleware/validate.js";
import { asyncHandler } from "../middleware/error.js";
import { completeJSON, aiConfigured, resolveOverrideFromRequest, AIUnavailable } from "../services/ai.js";
import { careerPrompt } from "../services/prompts.js";
import { sanitizeResources, sanitizeCertifications } from "../services/resources.js";

const router = Router();
router.use(protect);

/** GET /api/career — last saved plan */
router.get("/", asyncHandler(async (req, res) => {
  const plan = await CareerPlan.findOne({ user: req.user._id }).sort({ createdAt: -1 }).lean();
  res.json({ plan });
}));

/** POST /api/career/generate  { interests: [], strengths: [] } */
router.post("/generate", aiRateLimiter, aiDailyQuota, validateBody(careerGenerateSchema), asyncHandler(async (req, res) => {
  const interests = req.body.interests;
  const strengths = req.body.strengths;

  const rows = await Attempt.aggregate([
    { $match: { user: req.user._id } },
    { $group: { _id: "$subject", avg: { $avg: "$percentage" } } },
  ]);
  const perf = rows.map((r) => ({ subject: r._id, average: Math.round(r.avg) }));

  if (!aiConfigured()) throw new AIUnavailable("No AI provider key is configured on the server.");
  const override = await resolveOverrideFromRequest(req);
  const data = await completeJSON({
    feature: "career",
    userId: req.user._id,
    prompt: careerPrompt(req.user, interests, strengths, perf),
    provider: override.provider,
    model: override.model,
    maxTokens: 2600,
  });
  const list = Array.isArray(data) ? data : data.recommendations;
  const recommendations = (list || []).filter((r) => r?.role).slice(0, 5).map((r) => ({
    role: String(r.role),
    match: Math.min(100, Math.max(0, Number(r.match) || 70)),
    why: String(r.why || ""),
    skillsToLearn: (r.skillsToLearn || []).map(String).slice(0, 6),
    firstSteps: (r.firstSteps || []).map(String).slice(0, 5),
    resources: sanitizeResources(r.resources, { limit: 3 }),
    certifications: sanitizeCertifications(r.certifications, { limit: 3 }),
  }));
  if (!recommendations.length) throw new AIUnavailable("AI provider returned no career recommendations.");

  const plan = await CareerPlan.create({
    user: req.user._id, interests, strengths, recommendations,
  });
  res.status(201).json({ plan, source: "ai", performance: perf });
}));

export default router;
