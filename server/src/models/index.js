import mongoose from "mongoose";
import bcrypt from "bcryptjs";

const { Schema, model } = mongoose;

const resourceSchema = new Schema(
  {
    name: { type: String, required: true },
    provider: String,
    kind: { type: String, enum: ["docs", "tutorial", "course", "practice", "video", "article"], default: "article" },
    url: String, // only ever set to a trusted-host URL — see services/resources.js
    searchQuery: String,
  },
  { _id: false }
);

/* ------------------------------------------------------------------ User */
const userSchema = new Schema(
  {
    name: { type: String, required: true, trim: true },
    username: { type: String, trim: true, lowercase: true, unique: true, sparse: true },
    inviteCode: { type: String, trim: true, uppercase: true, unique: true, sparse: true },
    avatarColor: { type: String, default: "#2f5bea" },
    avatarUrl: { type: String, default: "" },
    avatarPublicId: { type: String, default: "" },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    emailVerifiedAt: { type: Date, default: null },
    tourDoneAt: { type: Date, default: null },
    emailPrefs: {
      weeklyReport: { type: Boolean, default: true },
      classroomInvites: { type: Boolean, default: true },
      nudges: { type: Boolean, default: false },
      securityAlerts: { type: Boolean, default: true },
    },
    pushPrefs: {
      enabled: { type: Boolean, default: true },
    },
    password: { type: String, required: true, minlength: 8, select: false },
    tokenVersion: { type: Number, default: 0 },
    role: { type: String, enum: ["student", "teacher"], default: "student" },
    isAdmin: { type: Boolean, default: false },
    accessibility: {
      dyslexiaFont: { type: Boolean, default: false },
      textSize: { type: String, enum: ["sm", "md", "lg"], default: "md" },
      highContrast: { type: Boolean, default: false },
      reducedMotion: { type: Boolean, default: false },
    },
    shareCard: {
      enabled: { type: Boolean, default: false },
      slug: { type: String, unique: true, sparse: true },
      snapshotUrl: { type: String, default: "" },
      snapshotPublicId: { type: String, default: "" },
    },
    institution: { type: String, default: "" },
    stream: { type: String, default: "engineering" },
    programme: { type: String, default: "" },
    department: { type: String, default: "General" },
    year: { type: Number, default: 1 },
    // Learning profile — drives personalization across every feature
    subjects: { type: [String], default: ["General Study"] },
    learningStyle: {
      type: String,
      enum: ["visual", "reading", "hands-on", "mixed"],
      default: "hands-on",
    },
    dailyTargetMinutes: { type: Number, default: 60 },
    timezone: { type: String, default: "UTC" },
    streak: { type: Number, default: 0 },
    longestStreak: { type: Number, default: 0 },
    lastActiveDay: { type: String }, // YYYY-MM-DD in user's timezone
    lastActiveDate: { type: Date },
    studyMinutes: { type: Number, default: 0 },
    isDemo: { type: Boolean, default: false },
    isEphemeralDemo: { type: Boolean, default: false },
    demoExpiresAt: { type: Date, default: null, index: true },
    gamification: {
      focusMode: { type: Boolean, default: false },
      globalLeaderboardOptIn: { type: Boolean, default: false },
      activeTitle: { type: String, default: "" },
      activeFrame: { type: String, default: "none" },
    },
    streakFreeze: {
      available: { type: Number, default: 1, min: 0, max: 1 },
      lastGrantedWeek: { type: String, default: "" },
      restDayUsedDay: { type: String, default: "" },
    },
    // Set once by the adaptive placement assessment right after registration —
    // see routes/assessment.js. Absent for accounts created before this existed
    // or that skipped it; every read of it must handle that.
    assessment: {
      level: { type: String, enum: ["Beginner", "Intermediate", "Advanced"] },
      strengths: { type: [String], default: [] },
      weaknesses: { type: [String], default: [] },
      completedAt: Date,
    },
  },
  { timestamps: true }
);

userSchema.pre("save", async function () {
  if (!this.isModified("password")) return;
  this.password = await bcrypt.hash(this.password, 10);
});

userSchema.methods.matchPassword = function (entered) {
  return bcrypt.compare(entered, this.password);
};

