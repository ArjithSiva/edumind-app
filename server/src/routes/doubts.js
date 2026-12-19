import { Router } from "express";
import { createDoubtSchema, createAnswerSchema, editAnswerSchema, reportDoubtSchema, improveDoubtSchema } from "@edumind/shared/schemas";
import { Doubt } from "../models/index.js";
import { protect } from "../middleware/auth.js";
import { aiRateLimiter, aiDailyQuota } from "../middleware/aiGuard.js";
import { validateBody } from "../middleware/validate.js";
import { asyncHandler } from "../middleware/error.js";
import { complete, aiConfigured, resolveOverrideFromRequest, AIUnavailable } from "../services/ai.js";
import { doubtAnswerPrompt, detectTopicKeyword } from "../services/prompts.js";
import { resourcesFor, sanitizeResources } from "../services/resources.js";
import { recordActivity } from "../services/activity.js";

const router = Router();
router.use(protect);

const escapeRegex = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Only apply AI rate/quota guards when askAI !== false */
const maybeAiGuard = (req, res, next) => {
  if (req.body?.askAI === false) return next();
  return aiRateLimiter(req, res, (err) => (err ? next(err) : aiDailyQuota(req, res, next)));
};

/** GET /api/doubts?subject=&resolved=&q= — the whole community feed */
router.get("/", asyncHandler(async (req, res) => {
  const filter = {};
  if (req.query.subject && String(req.query.subject) !== "All") filter.subject = String(req.query.subject);
  if (req.query.resolved === "true") filter.resolved = true;
  if (req.query.resolved === "false") filter.resolved = false;
  if (req.query.mine === "true") filter.user = req.user._id;
  if (req.query.q) {
    const qRe = new RegExp(escapeRegex(String(req.query.q).slice(0, 100)), "i");
    filter.$or = [{ title: qRe }, { body: qRe }];
  }

  const page = Math.max(1, Number(req.query.page) || 1);
  const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 20));
  const skip = (page - 1) * limit;

  const [doubts, total] = await Promise.all([
    Doubt.find(filter).sort({ resolved: 1, createdAt: -1 }).skip(skip).limit(limit).lean(),
    Doubt.countDocuments(filter),
  ]);
  res.json({ doubts, page, limit, total, hasMore: skip + doubts.length < total });
}));

/** GET /api/doubts/:id */
router.get("/:id", asyncHandler(async (req, res) => {
  const doubt = await Doubt.findByIdAndUpdate(req.params.id, { $inc: { views: 1 } }, { returnDocument: "after" }).lean();
  if (!doubt) return res.status(404).json({ message: "Doubt not found" });
  res.json({ doubt });
}));

/**
 * POST /api/doubts  { title, body, subject, tags, askAI }
 * Posting with askAI=true gets an immediate AI answer, so nobody stares at
 * an unanswered question — peers can still add better answers underneath.
 */
router.post("/", validateBody(createDoubtSchema), maybeAiGuard, asyncHandler(async (req, res) => {
  const { title, body, subject, tags } = req.body;

  const doubt = await Doubt.create({
    user: req.user._id, authorName: req.user.name,
    title, body,
    subject: subject || "General",
    tags,
  });

  let aiError = null;
  if (req.body.askAI !== false) {
    try {
      if (!aiConfigured()) throw new AIUnavailable("No AI provider key is configured on the server.");
      const override = await resolveOverrideFromRequest(req);
      let answer = await complete({
        feature: "doubts",
        userId: req.user._id,
        prompt: doubtAnswerPrompt(title, body, doubt.subject, req.user),
        provider: override.provider,
        model: override.model,
      });
      if (!answer) throw new AIUnavailable("AI provider returned an empty response.");
      const isOfftopic = answer.startsWith("[[OFFTOPIC]]");
      if (isOfftopic) answer = answer.replace(/^\[\[OFFTOPIC\]\]\s*/i, "").trim();
      const topicKeyword = isOfftopic ? null : detectTopicKeyword(`${title} ${body}`);
      const resources = topicKeyword ? sanitizeResources(resourcesFor(topicKeyword)) : [];
      doubt.answers.push({ authorName: "EduMind AI", isAI: true, body: answer, resources });
      await doubt.save();
    } catch (err) {
      console.error(`[doubts] AI answer unavailable for doubt ${doubt._id}: ${err.message}`);
      aiError = { code: "AI_UNAVAILABLE", message: err.message, retryAfter: err.retryAfter ?? 30 };
    }
  }

  await recordActivity(req.user, {
    type: "doubt_post",
    subjectId: doubt.subject || "general",
    timezone: req.get("x-timezone"),
    idemKey: `doubt_post:${doubt._id}`,
  });

  res.status(201).json({ doubt, ...(aiError ? { aiError } : {}) });
}));

