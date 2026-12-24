import { Router } from "express";
import { protect } from "../middleware/auth.js";
import { validateBody } from "../middleware/validate.js";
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