/* ------------------------------------------------------------- Chat / Tutor */
const chatMessageSchema = new Schema(
  {
    user: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    sessionId: { type: String, required: true, index: true },
    role: { type: String, enum: ["user", "assistant"], required: true },
    content: { type: String, required: true },
    topic: { type: String },
    feedback: { type: String, enum: ["", "up", "down"], default: "" },
    resources: { type: [resourceSchema], default: [] },
  },
  { timestamps: true }
);
chatMessageSchema.index({ user: 1, sessionId: 1, createdAt: 1 });

/* -------------------------------------------------------------------- Quiz */
const questionSchema = new Schema(
  {
    kind: { type: String, enum: ["mcq", "true-false", "numerical", "assertion-reason"], default: "mcq" },
    q: { type: String, required: true },
    options: { type: [String], default: [] },
    answerIndex: { type: Number, default: 0 },
    correctText: { type: String }, // for numerical questions
    explanation: { type: String, default: "" },
  },
  { _id: false }
);

const quizSchema = new Schema(
  {
    user: { type: Schema.Types.ObjectId, ref: "User", index: true }, // null = seeded/public bank
    topic: { type: String, required: true },
    subject: { type: String, required: true },
    subjectId: { type: String, default: "general" },
    topicId: { type: String, default: "general" },
    difficulty: { type: String, enum: ["Easy", "Medium", "Hard"], default: "Medium" },
    questions: { type: [questionSchema], required: true },
    bookmarkedIndices: { type: [Number], default: [] },
    source: { type: String, enum: ["ai", "bank"], default: "ai" },
  },
  { timestamps: true }
);

quizSchema.index({ user: 1, updatedAt: -1 });

const attemptSchema = new Schema(
  {
    user: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    quiz: { type: Schema.Types.ObjectId, ref: "Quiz", required: true },
    topic: String,
    subject: String,
    subjectId: { type: String, default: "general" },
    topicId: { type: String, default: "general" },
    answers: { type: [Schema.Types.Mixed], default: [] },
    score: { type: Number, required: true },
    total: { type: Number, required: true },
    percentage: { type: Number, required: true },
    durationSeconds: { type: Number, default: 0 },
  },
  { timestamps: true }
);
attemptSchema.index({ user: 1, createdAt: -1 });

/* ----------------------------------------------------------------- Planner */
const goalSchema = new Schema(
  {
    user: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    title: { type: String, required: true },
    targetDate: Date,
    progress: { type: Number, default: 0, min: 0, max: 100 },
    status: { type: String, enum: ["on-track", "behind", "done"], default: "on-track" },
  },
  { timestamps: true }
);
goalSchema.index({ user: 1, createdAt: -1 });

const taskSchema = new Schema(
  {
    user: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    title: { type: String, required: true },
    subject: String,
    topic: String,
    scheduledFor: { type: Date, default: Date.now },
    durationMinutes: { type: Number, default: 45 },
    priority: { type: Number, default: 2, min: 1, max: 3 }, // 1 = highest
    completed: { type: Boolean, default: false },
    completedAt: Date,
    autoScheduled: { type: Boolean, default: false }, // true when the AI planner moved it up
    note: String,
    resources: { type: [resourceSchema], default: [] },
  },
  { timestamps: true }
);
taskSchema.index({ user: 1, completed: 1, scheduledFor: 1 });

/* ------------------------------------------------------------- Assignments */
const assignmentSchema = new Schema(
  {
    user: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    title: { type: String, required: true },
    subject: String,
    type: {
      type: String,
      enum: ["essay", "coding", "case-study", "lab-report", "worksheet"],
      default: "worksheet",
    },
    difficulty: { type: String, enum: ["Easy", "Medium", "Hard"], default: "Medium" },
    brief: String,
    content: { type: String, required: true }, // markdown
    dueDate: Date,
    status: { type: String, enum: ["draft", "in-progress", "submitted"], default: "draft" },
    submission: {
      text: String,
      score: Number,
      feedback: String,
      strengths: { type: [String], default: [] },
      improvements: { type: [String], default: [] },
      source: { type: String, enum: ["ai", "rules"] },
      submittedAt: Date,
    },
  },
  { timestamps: true }
);

/* ------------------------------------------------------------ Doubt forum */
const answerSchema = new Schema(
  {
    author: { type: Schema.Types.ObjectId, ref: "User" },
    authorName: { type: String, default: "EduMind AI" },
    isAI: { type: Boolean, default: false },
    body: { type: String, required: true },
    upvotes: { type: Number, default: 0 },
    voters: { type: [{ type: Schema.Types.ObjectId, ref: "User" }], default: [] },
    resources: { type: [resourceSchema], default: [] },
  },
  { timestamps: true }
);

