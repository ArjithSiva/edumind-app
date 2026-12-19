import { computeTopicMastery } from "./mastery.js";
import { toLocalDay, normalizeTimezone } from "../activity.js";

/**
 * Pure Learning Behaviour Analyzer (Phase 5B.4 & 5B.5).
 * Computes speed, improvement, consistency, best study window, drop-off,
 * and deterministic rule-based "do this next" actions.
 */

function median(values) {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0
    ? (sorted[mid - 1] + sorted[mid]) / 2
    : sorted[mid];
}

/**
 * Computes median seconds per quiz/event vs the learner's own baseline.
 */
export function computeSpeedStats(events = [], { now = new Date() } = {}) {
  const timed = events
    .filter((e) => e.type === "quiz_submit" && Number(e.durationMs) > 0)
    .map((e) => ({
      seconds: Number(e.durationMs) / 1000,
      ts: new Date(e.ts).getTime(),
    }))
    .filter((e) => Number.isFinite(e.ts));

  if (timed.length < 2) {
    return {
      status: "insufficient",
      baselineMedianSec: null,
      recentMedianSec: null,
      deltaPct: null,
      sampleCount: timed.length,
    };
  }

  const baselineMedian = median(timed.map((t) => t.seconds));
  const sevenDaysAgo = new Date(now).getTime() - 7 * 86400000;
  const recent = timed.filter((t) => t.ts >= sevenDaysAgo);
  const recentMedian = recent.length >= 1 ? median(recent.map((t) => t.seconds)) : baselineMedian;

  const deltaPct = baselineMedian > 0
    ? Math.round(((recentMedian - baselineMedian) / baselineMedian) * 100)
    : 0;

  let status = "steady";
  if (deltaPct <= -10) status = "faster";
  else if (deltaPct >= 10) status = "slower";

  return {
    status,
    baselineMedianSec: Math.round(baselineMedian),
    recentMedianSec: Math.round(recentMedian),
    deltaPct,
    sampleCount: timed.length,
  };
}

/**
 * Computes mastery/score improvement per study hour from earlier vs recent quiz events.
 */
export function computeImprovement(rollups = [], events = []) {
  const quizzes = events
    .filter((e) => e.type === "quiz_submit" && typeof e.score === "number")
    .sort((a, b) => new Date(a.ts).getTime() - new Date(b.ts).getTime());

  const totalMinutes = rollups.reduce((sum, r) => sum + (Number(r.minutes) || 0), 0);
  const totalHours = Number((totalMinutes / 60).toFixed(2));

  if (quizzes.length < 4 || totalHours < 0.25) {
    return {
      status: "insufficient",
      deltaScorePct: null,
      perStudyHourPct: null,
      totalStudyHours: totalHours,
    };
  }

  const mid = Math.floor(quizzes.length / 2);
  const earlierAvg = quizzes.slice(0, mid).reduce((s, e) => s + e.score, 0) / mid;
  const recentAvg = quizzes.slice(mid).reduce((s, e) => s + e.score, 0) / (quizzes.length - mid);
  const deltaScorePct = Math.round(recentAvg - earlierAvg);
  const perStudyHourPct = Number((deltaScorePct / totalHours).toFixed(1));

  return {
    status: deltaScorePct >= 3 ? "improving" : deltaScorePct <= -3 ? "declining" : "steady",
    deltaScorePct,
    perStudyHourPct,
    totalStudyHours: totalHours,
  };
}

/**
 * Computes consistency over the last `windowDays` (default 14), longest gap,
 * and drop-off detection.
 */
export function computeConsistency(
  rollups = [],
  { now = new Date(), timezone = "UTC", windowDays = 14, dropOffThresholdDays = 3 } = {}
) {
  const tz = normalizeTimezone(timezone);
  const activeDaysSet = new Set(
    rollups
      .filter((r) => (r.minutes || 0) > 0 || (r.questions || 0) > 0)
      .map((r) => r.localDay)
  );

  const windowDaysList = [];
  for (let i = 0; i < windowDays; i++) {
    const dt = new Date(new Date(now).getTime() - i * 86400000);
    windowDaysList.push(toLocalDay(dt, tz));
  }

  let activeInWindow = 0;
  let longestGapDays = 0;
  let currentGap = 0;
  let daysSinceLastActive = null;

  for (let i = 0; i < windowDaysList.length; i++) {
    const day = windowDaysList[i];
    if (activeDaysSet.has(day)) {
      activeInWindow++;
      if (daysSinceLastActive === null) daysSinceLastActive = i;
      longestGapDays = Math.max(longestGapDays, currentGap);
      currentGap = 0;
    } else {
      currentGap++;
    }
  }
  longestGapDays = Math.max(longestGapDays, currentGap);

  const regularityPct = Math.round((activeInWindow / windowDays) * 100);
  const dropOff = daysSinceLastActive === null
    ? activeDaysSet.size > 0
    : daysSinceLastActive >= dropOffThresholdDays;

  return {
    windowDays,
    activeDays: activeInWindow,
    regularityPct,
    longestGapDays,
    daysSinceLastActive,
    dropOff,
  };
}

