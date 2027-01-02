import { Router } from "express";
import { generateAssignmentSchema, submitAssignmentSchema, updateAssignmentSchema } from "@edumind/shared/schemas";
import { Assignment, Attempt } from "../models/index.js";
import { protect } from "../middleware/auth.js";
import { aiRateLimiter, aiDailyQuota } from "../middleware/aiGuard.js";
import { validateBody } from "../middleware/validate.js";
import { asyncHandler } from "../middleware/error.js";
import { complete, completeJSON, aiConfigured, resolveOverrideFromRequest, ANTI_INJECTION_RULES, AIUnavailable } from "../services/ai.js";
import { assignmentPrompt, suggestTopicPrompt, gradingPrompt, gradingSystem } from "../services/prompts.js";
import { recordActivity } from "../services/activity.js";

function guessSubject(topic, subjects) {
  const t = String(topic).toLowerCase();
  return subjects.find((s) => t.includes(s.toLowerCase())) || subjects[0] || "General";
}

const router = Router();
router.use(protect);

/** GET /api/assignments */
router.get("/", asyncHandler(async (req, res) => {
  const assignments = await Assignment.find({ user: req.user._id }).sort({ createdAt: -1 }).lean();
  res.json({ assignments });
}));

/** GET /api/assignments/suggest-topic — one AI-picked brief tied to weak areas. */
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
      feature: "assignments",
      userId: req.user._id,
      system: `You suggest concise academic assignment topics. ${ANTI_INJECTION_RULES}`,
      prompt: suggestTopicPrompt(req.user, weakTopics, "assignment"),
      provider: override.provider,
      model: override.model,
    });
    if (!data?.topic) throw new Error("no usable topic");
    return res.json({
      topic: String(data.topic).slice(0, 160),
      subject: guessSubject(data.subject || data.topic, req.user.subjects),
      reason: String(data.reason || "").slice(0, 200),
      source: "ai",
    });
  } catch (err) {
    console.error(`[assignments] suggest-topic falling back for user ${req.user._id}: ${err.message}`);
    const pick = rows[0];
    const topic = pick?._id || req.user.subjects[0] || "Fundamentals review";
    return res.json({
      topic, subject: guessSubject(pick?.subject || topic, req.user.subjects),
      reason: pick ? `Your average here is ${Math.round(pick.avg)}%.` : "A good place to start.",
      source: "rules",
    });
  }
}));

/** GET /api/assignments/:id */
router.get("/:id", asyncHandler(async (req, res) => {
  const a = await Assignment.findOne({ _id: req.params.id, user: req.user._id }).lean();
  if (!a) return res.status(404).json({ message: "Assignment not found" });
  res.json({ assignment: a });
}));

/** POST /api/assignments/generate  { brief, type, subject, difficulty, dueDate } */
router.post("/generate", validateBody(generateAssignmentSchema), aiRateLimiter, aiDailyQuota, asyncHandler(async (req, res) => {
  const brief = req.body.brief;
  const type = req.body.type || "worksheet";
  const subject = req.body.subject || req.user.subjects[0];
  const difficulty = req.body.difficulty || "Medium";

  if (!aiConfigured()) throw new AIUnavailable("No AI provider key is configured on the server.");
  const override = await resolveOverrideFromRequest(req);
  const content = await complete({
    feature: "assignments",
    userId: req.user._id,
    system: `You write clear, structured academic assignment briefs in markdown. ${ANTI_INJECTION_RULES}`,
    prompt: assignmentPrompt(brief, type, subject, difficulty, req.user),
    provider: override.provider,
    model: override.model,
    maxTokens: 2200,
  });
  if (!content || content.length < 120) throw new AIUnavailable("AI provider returned an incomplete assignment.");
  const source = "ai";

  const assignment = await Assignment.create({
    user: req.user._id,
    title: brief.length > 70 ? brief.slice(0, 67) + "..." : brief,
    subject, type, difficulty, brief, content,
    dueDate: req.body.dueDate || new Date(Date.now() + 7 * 864e5),
  });
  res.status(201).json({ assignment, source });
}));

/** PATCH /api/assignments/:id */
router.patch("/:id", validateBody(updateAssignmentSchema), asyncHandler(async (req, res) => {
  const a = await Assignment.findOne({ _id: req.params.id, user: req.user._id });
  if (!a) return res.status(404).json({ message: "Assignment not found" });
  ["title", "status", "dueDate", "content"].forEach((k) => {
    if (req.body[k] !== undefined) a[k] = req.body[k];
  });
  await a.save();
  res.json({ assignment: a });
}));

/** POST /api/assignments/:id/submit  { text }
 *  "text" is either typed directly or read client-side from an uploaded
 *  .txt/.md file — no file ever touches the server, so there's no storage
 *  or cleanup to manage, just the same JSON body as typing it. */
router.post("/:id/submit", validateBody(submitAssignmentSchema), aiRateLimiter, aiDailyQuota, asyncHandler(async (req, res) => {
  const a = await Assignment.findOne({ _id: req.params.id, user: req.user._id });
  if (!a) return res.status(404).json({ message: "Assignment not found" });

  const text = req.body.text;

  if (!aiConfigured()) throw new AIUnavailable("No AI provider key is configured on the server.");
  const override = await resolveOverrideFromRequest(req);
  const data = await completeJSON({
    feature: "grading",
    userId: req.user._id,
    system: gradingSystem,
    prompt: gradingPrompt(a, text),
    provider: override.provider,
    model: override.model,
    maxTokens: 1400,
  });
  if (typeof data?.score !== "number") throw new AIUnavailable("AI provider did not return a valid score.");

  const graded = {
    score: Math.max(0, Math.min(100, Math.round(data.score))),
    feedback: String(data.feedback || "").slice(0, 800),
    strengths: (data.strengths || []).map(String).slice(0, 5),
    improvements: (data.improvements || []).map(String).slice(0, 5),
  };

  a.submission = { text, ...graded, source: "ai", submittedAt: new Date() };
  a.status = "submitted";
  await a.save();
  await recordActivity(req.user, {
    type: "assignment_submit",
    subjectId: a.subject || "general",
    score: graded.score,
    timezone: req.get("x-timezone"),
    idemKey: `assignment_submit:${a._id}:${a.submission.submittedAt.getTime()}`,
  });
  res.json({ assignment: a, source: "ai" });
}));

router.delete("/:id", asyncHandler(async (req, res) => {
  const r = await Assignment.deleteOne({ _id: req.params.id, user: req.user._id });
  if (!r.deletedCount) return res.status(404).json({ message: "Assignment not found" });
  res.json({ message: "Assignment deleted" });
}));

export default router;
