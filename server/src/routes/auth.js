import { Router } from "express";
import {
  registerSchema,
  loginSchema,
  updateMeSchema,
  changePasswordSchema,
  changeEmailSchema,
  deleteAccountSchema,
} from "@edumind/shared/schemas";
import { User, Goal, Task, EmailToken } from "../models/index.js";
import { protect, denyDemo, signToken, setAuthCookie, clearAuthCookie } from "../middleware/auth.js";
import { asyncHandler } from "../middleware/error.js";
import { validateBody } from "../middleware/validate.js";
import { recordActivity, normalizeTimezone, toLocalDay } from "../services/activity.js";
import { exportAllUserData, eraseAllUserData } from "../services/userDataRegistry.js";
import { createEphemeralDemoUser, cleanupExpiredDemoUsers } from "../services/demoSession.js";
import { checkCooldown } from "../services/cacheStore.js";
import { sendMail, sendMailSafe } from "../services/mail/index.js";
import { generateEmailToken, hashEmailToken } from "../services/mail/tokens.js";
import {
  welcomeEmail,
  resetPasswordEmail,
  passwordChangedEmail,
  verifyEmailTemplate,
} from "../services/mail/templates.js";
import { getConfig } from "../config/index.js";

const router = Router();

const shape = (u) => ({
  _id: u._id,
  name: u.name,
  username: u.username || "",
  avatarColor: u.avatarColor || "#2f5bea",
  avatarUrl: u.avatarUrl || "",
  email: u.email,
  emailVerifiedAt: u.emailVerifiedAt || null,
  tourDoneAt: u.tourDoneAt || null,
  createdAt: u.createdAt,
  emailPrefs: u.emailPrefs || {
    weeklyReport: true,
    classroomInvites: true,
    nudges: false,
    securityAlerts: true,
  },
  pushPrefs: u.pushPrefs || {
    enabled: true,
  },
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
  const appUrl = getConfig().CLIENT_URL.split(",")[0].trim();
  void sendMailSafe({ to: user.email, ...welcomeEmail({ name: user.name, appUrl }) });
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

  if (email.toLowerCase() === "demo@edumind.dev" && user.isDemo) {
    void cleanupExpiredDemoUsers();
    const ephemeral = await createEphemeralDemoUser({ timezone: tz });
    await recordActivity(ephemeral, {
      type: "login",
      timezone: tz,
      idemKey: `login:${ephemeral._id}:${localDay}`,
    });
    const token = signToken(ephemeral, 0, { expiresIn: "12h" });
    setAuthCookie(res, token, { sessionOnly: true });
    return res.json({ user: shape(ephemeral) });
  }

  await recordActivity(user, {
    type: "login",
    timezone: tz,
    idemKey: `login:${user._id}:${localDay}`,
  });

  const token = signToken(user);
  setAuthCookie(res, token);
  res.json({ user: shape(user) });
}));

