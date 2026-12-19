import { createRequire } from "module";
import { computeTopicMastery } from "../engine/mastery.js";

const require = createRequire(import.meta.url);
export const ROLES = require("../../../../packages/shared/src/roles.json");
export const SKILLS = require("../../../../packages/shared/src/skills.json");

const SKILL_MAP = new Map(SKILLS.map((s) => [s.id, s]));
const ROLE_MAP = new Map(ROLES.map((r) => [r.id, r]));

export function getRoleById(roleId) {
  return ROLE_MAP.get(roleId) || null;
}

/**
 * Infers a 0..3 skill level from TopicMastery documents for a skill's topicIds.
 */
export function inferSkillLevel(skill, masteryDocs = []) {
  const topicSet = new Set(skill.topicIds || []);
  const relevant = masteryDocs.filter((m) => topicSet.has(m.topicId));
  if (!relevant.length) return 0;

  let sum = 0;
  let totalAttempts = 0;
  for (const doc of relevant) {
    const m = computeTopicMastery(doc);
    sum += m.decayedMastery * m.confidence;
    totalAttempts += m.attempts;
  }
  if (totalAttempts < 2) return 0;
  const avg = sum / relevant.length; // 0..1
  return Number((avg * 3).toFixed(2));
}

/**
 * Builds full skill inventory combining self-ratings (0..3) and inferred mastery.
 * Per 7R.2: an inferred value never silently lowers a self-rating.
 */
export function buildSkillInventory({ selfRatings = {}, masteryDocs = [] }) {
  return SKILLS.map((skill) => {
    const hasSelf = selfRatings[skill.id] !== undefined && selfRatings[skill.id] !== null;
    const selfLevel = hasSelf ? Math.max(0, Math.min(3, Number(selfRatings[skill.id]) || 0)) : null;
    const inferredLevel = inferSkillLevel(skill, masteryDocs);
    const effectiveLevel =
      selfLevel !== null ? Math.max(selfLevel, inferredLevel) : inferredLevel;

    return {
      id: skill.id,
      name: skill.name,
      selfLevel: selfLevel ?? 0,
      hasSelfRating: hasSelf,
      inferredLevel,
      effectiveLevel: Number(effectiveLevel.toFixed(2)),
      searchTerms: skill.searchTerms || [skill.name],
    };
  });
}

/**
 * Deterministic gap analysis for a target role (Phase 7R.3):
 * gap = sum(weight * max(0, required - current))
 * matchPct = round(100 * (1 - gap / maxGap))
 */
export function computeRoleGap({ role, inventory = [] }) {
  const invMap = new Map(inventory.map((s) => [s.id, s]));
  let totalGap = 0;
  let maxGap = 0;
  const rankedGaps = [];

  for (const req of role.skills || []) {
    const item = invMap.get(req.skillId);
    const current = item ? item.effectiveLevel : 0;
    const deficit = Math.max(0, req.requiredLevel - current);
    const weightedGap = Number((req.weight * deficit).toFixed(2));
    totalGap += weightedGap;
    maxGap += req.weight * req.requiredLevel;

    const skillMeta = SKILL_MAP.get(req.skillId);
    rankedGaps.push({
      skillId: req.skillId,
      skillName: skillMeta?.name || req.skillId,
      weight: req.weight,
      requiredLevel: req.requiredLevel,
      currentLevel: current,
      deficit: Number(deficit.toFixed(2)),
      weightedGap,
      searchTerms: skillMeta?.searchTerms || [skillMeta?.name || req.skillId],
    });
  }

  rankedGaps.sort((a, b) => b.weightedGap - a.weightedGap);
  const matchPct = maxGap > 0 ? Math.max(0, Math.min(100, Math.round(100 * (1 - totalGap / maxGap)))) : 100;

  return {
    roleId: role.id,
    roleTitle: role.title,
    stream: role.stream,
    summary: role.summary,
    totalGap: Number(totalGap.toFixed(2)),
    matchPct,
    gaps: rankedGaps.filter((g) => g.deficit > 0),
    allSkills: rankedGaps,
  };
}

/**
 * Computes "what changed" diff between two RoadmapVersion snapshots (7R.4).
 */
export function diffRoadmapVersions(prev, curr) {
  if (!prev || !curr) return null;
  const prevGaps = new Map((prev.gapsSnapshot || []).map((g) => [g.skillId, g.deficit]));
  const improved = [];
  const remaining = [];

  for (const g of curr.gapsSnapshot || []) {
    const oldDef = prevGaps.get(g.skillId);
    if (oldDef !== undefined && g.deficit < oldDef) {
      improved.push(g.skillName);
    } else {
      remaining.push(g.skillName);
    }
  }
  return {
    fromVersion: prev.version,
    toVersion: curr.version,
    matchDeltaPct: (curr.matchPct || 0) - (prev.matchPct || 0),
    improvedSkills: improved,
    remainingSkills: remaining,
  };
}
