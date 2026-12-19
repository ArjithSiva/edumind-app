import { Router } from "express";
import crypto from "crypto";
import { protect } from "../middleware/auth.js";
import { validateBody } from "../middleware/validate.js";
import { createClassroomSchema, joinClassroomSchema } from "@edumind/shared/schemas";
import { Classroom, ClassroomMember, User, UserStats } from "../models/index.js";

const router = Router();
router.use(protect);

// List classrooms (taught by me + joined by me)
router.get("/", async (req, res, next) => {
  try {
    const [teaching, memberships] = await Promise.all([
      Classroom.find({ teacherId: req.user._id, archived: false }).sort({ createdAt: -1 }).lean(),
      ClassroomMember.find({ studentId: req.user._id }).lean(),
    ]);
    const joinedIds = memberships.map((m) => m.classroomId);
    const enrolled = joinedIds.length
      ? await Classroom.find({ _id: { $in: joinedIds }, archived: false }).sort({ createdAt: -1 }).lean()
      : [];

    res.json({ role: req.user.role, teaching, enrolled });
  } catch (err) {
    next(err);
  }
});

// Create classroom (teacher or student switching to teacher mode)
router.post("/", validateBody(createClassroomSchema), async (req, res, next) => {
  try {
    if (req.user.role !== "teacher") {
      await User.updateOne({ _id: req.user._id }, { $set: { role: "teacher" } });
    }
    const inviteCode = `CLS-${crypto.randomBytes(3).toString("hex").toUpperCase()}`;
    const classroom = await Classroom.create({
      teacherId: req.user._id,
      name: req.body.name,
      subjectId: req.body.subjectId,
      description: req.body.description,
      inviteCode,
    });
    res.status(201).json(classroom);
  } catch (err) {
    next(err);
  }
});

// Join classroom by invite code
router.post("/join", validateBody(joinClassroomSchema), async (req, res, next) => {
  try {
    const code = req.body.inviteCode.trim().toUpperCase();
    const classroom = await Classroom.findOne({ inviteCode: code, archived: false }).lean();
    if (!classroom) return res.status(404).json({ message: "Classroom not found" });
    if (String(classroom.teacherId) === String(req.user._id)) {
      return res.status(400).json({ message: "You are the teacher of this classroom" });
    }
    await ClassroomMember.updateOne(
      { classroomId: classroom._id, studentId: req.user._id },
      { $setOnInsert: { joinedAt: new Date() } },
      { upsert: true }
    );
    res.json({ ok: true, classroom });
  } catch (err) {
    next(err);
  }
});

// Teacher views aggregate student progress (no private chats/emails)
router.get("/:id/roster", async (req, res, next) => {
  try {
    const classroom = await Classroom.findOne({ _id: req.params.id, teacherId: req.user._id }).lean();
    if (!classroom) return res.status(404).json({ message: "Classroom not found or unauthorized" });

    const members = await ClassroomMember.find({ classroomId: classroom._id }).limit(100).lean();
    const studentIds = members.map((m) => m.studentId);
    const [students, statsList] = await Promise.all([
      User.find({ _id: { $in: studentIds } })
        .select("name username avatarColor streak studyMinutes lastActiveDay")
        .lean(),
      UserStats.find({ userId: { $in: studentIds } }).select("userId xp level weeklyXp").lean(),
    ]);
    const statsMap = new Map(statsList.map((s) => [String(s.userId), s]));
    const roster = students.map((s) => {
      const st = statsMap.get(String(s._id));
      return {
        _id: s._id,
        name: s.name,
        username: s.username || "",
        avatarColor: s.avatarColor || "#2f5bea",
        streak: s.streak || 0,
        studyMinutes: s.studyMinutes || 0,
        lastActiveDay: s.lastActiveDay || null,
        level: st?.level || 1,
        weeklyXp: st?.weeklyXp || 0,
      };
    });

    res.json({ classroom, roster });
  } catch (err) {
    next(err);
  }
});

export default router;
