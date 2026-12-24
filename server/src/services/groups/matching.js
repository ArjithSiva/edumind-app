/**
 * Deterministic Study Partner Matching Engine (Phase 6B.3).
 * 0.40 * subjectOverlap(Jaccard) + 0.25 * examGoalMatch + 0.15 * levelProximity + 0.20 * availabilityOverlap
 */

function jaccard(a = [], b = []) {
  const setA = new Set(a.map((x) => String(x).toLowerCase()));
  const setB = new Set(b.map((x) => String(x).toLowerCase()));
  if (setA.size === 0 && setB.size === 0) return 0;
  let intersection = 0;
  for (const item of setA) {
    if (setB.has(item)) intersection++;
  }
  const union = setA.size + setB.size - intersection;
  return union > 0 ? intersection / union : 0;
}

export function scoreStudyPartnerMatch(me, candidate) {
  const subjectScore = jaccard(me.subjectIds, candidate.subjectIds);
  const examMatch =
    me.examOrGoal &&
    candidate.examOrGoal &&
    me.examOrGoal.toLowerCase() === candidate.examOrGoal.toLowerCase()
      ? 1
      : 0;
  const levelDiff = Math.abs((Number(me.level) || 2) - (Number(candidate.level) || 2));
  const levelProximity = Math.max(0, 1 - levelDiff / 2); // 0 diff -> 1, 1 diff -> 0.5, 2 diff -> 0
  const availabilityScore = jaccard(me.availabilitySlots, candidate.availabilitySlots);

  const weighted =
    0.4 * subjectScore +
    0.25 * examMatch +
    0.15 * levelProximity +
    0.2 * availabilityScore;

  return {
    score: Math.round(weighted * 100),
    breakdown: {
      subjectOverlapPct: Math.round(subjectScore * 100),
      examMatch: Boolean(examMatch),
      levelProximityPct: Math.round(levelProximity * 100),
      availabilityPct: Math.round(availabilityScore * 100),
    },
  };
}
