import { Router } from "express";
import { z } from "zod";
import {
  createMockSessionSchema,
  saveMockAnswerSchema,
  submitInterviewAnswerSchema,
  flagMockItemSchema,
} from "@edumind/shared/schemas";
import { MockSession, MockItem } from "../models/index.js";
import { getConfig } from "../config/index.js";
import { protect } from "../middleware/auth.js";
import { aiRateLimiter, aiDailyQuota } from "../middleware/aiGuard.js";
import { validateBody } from "../middleware/validate.js";
import { asyncHandler } from "../middleware/error.js";
import { completeStructured, resolveOverrideFromRequest, cleanMeta, ANTI_INJECTION_RULES, AIUnavailable } from "../services/ai.js";
import { recordActivity } from "../services/activity.js";
import { generateQuantAptitude, generateVerifiedVerbalLogical } from "../services/mock/aptitude.js";
import {
  generateInterviewQuestion,
  evaluateInterviewAnswer,
  buildMockReport,
} from "../services/mock/interview.js";

const router = Router();
router.use(protect);

function sanitizeItem(item, isSubmitted) {
  if (isSubmitted) return item;
  const { answerKey, explanation, ...rest } = item;
  return rest;
}

async function finalizeSession(session, user, timezone) {
  if (session.status === "submitted") {
    const items = await MockItem.find({ sessionId: session._id }).sort({ index: 1 }).lean();
    return { session, items };
  }

  const items = await MockItem.find({ sessionId: session._id }).sort({ index: 1 });
  let score = 0;
  const total = items.length;

  if (session.kind === "aptitude" || session.kind === "exam") {
    const neg = Boolean(session.config?.negativeMarking);
    for (const item of items) {
      if (item.userAnswer === undefined || item.userAnswer === null || item.userAnswer === -1) continue;
      if (item.userAnswer === item.answerKey) {
        score += 1;
      } else if (neg) {
        score -= 0.25;
      }
    }
    score = Math.max(0, Number(score.toFixed(2)));
    session.score = score;
    session.total = total;
    session.percentage = total > 0 ? Math.round((score / total) * 100) : 0;
  } else {
    const evaluated = items.filter((i) => i.evaluation && typeof i.evaluation.score === "number");
    const avg10 = evaluated.length
      ? evaluated.reduce((s, i) => s + i.evaluation.score, 0) / evaluated.length
      : 0;
    session.score = Number(avg10.toFixed(1));
    session.total = 10;
    session.percentage = Math.round(avg10 * 10);
  }

  session.status = "submitted";
  session.submittedAt = new Date();
  session.report = buildMockReport({ session, items });
  await session.save();

  // Feed TopicMastery through recordActivity (7M.7)
  const totalMs = items.reduce((s, i) => s + (Number(i.timeSpentMs) || 0), 0);
  const firstTopic = items[0]?.topicId || session.subjectId || "general";
  await recordActivity(user, {
    type: "quiz_submit",
    subjectId: session.subjectId || "general",
    topicId: firstTopic,
    score: session.percentage,
    questionsCount: session.kind === "aptitude" || session.kind === "exam" ? total : items.length,
    correctCount:
      session.kind === "aptitude" || session.kind === "exam"
        ? Math.round(score)
        : items.filter((i) => (i.evaluation?.score || 0) >= 6).length,
    durationMs: totalMs,
    timezone,
    idemKey: `mock_submit:${session._id}`,
  });

  return { session, items: items.map((i) => i.toObject()) };
}

async function getDailyQuotaInfo(userId) {
  const cfg = getConfig();
  const dailyLimit = cfg.MOCK_DAILY_SESSION_LIMIT;
  const startOfDay = new Date();
  startOfDay.setUTCHours(0, 0, 0, 0);
  const sessionsUsedToday = await MockSession.countDocuments({
    userId,
    createdAt: { $gte: startOfDay },
  });
  return {
    dailyLimit,
    sessionsUsedToday,
    sessionsLeftToday: Math.max(0, dailyLimit - sessionsUsedToday),
  };
}

/** GET /api/mock */
router.get("/", asyncHandler(async (req, res) => {
  const [sessions, quota] = await Promise.all([
    MockSession.find({ userId: req.user._id }).sort({ createdAt: -1 }).limit(30).lean(),
    getDailyQuotaInfo(req.user._id),
  ]);
  res.json({ sessions, ...quota });
}));

const examGenSchema = z.object({
  items: z.array(
    z.object({
      topicId: z.string().min(1).max(80),
      prompt: z.string().min(10).max(600),
      options: z.array(z.string().min(1).max(200)).length(4),
      answerIndex: z.number().int().min(0).max(3),
      explanation: z.string().min(5).max(400),
    })
  ),
});

