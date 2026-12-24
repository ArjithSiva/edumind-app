import { Router } from "express";
import crypto from "crypto";
import { protect, denyDemo } from "../middleware/auth.js";
import { User, UserStats } from "../models/index.js";

const router = Router();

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

// Authenticated owner controls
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

export default router;
