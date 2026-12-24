import crypto from "node:crypto";
import { User, Goal, Task, TopicMastery, DailyRollup, UserStats } from "../models/index.js";
import { eraseAllUserData } from "./userDataRegistry.js";

const DEMO_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours
const CLEANUP_INTERVAL_MS = 10 * 60 * 1000; // 10 minutes
let lastCleanupAt = 0;

/**
 * Opportunistically erases expired ephemeral demo users via `userDataRegistry`
 * so Atlas stays clean with zero orphans. Throttled to once per 10 minutes.
 */
export async function cleanupExpiredDemoUsers({
  force = false,
  model = User,
  eraseFn = eraseAllUserData,
  now = Date.now(),
} = {}) {
  if (!force && lastCleanupAt > 0 && now - lastCleanupAt < CLEANUP_INTERVAL_MS) {
    return 0;
  }
  lastCleanupAt = now;
  const expired = await model
    .find({ isEphemeralDemo: true, demoExpiresAt: { $ne: null, $lt: new Date(now) } })
    .select("_id")
    .lean();
  let removed = 0;
  for (const row of expired) {
    await eraseFn(row._id);
    removed += 1;
  }
  return removed;
}

export function resetCleanupThrottleForTests() {
  lastCleanupAt = 0;
}

/**
 * Creates a brand-new, isolated ephemeral demo user pre-populated with a
 * lightweight starter snapshot (no leftover Tutor chats from other visitors).
 */
export async function createEphemeralDemoUser({ timezone = "UTC" } = {}) {
  const rand = crypto.randomBytes(6).toString("hex");
  const email = `demo-${rand}@edumind.dev`;
  const template = await User.findOne({ email: "demo@edumind.dev", isDemo: true }).lean();

  const subjects = template?.subjects?.length
    ? [...template.subjects]
    : ["Python", "Data Structures", "Web Development", "DBMS"];

  const user = await User.create({
    name: "Demo Student",
    email,
    password: crypto.randomBytes(18).toString("base64url"),
    role: "student",
    isDemo: true,
    isEphemeralDemo: true,
    demoExpiresAt: new Date(Date.now() + DEMO_TTL_MS),
    stream: template?.stream || "engineering",
    programme: template?.programme || "cse-ai",
    department: template?.department || "CS / IT / AI-DS",
    year: template?.year || 2,
    subjects,
    learningStyle: template?.learningStyle || "hands-on",
    dailyTargetMinutes: template?.dailyTargetMinutes || 60,
    timezone,
    streak: template?.streak || 2,
    longestStreak: template?.longestStreak || 5,
    studyMinutes: template?.studyMinutes || 320,
    avatarColor: "#2f5bea",
    avatarUrl: "",
    avatarPublicId: "",
  });

  // Clone lightweight starter goals/tasks/mastery (never Tutor chats!)
  const starterGoalTitle = `Build mastery in ${subjects[0]}`;
  await Promise.all([
    Goal.create({
      user: user._id,
      title: starterGoalTitle,
      targetDate: new Date(Date.now() + 30 * 864e5),
      progress: 35,
    }),
    Task.insertMany([
      {
        user: user._id,
        title: "Revise Recursion — base cases and the call stack",
        subject: subjects[1] || "Data Structures",
        topic: "Recursion",
        scheduledFor: new Date(),
        durationMinutes: 30,
        priority: 1,
        note: "Starter revision task based on weak topic accuracy.",
      },
      {
        user: user._id,
        title: "Practice SQL JOINs — INNER vs LEFT",
        subject: subjects[3] || "DBMS",
        topic: "SQL Joins",
        scheduledFor: new Date(Date.now() + 864e5),
        durationMinutes: 40,
        priority: 2,
        note: "Starter study block",
      },
    ]),
    TopicMastery.insertMany([
      {
        userId: user._id,
        subjectId: "dsa",
        topicId: "dsa-recursion",
        attempts: 3,
        correct: 1,
        lastSeenAt: new Date(),
      },
      {
        userId: user._id,
        subjectId: "dbms",
        topicId: "dbms-joins",
        attempts: 4,
        correct: 2,
        lastSeenAt: new Date(),
      },
    ]),
    UserStats.create({
      userId: user._id,
      longestStreak: user.longestStreak,
      xp: 180,
      weeklyXp: 120,
      level: 2,
    }),
    DailyRollup.create({
      userId: user._id,
      localDay: new Date().toISOString().slice(0, 10),
      minutes: 45,
      questions: 7,
      correct: 3,
      xp: 80,
    }),
  ]);

  return user;
}