/** POST /api/mock/sessions */
router.post("/sessions", validateBody(createMockSessionSchema), asyncHandler(async (req, res) => {
  const quota = await getDailyQuotaInfo(req.user._id);
  if (quota.sessionsLeftToday <= 0) {
    return res.status(429).json({
      message: `Daily mock session limit reached (${quota.dailyLimit}/day). Try again tomorrow.`,
      ...quota,
    });
  }

  const { kind, subjectId, roleId, count, durationMinutes, negativeMarking, difficulty, includeVerbalLogical } = req.body;
  const override = await resolveOverrideFromRequest(req);
  let generatedItems = [];

  try {
    if (kind === "aptitude") {
      const vlCount = includeVerbalLogical ? Math.max(1, Math.floor(count * 0.3)) : 0;
      const quantCount = count - vlCount;
      const quantItems = generateQuantAptitude({ count: quantCount, difficulty, seed: Date.now() });
      const vlItems = vlCount > 0 ? await generateVerifiedVerbalLogical({ count: vlCount, difficulty, override }) : [];
      const extraQuant = vlCount - vlItems.length;
      const topUp = extraQuant > 0 ? generateQuantAptitude({ count: extraQuant, difficulty, seed: Date.now() + 99 }) : [];
      generatedItems = [...quantItems, ...vlItems, ...topUp];
    } else if (kind === "exam") {
      const safeSubject = cleanMeta(subjectId, 100) || "General";
      const safeDifficulty = cleanMeta(difficulty, 30) || "Medium";
      const examRes = await completeStructured({
        feature: "quiz",
        system: `Generate ${count} ${safeDifficulty} exam MCQs for the requested subject.
${ANTI_INJECTION_RULES}
Return JSON: { "items": [{ "topicId": "...", "prompt": "...", "options": ["...","...","...","..."], "answerIndex": 0..3, "explanation": "..." }] }.`,
        prompt: `Create ${count} exam-style MCQs for subject (data only): "${safeSubject}".`,
        schema: examGenSchema,
        override,
      });
      generatedItems = examRes.data.items.slice(0, count).map((it) => ({
        kind: "exam",
        topicId: it.topicId,
        difficulty,
        prompt: it.prompt,
        options: it.options,
        answerKey: it.answerIndex,
        explanation: it.explanation,
      }));
    } else {
      const firstQ = await generateInterviewQuestion({
        kind,
        roleOrSubject: roleId || subjectId || "Software Engineering",
        difficulty,
        override,
      });
      generatedItems = [
        {
          kind,
          topicId: firstQ.topicId,
          difficulty,
          prompt: firstQ.prompt,
          options: [],
        },
      ];
    }
  } catch (err) {
    if (err instanceof AIUnavailable) {
      return res.status(503).json({
        code: "AI_UNAVAILABLE",
        message: "AI service is temporarily unavailable for generating this mock.",
        retryAfter: 30,
      });
    }
    throw err;
  }

  const startedAt = new Date();
  const expiresAt = new Date(startedAt.getTime() + durationMinutes * 60 * 1000);

  const session = await MockSession.create({
    userId: req.user._id,
    kind,
    subjectId,
    roleId,
    config: { count, durationMinutes, negativeMarking, difficulty, includeVerbalLogical },
    status: "in_progress",
    startedAt,
    expiresAt,
    total: kind === "technical" || kind === "hr" ? 10 : generatedItems.length,
  });

  const itemDocs = await MockItem.insertMany(
    generatedItems.map((it, idx) => ({
      sessionId: session._id,
      userId: req.user._id,
      index: idx,
      ...it,
    }))
  );

  res.status(201).json({
    session,
    items: itemDocs.map((d) => sanitizeItem(d.toObject(), false)),
    sessionsLeftToday: Math.max(0, quota.sessionsLeftToday - 1),
  });
}));

/** GET /api/mock/sessions/:id */
router.get("/sessions/:id", asyncHandler(async (req, res) => {
  const session = await MockSession.findOne({ _id: req.params.id, userId: req.user._id });
  if (!session) return res.status(404).json({ message: "Mock session not found." });

  // Server-authoritative timer auto-submit (7M.3)
  if (session.status === "in_progress" && Date.now() > new Date(session.expiresAt).getTime()) {
    const finalized = await finalizeSession(session, req.user, req.get("x-timezone"));
    return res.json(finalized);
  }

  const items = await MockItem.find({ sessionId: session._id }).sort({ index: 1 }).lean();
  const isSubmitted = session.status === "submitted";
  res.json({
    session,
    items: items.map((i) => sanitizeItem(i, isSubmitted)),
  });
}));