/** POST /api/doubts/:id/answers  { body } */
router.post("/:id/answers", validateBody(createAnswerSchema), asyncHandler(async (req, res) => {
  const doubt = await Doubt.findById(req.params.id);
  if (!doubt) return res.status(404).json({ message: "Doubt not found" });

  doubt.answers.push({
    author: req.user._id, authorName: req.user.name, isAI: false, body: req.body.body,
  });
  await doubt.save();
  res.status(201).json({ doubt });
}));

/** POST /api/doubts/:id/answers/:answerId/upvote — one vote per user */
router.post("/:id/answers/:answerId/upvote", asyncHandler(async (req, res) => {
  const doubt = await Doubt.findById(req.params.id);
  if (!doubt) return res.status(404).json({ message: "Doubt not found" });
  const answer = doubt.answers.id(req.params.answerId);
  if (!answer) return res.status(404).json({ message: "Answer not found" });

  const uid = String(req.user._id);
  const alreadyVoted = (answer.voters || []).some((v) => String(v) === uid);
  if (alreadyVoted) {
    return res.status(409).json({ message: "You already upvoted this answer" });
  }
  answer.voters.push(req.user._id);
  answer.upvotes = answer.voters.length;
  await doubt.save();
  res.json({ doubt });
}));

/** PATCH /api/doubts/:id — mark resolved (author only) */
router.patch("/:id", asyncHandler(async (req, res) => {
  const doubt = await Doubt.findOne({ _id: req.params.id, user: req.user._id });
  if (!doubt) return res.status(404).json({ message: "You can only edit your own doubts" });
  if (req.body.resolved !== undefined) doubt.resolved = Boolean(req.body.resolved);
  if (req.body.title) doubt.title = req.body.title;
  if (req.body.body) doubt.body = req.body.body;
  await doubt.save();
  res.json({ doubt });
}));

router.delete("/:id", asyncHandler(async (req, res) => {
  const r = await Doubt.deleteOne({ _id: req.params.id, user: req.user._id });
  if (!r.deletedCount) return res.status(404).json({ message: "You can only delete your own doubts" });
  res.json({ message: "Doubt deleted" });
}));

/** PUT /api/doubts/:id/answers/:answerId — edit own answer (7.11) */
router.put("/:id/answers/:answerId", validateBody(editAnswerSchema), asyncHandler(async (req, res) => {
  const doubt = await Doubt.findById(req.params.id);
  if (!doubt) return res.status(404).json({ message: "Doubt not found" });
  const answer = doubt.answers.id(req.params.answerId);
  if (!answer || String(answer.author) !== String(req.user._id)) {
    return res.status(403).json({ message: "You can only edit your own answer" });
  }
  answer.body = req.body.body;
  await doubt.save();
  res.json({ doubt });
}));

/** DELETE /api/doubts/:id/answers/:answerId — delete own answer (7.11) */
router.delete("/:id/answers/:answerId", asyncHandler(async (req, res) => {
  const doubt = await Doubt.findById(req.params.id);
  if (!doubt) return res.status(404).json({ message: "Doubt not found" });
  const answer = doubt.answers.id(req.params.answerId);
  if (!answer || String(answer.author) !== String(req.user._id)) {
    return res.status(403).json({ message: "You can only delete your own answer" });
  }
  answer.deleteOne();
  await doubt.save();
  res.json({ doubt });
}));

/** POST /api/doubts/:id/accept/:answerId — mark accepted answer (doubt author only) */
router.post("/:id/accept/:answerId", asyncHandler(async (req, res) => {
  const doubt = await Doubt.findOne({ _id: req.params.id, user: req.user._id });
  if (!doubt) return res.status(403).json({ message: "Only the question author can accept an answer" });
  const answer = doubt.answers.id(req.params.answerId);
  if (!answer) return res.status(404).json({ message: "Answer not found" });
  doubt.acceptedAnswerId = answer._id;
  doubt.resolved = true;
  await doubt.save();
  res.json({ doubt });
}));

/** POST /api/doubts/:id/report — report a doubt (7.11) */
router.post("/:id/report", validateBody(reportDoubtSchema), asyncHandler(async (req, res) => {
  const doubt = await Doubt.findById(req.params.id);
  if (!doubt) return res.status(404).json({ message: "Doubt not found" });
  doubt.reports.push({ userId: req.user._id, reason: req.body.reason });
  await doubt.save();
  res.json({ ok: true });
}));

/** POST /api/doubts/improve — AI helper to clarify a doubt before posting (7.11) */
router.post("/improve", aiRateLimiter, aiDailyQuota, validateBody(improveDoubtSchema), asyncHandler(async (req, res) => {
  if (!aiConfigured()) throw new AIUnavailable("No AI provider key is configured on the server.");
  const override = await resolveOverrideFromRequest(req);
  const improved = await complete({
    feature: "doubts",
    userId: req.user._id,
    system: "Rewrite the student's question so it is clear, concise, and specific. Return plain text with Title: on line 1 and Body: on line 2+.",
    prompt: `Title: ${req.body.title}\nBody: ${req.body.body}`,
    provider: override.provider,
    model: override.model,
  });
  res.json({ suggestion: improved });
}));

export default router;
