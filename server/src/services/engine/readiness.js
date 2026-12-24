import { computeTopicMastery, DEFAULT_HALF_LIFE_DAYS } from "./mastery.js";

/**
 * Pure Exam Readiness Score & backward exam scheduler (Phase 5B.7 & 5B.8).
 * Transparent formula, confidence band, cold-start state, and deterministic
 * spaced-repetition backward planner.
 */

export const MIN_READINESS_ATTEMPTS = 3;

export function computeReadiness({
  subjectId = "general",
  syllabusTopics = [],
  masteryDocs = [],
  weightsMap = {},
  examDate = null,
  now = new Date(),
  halfLifeDays = DEFAULT_HALF_LIFE_DAYS,
}) {
  const masteryByTopic = new Map();
  for (const doc of masteryDocs) {
    masteryByTopic.set(doc.topicId, computeTopicMastery(doc, { now, halfLifeDays }));
  }

  // Combine explicit syllabus topics with any tracked topics for the subject
  const topicIds = new Set(syllabusTopics);
  for (const key of masteryByTopic.keys()) topicIds.add(key);

  const daysLeft = examDate
    ? Math.max(0, Math.ceil((new Date(examDate).getTime() - new Date(now).getTime()) / 86400000))
    : null;

  const pressure =
    daysLeft === null
      ? "none"
      : daysLeft <= 3
      ? "critical"
      : daysLeft <= 10
      ? "high"
      : daysLeft <= 21
      ? "moderate"
      : "low";

  const breakdown = [];
  let weightSum = 0;
  let weightedEffectiveSum = 0;
  let totalAttempts = 0;
  let attemptedTopics = 0;
  let confidenceSum = 0;

  for (const topicId of topicIds) {
    const rawWeight = Number(weightsMap?.[topicId]);
    const weight = Number.isFinite(rawWeight) && rawWeight > 0 ? rawWeight : 1;
    const m = masteryByTopic.get(topicId);

    const attempts = m?.attempts || 0;
    const decayedMastery = m?.decayedMastery || 0;
    const confidence = m?.confidence || 0;
    const effective = decayedMastery * confidence;
    const revisionValue = weight * (1 - effective);

    totalAttempts += attempts;
    if (attempts > 0) attemptedTopics++;
    weightSum += weight;
    weightedEffectiveSum += weight * effective;
    confidenceSum += confidence;

    breakdown.push({
      topicId,
      weight,
      attempts,
      smoothedPct: m?.smoothedPct ?? null,
      decayedMastery: Number(decayedMastery.toFixed(4)),
      confidence: Number(confidence.toFixed(4)),
      effectivePct: Math.round(effective * 100),
      revisionValue: Number(revisionValue.toFixed(4)),
      status: m?.status || "insufficient",
    });
  }

  const totalTopics = Math.max(1, topicIds.size);
  const coverage = Number((attemptedTopics / totalTopics).toFixed(4));

  if (totalAttempts < MIN_READINESS_ATTEMPTS || attemptedTopics === 0 || weightSum === 0) {
    return {
      subjectId,
      status: "insufficient_data",
      score: null,
      coverage,
      confidenceBand: null,
      daysLeft,
      pressure,
      topRevisionTopics: breakdown.slice(0, 5),
      breakdown,
      formula: "readiness = 100 * sum(weight * decayedMastery * confidence) / sum(weight)",
    };
  }

  const score = Math.round(100 * (weightedEffectiveSum / weightSum));
  const avgConfidence = confidenceSum / totalTopics;
  const uncertainty = Math.min(25, Math.max(4, Math.round(25 * (1 - avgConfidence * (0.5 + 0.5 * coverage)))));
  const confidenceBand = {
    low: Math.max(0, score - uncertainty),
    high: Math.min(100, score + uncertainty),
  };

  const topRevisionTopics = [...breakdown]
    .sort((a, b) => b.revisionValue - a.revisionValue)
    .slice(0, 5);

  return {
    subjectId,
    status: "ok",
    score,
    coverage,
    confidenceBand,
    daysLeft,
    pressure,
    topRevisionTopics,
    breakdown,
    formula: "readiness = 100 * sum(weight * decayedMastery * confidence) / sum(weight)",
  };
}

