import { randomBytes, createHash } from "crypto";
import { Router } from "express";
import rateLimit from "express-rate-limit";
import {
  studyProfileSchema,
  createStudyGroupSchema,
  joinStudyGroupSchema,
  createGroupPostSchema,
  createGroupReplySchema,
} from "@edumind/shared/schemas";
import {
  User,
  UserStats,
  StudyProfile,
  StudyGroup,
  GroupMember,
  GroupPost,
  GroupReply,
} from "../models/index.js";
import { protect, denyDemoWrites } from "../middleware/auth.js";
import { validateBody } from "../middleware/validate.js";
import { asyncHandler } from "../middleware/error.js";
import { notify } from "../services/notify.js";
import { createRateLimitStore } from "../services/rateLimitStore.js";
import { getIsoWeekKey } from "../services/gamification/xp.config.js";
import { scoreStudyPartnerMatch } from "../services/groups/matching.js";

const router = Router();
router.use(protect);
router.use(denyDemoWrites);

const BANNED_WORDS = ["spam-scam-link", "buy-followers"]; // extensible basic filter (6B.7)

function containsBannedWord(text) {
  const lower = String(text || "").toLowerCase();
  return BANNED_WORDS.some((w) => lower.includes(w));
}

const postLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  store: createRateLimitStore({ prefix: "rl:gpost:", windowMs: 15 * 60 * 1000 }),
  keyGenerator: (req) => String(req.user?._id || req.ip),
  message: { message: "Posting too fast. Please wait a few minutes." },
});

/** GET /api/groups — my groups + opt-in study profile */
router.get("/", asyncHandler(async (req, res) => {
  const [memberships, profile] = await Promise.all([
    GroupMember.find({ userId: req.user._id }).lean(),
    StudyProfile.findOne({ userId: req.user._id }).lean(),
  ]);

  const groupIds = memberships.map((m) => m.groupId);
  const groups = groupIds.length
    ? await StudyGroup.find({ _id: { $in: groupIds }, archived: false }).sort({ createdAt: -1 }).lean()
    : [];

  res.json({
    groups,
    profile: profile || {
      lookingForGroup: false,
      subjectIds: req.user.subjects || [],
      examOrGoal: "general",
      level: 2,
      availabilitySlots: [],
      bio: "",
    },
  });
}));

/** PUT /api/groups/profile — opt-in study partner profile */
router.put("/profile", validateBody(studyProfileSchema), asyncHandler(async (req, res) => {
  const profile = await StudyProfile.findOneAndUpdate(
    { userId: req.user._id },
    { $set: req.body },
    { upsert: true, returnDocument: "after" }
  ).lean();
  res.json({ profile });
}));

/** GET /api/groups/matches — top 5 deterministic partner matches (6B.3) */
router.get("/matches", asyncHandler(async (req, res) => {
  const myProfile = await StudyProfile.findOne({ userId: req.user._id }).lean();
  if (!myProfile || !myProfile.lookingForGroup) {
    return res.json({ matches: [], optedIn: false });
  }

  const query = {
    lookingForGroup: true,
    userId: { $ne: req.user._id },
  };
  if (myProfile.subjectIds?.length) {
    query.subjectIds = { $in: myProfile.subjectIds };
  }

  const candidates = await StudyProfile.find(query).limit(50).lean();
  if (!candidates.length) {
    return res.json({ matches: [], optedIn: true });
  }

  const userIds = candidates.map((c) => c.userId);
  const [users, stats] = await Promise.all([
    User.find({ _id: { $in: userIds } })
      .select("_id name username avatarColor isDemo")
      .lean(),
    UserStats.find({ userId: { $in: userIds } }).select("userId level").lean(),
  ]);

  const uMap = new Map(users.map((u) => [String(u._id), u]));
  const lMap = new Map(stats.map((s) => [String(s.userId), s.level || 1]));

  const scored = candidates
    .map((c) => {
      const u = uMap.get(String(c.userId));
      if (!u) return null;
      const { score, breakdown } = scoreStudyPartnerMatch(myProfile, c);
      return {
        userId: String(c.userId),
        username: u.username || u.name,
        avatarColor: u.avatarColor || "#2f5bea",
        isDemo: Boolean(u.isDemo),
        appLevel: lMap.get(String(c.userId)) || 1,
        examOrGoal: c.examOrGoal,
        subjectIds: c.subjectIds,
        score,
        breakdown,
      };
    })
    .filter(Boolean)
    .sort((a, b) => b.score - a.score)
    .slice(0, 5);

  res.json({ matches: scored, optedIn: true });
}));

