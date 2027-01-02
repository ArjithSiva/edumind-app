import { Router } from "express";
import { randomUUID } from "crypto";
import { askTutorSchema, tutorSessionMetaSchema, tutorFeedbackSchema } from "@edumind/shared/schemas";
import { ChatMessage, ChatSessionMeta, Attempt } from "../models/index.js";
import { protect } from "../middleware/auth.js";
import { aiRateLimiter, aiDailyQuota } from "../middleware/aiGuard.js";
import { validateBody } from "../middleware/validate.js";
import { asyncHandler } from "../middleware/error.js";
import { complete, streamComplete, aiConfigured, resolveOverrideFromRequest, AIUnavailable } from "../services/ai.js";
import { tutorSystem, detectTopicKeyword, isLikelyJunkQuestion, wrapUntrustedText } from "../services/prompts.js";
import { resourcesFor, sanitizeResources } from "../services/resources.js";
import { recordActivity } from "../services/activity.js";

const router = Router();
router.use(protect);

/** Topics the learner is scoring badly on — fed into the tutor's system prompt. */
async function weakTopicsFor(userId) {
  const rows = await Attempt.aggregate([
    { $match: { user: userId } },
    { $group: { _id: "$topic", avg: { $avg: "$percentage" } } },
    { $match: { avg: { $lt: 60 } } },
    { $sort: { avg: 1 } },
    { $limit: 3 },
  ]);
  return rows.map((r) => r._id).filter(Boolean);
}

/** GET /api/tutor/sessions — list past chats (supports ?q= search + pinned/renamed meta) */
router.get("/sessions", asyncHandler(async (req, res) => {
  const q = String(req.query.q || "").trim().toLowerCase();
  const [rows, metas] = await Promise.all([
    ChatMessage.aggregate([
      { $match: { user: req.user._id } },
      { $sort: { createdAt: 1 } },
      { $group: {
          _id: "$sessionId",
          title: { $first: "$content" },
          updatedAt: { $last: "$createdAt" },
          count: { $sum: 1 },
      } },
      { $sort: { updatedAt: -1 } },
      { $limit: q ? 100 : 25 },
    ]),
    ChatSessionMeta.find({ userId: req.user._id }).lean(),
  ]);
  const metaMap = new Map(metas.map((m) => [m.sessionId, m]));
  let sessions = rows.map((r) => {
    const meta = metaMap.get(r._id);
    const rawTitle = meta?.title || r.title;
    return {
      sessionId: r._id,
      title: rawTitle.length > 60 ? rawTitle.slice(0, 57) + "..." : rawTitle,
      pinned: Boolean(meta?.pinned),
      updatedAt: r.updatedAt,
      count: r.count,
    };
  });
  if (q) {
    sessions = sessions.filter((s) => s.title.toLowerCase().includes(q));
  }
  sessions.sort((a, b) => Number(b.pinned) - Number(a.pinned) || new Date(b.updatedAt) - new Date(a.updatedAt));
  res.json({ sessions: sessions.slice(0, 25) });
}));

/** PATCH /api/tutor/sessions/:id/meta — rename or pin session (7.7) */
router.patch("/sessions/:id/meta", validateBody(tutorSessionMetaSchema), asyncHandler(async (req, res) => {
  const update = {};
  if (req.body.title !== undefined) update.title = req.body.title;
  if (req.body.pinned !== undefined) update.pinned = req.body.pinned;
  const meta = await ChatSessionMeta.findOneAndUpdate(
    { userId: req.user._id, sessionId: req.params.id },
    { $set: update },
    { upsert: true, returnDocument: "after" }
  ).lean();
  res.json({ meta });
}));

/** POST /api/tutor/messages/:id/feedback — thumbs up/down (7.7) */
router.post("/messages/:id/feedback", validateBody(tutorFeedbackSchema), asyncHandler(async (req, res) => {
  const msg = await ChatMessage.findOneAndUpdate(
    { _id: req.params.id, user: req.user._id, role: "assistant" },
    { $set: { feedback: req.body.feedback } },
    { returnDocument: "after" }
  ).lean();
  if (!msg) return res.status(404).json({ message: "Message not found" });
  res.json({ message: msg });
}));

/** GET /api/tutor/sessions/:id — full transcript */
router.get("/sessions/:id", asyncHandler(async (req, res) => {
  const messages = await ChatMessage.find({ user: req.user._id, sessionId: req.params.id })
    .sort({ createdAt: 1 }).lean();
  res.json({ messages });
}));

