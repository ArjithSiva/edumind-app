/**
 * Pure mastery math for the Learning Engine (Phase 5B.3).
 * No DB calls, no AI calls — deterministic and unit-tested.
 */

export const DEFAULT_HALF_LIFE_DAYS = 14;
export const MIN_ATTEMPTS_FOR_STATUS = 3;

/**
 * Laplace-smoothed accuracy: (correct + 1) / (attempts + 2).
 */
export function smoothedAccuracy(correct = 0, attempts = 0) {
  const safeAttempts = Math.max(0, Number(attempts) || 0);
  const safeCorrect = Math.min(safeAttempts, Math.max(0, Number(correct) || 0));
  return (safeCorrect + 1) / (safeAttempts + 2);
}

/**
 * Exponential recency decay with configurable half-life in days.
 */
export function recencyDecay(lastSeenAt, now = new Date(), halfLifeDays = DEFAULT_HALF_LIFE_DAYS) {
  if (!lastSeenAt) return 0;
  const seenMs = new Date(lastSeenAt).getTime();
  const nowMs = new Date(now).getTime();
  if (!Number.isFinite(seenMs) || !Number.isFinite(nowMs)) return 0;
  const daysSince = Math.max(0, (nowMs - seenMs) / 86400000);
  const hl = Math.max(1, Number(halfLifeDays) || DEFAULT_HALF_LIFE_DAYS);
  return Math.pow(0.5, daysSince / hl);
}

/**
 * Confidence scales linearly from 0 to 1 over the first 5 attempts.
 */
export function topicConfidence(attempts = 0) {
  const safeAttempts = Math.max(0, Number(attempts) || 0);
  return Math.min(1, safeAttempts / 5);
}

/**
 * Status bucket:
 * - "insufficient" when attempts < 3
 * - "weak" when smoothed < 0.5
 * - "strong" when smoothed >= 0.8
 * - "ok" otherwise
 */
export function classifyMasteryStatus(smoothed, attempts = 0) {
  if ((Number(attempts) || 0) < MIN_ATTEMPTS_FOR_STATUS) return "insufficient";
  if (smoothed < 0.5) return "weak";
  if (smoothed >= 0.8) return "strong";
  return "ok";
}

/**
 * Computes the full mastery summary for a TopicMastery record.
 */
export function computeTopicMastery(doc, { now = new Date(), halfLifeDays = DEFAULT_HALF_LIFE_DAYS } = {}) {
  const attempts = Math.max(0, Number(doc?.attempts) || 0);
  const correct = Math.min(attempts, Math.max(0, Number(doc?.correct) || 0));
  const smoothed = smoothedAccuracy(correct, attempts);
  const decay = recencyDecay(doc?.lastSeenAt, now, halfLifeDays);
  const confidence = topicConfidence(attempts);
  const decayedMastery = smoothed * decay;
  const status = classifyMasteryStatus(smoothed, attempts);

  return {
    subjectId: doc?.subjectId || "general",
    topicId: doc?.topicId || "general",
    attempts,
    correct,
    rawAccuracy: attempts > 0 ? Math.round((correct / attempts) * 100) : 0,
    smoothedAccuracy: Number(smoothed.toFixed(4)),
    smoothedPct: Math.round(smoothed * 100),
    recencyDecay: Number(decay.toFixed(4)),
    decayedMastery: Number(decayedMastery.toFixed(4)),
    confidence: Number(confidence.toFixed(4)),
    status,
    lastSeenAt: doc?.lastSeenAt || null,
  };
}