const doubtSchema = new Schema(
  {
    user: { type: Schema.Types.ObjectId, ref: "User", index: true },
    authorName: String,
    title: { type: String, required: true },
    body: { type: String, required: true },
    subject: { type: String, default: "General" },
    tags: { type: [String], default: [] },
    resolved: { type: Boolean, default: false },
    acceptedAnswerId: { type: Schema.Types.ObjectId, default: null },
    views: { type: Number, default: 0 },
    reports: {
      type: [{ userId: Schema.Types.ObjectId, reason: String, createdAt: { type: Date, default: Date.now }, _id: false }],
      default: [],
    },
    answers: { type: [answerSchema], default: [] },
  },
  { timestamps: true }
);

/* ---------------------------------------------------------------- Career */
const careerPlanSchema = new Schema(
  {
    user: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    interests: { type: [String], default: [] },
    strengths: { type: [String], default: [] },
    recommendations: {
      type: [
        {
          role: String,
          match: Number,
          why: String,
          skillsToLearn: [String],
          firstSteps: [String],
          resources: { type: [resourceSchema], default: [] },
          certifications: { type: [resourceSchema], default: [] },
          _id: false,
        },
      ],
      default: [],
    },
  },
  { timestamps: true }
);

/* --------------------------------------------------------- ActivityEvent */
const activityEventSchema = new Schema({
  userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
  type: {
    type: String,
    enum: ["login", "tutor_ask", "quiz_submit", "task_complete", "assignment_submit", "doubt_post", "focus_session", "flashcard_review"],
    required: true,
  },
  subjectId: { type: String, default: "general" },
  topicId: { type: String },
  correct: { type: Boolean },
  durationMs: { type: Number },
  score: { type: Number },
  localDay: { type: String, required: true }, // YYYY-MM-DD in user's timezone
  ts: { type: Date, default: Date.now, expires: 180 * 86400 }, // 180-day TTL
  idemKey: { type: String, required: true },
});

activityEventSchema.index({ userId: 1, ts: -1 });
activityEventSchema.index({ userId: 1, subjectId: 1, topicId: 1, ts: -1 });
activityEventSchema.index({ userId: 1, idemKey: 1 }, { unique: true });

/* --------------------------------------------------------------- AiQuota */
const aiQuotaSchema = new Schema({
  userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
  day: { type: String, required: true }, // YYYY-MM-DD (UTC)
  count: { type: Number, default: 0 },
  createdAt: { type: Date, default: Date.now, expires: 7 * 86400 },
});
aiQuotaSchema.index({ userId: 1, day: 1 }, { unique: true });

/* ------------------------------------------------------------------- Job */
const jobSchema = new Schema({
  userId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
  kind: { type: String, required: true },
  status: { type: String, enum: ["queued", "running", "done", "failed"], default: "queued" },
  progress: { type: Number, default: 0, min: 0, max: 100 },
  result: { type: Schema.Types.Mixed },
  error: { type: String },
  createdAt: { type: Date, default: Date.now, expires: 7 * 86400 },
});

