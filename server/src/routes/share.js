import { Router } from "express";
import crypto from "crypto";
import { z } from "zod";
import { protect, denyDemo } from "../middleware/auth.js";
import { User, UserStats, Flashcard, SharedDeck } from "../models/index.js";

const router = Router();

const createDeckShareSchema = z.object({
  title: z.string().trim().min(1).max(120).default("Study Flashcard Deck"),
  topicId: z.string().trim().max(80).optional(),
});

// Public unauthenticated endpoint — returns ONLY safe, non-sensitive progress card fields (7.17)
router.get("/public/:slug", async (req, res, next) => {
  try {
    const slug = String(req.params.slug || "").trim();
    if (!slug || slug.length > 64) return res.status(404).json({ message: "Progress card not found" });

    const user = await User.findOne({ "shareCard.slug": slug, "shareCard.enabled": true })
      .select("name avatarColor streak longestStreak")
      .lean();
    if (!user) return res.status(404).json({ message: "Progress card not found or disabled" });

    const stats = await UserStats.findOne({ userId: user._id }).select("level").lean();
    res.json({
      name: user.name,
      avatarColor: user.avatarColor || "#2f5bea",
      streak: user.streak || 0,
      longestStreak: user.longestStreak || 0,
      level: stats?.level || 1,
    });
  } catch (err) {
    next(err);
  }
});

// Authenticated owner controls for Progress Share Card
router.post("/toggle", protect, denyDemo, async (req, res, next) => {
  try {
    const user = await User.findById(req.user._id);
    if (!user) return res.status(404).json({ message: "User not found" });

    const enable = typeof req.body?.enabled === "boolean" ? req.body.enabled : !user.shareCard?.enabled;
    const regenerate = Boolean(req.body?.regenerate);

    let slug = user.shareCard?.slug;
    if (enable && (!slug || regenerate)) {
      slug = crypto.randomBytes(12).toString("base64url");
    }

    user.shareCard = { enabled: enable, slug: slug || undefined };
    await user.save();

    res.json({
      enabled: user.shareCard.enabled,
      slug: user.shareCard.slug || null,
    });
  } catch (err) {
    next(err);
  }
});

/* ------------------------------------------- Shareable Flashcard Decks */
router.post("/deck", protect, denyDemo, async (req, res, next) => {
  try {
    const parsed = createDeckShareSchema.safeParse(req.body || {});
    if (!parsed.success) {
      return res.status(400).json({ message: parsed.error.issues[0]?.message || "Invalid deck details" });
    }
    const filter = { userId: req.user._id };
    const topicId = parsed.data.topicId?.trim();
    if (topicId && topicId !== "all") filter.topicId = topicId;

    const cards = await Flashcard.find(filter)
      .select("front back")
      .sort({ createdAt: -1 })
      .limit(50)
      .lean();
    if (!cards.length) {
      return res.status(400).json({ message: "Add at least one flashcard before sharing a deck." });
    }

    const slug = crypto.randomBytes(10).toString("base64url");
    const deck = await SharedDeck.create({
      userId: req.user._id,
      slug,
      title: parsed.data.title,
      topicId: topicId && topicId !== "all" ? topicId : "general",
      cards: cards.map((c) => ({ front: String(c.front).slice(0, 1000), back: String(c.back).slice(0, 2000) })),
      enabled: true,
    });
    res.status(201).json({ slug: deck.slug, title: deck.title, cardCount: deck.cards.length });
  } catch (err) {
    next(err);
  }
});

router.get("/deck/:slug", async (req, res, next) => {
  try {
    const slug = String(req.params.slug || "").trim();
    if (!slug || slug.length > 64) return res.status(404).json({ message: "Shared deck not found" });
    const deck = await SharedDeck.findOne({ slug, enabled: true }).lean();
    if (!deck) return res.status(404).json({ message: "Shared deck not found or disabled" });
    const owner = await User.findById(deck.userId).select("name").lean();
    res.json({
      slug: deck.slug,
      title: deck.title,
      topicId: deck.topicId || "general",
      cards: deck.cards || [],
      cardCount: deck.cards?.length || 0,
      ownerName: owner?.name || "EduMind learner",
    });
  } catch (err) {
    next(err);
  }
});

router.post("/deck/:slug/clone", protect, denyDemo, async (req, res, next) => {
  try {
    const slug = String(req.params.slug || "").trim();
    const deck = await SharedDeck.findOne({ slug, enabled: true }).lean();
    if (!deck) return res.status(404).json({ message: "Shared deck not found or disabled" });

    const existing = new Set(
      (await Flashcard.find({ userId: req.user._id, sourceRef: `deck:${deck.slug}` }).select("front").lean())
        .map((c) => c.front)
    );
    const docs = (deck.cards || [])
      .filter((c) => c?.front && c?.back && !existing.has(c.front))
      .slice(0, 50)
      .map((c) => ({
        userId: req.user._id,
        front: String(c.front).slice(0, 1000),
        back: String(c.back).slice(0, 2000),
        subjectId: "general",
        topicId: deck.topicId || "general",
        sourceKind: "manual",
        sourceRef: `deck:${deck.slug}`,
        dueAt: new Date(),
      }));
    const created = docs.length ? await Flashcard.insertMany(docs) : [];
    res.status(201).json({ cloned: created.length });
  } catch (err) {
    next(err);
  }
});

export default router;