/** POST /api/tutor/ask  { question, sessionId?, subject?, topic? }
 *  subject/topic are an optional explicit scope from the filter above the
 *  input box — session-default but overridable per message (see Tutor.jsx). */
router.post("/ask", validateBody(askTutorSchema), aiRateLimiter, aiDailyQuota, asyncHandler(async (req, res) => {
  const { question, subject, topic, topicId: explicitTopicId } = req.body;

  const sessionId = req.body.sessionId || randomUUID();
  await ChatMessage.create({ user: req.user._id, sessionId, role: "user", content: question });

  const trimmed = question.trim();
  if (isLikelyJunkQuestion(trimmed)) {
    const decline = "I'm your study tutor — ask me a question about your subjects, concepts, or exam prep and I'll walk you through it.";
    await ChatMessage.create({ user: req.user._id, sessionId, role: "assistant", content: decline, resources: [] });
    return res.json({ sessionId, answer: decline, source: "offtopic", weakTopics: [], resources: [] });
  }

  if (!aiConfigured()) {
    throw new AIUnavailable("No AI provider key is configured on the server.");
  }

  const weakTopics = await weakTopicsFor(req.user._id);
  const history = await ChatMessage.find({ user: req.user._id, sessionId })
    .sort({ createdAt: -1 }).limit(6).lean();

  const context = history.reverse().slice(0, -1)
    .map((m) => `${m.role === "user" ? "Student" : "Tutor"}: ${m.content}`).join("\n\n");
  const wrappedQuestion = wrapUntrustedText("STUDENT_MESSAGE", trimmed);
  const promptText = context
    ? `${wrapUntrustedText("CONVERSATION_HISTORY", context)}\n\n${wrappedQuestion}`
    : wrappedQuestion;

  const override = await resolveOverrideFromRequest(req);
  const { text: rawAnswer, provider, model } = await complete({
    feature: "tutor",
    userId: req.user._id,
    system: tutorSystem(req.user, { weakTopics, focusSubject: subject, focusTopic: topic }),
    prompt: promptText,
    provider: override.provider,
    model: override.model,
    withMeta: true,
  });
  let answer = rawAnswer;
  if (!answer) throw new AIUnavailable("AI provider returned an empty response.");

  const isOfftopic = answer.startsWith("[[OFFTOPIC]]");
  if (isOfftopic) {
    answer = answer.replace(/^\[\[OFFTOPIC\]\]\s*/i, "").trim();
  }

  const explicitTopic = (topic || "").trim();
  const topicKeyword = isOfftopic ? null : detectTopicKeyword(trimmed);
  const resources = isOfftopic
    ? []
    : explicitTopic
      ? sanitizeResources(resourcesFor(explicitTopic, subject))
      : (topicKeyword ? sanitizeResources(resourcesFor(topicKeyword)) : []);

  const msg = await ChatMessage.create({ user: req.user._id, sessionId, role: "assistant", content: answer, resources });
  if (!isOfftopic) {
    await recordActivity(req.user, {
      type: "tutor_ask",
      subjectId: subject || "general",
      topicId: explicitTopicId || explicitTopic || topicKeyword || undefined,
      timezone: req.get("x-timezone"),
      idemKey: `tutor_ask:${msg._id}`,
    });
  }
  res.json({
    sessionId,
    answer,
    source: isOfftopic ? "offtopic" : "ai",
    provider,
    model,
    weakTopics: isOfftopic ? [] : weakTopics,
    resources,
  });
}));

