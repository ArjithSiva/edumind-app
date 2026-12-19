import { describe, it, expect } from "vitest";
import {
  smoothedAccuracy,
  recencyDecay,
  topicConfidence,
  classifyMasteryStatus,
  computeTopicMastery,
} from "./mastery.js";
import {
  computeSpeedStats,
  computeImprovement,
  computeConsistency,
  computeBestStudyWindow,
  computeBehaviourSummary,
} from "./behaviour.js";
import { computeReadiness, buildBackwardExamPlan } from "./readiness.js";
import { collectAllowedNumbers, findUngroundedNumbers } from "../../routes/engine.js";

describe("Learning Engine — mastery math (5B.3)", () => {
  const now = new Date("2026-12-18T12:00:00.000Z");

  it("computes Laplace-smoothed accuracy and status buckets", () => {
    expect(smoothedAccuracy(0, 0)).toBe(0.5);
    expect(classifyMasteryStatus(0.2, 2)).toBe("insufficient");
    expect(classifyMasteryStatus(0.35, 4)).toBe("weak");
    expect(classifyMasteryStatus(0.65, 4)).toBe("ok");
    expect(classifyMasteryStatus(0.85, 8)).toBe("strong");
  });

  it("decays recency with 14-day half-life", () => {
    const fourteenDaysAgo = new Date(now.getTime() - 14 * 86400000);
    expect(recencyDecay(now, now, 14)).toBeCloseTo(1, 4);
    expect(recencyDecay(fourteenDaysAgo, now, 14)).toBeCloseTo(0.5, 4);
  });

  it("scales confidence linearly up to 5 attempts", () => {
    expect(topicConfidence(0)).toBe(0);
    expect(topicConfidence(2)).toBe(0.4);
    expect(topicConfidence(5)).toBe(1);
    expect(topicConfidence(12)).toBe(1);
  });

  it("is monotonic: an extra correct answer never lowers mastery", () => {
    const before = computeTopicMastery({ subjectId: "cs", topicId: "recursion", attempts: 4, correct: 2, lastSeenAt: now }, { now });
    const after = computeTopicMastery({ subjectId: "cs", topicId: "recursion", attempts: 5, correct: 3, lastSeenAt: now }, { now });
    expect(after.smoothedAccuracy).toBeGreaterThan(before.smoothedAccuracy);
    expect(after.decayedMastery).toBeGreaterThan(before.decayedMastery);
  });
});

describe("Learning Engine — behaviour analyzer (5B.4)", () => {
  const now = new Date("2026-12-18T12:00:00.000Z");

  it("detects consistency, longest gap, and drop-off", () => {
    const rollups = [
      { localDay: "2026-12-14", minutes: 30, questions: 10, correct: 8 },
      { localDay: "2026-12-10", minutes: 45, questions: 10, correct: 6 },
    ];
    const c = computeConsistency(rollups, { now, timezone: "UTC", windowDays: 14, dropOffThresholdDays: 3 });
    expect(c.activeDays).toBe(2);
    expect(c.daysSinceLastActive).toBe(4);
    expect(c.dropOff).toBe(true);
    expect(c.longestGapDays).toBeGreaterThanOrEqual(4);
  });

  it("computes best study window in user's timezone", () => {
    // 14:30 UTC = 20:00 IST
    const events = [
      { ts: "2026-12-18T14:30:00.000Z", type: "quiz_submit" },
      { ts: "2026-12-17T14:45:00.000Z", type: "tutor_ask" },
      { ts: "2026-12-16T14:15:00.000Z", type: "task_complete" },
    ];
    const win = computeBestStudyWindow(events, "Asia/Kolkata");
    expect(win.status).toBe("ok");
    expect(win.peakHour).toBe(20);
    expect(win.windowLabel).toBe("20:00–22:00");
  });

  it("computes speed and improvement stats from events and rollups", () => {
    const events = [
      { type: "quiz_submit", durationMs: 200000, score: 50, ts: "2026-12-05T10:00:00.000Z" },
      { type: "quiz_submit", durationMs: 180000, score: 60, ts: "2026-12-08T10:00:00.000Z" },
      { type: "quiz_submit", durationMs: 120000, score: 80, ts: "2026-12-15T10:00:00.000Z" },
      { type: "quiz_submit", durationMs: 100000, score: 90, ts: "2026-12-18T10:00:00.000Z" },
    ];
    const rollups = [
      { localDay: "2026-12-15", minutes: 60, questions: 20, correct: 16 },
      { localDay: "2026-12-18", minutes: 60, questions: 20, correct: 18 },
    ];
    const speed = computeSpeedStats(events, { now });
    expect(speed.status).toBe("faster");
    const imp = computeImprovement(rollups, events);
    expect(imp.status).toBe("improving");
    expect(imp.deltaScorePct).toBe(30);
  });

  it("returns cold-start hasEnoughData=false for new users", () => {
    const summary = computeBehaviourSummary({ masteries: [], rollups: [], events: [], now });
    expect(summary.hasEnoughData).toBe(false);
    expect(summary.totalAttempts).toBe(0);
  });
});

