import { randomBytes } from "crypto";
import { Router } from "express";
import mongoose from "mongoose";
import rateLimit from "express-rate-limit";
import {
  friendRequestSchema,
  nudgeSchema,
  sharedGoalSchema,
  reportUserSchema,
} from "@edumind/shared/schemas";
import {
  User,
  UserStats,
  Friendship,
  DuoStreak,
  Nudge,
  SharedGoal,
  ActivityEvent,
  UserReport,
} from "../models/index.js";
import { protect, denyDemoWrites } from "../middleware/auth.js";
import { validateBody } from "../middleware/validate.js";
import { asyncHandler } from "../middleware/error.js";
import { notify } from "../services/notify.js";
import { createRateLimitStore } from "../services/rateLimitStore.js";
import { getIsoWeekKey } from "../services/gamification/xp.config.js";

const router = Router();
router.use(protect);
router.use(denyDemoWrites);

const MAX_FRIENDS = 100;
const FRIENDS_LINK = "/me?tab=friends";
const displayName = (u) => u.username || u.name || "A learner";

const friendReqLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 25,
  store: createRateLimitStore({ prefix: "rl:friend:", windowMs: 15 * 60 * 1000 }),
  keyGenerator: (req) => String(req.user?._id || req.ip),
  message: { message: "Too many friend requests. Wait a few minutes." },
});

async function ensureInviteCode(user) {
  if (user.inviteCode) return user.inviteCode;
  const code = `EM-${randomBytes(3).toString("hex").toUpperCase()}`;
  user.inviteCode = code;
  await user.save({ validateBeforeSave: false });
  return code;
}

/** GET /api/friends — friends list, duo streaks, requests, nudges, shared goals, activity feed */
router.get("/", asyncHandler(async (req, res) => {
  const myId = req.user._id;
  const myInviteCode = await ensureInviteCode(req.user);
  const weekKey = getIsoWeekKey();
  const utcDay = new Date().toISOString().slice(0, 10);

  const [friendships, nudges, sharedGoals] = await Promise.all([
    Friendship.find({ $or: [{ requester: myId }, { recipient: myId }] }).lean(),
    Nudge.find({ toUser: myId }).sort({ createdAt: -1 }).limit(10).lean(),
    SharedGoal.find({ participants: myId }).sort({ createdAt: -1 }).limit(20).lean(),
  ]);

  const accepted = friendships.filter((f) => f.status === "accepted");
  const incoming = friendships.filter((f) => f.status === "pending" && String(f.recipient) === String(myId));
  const outgoing = friendships.filter((f) => f.status === "pending" && String(f.requester) === String(myId));
  const blocked = friendships.filter((f) => f.status === "blocked" && String(f.requester) === String(myId));

  const friendIds = accepted.map((f) =>
    String(f.requester) === String(myId) ? f.recipient : f.requester
  );
  const otherIds = Array.from(
    new Set([
      ...friendIds.map(String),
      ...incoming.map((f) => String(f.requester)),
      ...outgoing.map((f) => String(f.recipient)),
      ...blocked.map((f) => String(f.recipient)),
      ...nudges.map((n) => String(n.fromUser)),
    ])
  );

  const [otherUsers, friendStats, duoStreaks, friendEvents] = await Promise.all([
    User.find({ _id: { $in: otherIds } })
      .select("_id name username avatarColor streak lastActiveDate gamification.activeTitle gamification.activeFrame")
      .lean(),
    UserStats.find({ userId: { $in: friendIds } }).lean(),
    DuoStreak.find({ users: myId }).lean(),
    friendIds.length
      ? ActivityEvent.find({ userId: { $in: friendIds } })
          .sort({ ts: -1 })
          .limit(20)
          .select("userId type subjectId ts")
          .lean()
      : [],
  ]);

  const userMap = new Map(otherUsers.map((u) => [String(u._id), u]));
  const statMap = new Map(friendStats.map((s) => [String(s.userId), s]));
  const duoMap = new Map();
  for (const d of duoStreaks) {
    const partner = d.users.find((id) => String(id) !== String(myId));
    if (partner) duoMap.set(String(partner), d);
  }

  // Privacy: never expose email, quiz scores, or chat content (6.2)
  const friendsList = accepted.map((f) => {
    const fid = String(String(f.requester) === String(myId) ? f.recipient : f.requester);
    const u = userMap.get(fid);
    const s = statMap.get(fid);
    const d = duoMap.get(fid);
    const activeToday = Boolean(
      u?.lastActiveDate && new Date(u.lastActiveDate).toISOString().slice(0, 10) === utcDay
    );
    return {
      friendshipId: f._id,
      userId: fid,
      name: u?.name || "Learner",
      username: u?.username || u?.name || "learner",
      avatarColor: u?.avatarColor || "#2f5bea",
      title: u?.gamification?.activeTitle || "",
      frame: u?.gamification?.activeFrame || "none",
      streak: u?.streak || 0,
      level: s?.level || 1,
      weeklyXp: s?.weekKey === weekKey ? s.weeklyXp || 0 : 0,
      activeToday,
      duoStreak: d?.count || 0,
      duoWaiting: Boolean(d && d.lastBothActiveDay !== utcDay && !activeToday),
    };
  });

  const toPreview = (f, id) => {
    const u = userMap.get(String(id));
    return {
      friendshipId: f._id,
      userId: String(id),
      name: u?.name || "Learner",
      username: u?.username || u?.name || "learner",
      avatarColor: u?.avatarColor || "#2f5bea",
    };
  };

  const activityFeed = friendEvents.map((e) => {
    const u = userMap.get(String(e.userId));
    return {
      id: e._id,
      username: u?.username || u?.name || "Friend",
      avatarColor: u?.avatarColor || "#2f5bea",
      type: e.type,
      subjectId: e.subjectId,
      ts: e.ts,
    };
  });

  res.json({
    inviteCode: myInviteCode,
    username: req.user.username || null,
    friends: friendsList,
    incoming: incoming.map((f) => toPreview(f, f.requester)),
    outgoing: outgoing.map((f) => toPreview(f, f.recipient)),
    blocked: blocked.map((f) => toPreview(f, f.recipient)),
    nudges: nudges.map((n) => ({
      id: n._id,
      fromUsername: userMap.get(String(n.fromUser))?.username || userMap.get(String(n.fromUser))?.name || "Friend",
      message: n.message,
      createdAt: n.createdAt,
    })),
    sharedGoals,
    activityFeed,
  });
}));