/** POST /api/tutor/ask/stream — SSE streaming tutor response (Phase 3.8) */
router.post("/ask/stream", validateBody(askTutorSchema), aiRateLimiter, aiDailyQuota, asyncHandler(async (req, res) => {
  const { question, subject, topic, topicId: explicitTopicId } = req.body;
  const sessionId = req.body.sessionId || randomUUID();
  const trimmed = question.trim();

  // Resolve the model override BEFORE streaming starts so a bad header yields a normal 400 JSON error.
  const override = await resolveOverrideFromRequest(req);

  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache, no-transform");
  res.setHeader("Connection", "keep-alive");
  res.setHeader("X-Accel-Buffering", "no");
  res.flushHeaders?.();

  const sendEvent = (event, data) => {
    res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
  };

  try {
    await ChatMessage.create({ user: req.user._id, sessionId, role: "user", content: trimmed });
  } catch (err) {
    sendEvent("error", { code: "SERVER_ERROR", message: "Could not save your message. Please try again." });
    return res.end();
  }

  if (isLikelyJunkQuestion(trimmed)) {
    const decline = "I'm your study tutor — ask me a question about your subjects, concepts, or exam prep and I'll walk you through it.";
    await ChatMessage.create({ user: req.user._id, sessionId, role: "assistant", content: decline, resources: [] });
    sendEvent("meta", { sessionId, provider: "system", model: "guard" });
    sendEvent("delta", { text: decline });
    sendEvent("done", { sessionId, source: "offtopic", weakTopics: [], resources: [] });
    return res.end();
  }

  if (!aiConfigured()) {
    sendEvent("error", { code: "AI_UNAVAILABLE", message: "No AI provider key is configured on the server." });
    return res.end();
  }

  let weakTopics;
  let context;
  try {
    weakTopics = await weakTopicsFor(req.user._id);
    const history = await ChatMessage.find({ user: req.user._id, sessionId })
      .sort({ createdAt: -1 }).limit(6).lean();
    context = history.reverse().slice(0, -1)
      .map((m) => `${m.role === "user" ? "Student" : "Tutor"}: ${m.content}`).join("\n\n");
  } catch {
    sendEvent("error", { code: "SERVER_ERROR", message: "Could not load the conversation. Please try again." });
    return res.end();
  }

  // Abort the provider call only if the client goes away before we finish
  // (req "close" also fires once the request body is consumed, so listen on res).
  const controller = new AbortController();
  res.on("close", () => { if (!res.writableEnded) controller.abort(); });

  let sentMeta = false;
  try {
    const wrappedQuestion = wrapUntrustedText("STUDENT_MESSAGE", trimmed);
    const promptText = context
      ? `${wrapUntrustedText("CONVERSATION_HISTORY", context)}\n\n${wrappedQuestion}`
      : wrappedQuestion;

    const result = await streamComplete({
      feature: "tutor",
      userId: req.user._id,
      system: tutorSystem(req.user, { weakTopics, focusSubject: subject, focusTopic: topic }),
      prompt: promptText,
      provider: override.provider,
      model: override.model,
      signal: controller.signal,
      onDelta(delta, meta) {
        if (!sentMeta) {
          sentMeta = true;
          sendEvent("meta", { sessionId, provider: meta.provider, model: meta.model });
        }
        sendEvent("delta", { text: delta });
      },
    });

    let answer = result.text;
    const isOfftopic = answer.startsWith("[[OFFTOPIC]]");
    if (isOfftopic) answer = answer.replace(/^\[\[OFFTOPIC\]\]\s*/i, "").trim();

    const explicitTopic = (topic || "").trim();
    const topicKeyword = isOfftopic ? null : detectTopicKeyword(trimmed);
    const resources = isOfftopic
      ? []
      : explicitTopic
        ? sanitizeResources(resourcesFor(explicitTopic, subject))
        : (topicKeyword ? sanitizeResources(resourcesFor(topicKeyword)) : []);

    const msg = await ChatMessage.create({ user: req.user._id, sessionId, role: "assistant", content: answer, resources });
    if (!isOfftopic) {
      await recordActivity(req.user, {
        type: "tutor_ask",
        subjectId: subject || "general",
        topicId: explicitTopicId || explicitTopic || topicKeyword || undefined,
        timezone: req.get("x-timezone"),
        idemKey: `tutor_ask:${msg._id}`,
      });
    }

    sendEvent("done", {
      sessionId,
      messageId: msg._id,
      source: isOfftopic ? "offtopic" : "ai",
      provider: result.provider,
      model: result.model,
      weakTopics: isOfftopic ? [] : weakTopics,
      resources,
    });
  } catch (err) {
    if (!controller.signal.aborted) {
      sendEvent("error", { code: err.code || "AI_UNAVAILABLE", message: err.message });
    }
  } finally {
    res.end();
  }
}));

/** DELETE /api/tutor/sessions/:id */
router.delete("/sessions/:id", asyncHandler(async (req, res) => {
  await Promise.all([
    ChatMessage.deleteMany({ user: req.user._id, sessionId: req.params.id }),
    ChatSessionMeta.deleteOne({ userId: req.user._id, sessionId: req.params.id }),
  ]);
  res.json({ message: "Chat deleted" });
}));

export default router;
