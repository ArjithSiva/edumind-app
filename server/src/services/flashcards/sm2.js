/**
 * Pure SM-2 spaced-repetition calculation (Phase 7.2).
 * quality: 0 (Again) .. 5 (Easy)
 */
export function computeSm2({ ease = 2.5, interval = 0, repetitions = 0 }, quality, now = new Date()) {
  const q = Math.max(0, Math.min(5, Math.round(Number(quality) || 0)));
  let nextReps = Number(repetitions) || 0;
  let nextInterval = Number(interval) || 0;
  let nextEase = Number(ease) || 2.5;

  if (q < 3) {
    nextReps = 0;
    nextInterval = 1;
  } else {
    if (nextReps === 0) nextInterval = 1;
    else if (nextReps === 1) nextInterval = 6;
    else nextInterval = Math.round(nextInterval * nextEase);
    nextReps += 1;
  }

  nextEase = nextEase + (0.1 - (5 - q) * (0.08 + (5 - q) * 0.02));
  if (nextEase < 1.3) nextEase = 1.3;
  nextEase = Math.round(nextEase * 100) / 100;

  const dueAt = new Date(now.getTime() + nextInterval * 86400000);
  return {
    ease: nextEase,
    interval: nextInterval,
    repetitions: nextReps,
    dueAt,
  };
}
