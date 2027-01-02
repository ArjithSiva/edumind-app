import { Router } from "express";
import { z } from "zod";
import { protect, denyDemoWrites } from "../middleware/auth.js";
import { validateBody } from "../middleware/validate.js";
import { aiRateLimiter, aiDailyQuota } from "../middleware/aiGuard.js";
import {
  completeStructured,
  completeJSON,
  aiConfigured,
  resolveOverrideFromRequest,
  wrapUntrustedText,
  cleanMeta,
  ANTI_INJECTION_RULES,
} from "../services/ai.js";
import { suggestTopicPrompt } from "../services/prompts.js";
import { createFlashcardSchema, reviewFlashcardSchema } from "@edumind/shared/schemas";
import { Flashcard, NoteArtefact, Attempt, NoteSource, ChatMessage } from "../models/index.js";
import { computeSm2 } from "../services/flashcards/sm2.js";
import {
  encodeFlashcardCursor,
  decodeFlashcardCursor,
  buildFlashcardPageFilter,
} from "../services/flashcards/cursor.js";
import { recordActivity } from "../services/activity.js";

export const FALLBACK_FLASHCARD_SUGGESTIONS = [
  { topic: "SQL Joins", reason: "Popular starter", source: "fallback" },
  { topic: "Binary Search Trees", reason: "Popular starter", source: "fallback" },
  { topic: "Big-O & Recursion", reason: "Popular starter", source: "fallback" },
  { topic: "HTTP & REST", reason: "Popular starter", source: "fallback" },
  { topic: "Operating System Threads", reason: "Popular starter", source: "fallback" },
  { topic: "Normalization (3NF)", reason: "Popular starter", source: "fallback" },
];

export function buildFlashcardSuggestions({
  weakTopics = [],
  recentNotes = [],
  tutorTopics = [],
  dueDecks = [],
  userSubjects = [],
  limit = 6,
} = {}) {
  const seen = new Set();
  const out = [];
  const push = (topic, reason, source) => {
    const clean = String(topic || "").trim().slice(0, 80);
    if (!clean || clean.length < 2) return;
    const key = clean.toLowerCase();
    if (seen.has(key) || out.length >= limit) return;
    seen.add(key);
    out.push({ topic: clean, reason, source });
  };

  for (const w of weakTopics) {
    const avg = Number.isFinite(w.avg) ? Math.round(w.avg) : 0;
    push(w._id || w.topic, `Weak in Quiz · ${avg}%`, "quiz");
  }
  for (const d of dueDecks) {
    const label = d._id && d._id !== "general" ? d._id : "";
    if (label) push(label, `${d.count || 1} due in deck`, "deck");
  }
  for (const n of recentNotes) {
    push(n.title, "From your Notes", "notes");
  }
  for (const t of tutorTopics) {
    push(t, "Recent Tutor topic", "tutor");
  }
  for (const s of userSubjects) {
    if (s && s !== "General Study") push(s, "From your subjects", "subject");
  }
  for (const f of FALLBACK_FLASHCARD_SUGGESTIONS) {
    push(f.topic, f.reason, f.source);
  }
  return out;
}

const router = Router();
router.use(protect);

const generateSchema = z.object({
  topic: z.string().trim().min(2).max(160),
  sourceText: z.string().trim().max(4000).optional(),
  count: z.coerce.number().int().min(3).max(12).default(6),
});

const aiFlashcardsOutputSchema = z.object({
  cards: z.array(
    z.object({
      front: z.string().min(1).max(1000),
      back: z.string().min(1).max(2000),
    })
  ).min(1).max(12),
});

const bulkCreateSchema = z.object({
  topicId: z.string().trim().max(80).default("general"),
  cards: z.array(
    z.object({
      front: z.string().trim().min(1).max(1000),
      back: z.string().trim().min(1).max(2000),
    })
  ).min(1).max(30),
});

