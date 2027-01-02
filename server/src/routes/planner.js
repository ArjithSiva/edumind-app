import { Router } from "express";
import {
  generatePlanSchema,
  createTaskSchema,
  updateTaskSchema,
  rescheduleTaskSchema,
  createGoalSchema,
  updateGoalSchema,
} from "@edumind/shared/schemas";
import { Task, Goal, Attempt } from "../models/index.js";
import { protect } from "../middleware/auth.js";
import { aiRateLimiter, aiDailyQuota } from "../middleware/aiGuard.js";
import { validateBody } from "../middleware/validate.js";
import { asyncHandler } from "../middleware/error.js";
import { completeJSON, aiConfigured, resolveOverrideFromRequest, ANTI_INJECTION_RULES, AIUnavailable } from "../services/ai.js";
import { plannerPrompt } from "../services/prompts.js";
import { resourcesFor, sanitizeResources } from "../services/resources.js";
import { recordActivity } from "../services/activity.js";

const router = Router();
router.use(protect);

async function weakTopics(userId) {
  const rows = await Attempt.aggregate([
    { $match: { user: userId } },
    { $group: { _id: { topic: "$topic", subject: "$subject" }, avg: { $avg: "$percentage" } } },
    { $sort: { avg: 1 } },
    { $limit: 5 },
  ]);
  return rows.filter((r) => r.avg < 70).map((r) => ({
    topic: r._id.topic, subject: r._id.subject, avg: Math.round(r.avg),
  }));
}

/** GET /api/planner — goals + tasks + today's focus */
router.get("/", asyncHandler(async (req, res) => {
  const [goals, tasks] = await Promise.all([
    Goal.find({ user: req.user._id }).sort({ createdAt: 1 }).lean(),
    Task.find({ user: req.user._id }).sort({ priority: 1, scheduledFor: 1 }).lean(),
  ]);
  const startOfDay = new Date(); startOfDay.setHours(0, 0, 0, 0);
  const endOfDay = new Date(startOfDay.getTime() + 864e5);

  const today = tasks.filter(
    (t) => !t.completed && new Date(t.scheduledFor) >= startOfDay && new Date(t.scheduledFor) < endOfDay
  );
  const focus = today[0] || tasks.find((t) => !t.completed) || null;

  res.json({ goals, tasks, today, focus, weakTopics: await weakTopics(req.user._id) });
}));

/** POST /api/planner/generate  { days } — AI rebuilds the plan around weak topics */
router.post("/generate", validateBody(generatePlanSchema), aiRateLimiter, aiDailyQuota, asyncHandler(async (req, res) => {
  const days = req.body.days;
  const weak = await weakTopics(req.user._id);
  const weakNames = weak.map((w) => `${w.topic} (${w.avg}%)`);

  if (!aiConfigured()) throw new AIUnavailable("No AI provider key is configured on the server.");
  const maxTokens = Math.min(Math.max(days * 240, 1400), 4096);
  const override = await resolveOverrideFromRequest(req);
  const data = await completeJSON({
    feature: "planner",
    userId: req.user._id,
    system: `You build structured study plans as strict JSON. ${ANTI_INJECTION_RULES}`,
    prompt: plannerPrompt(req.user, weakNames, days),
    provider: override.provider,
    model: override.model,
    maxTokens,
  });
  const list = Array.isArray(data) ? data : data.tasks;
  const tasks = (list || []).filter((t) => t?.title).slice(0, days * 2).map((t) => {
    const isWeak = weak.some((w) => w.topic && String(t.topic || t.title).toLowerCase().includes(w.topic.toLowerCase()));
    let resources = sanitizeResources(t.resources, { limit: 2 });
    if (isWeak && !resources.length) resources = resourcesFor(t.topic || t.title, t.subject);
    return {
      user: req.user._id,
      title: String(t.title),
      subject: String(t.subject || req.user.subjects[0]),
      topic: String(t.topic || t.title),
      scheduledFor: new Date(Date.now() + (Number(t.dayOffset) || 0) * 864e5),
      durationMinutes: Math.min(Math.max(Number(t.durationMinutes) || 45, 15), 180),
      priority: Math.min(Math.max(Number(t.priority) || 2, 1), 3),
      autoScheduled: true,
      note: String(t.note || ""),
      resources,
    };
  });
  if (!tasks.length) throw new AIUnavailable("AI provider returned an empty study plan.");
  const source = "ai";

  // Replace only the un-completed auto-scheduled tasks; keep manual and done ones.
  await Task.deleteMany({ user: req.user._id, completed: false, autoScheduled: true });
  const created = await Task.insertMany(tasks);
  res.status(201).json({ tasks: created, source, weakTopics: weak });
}));

