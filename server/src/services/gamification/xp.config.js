/**
 * Server-only XP, level curve, ISO weekKey (UTC), daily caps, and cosmetic rewards (Phase 6A.1, 6A.2, 6A.6, 6A.7).
 */

export const XP_RULES = {
  login: { base: 5, dailyCap: 5, label: "Daily sign-in" },
  tutor_ask: { base: 10, dailyCap: 50, label: "AI Tutor question" },
  quiz_submit: { base: 20, perCorrect: 3, highScoreBonus: 15, dailyCap: 150, label: "Quiz completed" },
  task_complete: { base: 15, dailyCap: 90, label: "Study task completed" },
  assignment_submit: { base: 30, dailyCap: 90, label: "Assignment submitted" },
  doubt_post: { base: 10, dailyCap: 40, label: "Doubt posted" },
  focus_session: { base: 20, dailyCap: 80, label: "Focus block completed" },
  flashcard_review: { base: 4, dailyCap: 60, label: "Flashcard reviewed" },
};

// Outlier rule (6A.7): ignore XP above this threshold in a single hour
export const HOURLY_XP_OUTLIER_CAP = 300;

export const COSMETIC_TITLES = [
  { id: "", label: "None", minLevel: 1 },
  { id: "Apprentice", label: "Apprentice", minLevel: 2 },
  { id: "Scholar", label: "Scholar", minLevel: 4 },
  { id: "Consistent", label: "Consistent", minLevel: 6 },
  { id: "Strategist", label: "Strategist", minLevel: 8 },
  { id: "Polymath", label: "Polymath", minLevel: 12 },
];

export const COSMETIC_FRAMES = [
  { id: "none", label: "Default", minLevel: 1 },
  { id: "cobalt", label: "Cobalt Ring", minLevel: 2 },
  { id: "violet", label: "Violet Glow", minLevel: 5 },
  { id: "emerald", label: "Emerald Crest", minLevel: 8 },
  { id: "gold", label: "Gold Laurel", minLevel: 12 },
];

/**
 * ISO 8601 week key in UTC (e.g. "2026-W51").
 * Used so weekly leaderboards roll over cleanly without a cron job (6A.2).
 */
export function getIsoWeekKey(date = new Date()) {
  const dt = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  const dayNum = dt.getUTCDay() || 7;
  dt.setUTCDate(dt.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(dt.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil((((dt - yearStart) / 86400000) + 1) / 7);
  return `${dt.getUTCFullYear()}-W${String(weekNo).padStart(2, "0")}`;
}

/**
 * Total cumulative XP needed to reach `level` (level 1 = 0 XP).
 */
export function xpForLevel(level) {
  const lvl = Math.max(1, Math.floor(level));
  if (lvl === 1) return 0;
  return Math.round(50 * Math.pow(lvl - 1, 1.55));
}

export function levelFromXp(xp = 0) {
  const safeXp = Math.max(0, Number(xp) || 0);
  let lvl = 1;
  while (xpForLevel(lvl + 1) <= safeXp && lvl < 100) {
    lvl++;
  }
  return lvl;
}

export function xpProgress(xp = 0) {
  const safeXp = Math.max(0, Number(xp) || 0);
  const level = levelFromXp(safeXp);
  const currentFloor = xpForLevel(level);
  const nextFloor = xpForLevel(level + 1);
  const span = Math.max(1, nextFloor - currentFloor);
  return {
    xp: safeXp,
    level,
    currentFloor,
    nextLevelXp: nextFloor,
    progressPct: Math.min(100, Math.round(((safeXp - currentFloor) / span) * 100)),
  };
}

/**
 * Computes raw XP for a server-verified event before daily/hourly caps.
 */
export function computeRawEventXp(event = {}) {
  const rule = XP_RULES[event.type];
  if (!rule) return 0;

  if (event.type === "quiz_submit") {
    const correctCount = Math.max(0, Number(event.correctCount) || 0);
    const score = Number(event.score) || 0;
    const bonus = score >= 80 ? rule.highScoreBonus : 0;
    return rule.base + correctCount * rule.perCorrect + bonus;
  }

  return rule.base;
}

/**
 * Applies per-source daily cap and hourly outlier cap.
 */
export function applyXpCaps({ type, rawXp, earnedTodayForType = 0, earnedLastHour = 0 }) {
  const rule = XP_RULES[type];
  if (!rule || rawXp <= 0) return { awarded: 0, capped: false, outlier: false };

  if (earnedLastHour >= HOURLY_XP_OUTLIER_CAP) {
    return { awarded: 0, capped: true, outlier: true };
  }

  const dailyRemaining = Math.max(0, rule.dailyCap - earnedTodayForType);
  const hourlyRemaining = Math.max(0, HOURLY_XP_OUTLIER_CAP - earnedLastHour);
  const awarded = Math.max(0, Math.min(rawXp, dailyRemaining, hourlyRemaining));

  return {
    awarded,
    capped: awarded < rawXp,
    outlier: false,
  };
}