/** POST /api/friends/request — add by exact username, inviteCode, or email (Q9=C) */
router.post("/request", friendReqLimiter, validateBody(friendRequestSchema), asyncHandler(async (req, res) => {
  const raw = req.body.identifier.trim();
  const acceptedCount = await Friendship.countDocuments({
    status: "accepted",
    $or: [{ requester: req.user._id }, { recipient: req.user._id }],
  });
  if (acceptedCount >= MAX_FRIENDS) {
    return res.status(400).json({ message: `Maximum ${MAX_FRIENDS} friends reached.` });
  }

  const target = await User.findOne({
    $or: [
      { username: raw.toLowerCase() },
      { inviteCode: raw.toUpperCase() },
      { email: raw.toLowerCase() },
    ],
  }).select("_id name username avatarColor");

  if (!target) {
    return res.status(404).json({ message: "No user found with that username, invite code, or email." });
  }
  if (String(target._id) === String(req.user._id)) {
    return res.status(400).json({ message: "You cannot add yourself as a friend." });
  }

  const existing = await Friendship.findOne({
    $or: [
      { requester: req.user._id, recipient: target._id },
      { requester: target._id, recipient: req.user._id },
    ],
  });

  if (existing) {
    if (existing.status === "blocked") {
      return res.status(403).json({ message: "Unable to send friend request." });
    }
    if (existing.status === "accepted") {
      return res.status(400).json({ message: "You are already friends." });
    }
    return res.status(400).json({ message: "A friend request is already pending." });
  }

  const friendship = await Friendship.create({
    requester: req.user._id,
    recipient: target._id,
    status: "pending",
  });

  await notify(target._id, {
    title: `${displayName(req.user)} sent you a friend request`,
    link: FRIENDS_LINK,
  });

  res.status(201).json({
    friendshipId: friendship._id,
    recipient: { username: target.username || target.name },
  });
}));

/** POST /api/friends/accept/:id */
router.post("/accept/:id", asyncHandler(async (req, res) => {
  const f = await Friendship.findOne({
    _id: req.params.id,
    recipient: req.user._id,
    status: "pending",
  });
  if (!f) return res.status(404).json({ message: "Friend request not found." });
  f.status = "accepted";
  await f.save();
  await notify(f.requester, {
    title: `${displayName(req.user)} accepted your friend request`,
    link: FRIENDS_LINK,
  });
  res.json({ ok: true });
}));

/** POST /api/friends/decline/:id */
router.post("/decline/:id", asyncHandler(async (req, res) => {
  const deleted = await Friendship.findOneAndDelete({
    _id: req.params.id,
    $or: [{ recipient: req.user._id }, { requester: req.user._id }],
    status: "pending",
  });
  if (!deleted) return res.status(404).json({ message: "Friend request not found." });
  res.json({ ok: true });
}));

