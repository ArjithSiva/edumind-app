import { Router } from "express";
import {
  registerSchema,
  loginSchema,
  updateMeSchema,
  changePasswordSchema,
  changeEmailSchema,
  deleteAccountSchema,
} from "@edumind/shared/schemas";
import { User, Goal, Task } from "../models/index.js";
import { protect, denyDemo, signToken, setAuthCookie, clearAuthCookie } from "../middleware/auth.js";
import { asyncHandler } from "../middleware/error.js";
import { validateBody } from "../middleware/validate.js";
import { recordActivity, normalizeTimezone, toLocalDay } from "../services/activity.js";
import { exportAllUserData, eraseAllUserData } from "../services/userDataRegistry.js";

const router = Router();

const shape = (u) => ({
  _id: u._id,
  name: u.name,
  username: u.username || "",
  avatarColor: u.avatarColor || "#2f5bea",
  email: u.email,
  role: u.role,
  institution: u.institution,
  stream: u.stream || "engineering",
  programme: u.programme || "",
  department: u.department,
  year: u.year,
  subjects: u.subjects,
  learningStyle: u.learningStyle,
  dailyTargetMinutes: u.dailyTargetMinutes,
  timezone: u.timezone || "UTC",
  streak: u.streak,
  longestStreak: u.longestStreak || u.streak || 0,
  lastActiveDay: u.lastActiveDay,
  studyMinutes: u.studyMinutes,
  isDemo: Boolean(u.isDemo),
  isAdmin: Boolean(u.isAdmin),
  accessibility: u.accessibility || {
    dyslexiaFont: false,
    textSize: "md",
    highContrast: false,
    reducedMotion: false,
  },
  shareCard: u.shareCard || { enabled: false, slug: null },
});

/** POST /api/auth/register */
router.post("/register", validateBody(registerSchema), asyncHandler(async (req, res) => {
  if (process.env.REGISTRATION_OPEN === "false") {
    return res.status(403).json({ message: "Public registration is currently closed. Try the demo account instead." });
  }

  const { name, email, password, stream, programme, department, year, subjects, learningStyle, timezone } = req.body;
  if (await User.findOne({ email: email.toLowerCase() })) {
    return res.status(409).json({ message: "That email is already registered" });
  }

  const tz = normalizeTimezone(timezone || req.get("x-timezone"));
  const user = await User.create({
    name,
    email,
    password,
    stream,
    programme,
    department: department || programme || "General",
    year,
    timezone: tz,
    ...(subjects?.length ? { subjects } : {}),
    ...(learningStyle ? { learningStyle } : {}),
  });

  await Goal.create({
    user: user._id,
    title: `Build a strong foundation in ${user.subjects[0]}`,
    targetDate: new Date(Date.now() + 60 * 864e5),
    progress: 5,
  });
  await Task.insertMany(
    user.subjects.slice(0, 3).map((s, i) => ({
      user: user._id,
      title: `Get started with ${s}`,
      subject: s,
      topic: "Fundamentals",
      scheduledFor: new Date(Date.now() + i * 864e5),
      durationMinutes: 45,
      priority: i + 1,
      note: "Starter task — take a quiz and EduMind will replan around your results",
    }))
  );

  const token = signToken(user);
  setAuthCookie(res, token);
  res.status(201).json({ user: shape(user) });
}));

/** POST /api/auth/login */
router.post("/login", validateBody(loginSchema), asyncHandler(async (req, res) => {
  const { email, password, timezone } = req.body;
  const user = await User.findOne({ email: email.toLowerCase() }).select("+password");
  if (!user || !(await user.matchPassword(password))) {
    return res.status(401).json({ message: "Email or password is incorrect" });
  }

  const tz = normalizeTimezone(timezone || req.get("x-timezone") || user.timezone);
  const localDay = toLocalDay(new Date(), tz);
  await recordActivity(user, {
    type: "login",
    timezone: tz,
    idemKey: `login:${user._id}:${localDay}`,
  });

  const token = signToken(user);
  setAuthCookie(res, token);
  res.json({ user: shape(user) });
}));