/* --------------------------------------------------------- ModelCatalog */
const modelEntrySchema = new Schema(
  {
    provider: { type: String, required: true },
    id: { type: String, required: true },
    label: { type: String, required: true },
    capabilities: { type: [String], default: ["chat", "json"] },
    recommendedFor: { type: [String], default: ["chat"] },
    status: { type: String, enum: ["verified", "untested", "failing"], default: "untested" },
    lastChecked: { type: Date },
    lastError: { type: String },
    firstSeenAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const modelCatalogSchema = new Schema(
  {
    key: { type: String, required: true, unique: true, default: "default" },
    models: { type: [modelEntrySchema], default: [] },
    fetchedAt: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

/* ----------------------------------------------------------- AiCallLog */
const aiCallLogSchema = new Schema({
  userId: { type: Schema.Types.ObjectId, ref: "User", index: true },
  feature: { type: String, required: true },
  provider: { type: String, required: true },
  model: { type: String, required: true },
  latencyMs: { type: Number, default: 0 },
  tokensIn: { type: Number },
  tokensOut: { type: Number },
  outcome: { type: String, enum: ["ok", "failover", "error"], required: true },
  ts: { type: Date, default: Date.now, expires: 30 * 86400 },
});
aiCallLogSchema.index({ ts: -1 });

/* ------------------------------------------------------------- AiCache */
const aiCacheSchema = new Schema({
  key: { type: String, required: true, unique: true },
  value: { type: Schema.Types.Mixed, required: true },
  createdAt: { type: Date, default: Date.now, expires: 6 * 3600 },
});

/* -------------------------------------------------------- TopicMastery */
const topicMasterySchema = new Schema({
  userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
  subjectId: { type: String, required: true, default: "general" },
  topicId: { type: String, required: true },
  attempts: { type: Number, default: 0, min: 0 },
  correct: { type: Number, default: 0, min: 0 },
  score: { type: Number, default: 0, min: 0, max: 100 },
  lastSeenAt: { type: Date, default: Date.now },
  nextReviewAt: { type: Date, default: Date.now },
  interval: { type: Number, default: 1 },
  ease: { type: Number, default: 2.5 },
});
topicMasterySchema.index({ userId: 1, subjectId: 1, topicId: 1 }, { unique: true });
topicMasterySchema.index({ userId: 1, nextReviewAt: 1 });

/* --------------------------------------------------------- DailyRollup */
const dailyRollupSchema = new Schema({
  userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
  localDay: { type: String, required: true }, // YYYY-MM-DD in user's timezone
  minutes: { type: Number, default: 0, min: 0 },
  questions: { type: Number, default: 0, min: 0 },
  correct: { type: Number, default: 0, min: 0 },
  xp: { type: Number, default: 0, min: 0 },
});
dailyRollupSchema.index({ userId: 1, localDay: 1 }, { unique: true });

/* ----------------------------------------------------------- UserStats */
const userStatsSchema = new Schema({
  userId: { type: Schema.Types.ObjectId, ref: "User", required: true, unique: true },
  xp: { type: Number, default: 0, min: 0 },
  level: { type: Number, default: 1, min: 1 },
  weekKey: { type: String, default: "" },
  weeklyXp: { type: Number, default: 0, min: 0 },
  longestStreak: { type: Number, default: 0, min: 0 },
});
userStatsSchema.index({ weekKey: 1, weeklyXp: -1 });

/* ------------------------------------------------------------- Insight */
const insightSchema = new Schema({
  userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
  kind: { type: String, required: true, default: "behaviour_summary" },
  inputsHash: { type: String, required: true },
  payload: { type: Schema.Types.Mixed, required: true },
  createdAt: { type: Date, default: Date.now },
});
insightSchema.index({ userId: 1, kind: 1, createdAt: -1 });

/* ------------------------------------------------------ SyllabusWeight */
const syllabusWeightSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    subjectId: { type: String, required: true },
    weights: { type: Schema.Types.Mixed, default: {} },
    aiSuggested: { type: Schema.Types.Mixed, default: {} },
  },
  { timestamps: true }
);
syllabusWeightSchema.index({ userId: 1, subjectId: 1 }, { unique: true });

/* ----------------------------------------------------- ExamCalibration */
const examCalibrationSchema = new Schema({
  userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
  subjectId: { type: String, required: true },
  examDate: { type: Date },
  predictedScore: { type: Number, required: true, min: 0, max: 100 },
  confidenceBand: {
    low: { type: Number, min: 0, max: 100 },
    high: { type: Number, min: 0, max: 100 },
  },
  actualScore: { type: Number, required: true, min: 0, max: 100 },
  notes: { type: String, default: "" },
  createdAt: { type: Date, default: Date.now },
});
examCalibrationSchema.index({ userId: 1, subjectId: 1, createdAt: -1 });

export const User = model("User", userSchema);
export const ChatMessage = model("ChatMessage", chatMessageSchema);
export const Quiz = model("Quiz", quizSchema);
export const Attempt = model("Attempt", attemptSchema);
export const Goal = model("Goal", goalSchema);
export const Task = model("Task", taskSchema);
export const Assignment = model("Assignment", assignmentSchema);
export const Doubt = model("Doubt", doubtSchema);
export const CareerPlan = model("CareerPlan", careerPlanSchema);
export const ActivityEvent = model("ActivityEvent", activityEventSchema);
export const AiQuota = model("AiQuota", aiQuotaSchema);
export const Job = model("Job", jobSchema);
export const ModelCatalog = model("ModelCatalog", modelCatalogSchema);
export const AiCallLog = model("AiCallLog", aiCallLogSchema);
export const AiCache = model("AiCache", aiCacheSchema);
export const TopicMastery = model("TopicMastery", topicMasterySchema);
export const DailyRollup = model("DailyRollup", dailyRollupSchema);
export const UserStats = model("UserStats", userStatsSchema);
export const Insight = model("Insight", insightSchema);
export const SyllabusWeight = model("SyllabusWeight", syllabusWeightSchema);
export const ExamCalibration = model("ExamCalibration", examCalibrationSchema);

/* ----------------------------------------------------------- Friendship */
const friendshipSchema = new Schema({
  requester: { type: Schema.Types.ObjectId, ref: "User", required: true },
  recipient: { type: Schema.Types.ObjectId, ref: "User", required: true },
  status: { type: String, enum: ["pending", "accepted", "blocked"], default: "pending" },
  createdAt: { type: Date, default: Date.now },
});
friendshipSchema.index({ requester: 1, recipient: 1 }, { unique: true });
friendshipSchema.index({ recipient: 1, status: 1 });

/* ------------------------------------------------------------ DuoStreak */
const duoStreakSchema = new Schema({
  users: { type: [{ type: Schema.Types.ObjectId, ref: "User" }], required: true },
  count: { type: Number, default: 0, min: 0 },
  lastBothActiveDay: { type: String, default: "" },
  updatedAt: { type: Date, default: Date.now },
});
duoStreakSchema.index({ users: 1 });

/* ---------------------------------------------------------------- Nudge */
const nudgeSchema = new Schema({
  fromUser: { type: Schema.Types.ObjectId, ref: "User", required: true },
  toUser: { type: Schema.Types.ObjectId, ref: "User", required: true },
  message: { type: String, default: "Hey! Time for a quick study session!" },
  createdAt: { type: Date, default: Date.now, expires: 14 * 86400 },
});
nudgeSchema.index({ toUser: 1, createdAt: -1 });

/* ----------------------------------------------------------- SharedGoal */
const sharedGoalSchema = new Schema({
  creator: { type: Schema.Types.ObjectId, ref: "User", required: true },
  participants: { type: [{ type: Schema.Types.ObjectId, ref: "User" }], required: true },
  title: { type: String, required: true, trim: true },
  targetCount: { type: Number, default: 5, min: 1, max: 100 },
  progressMap: { type: Schema.Types.Mixed, default: {} },
  completed: { type: Boolean, default: false },
  createdAt: { type: Date, default: Date.now },
});
sharedGoalSchema.index({ participants: 1, createdAt: -1 });

/* ------------------------------------------------------------ UserBadge */
const userBadgeSchema = new Schema({
  userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
  badgeId: { type: String, required: true },
  earnedAt: { type: Date, default: Date.now },
});
userBadgeSchema.index({ userId: 1, badgeId: 1 }, { unique: true });

/* ----------------------------------------------------------- UserReport */
const userReportSchema = new Schema({
  reporterId: { type: Schema.Types.ObjectId, ref: "User", required: true },
  targetUserId: { type: Schema.Types.ObjectId, ref: "User", required: true },
  reason: { type: String, required: true, trim: true },
  createdAt: { type: Date, default: Date.now },
});
userReportSchema.index({ createdAt: -1 });

export const Friendship = model("Friendship", friendshipSchema);
export const DuoStreak = model("DuoStreak", duoStreakSchema);
export const Nudge = model("Nudge", nudgeSchema);
export const SharedGoal = model("SharedGoal", sharedGoalSchema);
export const UserBadge = model("UserBadge", userBadgeSchema);
export const UserReport = model("UserReport", userReportSchema);

/* ----------------------------------------------------------- MockSession */
const mockSessionSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    kind: { type: String, enum: ["aptitude", "technical", "hr", "exam"], required: true },
    subjectId: { type: String, default: "general" },
    roleId: { type: String, default: "" },
    config: {
      count: { type: Number, default: 10 },
      durationMinutes: { type: Number, default: 20 },
      negativeMarking: { type: Boolean, default: false },
      difficulty: { type: String, enum: ["Easy", "Medium", "Hard"], default: "Medium" },
      includeVerbalLogical: { type: Boolean, default: false },
    },
    status: { type: String, enum: ["in_progress", "submitted"], default: "in_progress" },
    startedAt: { type: Date, default: Date.now },
    expiresAt: { type: Date, required: true },
    submittedAt: { type: Date },
    score: { type: Number, default: 0 },
    total: { type: Number, default: 0 },
    percentage: { type: Number, default: 0 },
    report: { type: Schema.Types.Mixed },
  },
  { timestamps: true }
);
mockSessionSchema.index({ userId: 1, createdAt: -1 });

