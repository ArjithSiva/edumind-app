import { describe, it, expect } from "vitest";
import {
  getIsoWeekKey,
  levelFromXp,
  xpProgress,
  computeRawEventXp,
  applyXpCaps,
  HOURLY_XP_OUTLIER_CAP,
} from "./xp.config.js";
import { BADGES, evaluateNewBadges } from "./badges.config.js";
import { computeNextStreak } from "../activity.js";

describe("Gamification — XP, levels, caps, and weekKey (6A.1–6A.2, 6A.7)", () => {
  it("computes ISO weekKey in UTC", () => {
    expect(getIsoWeekKey(new Date("2026-12-18T12:00:00Z"))).toMatch(/^\d{4}-W\d{2}$/);
  });

  it("calculates level progression monotonically", () => {
    expect(levelFromXp(0)).toBe(1);
    expect(levelFromXp(50)).toBe(2);
    const prog = xpProgress(120);
    expect(prog.level).toBeGreaterThanOrEqual(2);
    expect(prog.nextLevelXp).toBeGreaterThan(120);
  });

  it("computes quiz XP with correct-answer and high-score bonuses", () => {
    const xp = computeRawEventXp({ type: "quiz_submit", correctCount: 8, score: 80 });
    expect(xp).toBe(20 + 8 * 3 + 15);
  });

  it("enforces daily cap per source and hourly outlier cap", () => {
    const dailyCapped = applyXpCaps({ type: "tutor_ask", rawXp: 10, earnedTodayForType: 45, earnedLastHour: 45 });
    expect(dailyCapped.awarded).toBe(5);
    expect(dailyCapped.capped).toBe(true);

    const outlier = applyXpCaps({
      type: "quiz_submit",
      rawXp: 40,
      earnedTodayForType: 0,
      earnedLastHour: HOURLY_XP_OUTLIER_CAP,
    });
    expect(outlier.awarded).toBe(0);
    expect(outlier.outlier).toBe(true);
  });
});

describe("Gamification — badges & streak freeze (6A.4, 6.7)", () => {
  it("defines at least 15 declarative badges and evaluates unlocks", () => {
    expect(BADGES.length).toBeGreaterThanOrEqual(15);
    const unlocked = evaluateNewBadges({
      eventType: "quiz_submit",
      earnedBadgeIds: new Set(["first_step"]),
      context: {
        event: { score: 100 },
        totalEvents: 1,
        quizCount: 1,
        tutorCount: 0,
        taskCount: 0,
        assignmentCount: 0,
        doubtCount: 0,
        streak: 3,
        level: 1,
        maxDuoStreak: 0,
      },
    });
    const ids = unlocked.map((b) => b.id);
    expect(ids).toContain("first_quiz");
    expect(ids).toContain("perfect_score");
    expect(ids).toContain("streak_3");
    expect(ids).not.toContain("first_step");
  });

  it("auto-uses weekly streak freeze on 1 missed day, resets on 2 missed days", () => {
    const saved = computeNextStreak({
      lastActiveDay: "2026-12-16",
      streak: 5,
      longestStreak: 5,
      localDay: "2026-12-18",
      freezeAvailable: 1,
    });
    expect(saved.streak).toBe(6);
    expect(saved.freezeUsed).toBe(true);

    const reset = computeNextStreak({
      lastActiveDay: "2026-12-15",
      streak: 5,
      longestStreak: 5,
      localDay: "2026-12-18",
      freezeAvailable: 1,
    });
    expect(reset.streak).toBe(1);
    expect(Boolean(reset.freezeUsed)).toBe(false);
  });
});
