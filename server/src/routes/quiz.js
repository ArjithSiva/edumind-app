import { Router } from "express";
import { generateQuizSchema, submitQuizSchema } from "@edumind/shared/schemas";
import { resolveSubjectId, resolveTopicId } from "@edumind/shared/catalog";
import { Quiz, Attempt, Task } from "../models/index.js";
import { protect } from "../middleware/auth.js";
import { aiRateLimiter, aiDailyQuota } from "../middleware/aiGuard.js";
import { validateBody } from "../middleware/validate.js";
import { asyncHandler } from "../middleware/error.js";
import { completeJSON, aiConfigured, resolveOverrideFromRequest, ANTI_INJECTION_RULES, AIUnavailable } from "../services/ai.js";
import { quizPrompt, suggestTopicPrompt } from "../services/prompts.js";
import { recordActivity } from "../services/activity.js";

export function savedQuestions(quizzes, attempted) {
  return quizzes.flatMap((z) =>
    (z.bookmarkedIndices || []).filter((i) => z.questions[i] && attempted.has(String(z._id))).map((i) => {
      const q = z.questions[i];
      return {
        quizId: String(z._id), index: i, topic: z.topic, q: q.q,
        answer: q.kind === "numerical" ? String(q.correctText ?? "") : String(q.options?.[q.answerIndex] ?? ""),
        explanation: q.explanation || "",
      };
    })
  );
}

const router = Router();
router.use(protect);

/** Strip answers before sending a quiz to the browser. */
const forClient = (quiz) => ({
  _id: quiz._id, topic: quiz.topic, subject: quiz.subject, subjectId: quiz.subjectId, topicId: quiz.topicId,
  difficulty: quiz.difficulty, source: quiz.source,
  questions: quiz.questions.map((q) => ({ kind: q.kind || "mcq", q: q.q, options: q.options })),
});

function guessSubject(topic, subjects) {
  const t = String(topic).toLowerCase();
  return subjects.find((s) => t.includes(s.toLowerCase())) || subjects[0] || "General";
}

/** GET /api/quiz/suggest-topic — one AI-picked topic tied to weak areas,
 *  for the "Suggest a topic" button next to the topic field. */
router.get("/suggest-topic", aiRateLimiter, aiDailyQuota, asyncHandler(async (req, res) => {
  const rows = await Attempt.aggregate([
    { $match: { user: req.user._id } },
    { $group: { _id: "$topic", subject: { $first: "$subject" }, avg: { $avg: "$percentage" } } },
    { $match: { avg: { $lt: 60 } } },
    { $sort: { avg: 1 } },
    { $limit: 3 },
  ]);
  const weakTopics = rows.map((r) => r._id).filter(Boolean);

  try {
    if (!aiConfigured()) throw new Error("no key");
    const override = await resolveOverrideFromRequest(req);
    const data = await completeJSON({
      feature: "quiz",
      userId: req.user._id,
      system: `You suggest concise academic quiz topics. ${ANTI_INJECTION_RULES}`,
      prompt: suggestTopicPrompt(req.user, weakTopics, "quiz"),
      provider: override.provider,
      model: override.model,
    });
    if (!data?.topic) throw new Error("no usable topic");
    return res.json({
      topic: String(data.topic).slice(0, 120),
      subject: guessSubject(data.subject || data.topic, req.user.subjects),
      reason: String(data.reason || "").slice(0, 200),
      source: "ai",
    });
  } catch (err) {
    console.error(`[quiz] suggest-topic falling back for user ${req.user._id}: ${err.message}`);
    const pick = rows[0];
    const topic = pick?._id || req.user.subjects[0] || "Python fundamentals";
    return res.json({
      topic, subject: guessSubject(pick?.subject || topic, req.user.subjects),
      reason: pick ? `Your average here is ${Math.round(pick.avg)}%.` : "A good place to start.",
      source: "rules",
    });
  }
}));

/** POST /api/quiz/generate  { topic, difficulty, count } */
router.post("/generate", validateBody(generateQuizSchema), aiRateLimiter, aiDailyQuota, asyncHandler(async (req, res) => {
  const topic = req.body.topic || req.user.subjects[0] || "General Study";
  const difficulty = req.body.difficulty || "Medium";
  const count = req.body.count || 5;
  const questionType = req.body.questionType || "mcq";
  const subject = guessSubject(topic, req.user.subjects);
  const subjectId = resolveSubjectId(subject);
  const topicId = resolveTopicId(topic, subject);

  if (!aiConfigured()) throw new AIUnavailable("No AI provider key is configured on the server.");
  const maxTokens = Math.min(Math.max(count * 260, 1200), 4096);
  const override = await resolveOverrideFromRequest(req);
  const data = await completeJSON({
    feature: "quiz",
    userId: req.user._id,
    system: `You generate accurate academic quiz questions as strict JSON. ${ANTI_INJECTION_RULES}`,
    prompt: quizPrompt(topic, difficulty, count, req.user, questionType),
    provider: override.provider,
    model: override.model,
    maxTokens,
  });
  const list = Array.isArray(data) ? data : data.questions;
  const questions = (list || [])
    .filter((q) => {
      if (!q?.q) return false;
      const k = q.kind || questionType;
      if (k === "numerical") return q.correctText !== undefined && String(q.correctText).trim() !== "";
      return Array.isArray(q.options) && q.options.length >= 2;
    })
    .map((q) => {
      const k = q.kind || questionType;
      if (k === "numerical") {
        return {
          kind: "numerical",
          q: String(q.q),
          options: [],
          correctText: String(q.correctText).trim(),
          explanation: String(q.explanation || ""),
        };
      }
      return {
        kind: k,
        q: String(q.q),
        options: q.options.map(String),
        answerIndex: Math.max(0, Math.min(Number(q.answerIndex) || 0, q.options.length - 1)),
        explanation: String(q.explanation || ""),
      };
    })
    .slice(0, count);
  if (!questions.length) throw new AIUnavailable("AI provider returned no usable quiz questions.");

  const quiz = await Quiz.create({
    user: req.user._id, topic, subject, subjectId, topicId, difficulty, questions, source: "ai",
  });
  res.status(201).json({ quiz: forClient(quiz), source: "ai" });
}));