/** DELETE /api/friends/:id — remove friend or unblock */
router.delete("/:id", asyncHandler(async (req, res) => {
  const deleted = await Friendship.findOneAndDelete({
    _id: req.params.id,
    $or: [{ requester: req.user._id }, { recipient: req.user._id }],
  });
  if (!deleted) return res.status(404).json({ message: "Friendship not found." });
  res.json({ ok: true });
}));

/** POST /api/friends/block/:userId */
router.post("/block/:userId", asyncHandler(async (req, res) => {
  const targetId = req.params.userId;
  if (String(targetId) === String(req.user._id)) {
    return res.status(400).json({ message: "Cannot block yourself." });
  }
  if (!mongoose.isValidObjectId(targetId)) {
    return res.status(400).json({ message: "Invalid user id." });
  }
  // Never delete a block the OTHER person placed on me — that would let a blocked user lift it.
  await Friendship.deleteMany({
    status: { $ne: "blocked" },
    $or: [
      { requester: req.user._id, recipient: targetId },
      { requester: targetId, recipient: req.user._id },
    ],
  });
  await Friendship.deleteOne({ requester: req.user._id, recipient: targetId, status: "blocked" });
  await Friendship.create({
    requester: req.user._id,
    recipient: targetId,
    status: "blocked",
  });
  res.json({ ok: true });
}));

/** POST /api/friends/report/:userId */
router.post("/report/:userId", validateBody(reportUserSchema), asyncHandler(async (req, res) => {
  await UserReport.create({
    reporterId: req.user._id,
    targetUserId: req.params.userId,
    reason: req.body.reason,
  });
  res.status(201).json({ ok: true, message: "Report submitted for review." });
}));

/** POST /api/friends/nudge */
router.post("/nudge", friendReqLimiter, validateBody(nudgeSchema), asyncHandler(async (req, res) => {
  const { friendId, message } = req.body;
  const isFriend = await Friendship.exists({
    status: "accepted",
    $or: [
      { requester: req.user._id, recipient: friendId },
      { requester: friendId, recipient: req.user._id },
    ],
  });
  if (!isFriend) return res.status(403).json({ message: "You can only nudge accepted friends." });

  const twelveHoursAgo = new Date(Date.now() - 12 * 3600 * 1000);
  const recentNudge = await Nudge.exists({
    fromUser: req.user._id,
    toUser: friendId,
    createdAt: { $gte: twelveHoursAgo },
  });
  if (recentNudge) {
    return res.status(429).json({ message: "You already nudged this friend recently. Try again later." });
  }

  const nudge = await Nudge.create({
    fromUser: req.user._id,
    toUser: friendId,
    message: message || "Hey! Time for a quick study session!",
  });
  await notify(friendId, {
    kind: "nudge",
    title: `${displayName(req.user)} nudged you`,
    body: nudge.message,
    link: FRIENDS_LINK,
  });
  res.status(201).json({ nudge });
}));

/** POST /api/friends/shared-goals */
router.post("/shared-goals", validateBody(sharedGoalSchema), asyncHandler(async (req, res) => {
  const requested = Array.from(new Set(req.body.friendIds.map(String)))
    .filter((id) => mongoose.isValidObjectId(id) && id !== String(req.user._id));
  const accepted = requested.length
    ? await Friendship.find({
        status: "accepted",
        $or: [
          { requester: req.user._id, recipient: { $in: requested } },
          { recipient: req.user._id, requester: { $in: requested } },
        ],
      }).select("requester recipient").lean()
    : [];
  const friendSet = new Set(accepted.flatMap((f) => [String(f.requester), String(f.recipient)]));
  const friendIds = requested.filter((id) => friendSet.has(id));
  const participants = [String(req.user._id), ...friendIds];
  const goal = await SharedGoal.create({
    creator: req.user._id,
    participants,
    title: req.body.title,
    targetCount: req.body.targetCount,
    progressMap: { [String(req.user._id)]: 0 },
  });
  res.status(201).json({ goal });
}));

/** POST /api/friends/shared-goals/:id/progress */
router.post("/shared-goals/:id/progress", asyncHandler(async (req, res) => {
  const goal = await SharedGoal.findOne({ _id: req.params.id, participants: req.user._id });
  if (!goal) return res.status(404).json({ message: "Shared goal not found." });

  const uid = String(req.user._id);
  const nextVal = Math.min(goal.targetCount, (Number(goal.progressMap?.[uid]) || 0) + 1);
  goal.progressMap = { ...(goal.progressMap || {}), [uid]: nextVal };
  const totalProgress = Object.values(goal.progressMap).reduce((s, v) => s + (Number(v) || 0), 0);
  if (totalProgress >= goal.targetCount) goal.completed = true;
  await goal.save();
  res.json({ goal });
}));

export default router;