/**
 * Builds a 24-hour histogram in the learner's timezone and identifies the peak window.
 */
export function computeBestStudyWindow(events = [], timezone = "UTC") {
  const tz = normalizeTimezone(timezone);
  const histogram = new Array(24).fill(0);
  let validCount = 0;

  const fmt = new Intl.DateTimeFormat("en-US", {
    timeZone: tz,
    hour: "numeric",
    hour12: false,
  });

  for (const ev of events) {
    if (!ev.ts) continue;
    const dt = new Date(ev.ts);
    if (!Number.isFinite(dt.getTime())) continue;
    const hourRaw = Number(fmt.format(dt));
    const hour = Number.isFinite(hourRaw) ? hourRaw % 24 : 0;
    histogram[hour]++;
    validCount++;
  }

  if (validCount < 3) {
    return { status: "insufficient", peakHour: null, windowLabel: null, histogram };
  }

  let peakHour = 0;
  for (let h = 1; h < 24; h++) {
    if (histogram[h] > histogram[peakHour]) peakHour = h;
  }

  const endHour = (peakHour + 2) % 24;
  const pad = (h) => `${String(h).padStart(2, "0")}:00`;
  return {
    status: "ok",
    peakHour,
    windowLabel: `${pad(peakHour)}–${pad(endHour)}`,
    histogram,
  };
}

/**
 * Deterministic rule-based "do this next" recommendations (no AI).
 */
export function buildNextActions({ topics = [], consistency, speed }) {
  const actions = [];
  const weak = topics.filter((t) => t.status === "weak").sort((a, b) => a.smoothedAccuracy - b.smoothedAccuracy);
  const insufficient = topics.filter((t) => t.status === "insufficient");

  for (const t of weak.slice(0, 2)) {
    actions.push({
      kind: "revise_topic",
      title: `Revise ${t.topicId}`,
      reason: `Smoothed accuracy is ${t.smoothedPct}% across ${t.attempts} attempts.`,
      subjectId: t.subjectId,
      topicId: t.topicId,
    });
  }

  if (consistency?.dropOff) {
    actions.push({
      kind: "short_session",
      title: "Start a 15-minute warm-up session",
      reason: consistency.daysSinceLastActive !== null
        ? `No study activity recorded in the last ${consistency.daysSinceLastActive} days.`
        : "Build momentum with a short daily block.",
      subjectId: weak[0]?.subjectId || "general",
      topicId: weak[0]?.topicId || null,
    });
  }

  if (insufficient.length > 0 && actions.length < 3) {
    const t = insufficient[0];
    actions.push({
      kind: "practice_quiz",
      title: `Take a quick quiz on ${t.topicId}`,
      reason: `Only ${t.attempts} attempt(s) so far — 3+ attempts unlock mastery tracking.`,
      subjectId: t.subjectId,
      topicId: t.topicId,
    });
  }

  if (speed?.status === "slower" && actions.length < 3) {
    actions.push({
      kind: "timed_drill",
      title: "Try a shorter timed quiz",
      reason: `Recent pace is ${speed.deltaPct}% slower than your baseline (${speed.recentMedianSec}s vs ${speed.baselineMedianSec}s).`,
      subjectId: weak[0]?.subjectId || "general",
      topicId: weak[0]?.topicId || null,
    });
  }

  return actions.slice(0, 4);
}

/**
 * Computes the complete deterministic behaviour summary.
 */
export function computeBehaviourSummary({
  masteries = [],
  rollups = [],
  events = [],
  timezone = "UTC",
  now = new Date(),
}) {
  const topics = masteries.map((m) => computeTopicMastery(m, { now }));
  const weakTopics = topics
    .filter((t) => t.status === "weak")
    .sort((a, b) => a.smoothedAccuracy - b.smoothedAccuracy);
  const strongTopics = topics
    .filter((t) => t.status === "strong")
    .sort((a, b) => b.smoothedAccuracy - a.smoothedAccuracy);
  const okTopics = topics.filter((t) => t.status === "ok");
  const insufficientTopics = topics.filter((t) => t.status === "insufficient");

  const speed = computeSpeedStats(events, { now });
  const improvement = computeImprovement(rollups, events);
  const consistency = computeConsistency(rollups, { now, timezone });
  const bestStudyWindow = computeBestStudyWindow(events, timezone);
  const nextActions = buildNextActions({ topics, consistency, speed });

  const totalAttempts = topics.reduce((s, t) => s + t.attempts, 0);
  const hasEnoughData = totalAttempts >= 3 || rollups.length >= 2;

  return {
    hasEnoughData,
    totalAttempts,
    topics,
    weakTopics,
    strongTopics,
    okTopics,
    insufficientTopics,
    speed,
    improvement,
    consistency,
    bestStudyWindow,
    nextActions,
  };
}
