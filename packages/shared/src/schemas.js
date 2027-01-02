import { z } from "zod";

export const LEARNING_STYLES = ["visual", "reading", "hands-on", "mixed"];
export const DIFFICULTIES = ["Easy", "Medium", "Hard"];
export const ASSIGNMENT_TYPES = ["essay", "coding", "case-study", "lab-report", "worksheet"];

export const subjectsSchema = z
  .array(z.string().trim().min(1).max(60))
  .min(1, "Pick at least one subject")
  .max(12, "Maximum 12 subjects allowed");

export const registerSchema = z.object({
  name: z.string().trim().min(1, "Name is required").max(80),
  email: z.string().trim().email("Enter a valid email address").max(120),
  password: z.string().min(8, "Password must be at least 8 characters").max(128),
  stream: z.string().trim().max(80).optional(),
  programme: z.string().trim().max(80).optional(),
  department: z.string().trim().max(80).optional(),
  year: z.coerce.number().int().min(1).max(12).optional(),
  subjects: subjectsSchema.optional(),
  learningStyle: z.enum(LEARNING_STYLES).optional(),
  timezone: z.string().trim().max(64).optional(),
});

export const loginSchema = z.object({
  email: z.string().trim().email("Enter a valid email address"),
  password: z.string().min(1, "Password is required"),
  timezone: z.string().trim().max(64).optional(),
});

export const updateMeSchema = z.object({
  name: z.string().trim().min(1).max(80).optional(),
  username: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9_]{3,20}$/, "Username must be 3-20 lowercase letters, numbers, or underscores")
    .optional(),
  avatarColor: z
    .string()
    .regex(/^#[0-9a-fA-F]{6}$/, "Invalid color")
    .optional(),
  stream: z.string().trim().max(80).optional(),
  programme: z.string().trim().max(80).optional(),
  department: z.string().trim().max(80).optional(),
  year: z.coerce.number().int().min(1).max(12).optional(),
  subjects: subjectsSchema.optional(),
  learningStyle: z.enum(LEARNING_STYLES).optional(),
  dailyTargetMinutes: z.coerce.number().int().min(10).max(600).optional(),
  timezone: z.string().trim().max(64).optional(),
  tourDone: z.boolean().optional(),
  accessibility: z
    .object({
      dyslexiaFont: z.boolean().optional(),
      textSize: z.enum(["sm", "md", "lg"]).optional(),
      highContrast: z.boolean().optional(),
      reducedMotion: z.boolean().optional(),
    })
    .optional(),
  pushPrefs: z
    .object({
      enabled: z.boolean().optional(),
    })
    .optional(),
  emailPrefs: z
    .object({
      weeklyReport: z.boolean().optional(),
      classroomInvites: z.boolean().optional(),
      nudges: z.boolean().optional(),
      securityAlerts: z.boolean().optional(),
    })
    .optional(),
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, "Current password is required"),
  newPassword: z.string().min(8, "New password must be at least 8 characters").max(128),
});

export const changeEmailSchema = z.object({
  password: z.string().min(1, "Password is required"),
  newEmail: z.string().trim().email("Enter a valid email address").max(120),
});

export const deleteAccountSchema = z.object({
  confirmEmail: z.string().trim().email("Enter your email to confirm"),
});

export const askTutorSchema = z.object({
  question: z.string().trim().min(1, "Type a question first").max(4000),
  sessionId: z.string().trim().max(100).optional(),
  subject: z.string().trim().max(100).optional(),
  topic: z.string().trim().max(120).optional(),
  topicId: z.string().trim().max(120).optional(),
});

export const QUIZ_QUESTION_TYPES = ["mcq", "true-false", "numerical", "assertion-reason"];

export const generateQuizSchema = z.object({
  topic: z.string().trim().max(150).optional(),
  difficulty: z.enum(DIFFICULTIES).optional(),
  count: z.coerce.number().int().min(3).max(10).optional(),
  questionType: z.enum(QUIZ_QUESTION_TYPES).optional().default("mcq"),
});

export const submitQuizSchema = z.object({
  answers: z.array(z.union([z.number().int().min(-1).max(10), z.string().max(100)])).max(50).optional().default([]),
  durationSeconds: z.coerce.number().min(0).max(86400).optional().default(0),
});

export const generatePlanSchema = z.object({
  days: z.coerce.number().int().min(3).max(14).optional().default(7),
});

export const generateAssignmentSchema = z.object({
  brief: z.string().trim().min(1, "Describe what the assignment should cover").max(1000),
  type: z.enum(ASSIGNMENT_TYPES).optional(),
  subject: z.string().trim().max(100).optional(),
  difficulty: z.enum(DIFFICULTIES).optional(),
  dueDate: z.string().optional(),
});

export const submitAssignmentSchema = z.object({
  text: z
    .string()
    .trim()
    .min(1, "Write or upload an answer first")
    .max(20000, "That submission is too long (20,000 character limit)"),
});

