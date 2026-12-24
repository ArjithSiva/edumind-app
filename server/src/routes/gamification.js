import { Router } from "express";
import { gamificationSettingsSchema } from "@edumind/shared/schemas";
import { UserStats, UserBadge, Friendship } from "../models/index.js";
import { protect, denyDemo } from "../middleware/auth.js";
import { validateBody } from "../middleware/validate.js";
import { asyncHandler } from "../middleware/error.js";
import {
  XP_RULES,
  COSMETIC_TITLES,
  COSMETIC_FRAMES,
  getIsoWeekKey,
  xpProgress,
} from "../services/gamification/xp.config.js";
import { BADGES } from "../services/gamification/badges.config.js";
import { getLeaderboardStore, getFriendsLeaderboard } from "../services/gamification/leaderboard.js";
import { toLocalDay } from "../services/activity.js";

const router = Router();
router.use(protect);

/** GET /api/gamification/me */
router.get("/me", asyncHandler(async (req, res) => {
  const weekKey = getIsoWeekKey();
  const [statsDoc, earnedBadges] = await Promise.all([
    UserStats.findOne({ userId: req.user._id }).lean(),
    UserBadge.find({ userId: req.user._id }).lean(),
  ]);

  const xp = statsDoc?.xp || 0;
  const progress = xpProgress(xp);
  const weeklyXp = statsDoc?.weekKey === weekKey ? statsDoc.weeklyXp || 0 : 0;
  const earnedMap = new Map(earnedBadges.map((b) => [b.badgeId, b.earnedAt]));

  const badges = BADGES.map((b) => ({
    id: b.id,
    name: b.name,
    description: b.description,
    tier: b.tier,
    earned: earnedMap.has(b.id),
    earnedAt: earnedMap.get(b.id) || null,
  }));

  const unlockedTitles = COSMETIC_TITLES.filter((t) => progress.level >= t.minLevel);
  const unlockedFrames = COSMETIC_FRAMES.filter((f) => progress.level >= f.minLevel);

  const freezeAvailable =
    req.user.streakFreeze?.lastGrantedWeek !== weekKey
      ? 1
      : req.user.streakFreeze?.available ?? 1;

  res.json({
    ...progress,
    weeklyXp,
    weekKey,
    streak: req.user.streak || 0,
    longestStreak: Math.max(req.user.longestStreak || 0, statsDoc?.longestStreak || 0),
    streakFreeze: {
      available: freezeAvailable,
      restDayUsedDay: req.user.streakFreeze?.restDayUsedDay || "",
    },
    gamification: {
      focusMode: Boolean(req.user.gamification?.focusMode),
      globalLeaderboardOptIn: Boolean(req.user.gamification?.globalLeaderboardOptIn),
      activeTitle: req.user.gamification?.activeTitle || "",
      activeFrame: req.user.gamification?.activeFrame || "none",
    },
    badges,
    unlockedTitles,
    unlockedFrames,
    xpRules: XP_RULES,
  });
}));

/** PUT /api/gamification/settings */
router.put("/settings", denyDemo, validateBody(gamificationSettingsSchema), asyncHandler(async (req, res) => {
  const stats = await UserStats.findOne({ userId: req.user._id }).lean();
  const level = stats?.level || 1;
  const current = req.user.gamification || {};

  if (req.body.activeTitle !== undefined) {
    const titleObj = COSMETIC_TITLES.find((t) => t.id === req.body.activeTitle);
    if (!titleObj || level < titleObj.minLevel) {
      return res.status(400).json({ message: "Title not unlocked yet." });
    }
    current.activeTitle = req.body.activeTitle;
  }

  if (req.body.activeFrame !== undefined) {
    const frameObj = COSMETIC_FRAMES.find((f) => f.id === req.body.activeFrame);
    if (!frameObj || level < frameObj.minLevel) {
      return res.status(400).json({ message: "Avatar frame not unlocked yet." });
    }
    current.activeFrame = req.body.activeFrame;
  }

  if (typeof req.body.focusMode === "boolean") current.focusMode = req.body.focusMode;
  if (typeof req.body.globalLeaderboardOptIn === "boolean") {
    current.globalLeaderboardOptIn = req.body.globalLeaderboardOptIn;
  }

  req.user.gamification = current;
  await req.user.save({ validateBeforeSave: false });

  // Sync Redis leaderboard opt-in status
  const weekKey = getIsoWeekKey();
  const weeklyXp = stats?.weekKey === weekKey ? stats.weeklyXp || 0 : 0;
  getLeaderboardStore()
    .recordWeeklyXp({
      userId: req.user._id,
      weekKey,
      weeklyXp,
      optedIn: Boolean(current.globalLeaderboardOptIn),
      isDemo: Boolean(req.user.isDemo),
    })
    .catch(() => {});

  res.json({ gamification: req.user.gamification });
}));

/** POST /api/gamification/rest-day — explicit rest-day token using weekly freeze (6A.3) */
router.post("/rest-day", asyncHandler(async (req, res) => {
  const now = new Date();
  const weekKey = getIsoWeekKey(now);
  const localDay = toLocalDay(now, req.user.timezone || "UTC");
  const currentFreeze =
    req.user.streakFreeze?.lastGrantedWeek !== weekKey
      ? 1
      : req.user.streakFreeze?.available ?? 0;

  if (currentFreeze < 1) {
    return res.status(400).json({ message: "No streak freeze / rest-day token left this week." });
  }
  if (req.user.lastActiveDay === localDay) {
    return res.status(400).json({ message: "You already recorded activity today — no rest token needed!" });
  }

  req.user.lastActiveDay = localDay;
  req.user.lastActiveDate = now;
  req.user.streakFreeze = {
    available: currentFreeze - 1,
    lastGrantedWeek: weekKey,
    restDayUsedDay: localDay,
  };
  await req.user.save({ validateBeforeSave: false });

  res.json({
    ok: true,
    streak: req.user.streak || 0,
    streakFreeze: req.user.streakFreeze,
    message: "Rest day activated — your streak is protected today.",
  });
}));

/** GET /api/gamification/leaderboard?scope=friends|global */
router.get("/leaderboard", asyncHandler(async (req, res) => {
  const scope = req.query.scope === "global" ? "global" : "friends";
  const weekKey = getIsoWeekKey();

  if (scope === "global") {
    const rows = await getLeaderboardStore().getGlobalTop({
      weekKey,
      limit: 20,
      userId: req.user._id,
    });
    return res.json({ scope: "global", weekKey, rows });
  }

  const friendships = await Friendship.find({
    status: "accepted",
    $or: [{ requester: req.user._id }, { recipient: req.user._id }],
  }).lean();
  const friendIds = friendships.map((f) =>
    String(f.requester) === String(req.user._id) ? f.recipient : f.requester
  );

  const rows = await getFriendsLeaderboard({
    userId: req.user._id,
    friendIds,
    weekKey,
  });
  res.json({ scope: "friends", weekKey, rows });
}));

export default router;
