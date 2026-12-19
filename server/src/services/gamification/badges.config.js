/**
 * Declarative badge definitions (Phase 6A.4).
 * Evaluated inside recordActivity() only for matching eventTypes.
 */

export const BADGES = [
  {
    id: "first_step",
    name: "First Step",
    description: "Record your first learning activity",
    tier: "bronze",
    eventTypes: ["login", "tutor_ask", "quiz_submit", "task_complete", "assignment_submit", "doubt_post"],
    check: (ctx) => ctx.totalEvents >= 1,
  },
  {
    id: "first_quiz",
    name: "Quiz Starter",
    description: "Complete your first quiz",
    tier: "bronze",
    eventTypes: ["quiz_submit"],
    check: (ctx) => ctx.quizCount >= 1,
  },
  {
    id: "perfect_score",
    name: "Perfectionist",
    description: "Score 100% on any quiz",
    tier: "gold",
    eventTypes: ["quiz_submit"],
    check: (ctx) => Number(ctx.event?.score) === 100,
  },
  {
    id: "quiz_5",
    name: "Practice Regular",
    description: "Complete 5 quizzes",
    tier: "silver",
    eventTypes: ["quiz_submit"],
    check: (ctx) => ctx.quizCount >= 5,
  },
  {
    id: "quiz_20",
    name: "Quiz Master",
    description: "Complete 20 quizzes",
    tier: "gold",
    eventTypes: ["quiz_submit"],
    check: (ctx) => ctx.quizCount >= 20,
  },
  {
    id: "streak_3",
    name: "Spark",
    description: "Reach a 3-day study streak",
    tier: "bronze",
    eventTypes: ["login", "tutor_ask", "quiz_submit", "task_complete", "assignment_submit", "doubt_post"],
    check: (ctx) => ctx.streak >= 3,
  },
  {
    id: "streak_7",
    name: "Week Warrior",
    description: "Reach a 7-day study streak",
    tier: "silver",
    eventTypes: ["login", "tutor_ask", "quiz_submit", "task_complete", "assignment_submit", "doubt_post"],
    check: (ctx) => ctx.streak >= 7,
  },
  {
    id: "streak_14",
    name: "Fortnight Focus",
    description: "Reach a 14-day study streak",
    tier: "gold",
    eventTypes: ["login", "tutor_ask", "quiz_submit", "task_complete", "assignment_submit", "doubt_post"],
    check: (ctx) => ctx.streak >= 14,
  },
  {
    id: "streak_30",
    name: "Unstoppable",
    description: "Reach a 30-day study streak",
    tier: "platinum",
    eventTypes: ["login", "tutor_ask", "quiz_submit", "task_complete", "assignment_submit", "doubt_post"],
    check: (ctx) => ctx.streak >= 30,
  },
  {
    id: "curious_10",
    name: "Curious Mind",
    description: "Ask 10 questions to the AI Tutor",
    tier: "silver",
    eventTypes: ["tutor_ask"],
    check: (ctx) => ctx.tutorCount >= 10,
  },
  {
    id: "planner_5",
    name: "Plan Executor",
    description: "Complete 5 study planner tasks",
    tier: "bronze",
    eventTypes: ["task_complete"],
    check: (ctx) => ctx.taskCount >= 5,
  },
  {
    id: "planner_20",
    name: "Schedule Pro",
    description: "Complete 20 study planner tasks",
    tier: "gold",
    eventTypes: ["task_complete"],
    check: (ctx) => ctx.taskCount >= 20,
  },
  {
    id: "first_assignment",
    name: "Submitted!",
    description: "Submit your first assignment",
    tier: "bronze",
    eventTypes: ["assignment_submit"],
    check: (ctx) => ctx.assignmentCount >= 1,
  },
  {
    id: "community_helper",
    name: "Community Voice",
    description: "Post your first question in the Doubt Forum",
    tier: "bronze",
    eventTypes: ["doubt_post"],
    check: (ctx) => ctx.doubtCount >= 1,
  },
  {
    id: "level_5",
    name: "Rising Scholar",
    description: "Reach Level 5",
    tier: "silver",
    eventTypes: ["login", "tutor_ask", "quiz_submit", "task_complete", "assignment_submit", "doubt_post"],
    check: (ctx) => ctx.level >= 5,
  },
  {
    id: "duo_7",
    name: "Study Partners",
    description: "Reach a 7-day Duo Streak with a friend",
    tier: "gold",
    eventTypes: ["login", "tutor_ask", "quiz_submit", "task_complete", "assignment_submit", "doubt_post"],
    check: (ctx) => ctx.maxDuoStreak >= 7,
  },
];

export function evaluateNewBadges({ eventType, earnedBadgeIds = new Set(), context }) {
  const unlocked = [];
  for (const badge of BADGES) {
    if (earnedBadgeIds.has(badge.id)) continue;
    if (!badge.eventTypes.includes(eventType)) continue;
    if (badge.check(context)) {
      unlocked.push(badge);
    }
  }
  return unlocked;
}