/* -------------------------------------------------------------- MockItem */
const mockItemSchema = new Schema({
  sessionId: { type: Schema.Types.ObjectId, ref: "MockSession", required: true },
  userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
  index: { type: Number, required: true },
  kind: { type: String, enum: ["quant", "verbal", "logical", "technical", "hr", "exam"], required: true },
  topicId: { type: String, default: "general" },
  difficulty: { type: String, enum: ["Easy", "Medium", "Hard"], default: "Medium" },
  prompt: { type: String, required: true },
  options: { type: [String], default: [] },
  answerKey: { type: Schema.Types.Mixed },
  explanation: { type: String, default: "" },
  userAnswer: { type: Schema.Types.Mixed },
  markedForReview: { type: Boolean, default: false },
  timeSpentMs: { type: Number, default: 0 },
  evaluation: { type: Schema.Types.Mixed },
  flaggedDisagree: { type: Boolean, default: false },
  flagReason: { type: String, default: "" },
});
mockItemSchema.index({ sessionId: 1, index: 1 }, { unique: true });
mockItemSchema.index({ userId: 1, sessionId: 1 });

export const MockSession = model("MockSession", mockSessionSchema);
export const MockItem = model("MockItem", mockItemSchema);

/* -------------------------------------------------------- SkillInventory */
const skillInventorySchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true, unique: true },
    ratings: { type: Schema.Types.Mixed, default: {} }, // { [skillId]: 0..3 }
  },
  { timestamps: true }
);