/** POST /api/groups — create a study group */
router.post("/", validateBody(createStudyGroupSchema), asyncHandler(async (req, res) => {
  const inviteCode = `GRP-${randomBytes(3).toString("hex").toUpperCase()}`;
  const group = await StudyGroup.create({
    ...req.body,
    inviteCode,
    ownerId: req.user._id,
  });
  await GroupMember.create({
    groupId: group._id,
    userId: req.user._id,
    role: "owner",
  });
  res.status(201).json({ group });
}));

/** POST /api/groups/join — join by invite code */
router.post("/join", validateBody(joinStudyGroupSchema), asyncHandler(async (req, res) => {
  const code = req.body.inviteCode.trim().toUpperCase();
  const group = await StudyGroup.findOne({ inviteCode: code, archived: false });
  if (!group) return res.status(404).json({ message: "Study group not found." });

  const existing = await GroupMember.findOne({ groupId: group._id, userId: req.user._id });
  if (existing) return res.json({ group, alreadyMember: true });

  const count = await GroupMember.countDocuments({ groupId: group._id });
  if (count >= group.maxMembers) {
    return res.status(400).json({ message: `This group is full (max ${group.maxMembers} members).` });
  }

  await GroupMember.create({ groupId: group._id, userId: req.user._id, role: "member" });
  res.json({ group, alreadyMember: false });
}));

/** POST /api/groups/:id/leave */
router.post("/:id/leave", asyncHandler(async (req, res) => {
  const group = await StudyGroup.findById(req.params.id);
  if (!group) return res.status(404).json({ message: "Group not found." });

  await GroupMember.deleteOne({ groupId: group._id, userId: req.user._id });
  const remaining = await GroupMember.find({ groupId: group._id }).sort({ joinedAt: 1 });
  if (remaining.length === 0) {
    group.archived = true;
    await group.save();
  } else if (String(group.ownerId) === String(req.user._id)) {
    const nextOwner = remaining[0];
    nextOwner.role = "owner";
    await nextOwner.save();
    group.ownerId = nextOwner.userId;
    await group.save();
  }
  res.json({ ok: true });
}));

/** DELETE /api/groups/:id — owner removes the group and everything in it */
router.delete("/:id", asyncHandler(async (req, res) => {
  const group = await StudyGroup.findById(req.params.id);
  if (!group) return res.status(404).json({ message: "Group not found." });
  if (String(group.ownerId) !== String(req.user._id)) {
    return res.status(403).json({ message: "Only the group owner can delete this group." });
  }
  await Promise.all([
    GroupReply.deleteMany({ groupId: group._id }),
    GroupPost.deleteMany({ groupId: group._id }),
    GroupMember.deleteMany({ groupId: group._id }),
  ]);
  await group.deleteOne();
  res.json({ ok: true });
}));

/** GET /api/groups/:id/board — ETag-cached async group board + weekly-XP board (6B.5–6B.6) */
router.get("/:id/board", asyncHandler(async (req, res) => {
  const member = await GroupMember.findOne({ groupId: req.params.id, userId: req.user._id }).lean();
  if (!member) return res.status(403).json({ message: "Not a member of this group." });

  const [group, members, posts, replies] = await Promise.all([
    StudyGroup.findById(req.params.id).lean(),
    GroupMember.find({ groupId: req.params.id }).lean(),
    GroupPost.find({ groupId: req.params.id, hiddenFor: { $ne: req.user._id } })
      .sort({ pinned: -1, createdAt: -1 })
      .limit(40)
      .select("-hiddenFor")
      .lean(),
    GroupReply.find({ groupId: req.params.id }).sort({ createdAt: 1 }).limit(120).lean(),
  ]);

  const userIds = Array.from(new Set(members.map((m) => String(m.userId))));
  const weekKey = getIsoWeekKey();
  const [users, stats] = await Promise.all([
    User.find({ _id: { $in: userIds } }).select("_id name username avatarColor").lean(),
    UserStats.find({ userId: { $in: userIds } }).lean(),
  ]);

  const uMap = new Map(users.map((u) => [String(u._id), u]));
  const sMap = new Map(stats.map((s) => [String(s.userId), s]));

  const repliesByPost = new Map();
  for (const r of replies) {
    const key = String(r.postId);
    const list = repliesByPost.get(key) || [];
    const u = uMap.get(String(r.userId));
    list.push({ ...r, username: u?.username || u?.name || "Member" });
    repliesByPost.set(key, list);
  }

  const enrichedPosts = posts.map((p) => {
    const u = uMap.get(String(p.userId));
    return {
      ...p,
      username: u?.username || u?.name || "Member",
      avatarColor: u?.avatarColor || "#2f5bea",
      replies: repliesByPost.get(String(p._id)) || [],
    };
  });

  const memberSummaries = members.map((m) => {
    const u = uMap.get(String(m.userId));
    const s = sMap.get(String(m.userId));
    const weeklyXp = s?.weekKey === weekKey ? s.weeklyXp || 0 : 0;
    return {
      userId: String(m.userId),
      username: u?.username || u?.name || "Member",
      avatarColor: u?.avatarColor || "#2f5bea",
      role: m.role,
      level: s?.level || 1,
      weeklyXp,
    };
  }).sort((a, b) => b.weeklyXp - a.weeklyXp);

  const payload = { group, members: memberSummaries, posts: enrichedPosts, myRole: member.role };
  const etag = `"${createHash("sha1").update(JSON.stringify(payload)).digest("hex")}"`;

  if (req.headers["if-none-match"] === etag) {
    return res.status(304).end();
  }
  res.setHeader("ETag", etag);
  res.json(payload);
}));