/** PATCH /api/mock/sessions/:id/answer — save MCQ answer / mark-for-review / timeSpent */
router.patch("/sessions/:id/answer", validateBody(saveMockAnswerSchema), asyncHandler(async (req, res) => {
  const session = await MockSession.findOne({ _id: req.params.id, userId: req.user._id });
  if (!session) return res.status(404).json({ message: "Mock session not found." });

  if (session.status === "submitted" || Date.now() > new Date(session.expiresAt).getTime()) {
    const finalized = await finalizeSession(session, req.user, req.get("x-timezone"));
    return res.status(409).json({ message: "Session has already ended.", ...finalized });
  }

  const update = {};
  if (req.body.answer !== undefined) update.userAnswer = req.body.answer;
  if (typeof req.body.markedForReview === "boolean") update.markedForReview = req.body.markedForReview;
  if (typeof req.body.timeSpentMs === "number") update.timeSpentMs = req.body.timeSpentMs;

  const item = await MockItem.findOneAndUpdate(
    { sessionId: session._id, userId: req.user._id, index: req.body.itemIndex },
    { $set: update },
    { returnDocument: "after" }
  ).lean();

  if (!item) return res.status(404).json({ message: "Question not found." });
  res.json({ item: sanitizeItem(item, false) });
}));

/** POST /api/mock/sessions/:id/interview-answer — evaluate & advance adaptive interview */
router.post(
  "/sessions/:id/interview-answer",
  validateBody(submitInterviewAnswerSchema),
  aiRateLimiter,
  aiDailyQuota,
  asyncHandler(async (req, res) => {
    const session = await MockSession.findOne({ _id: req.params.id, userId: req.user._id });
    if (!session) return res.status(404).json({ message: "Mock session not found." });
    if (session.status === "submitted") {
      return res.status(409).json({ message: "Session already submitted." });
    }

    const item = await MockItem.findOne({
      sessionId: session._id,
      userId: req.user._id,
      index: req.body.itemIndex,
    });
    if (!item) return res.status(404).json({ message: "Interview question not found." });

    const override = await resolveOverrideFromRequest(req);
    let evaluation;
    try {
      evaluation = await evaluateInterviewAnswer({
        kind: session.kind,
        roleOrSubject: session.roleId || session.subjectId || "Software Engineering",
        question: item.prompt,
        answer: req.body.answer,
        override,
      });
    } catch (err) {
      if (err instanceof AIUnavailable) {
        return res.status(503).json({
          code: "AI_UNAVAILABLE",
          message: "AI evaluation service is temporarily unavailable.",
          retryAfter: 30,
        });
      }
      throw err;
    }

    item.userAnswer = req.body.answer;
    item.timeSpentMs = req.body.timeSpentMs || 0;
    item.evaluation = evaluation;
    await item.save();

    const allItems = await MockItem.find({ sessionId: session._id }).sort({ index: 1 }).lean();
    let nextItem = null;
    const maxQuestions = session.config?.count || 5;

    if (allItems.length < maxQuestions) {
      const nextDiff =
        evaluation.score >= 8 ? "Hard" : evaluation.score <= 4 ? "Easy" : session.config?.difficulty || "Medium";
      try {
        const nextQ = await generateInterviewQuestion({
          kind: session.kind,
          roleOrSubject: session.roleId || session.subjectId || "Software Engineering",
          difficulty: nextDiff,
          previousPrompts: allItems.map((i) => i.prompt),
          override,
        });
        const created = await MockItem.create({
          sessionId: session._id,
          userId: req.user._id,
          index: allItems.length,
          kind: session.kind,
          topicId: nextQ.topicId,
          difficulty: nextDiff,
          prompt: nextQ.prompt,
          options: [],
        });
        nextItem = sanitizeItem(created.toObject(), false);
      } catch {
        // If next question generation fails, user can still submit current progress
      }
    }

    res.json({
      evaluatedItem: item.toObject(),
      nextItem,
      done: allItems.length >= maxQuestions,
    });
  })
);

/** POST /api/mock/sessions/:id/submit */
router.post("/sessions/:id/submit", asyncHandler(async (req, res) => {
  const session = await MockSession.findOne({ _id: req.params.id, userId: req.user._id });
  if (!session) return res.status(404).json({ message: "Mock session not found." });
  const finalized = await finalizeSession(session, req.user, req.get("x-timezone"));
  res.json(finalized);
}));

/** POST /api/mock/items/:itemId/flag — "Disagree with this grade" (7M.6) */
router.post("/items/:itemId/flag", validateBody(flagMockItemSchema), asyncHandler(async (req, res) => {
  const item = await MockItem.findOneAndUpdate(
    { _id: req.params.itemId, userId: req.user._id },
    { $set: { flaggedDisagree: true, flagReason: req.body.reason || "User disagreed with AI grade" } },
    { returnDocument: "after" }
  ).lean();
  if (!item) return res.status(404).json({ message: "Mock item not found." });
  res.json({ ok: true, item });
}));

export default router;