/* -------------------------------------------------------- RoadmapVersion */
const roadmapVersionSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    roleId: { type: String, required: true },
    roleTitle: { type: String, required: true },
    version: { type: Number, required: true, min: 1 },
    horizonWeeks: { type: Number, enum: [4, 8, 12], default: 8 },
    matchPct: { type: Number, default: 0 },
    gapsSnapshot: { type: [Schema.Types.Mixed], default: [] },
    phases: { type: [Schema.Types.Mixed], default: [] },
    projects: { type: [Schema.Types.Mixed], default: [] },
    suggestedSkills: { type: [String], default: [] },
    provider: { type: String, default: "" },
    model: { type: String, default: "" },
  },
  { timestamps: true }
);
roadmapVersionSchema.index({ userId: 1, roleId: 1, version: -1 });

export const SkillInventory = model("SkillInventory", skillInventorySchema);
export const RoadmapVersion = model("RoadmapVersion", roadmapVersionSchema);

/* ------------------------------------------------------------ NoteSource */
const noteSourceSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    title: { type: String, required: true, trim: true },
    subjectId: { type: String, default: "general" },
    extractedText: { type: String, required: true },
    pageCount: { type: Number, default: 1, min: 1 },
    hash: { type: String, required: true },
    sourceKind: { type: String, enum: ["paste", "text", "pdf", "image"], default: "paste" },
  },
  { timestamps: true }
);
noteSourceSchema.index({ userId: 1, hash: 1 }, { unique: true });
noteSourceSchema.index({ userId: 1, createdAt: -1 });

/* ---------------------------------------------------------- NoteArtefact */
const noteArtefactSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    noteId: { type: Schema.Types.ObjectId, ref: "NoteSource", required: true },
    kind: {
      type: String,
      enum: ["summary", "keyPoints", "glossary", "flashcards", "examQuestions"],
      required: true,
    },
    payload: { type: Schema.Types.Mixed, required: true },
    provider: { type: String, default: "" },
    model: { type: String, default: "" },
  },
  { timestamps: true }
);
noteArtefactSchema.index({ noteId: 1, kind: 1 });
noteArtefactSchema.index({ userId: 1, noteId: 1 });

export const NoteSource = model("NoteSource", noteSourceSchema);
export const NoteArtefact = model("NoteArtefact", noteArtefactSchema);

/* ---------------------------------------------------------- StudyProfile */
const studyProfileSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true, unique: true },
    lookingForGroup: { type: Boolean, default: false },
    subjectIds: { type: [String], default: [] },
    examOrGoal: { type: String, default: "general" },
    level: { type: Number, default: 2, min: 1, max: 3 },
    availabilitySlots: { type: [String], default: [] },
    bio: { type: String, default: "" },
  },
  { timestamps: true }
);
studyProfileSchema.index({ lookingForGroup: 1, subjectIds: 1 });