/** POST /api/groups/:id/posts */
router.post("/:id/posts", postLimiter, validateBody(createGroupPostSchema), asyncHandler(async (req, res) => {
  const member = await GroupMember.findOne({ groupId: req.params.id, userId: req.user._id }).lean();
  if (!member) return res.status(403).json({ message: "Not a member of this group." });

  if (containsBannedWord(`${req.body.title} ${req.body.body}`)) {
    return res.status(400).json({ message: "Post blocked by moderation filter." });
  }

  const post = await GroupPost.create({
    groupId: req.params.id,
    userId: req.user._id,
    ...req.body,
  });
  res.status(201).json({ post });
}));

/** POST /api/groups/:id/posts/:postId/replies */
router.post("/:id/posts/:postId/replies", postLimiter, validateBody(createGroupReplySchema), asyncHandler(async (req, res) => {
  const member = await GroupMember.findOne({ groupId: req.params.id, userId: req.user._id }).lean();
  if (!member) return res.status(403).json({ message: "Not a member of this group." });

  const post = await GroupPost.findOne({ _id: req.params.postId, groupId: req.params.id }).select("userId title").lean();
  if (!post) return res.status(404).json({ message: "Post not found in this group." });

  const reply = await GroupReply.create({
    postId: req.params.postId,
    groupId: req.params.id,
    userId: req.user._id,
    body: req.body.body,
  });
  // Tell the author, unless they replied to themselves or have left the group.
  if (String(post.userId) !== String(req.user._id)
    && await GroupMember.exists({ groupId: req.params.id, userId: post.userId })) {
    await notify(post.userId, {
      title: `${req.user.username || req.user.name} replied to "${String(post.title).slice(0, 60)}"`,
      body: req.body.body,
      link: "/me?tab=groups",
    });
  }
  res.status(201).json({ reply });
}));

/** POST /api/groups/:id/posts/:postId/pin */
router.post("/:id/posts/:postId/pin", asyncHandler(async (req, res) => {
  const member = await GroupMember.findOne({ groupId: req.params.id, userId: req.user._id }).lean();
  if (!member || member.role !== "owner") {
    return res.status(403).json({ message: "Only group owners can pin posts." });
  }
  const post = await GroupPost.findOne({ _id: req.params.postId, groupId: req.params.id });
  if (!post) return res.status(404).json({ message: "Post not found." });
  post.pinned = !post.pinned;
  await post.save();
  res.json({ pinned: post.pinned });
}));

/** POST /api/groups/:id/posts/:postId/report */
router.post("/:id/posts/:postId/report", asyncHandler(async (req, res) => {
  const member = await GroupMember.exists({ groupId: req.params.id, userId: req.user._id });
  if (!member) return res.status(403).json({ message: "Not a member of this group." });
  // Count each member's report once.
  await GroupPost.updateOne(
    { _id: req.params.postId, groupId: req.params.id, hiddenFor: { $ne: req.user._id } },
    { $inc: { flaggedCount: 1 }, $addToSet: { hiddenFor: req.user._id } }
  );
  res.json({ ok: true });
}));

/** DELETE /api/groups/:id/posts/:postId */
router.delete("/:id/posts/:postId", asyncHandler(async (req, res) => {
  const member = await GroupMember.findOne({ groupId: req.params.id, userId: req.user._id }).lean();
  if (!member) return res.status(403).json({ message: "Not a member." });

  const post = await GroupPost.findOne({ _id: req.params.postId, groupId: req.params.id });
  if (!post) return res.status(404).json({ message: "Post not found." });
  if (String(post.userId) !== String(req.user._id) && member.role !== "owner") {
    return res.status(403).json({ message: "Not authorized to delete this post." });
  }

  await GroupPost.deleteOne({ _id: post._id });
  await GroupReply.deleteMany({ postId: post._id });
  res.json({ ok: true });
}));

export default router;