/**
 * Deterministic backward exam scheduler (Phase 5B.8):
 * - Day -1: light review / rest day
 * - Day -3 (if daysLeft >= 4): full timed mock
 * - Weakest topics scheduled first with spaced repeats at +1 / +3 / +7 days
 */
export function buildBackwardExamPlan({
  subjectId = "general",
  subjectName = "Exam Prep",
  examDate,
  now = new Date(),
  syllabusTopics = [],
  masteryDocs = [],
  weightsMap = {},
}) {
  const start = new Date(now);
  start.setHours(9, 0, 0, 0);
  const exam = new Date(examDate);
  exam.setHours(9, 0, 0, 0);

  const daysLeft = Math.max(1, Math.ceil((exam.getTime() - start.getTime()) / 86400000));
  const readiness = computeReadiness({ subjectId, syllabusTopics, masteryDocs, weightsMap, examDate: exam, now: start });

  const rankedTopics = [...readiness.breakdown].sort((a, b) => b.revisionValue - a.revisionValue);
  const tasks = [];

  const addDayOffset = (offsetDays) => {
    const dt = new Date(start.getTime() + offsetDays * 86400000);
    return dt;
  };

  // Day -1: light review
  if (daysLeft >= 2) {
    tasks.push({
      title: `${subjectName}: Light formula & key-notes review (rest well)`,
      subject: subjectName,
      topic: rankedTopics[0]?.topicId || subjectName,
      scheduledFor: addDayOffset(daysLeft - 1),
      durationMinutes: 30,
      priority: 2,
      autoScheduled: true,
      kind: "light_review",
      note: "Day before exam: keep it light and consolidate key takeaways.",
    });
  }

  // Day -3: full mock
  if (daysLeft >= 4) {
    tasks.push({
      title: `${subjectName}: Full timed mock practice`,
      subject: subjectName,
      topic: subjectName,
      scheduledFor: addDayOffset(daysLeft - 3),
      durationMinutes: 60,
      priority: 1,
      autoScheduled: true,
      kind: "full_mock",
      note: "Simulate exam timing and review every missed question.",
    });
  }

  // Schedule weakest topics with spaced repeats (+0/+1/+3/+7 capped before examDay - 1)
  const maxStudyOffset = Math.max(0, daysLeft - 2);
  const repeatOffsets = [0, 1, 3, 7];
  const topTopics = rankedTopics.slice(0, 5);

  topTopics.forEach((t, idx) => {
    const baseOffset = Math.min(maxStudyOffset, idx);
    for (const r of repeatOffsets) {
      const targetOffset = baseOffset + r;
      if (targetOffset > maxStudyOffset) continue;
      // Avoid stacking too many repeats on Day -3 mock day if possible
      if (daysLeft >= 4 && targetOffset === daysLeft - 3 && r > 0) continue;

      tasks.push({
        title: r === 0 ? `Deep revision: ${t.topicId}` : `Spaced repeat (+${r}d): ${t.topicId}`,
        subject: subjectName,
        topic: t.topicId,
        scheduledFor: addDayOffset(targetOffset),
        durationMinutes: r === 0 ? 45 : 25,
        priority: idx < 2 ? 1 : 2,
        autoScheduled: true,
        kind: r === 0 ? "deep_revision" : "spaced_repeat",
        note: `Prioritized by readiness impact (weight ${t.weight}).`,
      });
    }
  });

  tasks.sort((a, b) => a.scheduledFor.getTime() - b.scheduledFor.getTime() || a.priority - b.priority);
  return { daysLeft, readiness, tasks };
}