describe("Learning Engine — readiness & backward planner (5B.7–5B.8)", () => {
  const now = new Date("2026-12-18T09:00:00.000Z");

  it("returns insufficient_data when attempts < 3", () => {
    const r = computeReadiness({
      subjectId: "cs-dsa",
      syllabusTopics: ["arrays", "trees"],
      masteryDocs: [{ subjectId: "cs-dsa", topicId: "arrays", attempts: 2, correct: 2, lastSeenAt: now }],
      now,
    });
    expect(r.status).toBe("insufficient_data");
    expect(r.score).toBeNull();
  });

  it("is monotonic and produces confidence band + topRevisionTopics", () => {
    const examDate = new Date("2026-12-28T09:00:00.000Z");
    const base = computeReadiness({
      subjectId: "cs-dsa",
      syllabusTopics: ["arrays", "trees", "graphs"],
      masteryDocs: [
        { subjectId: "cs-dsa", topicId: "arrays", attempts: 5, correct: 4, lastSeenAt: now },
        { subjectId: "cs-dsa", topicId: "trees", attempts: 5, correct: 1, lastSeenAt: now },
      ],
      examDate,
      now,
    });
    const improved = computeReadiness({
      subjectId: "cs-dsa",
      syllabusTopics: ["arrays", "trees", "graphs"],
      masteryDocs: [
        { subjectId: "cs-dsa", topicId: "arrays", attempts: 5, correct: 4, lastSeenAt: now },
        { subjectId: "cs-dsa", topicId: "trees", attempts: 6, correct: 2, lastSeenAt: now },
      ],
      examDate,
      now,
    });
    expect(base.status).toBe("ok");
    expect(improved.score).toBeGreaterThanOrEqual(base.score);
    expect(base.confidenceBand.low).toBeLessThanOrEqual(base.score);
    expect(base.confidenceBand.high).toBeGreaterThanOrEqual(base.score);
    expect(base.topRevisionTopics[0].topicId).toBe("graphs"); // unattempted = highest revisionValue
  });

  it("builds backward exam plan with Day -1 light review and Day -3 mock", () => {
    const examDate = new Date("2026-12-28T09:00:00.000Z");
    const plan = buildBackwardExamPlan({
      subjectId: "cs-dsa",
      subjectName: "Data Structures",
      examDate,
      now,
      syllabusTopics: ["arrays", "trees"],
      masteryDocs: [
        { subjectId: "cs-dsa", topicId: "arrays", attempts: 5, correct: 5, lastSeenAt: now },
        { subjectId: "cs-dsa", topicId: "trees", attempts: 5, correct: 1, lastSeenAt: now },
      ],
    });
    expect(plan.daysLeft).toBe(10);
    expect(plan.tasks.some((t) => t.kind === "light_review")).toBe(true);
    expect(plan.tasks.some((t) => t.kind === "full_mock")).toBe(true);
    expect(plan.tasks.some((t) => t.kind === "spaced_repeat")).toBe(true);
  });

  it("validates AI insight numbers against input JSON", () => {
    const allowed = collectAllowedNumbers({ accuracyPct: 42, attempts: 5 });
    expect(findUngroundedNumbers("Your accuracy is 42% over 5 attempts.", allowed)).toEqual([]);
    expect(findUngroundedNumbers("Your accuracy is 88% over 5 attempts.", allowed)).toEqual(["88"]);
  });
});