/** POST /api/planner/tasks */
router.post("/tasks", validateBody(createTaskSchema), asyncHandler(async (req, res) => {
  const { title, subject, topic, scheduledFor, durationMinutes, priority } = req.body;
  const task = await Task.create({
    user: req.user._id, title, subject, topic,
    scheduledFor: scheduledFor || new Date(),
    durationMinutes: durationMinutes || 45, priority: priority || 2,
  });
  res.status(201).json({ task });
}));

/** PATCH /api/planner/tasks/:id/reschedule — drag/move task to another date (7.5) */
router.patch("/tasks/:id/reschedule", validateBody(rescheduleTaskSchema), asyncHandler(async (req, res) => {
  const task = await Task.findOne({ _id: req.params.id, user: req.user._id });
  if (!task) return res.status(404).json({ message: "Task not found" });
  const dt = new Date(req.body.scheduledFor);
  if (Number.isNaN(dt.getTime())) {
    return res.status(400).json({ message: "Invalid scheduledFor date" });
  }
  task.scheduledFor = dt;
  task.autoScheduled = false;
  await task.save();
  res.json({ task });
}));

/** PATCH /api/planner/tasks/:id — toggle done, edit fields */
router.patch("/tasks/:id", validateBody(updateTaskSchema), asyncHandler(async (req, res) => {
  const task = await Task.findOne({ _id: req.params.id, user: req.user._id });
  if (!task) return res.status(404).json({ message: "Task not found" });

  if (req.body.completed !== undefined) {
    const wasCompleted = Boolean(task.completed);
    task.completed = Boolean(req.body.completed);
    if (!task.completed) task.completedAt = undefined;
    else if (!wasCompleted) task.completedAt = new Date();
    if (task.completed && !wasCompleted) {
      req.user.studyMinutes += task.durationMinutes;
      await req.user.save({ validateBeforeSave: false });
      await recordActivity(req.user, {
        type: "task_complete",
        subjectId: task.subject || "general",
        topicId: task.topic,
        durationMs: (task.durationMinutes || 0) * 60 * 1000,
        timezone: req.get("x-timezone"),
        idemKey: `task_complete:${task._id}:${task.completedAt.toISOString().slice(0, 10)}`,
      });
    }
  }
  ["title", "subject", "topic", "priority", "durationMinutes", "scheduledFor"].forEach((k) => {
    if (req.body[k] !== undefined) task[k] = req.body[k];
  });
  await task.save();
  res.json({ task });
}));

router.delete("/tasks/:id", asyncHandler(async (req, res) => {
  const r = await Task.deleteOne({ _id: req.params.id, user: req.user._id });
  if (!r.deletedCount) return res.status(404).json({ message: "Task not found" });
  res.json({ message: "Task removed" });
}));

/** Goals */
router.post("/goals", validateBody(createGoalSchema), asyncHandler(async (req, res) => {
  const { title, targetDate } = req.body;
  res.status(201).json({ goal: await Goal.create({ user: req.user._id, title, targetDate }) });
}));

router.patch("/goals/:id", validateBody(updateGoalSchema), asyncHandler(async (req, res) => {
  const goal = await Goal.findOne({ _id: req.params.id, user: req.user._id });
  if (!goal) return res.status(404).json({ message: "Goal not found" });
  ["title", "targetDate", "progress", "status"].forEach((k) => {
    if (req.body[k] !== undefined) goal[k] = req.body[k];
  });
  await goal.save();
  res.json({ goal });
}));

router.delete("/goals/:id", asyncHandler(async (req, res) => {
  const r = await Goal.deleteOne({ _id: req.params.id, user: req.user._id });
  if (!r.deletedCount) return res.status(404).json({ message: "Goal not found" });
  res.json({ message: "Goal removed" });
}));

export default router;