/** POST /api/auth/demo — signs into the seeded demo guest account (Q4=A) */
router.post("/demo", asyncHandler(async (req, res) => {
  const user = await User.findOne({ email: "demo@edumind.dev", isDemo: true });
  if (!user) {
    return res.status(404).json({ message: "Demo account is not seeded yet. Run `npm run seed -- --confirm`." });
  }
  const tz = normalizeTimezone(req.body?.timezone || req.get("x-timezone") || user.timezone);
  const localDay = toLocalDay(new Date(), tz);
  await recordActivity(user, {
    type: "login",
    timezone: tz,
    idemKey: `login:${user._id}:${localDay}`,
  });
  const token = signToken(user);
  setAuthCookie(res, token);
  res.json({ user: shape(user) });
}));

/** POST /api/auth/logout */
router.post("/logout", (_req, res) => {
  clearAuthCookie(res);
  res.json({ message: "Signed out" });
});

/** GET /api/auth/me */
router.get("/me", protect, (req, res) => res.json({ user: shape(req.user) }));

/** PUT /api/auth/me — update learning profile & profile extras */
router.put("/me", protect, validateBody(updateMeSchema), asyncHandler(async (req, res) => {
  if (req.body.username && req.body.username !== req.user.username) {
    const taken = await User.findOne({ username: req.body.username, _id: { $ne: req.user._id } });
    if (taken) return res.status(409).json({ message: "That username is already taken" });
  }

  const allowed = ["name", "username", "avatarColor", "role", "stream", "programme", "department", "year", "subjects", "learningStyle", "dailyTargetMinutes"];
  allowed.forEach((k) => {
    if (req.body[k] !== undefined) req.user[k] = req.body[k];
  });
  if (req.body.accessibility && typeof req.body.accessibility === "object") {
    req.user.accessibility = {
      ...(req.user.accessibility?.toObject?.() || req.user.accessibility || {}),
      ...req.body.accessibility,
    };
  }
  if (req.body.timezone !== undefined) {
    req.user.timezone = normalizeTimezone(req.body.timezone);
  }
  await req.user.save();
  res.json({ user: shape(req.user) });
}));

/** PUT /api/auth/password */
router.put("/password", protect, denyDemo, validateBody(changePasswordSchema), asyncHandler(async (req, res) => {
  const user = await User.findById(req.user._id).select("+password");
  if (!user || !(await user.matchPassword(req.body.currentPassword))) {
    return res.status(400).json({ message: "Current password is incorrect" });
  }
  user.password = req.body.newPassword;
  user.tokenVersion = (user.tokenVersion || 0) + 1;
  await user.save();

  setAuthCookie(res, signToken(user));
  res.json({ message: "Password updated. Other sessions have been signed out." });
}));

/** PUT /api/auth/email */
router.put("/email", protect, denyDemo, validateBody(changeEmailSchema), asyncHandler(async (req, res) => {
  const user = await User.findById(req.user._id).select("+password");
  if (!user || !(await user.matchPassword(req.body.password))) {
    return res.status(400).json({ message: "Password is incorrect" });
  }
  const nextEmail = req.body.newEmail.toLowerCase();
  if (nextEmail !== user.email && (await User.findOne({ email: nextEmail }))) {
    return res.status(409).json({ message: "That email is already registered" });
  }
  user.email = nextEmail;
  user.tokenVersion = (user.tokenVersion || 0) + 1;
  await user.save();

  setAuthCookie(res, signToken(user));
  res.json({ user: shape(user), message: "Email updated." });
}));

/** POST /api/auth/logout-all */
router.post("/logout-all", protect, denyDemo, asyncHandler(async (req, res) => {
  req.user.tokenVersion = (req.user.tokenVersion || 0) + 1;
  await req.user.save({ validateBeforeSave: false });
  clearAuthCookie(res);
  res.json({ message: "Signed out of all devices." });
}));

/** GET /api/auth/export */
router.get("/export", protect, asyncHandler(async (req, res) => {
  const data = await exportAllUserData(req.user._id);
  res.setHeader("Content-Disposition", `attachment; filename="edumind-export-${req.user._id}.json"`);
  res.json({ exportedAt: new Date().toISOString(), data });
}));

/** DELETE /api/auth/me */
router.delete("/me", protect, denyDemo, validateBody(deleteAccountSchema), asyncHandler(async (req, res) => {
  if (req.body.confirmEmail.toLowerCase() !== req.user.email.toLowerCase()) {
    return res.status(400).json({ message: "Confirmation email does not match your account email." });
  }
  await eraseAllUserData(req.user._id);
  clearAuthCookie(res);
  res.json({ message: "Account deleted." });
}));

export default router;