/* ------------------------------------------------------------ StudyGroup */
const studyGroupSchema = new Schema(
  {
    name: { type: String, required: true, trim: true },
    subjectId: { type: String, default: "general" },
    goal: { type: String, default: "" },
    scheduleNote: { type: String, default: "" },
    inviteCode: { type: String, required: true, unique: true, uppercase: true },
    ownerId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    archived: { type: Boolean, default: false },
    maxMembers: { type: Number, default: 6, min: 2, max: 12 },
  },
  { timestamps: true }
);

/* ----------------------------------------------------------- GroupMember */
const groupMemberSchema = new Schema({
  groupId: { type: Schema.Types.ObjectId, ref: "StudyGroup", required: true },
  userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
  role: { type: String, enum: ["owner", "member"], default: "member" },
  shareStreakXp: { type: Boolean, default: false },
  joinedAt: { type: Date, default: Date.now },
});
groupMemberSchema.index({ groupId: 1, userId: 1 }, { unique: true });
groupMemberSchema.index({ userId: 1 });

/* ------------------------------------------------------------- GroupPost */
const groupPostSchema = new Schema({
  groupId: { type: Schema.Types.ObjectId, ref: "StudyGroup", required: true },
  userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
  kind: { type: String, enum: ["question", "note", "resource"], default: "question" },
  title: { type: String, required: true, trim: true },
  body: { type: String, required: true },
  pinned: { type: Boolean, default: false },
  flaggedCount: { type: Number, default: 0 },
  hiddenFor: { type: [{ type: Schema.Types.ObjectId, ref: "User" }], default: [] },
  createdAt: { type: Date, default: Date.now },
});
groupPostSchema.index({ groupId: 1, createdAt: -1 });

/* ------------------------------------------------------------ GroupReply */
const groupReplySchema = new Schema({
  postId: { type: Schema.Types.ObjectId, ref: "GroupPost", required: true },
  groupId: { type: Schema.Types.ObjectId, ref: "StudyGroup", required: true },
  userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
  body: { type: String, required: true },
  createdAt: { type: Date, default: Date.now },
});
groupReplySchema.index({ postId: 1, createdAt: 1 });

export const StudyProfile = model("StudyProfile", studyProfileSchema);
export const StudyGroup = model("StudyGroup", studyGroupSchema);
export const GroupMember = model("GroupMember", groupMemberSchema);
export const GroupPost = model("GroupPost", groupPostSchema);
export const GroupReply = model("GroupReply", groupReplySchema);

/* ---------------------------------------------------------- EmailToken */
const emailTokenSchema = new Schema({
  userId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
  kind: { type: String, enum: ["reset_password", "verify_email", "change_email"], required: true },
  tokenHash: { type: String, required: true, unique: true },
  targetEmail: { type: String, default: "" },
  expiresAt: { type: Date, required: true },
  usedAt: { type: Date, default: null },
  createdAt: { type: Date, default: Date.now },
});
emailTokenSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
emailTokenSchema.index({ userId: 1, kind: 1, usedAt: 1 });

/* ---------------------------------------------------------- MediaAsset */
const mediaAssetSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    publicId: { type: String, required: true, unique: true },
    resourceType: { type: String, enum: ["image", "raw", "video"], default: "image" },
    purpose: {
      type: String,
      enum: ["avatar", "note", "doubt_attachment", "group_attachment", "share_snapshot"],
      required: true,
    },
    bytes: { type: Number, default: 0 },
    url: { type: String, default: "" },
  },
  { timestamps: true }
);

export const EmailToken = model("EmailToken", emailTokenSchema);
export const MediaAsset = model("MediaAsset", mediaAssetSchema);

/* ----------------------------------------------------------- FeatureFlag */
const featureFlagSchema = new Schema(
  {
    name: { type: String, required: true, unique: true, trim: true },
    enabled: { type: Boolean, required: true },
    updatedBy: { type: Schema.Types.ObjectId, ref: "User", default: null },
  },
  { timestamps: true }
);

export const FeatureFlag = model("FeatureFlag", featureFlagSchema);

/* ------------------------------------------------------- RateLimitBucket */
const rateLimitBucketSchema = new Schema({
  key: { type: String, required: true, unique: true },
  hits: { type: Number, default: 0 },
  resetAt: { type: Date, required: true },
});
rateLimitBucketSchema.index({ resetAt: 1 }, { expireAfterSeconds: 0 });

export const RateLimitBucket = model("RateLimitBucket", rateLimitBucketSchema);

