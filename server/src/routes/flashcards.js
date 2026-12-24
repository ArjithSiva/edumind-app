import { Router } from "express";
import { z } from "zod";
import { protect, denyDemoWrites } from "../middleware/auth.js";
import { validateBody } from "../middleware/validate.js";
import { aiRateLimiter, aiDailyQuota } from "../middleware/aiGuard.js";
import { completeStructured } from "../services/ai.js";
import { createFlashcardSchema, reviewFlashcardSchema } from "@edumind/shared/schemas";
import { Flashcard, NoteArtefact } from "../models/index.js";
import { computeSm2 } from "../services/flashcards/sm2.js";
import {
  encodeFlashcardCursor,
  decodeFlashcardCursor,
  buildFlashcardPageFilter,
} from "../services/flashcards/cursor.js";
import { recordActivity } from "../services/activity.js";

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

// Generate preview flashcards with AI (does not persist to DB until learner saves; allowed for demo preview with demo daily quota)
router.post("/generate", aiRateLimiter, aiDailyQuota, validateBody(generateSchema), async (req, res, next) => {
  try {
    const { topic, sourceText, count } = req.body;
    const prompt = [
      `Create ${count} crisp, exam-ready flashcards for the topic "${topic}".`,
      sourceText ? `Use this study material as context:\n"""\n${sourceText}\n"""` : "",
      `Return JSON ONLY with shape: { "cards": [{ "front": "short question or prompt", "back": "clear concise answer" }] }.`,
    ].filter(Boolean).join("\n\n");

    const { data, provider, model } = await completeStructured({
      prompt,
      system: "You create concise, accurate spaced-repetition flashcards for students. Return strict JSON only.",
      feature: "quiz",
      schema: aiFlashcardsOutputSchema,
      userId: req.user._id,
    });
    res.json({ cards: data.cards, topicId: topic.toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 40) || "general", provider, model });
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