export const readinessWeightsSchema = z.object({
  subjectId: z.string().trim().min(1).max(100),
  weights: z.record(z.string().trim().min(1).max(120), z.coerce.number().min(0.1).max(10)),
});

export const suggestWeightsSchema = z.object({
  subjectId: z.string().trim().min(1).max(100),
});

export const readinessPlanSchema = z.object({
  subjectId: z.string().trim().min(1).max(100),
  examDate: z.string().trim().min(1, "Exam date is required"),
  useAi: z.boolean().optional().default(true),
});

export const readinessCalibrationSchema = z.object({
  subjectId: z.string().trim().min(1).max(100),
  examDate: z.string().optional(),
  predictedScore: z.coerce.number().min(0).max(100),
  confidenceBand: z
    .object({
      low: z.coerce.number().min(0).max(100),
      high: z.coerce.number().min(0).max(100),
    })
    .optional(),
  actualScore: z.coerce.number().min(0).max(100),
  notes: z.string().trim().max(500).optional().default(""),
});

export const friendRequestSchema = z.object({
  identifier: z.string().trim().min(2, "Enter a username, invite code, or email").max(120),
});

export const nudgeSchema = z.object({
  friendId: z.string().trim().min(1).max(64),
  message: z.string().trim().max(160).optional(),
});

export const sharedGoalSchema = z.object({
  title: z.string().trim().min(1, "Goal title is required").max(120),
  targetCount: z.coerce.number().int().min(1).max(100).default(5),
  friendIds: z.array(z.string().trim().min(1)).max(20).optional().default([]),
});

export const reportUserSchema = z.object({
  reason: z.string().trim().min(3, "Describe the reason").max(400),
});

export const gamificationSettingsSchema = z.object({
  focusMode: z.boolean().optional(),
  globalLeaderboardOptIn: z.boolean().optional(),
  activeTitle: z.string().trim().max(40).optional(),
  activeFrame: z.string().trim().max(40).optional(),
});

export const MOCK_KINDS = ["aptitude", "technical", "hr", "exam"];

export const createMockSessionSchema = z.object({
  kind: z.enum(MOCK_KINDS),
  subjectId: z.string().trim().max(100).optional().default("general"),
  roleId: z.string().trim().max(100).optional().default(""),
  count: z.coerce.number().int().min(3).max(20).optional().default(10),
  durationMinutes: z.coerce.number().int().min(5).max(120).optional().default(20),
  negativeMarking: z.boolean().optional().default(false),
  difficulty: z.enum(DIFFICULTIES).optional().default("Medium"),
  includeVerbalLogical: z.boolean().optional().default(false),
});

export const saveMockAnswerSchema = z.object({
  itemIndex: z.coerce.number().int().min(0).max(50),
  answer: z.union([z.number().int().min(-1).max(10), z.string().max(12000)]).optional(),
  markedForReview: z.boolean().optional(),
  timeSpentMs: z.coerce.number().min(0).max(3600000).optional(),
});

export const submitInterviewAnswerSchema = z.object({
  itemIndex: z.coerce.number().int().min(0).max(20),
  answer: z.string().trim().min(1, "Write your answer first").max(12000),
  timeSpentMs: z.coerce.number().min(0).max(3600000).optional().default(0),
});

export const flagMockItemSchema = z.object({
  reason: z.string().trim().max(300).optional().default(""),
});

export const skillRatingsSchema = z.object({
  ratings: z.record(z.string().trim().min(1).max(80), z.coerce.number().min(0).max(3)),
});

export const generateRoadmapSchema = z.object({
  roleId: z.string().trim().min(1).max(80),
  horizonWeeks: z.coerce.number().int().refine((v) => [4, 8, 12].includes(v), {
    message: "horizonWeeks must be 4, 8, or 12",
  }).default(8),
});

export const toggleMilestoneSchema = z.object({
  completed: z.boolean(),
});

export const NOTE_ARTEFACT_KINDS = ["summary", "keyPoints", "glossary", "flashcards", "examQuestions"];

export const extractNotesSchema = z.object({
  title: z.string().trim().min(1, "Title is required").max(140),
  subjectId: z.string().trim().max(100).optional().default("general"),
  pastedText: z.string().max(200000).optional(),
  files: z
    .array(
      z.object({
        name: z.string().trim().min(1).max(160),
        mimeType: z.string().trim().min(1).max(100),
        base64: z.string().min(1).max(3_900_000),
      })
    )
    .max(5, "Maximum 5 files allowed")
    .optional()
    .default([]),
});

export const saveNoteSourceSchema = z.object({
  title: z.string().trim().min(1, "Title is required").max(140),
  subjectId: z.string().trim().max(100).optional().default("general"),
  extractedText: z.string().trim().min(20, "Extracted text is too short").max(200000),
  pageCount: z.coerce.number().int().min(1).max(20).optional().default(1),
  sourceKind: z.enum(["paste", "text", "pdf", "image"]).optional().default("paste"),
});

export const generateNoteArtefactSchema = z.object({
  kind: z.enum(NOTE_ARTEFACT_KINDS),
  length: z.enum(["short", "medium"]).optional().default("medium"),
});