// GET /api/flashcards/suggestions — personalized topics from weak quizzes, due decks, notes, and tutor history.
// Pass ?ai=1 (from the "Suggest flashcards for me" button) to also ask the AI for a tailored pick.
router.get("/suggestions", async (req, res, next) => {
  try {
    const wantAi = req.query.ai === "1" || req.query.ai === "true";
    const now = new Date();
    const userId = req.user._id;

    const [weakTopics, dueDecks, recentNotes, tutorRows] = await Promise.all([
      Attempt.aggregate([
        { $match: { user: userId } },
        { $group: { _id: "$topic", subject: { $first: "$subject" }, avg: { $avg: "$percentage" } } },
        { $match: { avg: { $lt: 60 } } },
        { $sort: { avg: 1 } },
        { $limit: 4 },
      ]),
      Flashcard.aggregate([
        { $match: { userId, dueAt: { $lte: now }, topicId: { $ne: "general" } } },
        { $group: { _id: "$topicId", count: { $sum: 1 } } },
        { $sort: { count: -1 } },
        { $limit: 3 },
      ]),
      NoteSource.find({ userId }).sort({ createdAt: -1 }).limit(3).select("title").lean(),
      ChatMessage.find({ user: userId, topic: { $exists: true, $ne: "" } })
        .sort({ createdAt: -1 })
        .limit(8)
        .select("topic")
        .lean(),
    ]);

    const tutorTopics = tutorRows.map((r) => r.topic).filter(Boolean);
    const suggestions = buildFlashcardSuggestions({
      weakTopics,
      dueDecks,
      recentNotes,
      tutorTopics,
      userSubjects: Array.isArray(req.user.subjects) ? req.user.subjects : [],
      limit: 6,
    });

    if (!wantAi) {
      return res.json({
        suggestions,
        pick: suggestions[0],
        source: suggestions[0]?.source || "fallback",
      });
    }

    // Apply AI rate/quota guards only on explicit ?ai=1 refresh requests
    return aiRateLimiter(req, res, () =>
      aiDailyQuota(req, res, async () => {
        try {
          if (!aiConfigured()) throw new Error("no key");
          const override = await resolveOverrideFromRequest(req);
          const weakNames = weakTopics.map((r) => r._id).filter(Boolean);
          const data = await completeJSON({
            feature: "quiz",
            userId,
            prompt: suggestTopicPrompt(req.user, weakNames, "flashcard deck"),
            provider: override.provider,
            model: override.model,
          });
          if (!data?.topic) throw new Error("no usable topic");
          const pick = {
            topic: String(data.topic).trim().slice(0, 120),
            reason: String(data.reason || "AI Recommended").trim().slice(0, 160),
            source: "ai",
          };
          const merged = [
            pick,
            ...suggestions.filter((s) => s.topic.toLowerCase() !== pick.topic.toLowerCase()),
          ].slice(0, 6);
          return res.json({ suggestions: merged, pick, source: "ai" });
        } catch (err) {
          console.error(`[flashcards] suggestions AI fallback for user ${userId}: ${err.message}`);
          return res.json({
            suggestions,
            pick: suggestions[0],
            source: "rules",
          });
        }
      })
    );
  } catch (err) {
    next(err);
  }
});

// Generate preview flashcards with AI (does not persist to DB until learner saves; allowed for demo preview with demo daily quota)
router.post("/generate", validateBody(generateSchema), aiRateLimiter, aiDailyQuota, async (req, res, next) => {
  try {
    const { topic, sourceText, count } = req.body;
    const safeTopic = cleanMeta(topic, 160);
    const override = await resolveOverrideFromRequest(req);
    const prompt = [
      `Create ${count} crisp, exam-ready flashcards for the topic (data only): "${safeTopic}".`,
      sourceText ? wrapUntrustedText("STUDY_MATERIAL", sourceText) : "",
      `Return JSON ONLY with shape: { "cards": [{ "front": "short question or prompt", "back": "clear concise answer" }] }.`,
    ].filter(Boolean).join("\n\n");

    const { data, provider, model } = await completeStructured({
      prompt,
      system: `You create concise, accurate spaced-repetition flashcards for students. Return strict JSON only.
${ANTI_INJECTION_RULES}`,
      feature: "quiz",
      schema: aiFlashcardsOutputSchema,
      override,
      userId: req.user._id,
    });
    res.json({ cards: data.cards, topicId: safeTopic.toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 40) || "general", provider, model });
  } catch (err) {
    next(err);
  }
});

// All persistent flashcard writes below are blocked for the shared demo account.
router.use(denyDemoWrites);

// Bulk save previewed AI flashcards to the user's deck
router.post("/bulk", validateBody(bulkCreateSchema), async (req, res, next) => {
  try {
    const docs = req.body.cards.map((c) => ({
      userId: req.user._id,
      front: c.front,
      back: c.back,
      subjectId: "general",
      topicId: req.body.topicId || "general",
      sourceKind: "manual",
      dueAt: new Date(),
    }));
    const created = await Flashcard.insertMany(docs);
    res.status(201).json({ saved: created.length, items: created });
  } catch (err) {
    next(err);
  }
});