/* ----------------------------------------------------- ChatSessionMeta (7.7) */
const chatSessionMetaSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    sessionId: { type: String, required: true },
    title: { type: String, trim: true, default: "" },
    pinned: { type: Boolean, default: false },
  },
  { timestamps: true }
);
chatSessionMetaSchema.index({ userId: 1, sessionId: 1 }, { unique: true });

/* ----------------------------------------------------------- Flashcard (7.2) */
const flashcardSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    front: { type: String, required: true, trim: true },
    back: { type: String, required: true, trim: true },
    subjectId: { type: String, default: "general" },
    topicId: { type: String, default: "general" },
    ease: { type: Number, default: 2.5, min: 1.3 },
    interval: { type: Number, default: 0, min: 0 },
    repetitions: { type: Number, default: 0, min: 0 },
    dueAt: { type: Date, default: Date.now },
    sourceKind: { type: String, enum: ["manual", "quiz", "notes"], default: "manual" },
    sourceRef: { type: String, default: "" },
  },
  { timestamps: true }
);
flashcardSchema.index({ userId: 1, dueAt: 1 });
flashcardSchema.index({ userId: 1, topicId: 1 });

/* ----------------------------------------------------------- SharedDeck */
const sharedDeckSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    slug: { type: String, required: true, unique: true, trim: true },
    title: { type: String, required: true, trim: true, maxlength: 120 },
    topicId: { type: String, default: "general", maxlength: 80 },
    cards: {
      type: [
        {
          front: { type: String, required: true, maxlength: 1000 },
          back: { type: String, required: true, maxlength: 2000 },
          _id: false,
        },
      ],
      default: [],
    },
    enabled: { type: Boolean, default: true },
  },
  { timestamps: true }
);

/* ------------------------------------------------------- Notification (7.10) */
const notificationSchema = new Schema({
  userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
  kind: { type: String, enum: ["info", "streak", "reminder", "nudge", "badge", "system"], default: "info" },
  title: { type: String, required: true, trim: true },
  body: { type: String, default: "" },
  link: { type: String, default: "" },
  read: { type: Boolean, default: false },
  dismissedAt: { type: Date, default: null },
  dedupeKey: String,
  createdAt: { type: Date, default: Date.now, expires: 60 * 86400 },
});
notificationSchema.index({ userId: 1, dismissedAt: 1, read: 1, createdAt: -1 });
notificationSchema.index({ userId: 1, read: 1, createdAt: -1 });
notificationSchema.index({ userId: 1, dedupeKey: 1 });

/* ----------------------------------------------------- PushSubscription */
const pushSubscriptionSchema = new Schema({
  userId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
  endpoint: { type: String, required: true },
  keys: {
    p256dh: { type: String, required: true },
    auth: { type: String, required: true },
  },
  userAgent: { type: String, default: "" },
  createdAt: { type: Date, default: Date.now },
  lastUsedAt: { type: Date, default: null },
});
pushSubscriptionSchema.index({ userId: 1, endpoint: 1 }, { unique: true });

/* ------------------------------------------------ Classroom (7.12, Q13=Yes) */
const classroomSchema = new Schema(
  {
    teacherId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    name: { type: String, required: true, trim: true },
    subjectId: { type: String, default: "general" },
    description: { type: String, default: "" },
    inviteCode: { type: String, required: true, unique: true, uppercase: true },
    archived: { type: Boolean, default: false },
  },
  { timestamps: true }
);
classroomSchema.index({ teacherId: 1, createdAt: -1 });

const classroomMemberSchema = new Schema({
  classroomId: { type: Schema.Types.ObjectId, ref: "Classroom", required: true },
  studentId: { type: Schema.Types.ObjectId, ref: "User", required: true },
  joinedAt: { type: Date, default: Date.now },
});
classroomMemberSchema.index({ classroomId: 1, studentId: 1 }, { unique: true });
classroomMemberSchema.index({ studentId: 1 });

export const ChatSessionMeta = model("ChatSessionMeta", chatSessionMetaSchema);
export const Flashcard = model("Flashcard", flashcardSchema);
export const SharedDeck = model("SharedDeck", sharedDeckSchema);
export const Notification = model("Notification", notificationSchema);
export const PushSubscription = model("PushSubscription", pushSubscriptionSchema);
export const Classroom = model("Classroom", classroomSchema);
export const ClassroomMember = model("ClassroomMember", classroomMemberSchema);