/** GET /api/quiz/saved — bookmarked questions from the learner's own quizzes */
router.get("/saved", asyncHandler(async (req, res) => {
  const quizzes = await Quiz.find({ user: req.user._id, "bookmarkedIndices.0": { $exists: true } })
    .sort({ updatedAt: -1 }).limit(100).lean();
  // Answers are revealed only for quizzes the learner has already submitted.
  const attempted = new Set(
    (await Attempt.distinct("quiz", { user: req.user._id, quiz: { $in: quizzes.map((z) => z._id) } })).map(String)
  );
  res.json({ questions: savedQuestions(quizzes, attempted) });
}));

/** GET /api/quiz/:id */
router.get("/:id", asyncHandler(async (req, res) => {
  const quiz = await Quiz.findOne({ _id: req.params.id, $or: [{ user: req.user._id }, { user: null }] });
  if (!quiz) return res.status(404).json({ message: "Quiz not found" });
  res.json({ quiz: forClient(quiz) });
}));

/** POST /api/quiz/:id/bookmark { index } — toggle question bookmark (7.3) */
router.post("/:id/bookmark", asyncHandler(async (req, res) => {
  // Own quizzes only: seeded quizzes are shared, so a bookmark there would show for everyone.
  const quiz = await Quiz.findOne({ _id: req.params.id, user: req.user._id });
  if (!quiz) return res.status(404).json({ message: "Quiz not found" });
  const idx = Number(req.body?.index);
  if (!Number.isInteger(idx) || idx < 0 || idx >= quiz.questions.length) {
    return res.status(400).json({ message: "Invalid question index" });
  }
  const list = new Set(quiz.bookmarkedIndices || []);
  if (list.has(idx)) list.delete(idx);
  else list.add(idx);
  quiz.bookmarkedIndices = [...list].sort((a, b) => a - b);
  await quiz.save();
  res.json({ bookmarkedIndices: quiz.bookmarkedIndices });
}));

/**
 * POST /api/quiz/:id/submit  { answers: number[], durationSeconds }
 * Grades server-side, then closes the loop: a weak score schedules a
 * revision task at the top of the planner.
 */
router.post("/:id/submit", validateBody(submitQuizSchema), asyncHandler(async (req, res) => {
  const quiz = await Quiz.findOne({ _id: req.params.id, $or: [{ user: req.user._id }, { user: null }] });
  if (!quiz) return res.status(404).json({ message: "Quiz not found" });

  const answers = Array.isArray(req.body.answers) ? req.body.answers : [];
  const results = quiz.questions.map((q, i) => {
    if (q.kind === "numerical") {
      const given = String(answers[i] ?? "").trim();
      const expected = String(q.correctText ?? "").trim();
      const numGiven = Number(given);
      const numExp = Number(expected);
      const correct =
        given !== "" &&
        (given.toLowerCase() === expected.toLowerCase() ||
          (!Number.isNaN(numGiven) && !Number.isNaN(numExp) && Math.abs(numGiven - numExp) <= 0.01));
      return { correct, correctText: q.correctText, explanation: q.explanation };
    }
    return {
      correct: answers[i] === q.answerIndex,
      answerIndex: q.answerIndex,
      explanation: q.explanation,
    };
  });
  const score = results.filter((r) => r.correct).length;
  const total = quiz.questions.length;
  const percentage = Math.round((score / total) * 100);

  const attempt = await Attempt.create({
    user: req.user._id, quiz: quiz._id, topic: quiz.topic, subject: quiz.subject,
    subjectId: quiz.subjectId || resolveSubjectId(quiz.subject),
    topicId: quiz.topicId || resolveTopicId(quiz.topic, quiz.subject),
    answers, score, total, percentage,
    durationSeconds: Number(req.body.durationSeconds) || 0,
  });

  let scheduled = null;
  if (percentage < 60) {
    const existing = await Task.findOne({
      user: req.user._id, topic: quiz.topic, completed: false, autoScheduled: true,
    });
    if (!existing) {
      scheduled = await Task.create({
        user: req.user._id,
        title: `Revise ${quiz.topic}`,
        subject: quiz.subject, topic: quiz.topic,
        scheduledFor: new Date(), durationMinutes: 45, priority: 1, autoScheduled: true,
        note: `Added automatically — you scored ${percentage}% on this topic`,
      });
    }
  }

  await recordActivity(req.user, {
    type: "quiz_submit",
    subjectId: quiz.subjectId || resolveSubjectId(quiz.subject),
    topicId: quiz.topicId || resolveTopicId(quiz.topic, quiz.subject),
    score: percentage,
    questionsCount: total,
    correctCount: score,
    durationMs: (Number(req.body.durationSeconds) || 0) * 1000,
    timezone: req.get("x-timezone"),
    idemKey: `quiz_submit:${attempt._id}`,
  });

  res.json({ attempt, results, score, total, percentage, scheduledTask: scheduled });
}));

/** GET /api/quiz/history/all */
router.get("/history/all", asyncHandler(async (req, res) => {
  const attempts = await Attempt.find({ user: req.user._id }).sort({ createdAt: -1 }).limit(50).lean();
  res.json({ attempts });
}));

export default router;