export const studyProfileSchema = z.object({
  lookingForGroup: z.boolean(),
  subjectIds: z.array(z.string().trim().min(1).max(80)).max(12).default([]),
  examOrGoal: z.string().trim().min(1).max(100).default("general"),
  level: z.coerce.number().int().min(1).max(3).default(2),
  availabilitySlots: z.array(z.string().trim().min(1).max(40)).max(10).default([]),
  bio: z.string().trim().max(240).optional().default(""),
});

export const createStudyGroupSchema = z.object({
  name: z.string().trim().min(2, "Group name is required").max(80),
  subjectId: z.string().trim().min(1).max(80).default("general"),
  goal: z.string().trim().max(160).optional().default(""),
  scheduleNote: z.string().trim().max(160).optional().default(""),
  maxMembers: z.coerce.number().int().min(2).max(12).optional().default(6),
});

export const joinStudyGroupSchema = z.object({
  inviteCode: z.string().trim().min(3).max(24),
});

export const createGroupPostSchema = z.object({
  kind: z.enum(["question", "note", "resource"]).default("question"),
  title: z.string().trim().min(2, "Title is required").max(160),
  body: z.string().trim().min(2, "Body is required").max(4000),
});

export const createGroupReplySchema = z.object({
  body: z.string().trim().min(1, "Reply cannot be empty").max(2000),
});

export const focusCompleteSchema = z.object({
  minutes: z.coerce.number().int().min(1).max(180),
  subjectId: z.string().trim().max(100).optional().default("general"),
  topicId: z.string().trim().max(100).optional(),
  idemKey: z.string().trim().min(4).max(120).optional(),
});

export const createFlashcardSchema = z.object({
  front: z.string().trim().min(1, "Front text is required").max(1000),
  back: z.string().trim().min(1, "Back text is required").max(2000),
  subjectId: z.string().trim().max(100).optional().default("general"),
  topicId: z.string().trim().max(100).optional().default("general"),
  sourceKind: z.enum(["manual", "quiz", "notes"]).optional().default("manual"),
  sourceRef: z.string().trim().max(120).optional().default(""),
});

export const reviewFlashcardSchema = z.object({
  quality: z.coerce.number().int().min(0).max(5),
});

export const rescheduleTaskSchema = z.object({
  scheduledFor: z.string().min(4).max(40),
});

export const tutorSessionMetaSchema = z.object({
  title: z.string().trim().max(120).optional(),
  pinned: z.boolean().optional(),
});

export const tutorFeedbackSchema = z.object({
  feedback: z.enum(["", "up", "down"]),
});

export const accessibilitySchema = z.object({
  dyslexiaFont: z.boolean().optional(),
  textSize: z.enum(["sm", "md", "lg"]).optional(),
  highContrast: z.boolean().optional(),
  reducedMotion: z.boolean().optional(),
});

export const forgotPasswordSchema = z.object({
  email: z.string().trim().max(160).optional(),
});

export const resetPasswordSchema = z.object({
  token: z.string().trim().min(1, "Reset token is required").max(256),
  newPassword: z.string().min(8, "Password must be at least 8 characters").max(128),
});

export const verifyEmailConfirmSchema = z.object({
  token: z.string().trim().min(1, "Missing verification token.").max(256),
});

export const createTaskSchema = z.object({
  title: z.string().trim().min(1, "Give the task a title").max(160),
  subject: z.string().trim().max(100).optional(),
  topic: z.string().trim().max(160).optional(),
  scheduledFor: z.string().max(40).optional(),
  durationMinutes: z.coerce.number().int().min(5).max(360).optional().default(45),
  priority: z.coerce.number().int().min(1).max(3).optional().default(2),
});

export const updateTaskSchema = z.object({
  completed: z.boolean().optional(),
  title: z.string().trim().min(1).max(160).optional(),
  subject: z.string().trim().max(100).optional(),
  topic: z.string().trim().max(160).optional(),
  priority: z.coerce.number().int().min(1).max(3).optional(),
  durationMinutes: z.coerce.number().int().min(5).max(360).optional(),
  scheduledFor: z.string().max(40).optional(),
});

export const createGoalSchema = z.object({
  title: z.string().trim().min(1, "Give the goal a title").max(160),
  targetDate: z.string().max(40).optional().nullable(),
});

export const updateGoalSchema = z.object({
  title: z.string().trim().min(1).max(160).optional(),
  targetDate: z.string().max(40).optional().nullable(),
  progress: z.coerce.number().min(0).max(100).optional(),
  status: z.enum(["active", "done", "archived"]).optional(),
});

export const updateAssignmentSchema = z.object({
  title: z.string().trim().min(1).max(160).optional(),
  status: z.enum(["pending", "submitted", "graded"]).optional(),
  dueDate: z.string().max(40).optional().nullable(),
  content: z.string().max(50000).optional(),
});

export const updateOpsFlagSchema = z.object({
  name: z.string().trim().min(1).max(80),
  enabled: z.boolean(),
});