/** POST /api/auth/demo — creates a fresh isolated ephemeral demo session */
router.post("/demo", asyncHandler(async (req, res) => {
  void cleanupExpiredDemoUsers();
  const tz = normalizeTimezone(req.body?.timezone || req.get("x-timezone") || "UTC");
  const user = await createEphemeralDemoUser({ timezone: tz });
  const localDay = toLocalDay(new Date(), tz);
  await recordActivity(user, {
    type: "login",
    timezone: tz,
    idemKey: `login:${user._id}:${localDay}`,
  });
  const token = signToken(user, 0, { expiresIn: "12h" });
  setAuthCookie(res, token, { sessionOnly: true });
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
  if (req.user.isDemo && (req.body.name !== undefined || req.body.username !== undefined || req.body.avatarColor !== undefined)) {
    return res.status(403).json({
      message: "Profile name and photo edits are disabled on the shared Demo account. Create a free account to customize your profile.",
    });
  }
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
  if (req.body.emailPrefs && typeof req.body.emailPrefs === "object") {
    req.user.emailPrefs = {
      ...(req.user.emailPrefs?.toObject?.() || req.user.emailPrefs || {}),
      ...req.body.emailPrefs,
    };
  }
  if (req.body.pushPrefs && typeof req.body.pushPrefs === "object") {
    req.user.pushPrefs = {
      ...(req.user.pushPrefs?.toObject?.() || req.user.pushPrefs || {}),
      ...(typeof req.body.pushPrefs.enabled === "boolean" ? { enabled: req.body.pushPrefs.enabled } : {}),
    };
  }
  if (req.body.timezone !== undefined) {
    req.user.timezone = normalizeTimezone(req.body.timezone);
  }
  if (req.body.tourDone) req.user.tourDoneAt = new Date();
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

/** POST /api/auth/forgot-password — always returns generic message (no enumeration) */
router.post("/forgot-password", asyncHandler(async (req, res) => {
  const genericMsg = "If an account with that email exists, we sent a password reset link.";
  const email = String(req.body?.email || "").trim().toLowerCase();
  if (!email || !email.includes("@")) return res.json({ message: genericMsg });

  const cd = await checkCooldown(`reset:${email}`, 60);
  if (!cd.allowed) return res.json({ message: genericMsg });

  const user = await User.findOne({ email, isDemo: { $ne: true } });
  if (!user) return res.json({ message: genericMsg });

  await EmailToken.updateMany({ userId: user._id, kind: "reset_password", usedAt: null }, { $set: { usedAt: new Date() } });
  const { raw, tokenHash } = generateEmailToken();
  await EmailToken.create({
    userId: user._id,
    kind: "reset_password",
    tokenHash,
    expiresAt: new Date(Date.now() + 30 * 60 * 1000),
  });

  const baseUrl = getConfig().CLIENT_URL.split(",")[0].trim().replace(/\/$/, "");
  const resetUrl = `${baseUrl}/reset-password?token=${encodeURIComponent(raw)}`;
  await sendMailSafe({ to: user.email, ...resetPasswordEmail({ name: user.name, resetUrl }) });
  res.json({ message: genericMsg });
}));

/** POST /api/auth/reset-password — consumes single-use token, revokes old sessions */
router.post("/reset-password", asyncHandler(async (req, res) => {
  const token = String(req.body?.token || "").trim();
  const newPassword = String(req.body?.newPassword || "");
  if (!token || newPassword.length < 8) {
    return res.status(400).json({ message: "Provide a valid reset token and a password of at least 8 characters." });
  }
  const tokenHash = hashEmailToken(token);
  const record = await EmailToken.findOneAndUpdate(
    {
      tokenHash,
      kind: "reset_password",
      usedAt: null,
      expiresAt: { $gt: new Date() },
    },
    { $set: { usedAt: new Date() } },
    { returnDocument: "after" }
  );
  if (!record) {
    return res.status(400).json({ message: "That reset link is invalid or has expired." });
  }
  const user = await User.findById(record.userId).select("+password");
  if (!user || user.isDemo) {
    return res.status(400).json({ message: "Account not eligible for password reset." });
  }
  user.password = newPassword;
  user.tokenVersion = (user.tokenVersion || 0) + 1;
  await user.save();

  if (user.emailPrefs?.securityAlerts !== false) {
    void sendMailSafe({ to: user.email, ...passwordChangedEmail({ name: user.name }) });
  }
  res.json({ message: "Password reset successfully. You can now sign in." });
}));

/** POST /api/auth/verify-email/send */
router.post("/verify-email/send", protect, denyDemo, asyncHandler(async (req, res) => {
  if (req.user.emailVerifiedAt) {
    return res.json({ message: "Your email is already verified." });
  }
  const cd = await checkCooldown(`verify:${req.user.email}`, 60);
  if (!cd.allowed) {
    return res.status(429).json({ message: "Please wait a minute before requesting another verification email." });
  }
  await EmailToken.updateMany({ userId: req.user._id, kind: "verify_email", usedAt: null }, { $set: { usedAt: new Date() } });
  const { raw, tokenHash } = generateEmailToken();
  await EmailToken.create({
    userId: req.user._id,
    kind: "verify_email",
    tokenHash,
    expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
  });
  const baseUrl = getConfig().CLIENT_URL.split(",")[0].trim().replace(/\/$/, "");
  const verifyUrl = `${baseUrl}/verify-email?token=${encodeURIComponent(raw)}`;
  await sendMail({ to: req.user.email, ...verifyEmailTemplate({ name: req.user.name, verifyUrl }) });
  res.json({ message: "Verification email sent." });
}));

/** POST /api/auth/verify-email/confirm */
router.post("/verify-email/confirm", asyncHandler(async (req, res) => {
  const token = String(req.body?.token || "").trim();
  if (!token) return res.status(400).json({ message: "Missing verification token." });
  const tokenHash = hashEmailToken(token);
  const record = await EmailToken.findOneAndUpdate(
    {
      tokenHash,
      kind: "verify_email",
      usedAt: null,
      expiresAt: { $gt: new Date() },
    },
    { $set: { usedAt: new Date() } },
    { returnDocument: "after" }
  );
  if (!record) return res.status(400).json({ message: "That verification link is invalid or has expired." });
  await User.updateOne({ _id: record.userId }, { $set: { emailVerifiedAt: new Date() } });
  res.json({ message: "Email verified successfully." });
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