// Paginated list of flashcards (compound cursor on dueAt + _id)
router.get("/", async (req, res, next) => {
  try {
    const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 30));
    const cursor = req.query.cursor ? decodeFlashcardCursor(String(req.query.cursor)) : null;
    const filter = buildFlashcardPageFilter(req.user._id, cursor);
    const cards = await Flashcard.find(filter)
      .sort({ dueAt: 1, _id: 1 })
      .limit(limit + 1)
      .lean();
    const hasMore = cards.length > limit;
    const items = hasMore ? cards.slice(0, limit) : cards;
    const nextCursor = hasMore ? encodeFlashcardCursor(items[items.length - 1]) : null;
    res.json({ items, nextCursor, hasMore });
  } catch (err) {
    next(err);
  }
});

// Due today count + cards
router.get("/due", async (req, res, next) => {
  try {
    const now = new Date();
    const filter = { userId: req.user._id, dueAt: { $lte: now } };
    const [dueCount, totalCount, cards] = await Promise.all([
      Flashcard.countDocuments(filter),
      Flashcard.countDocuments({ userId: req.user._id }),
      Flashcard.find(filter).sort({ dueAt: 1 }).limit(30).lean(),
    ]);
    res.json({ dueCount, totalCount, cards });
  } catch (err) {
    next(err);
  }
});

// Create a single flashcard
router.post("/", validateBody(createFlashcardSchema), async (req, res, next) => {
  try {
    const card = await Flashcard.create({
      userId: req.user._id,
      ...req.body,
      dueAt: new Date(),
    });
    res.status(201).json(card);
  } catch (err) {
    next(err);
  }
});

// Import flashcards from a NoteArtefact (kind: "flashcards")
router.post("/from-note/:artefactId", async (req, res, next) => {
  try {
    const artefact = await NoteArtefact.findOne({ _id: req.params.artefactId, userId: req.user._id }).lean();
    if (!artefact || artefact.kind !== "flashcards") {
      return res.status(404).json({ message: "Flashcards artefact not found" });
    }
    const items = Array.isArray(artefact.payload?.items)
      ? artefact.payload.items
      : Array.isArray(artefact.payload)
      ? artefact.payload
      : [];
    // Importing the same set twice adds only the cards that are not in the deck yet.
    const existing = new Set(
      (await Flashcard.find({ userId: req.user._id, sourceRef: String(artefact._id) }).select("front").lean())
        .map((c) => c.front)
    );
    const docs = items
      .filter((c) => c?.front && c?.back && !existing.has(String(c.front).slice(0, 1000)))
      .slice(0, 40)
      .map((c) => ({
        userId: req.user._id,
        front: String(c.front).slice(0, 1000),
        back: String(c.back).slice(0, 2000),
        subjectId: "general",
        topicId: "general",
        sourceKind: "notes",
        sourceRef: String(artefact._id),
        dueAt: new Date(),
      }));
    const created = docs.length ? await Flashcard.insertMany(docs) : [];
    res.status(201).json({ imported: created.length });
  } catch (err) {
    next(err);
  }
});

// Review a flashcard with SM-2 quality (0..5)
router.post("/:id/review", validateBody(reviewFlashcardSchema), async (req, res, next) => {
  try {
    const card = await Flashcard.findOne({ _id: req.params.id, userId: req.user._id });
    if (!card) return res.status(404).json({ message: "Flashcard not found" });

    const nextState = computeSm2(
      { ease: card.ease, interval: card.interval, repetitions: card.repetitions },
      req.body.quality
    );
    card.ease = nextState.ease;
    card.interval = nextState.interval;
    card.repetitions = nextState.repetitions;
    card.dueAt = nextState.dueAt;
    await card.save();

    const activity = await recordActivity(req.user, {
      type: "flashcard_review",
      subjectId: card.subjectId || "general",
      topicId: card.topicId || undefined,
      correct: req.body.quality >= 3,
      timezone: req.headers["x-timezone"] || req.user.timezone,
      idemKey: `fc:${card._id}:${Date.now()}`,
    });

    res.json({ card, activity });
  } catch (err) {
    next(err);
  }
});

router.delete("/:id", async (req, res, next) => {
  try {
    const deleted = await Flashcard.findOneAndDelete({ _id: req.params.id, userId: req.user._id });
    if (!deleted) return res.status(404).json({ message: "Flashcard not found" });
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

export default router;
