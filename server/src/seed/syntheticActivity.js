/**
 * Deterministic synthetic-activity generator.
 * Reused by `seed.js` (Phase 0), Phase 5B Learning Engine tests, and k6/load fixtures.
 */

function createRng(seed) {
  let state = (seed >>> 0) || 1;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 0x100000000;
  };
}

/**
 * Generates `weeks` (default 8 = 56 days) of deterministic quiz attempts and
 * completed study tasks for a learner profile.
 */
export function generateSyntheticActivity({
  seed = 1,
  subjects = ["General"],
  weeks = 8,
  activeDaysTarget = 32,
  now = new Date(),
}) {
  const rand = createRng(seed);
  const totalDays = weeks * 7;
  const attempts = [];
  const tasks = [];
  let studyMinutes = 0;

  // Pick which days in [0..totalDays-1] are active, biased toward recent days
  const activeDaySet = new Set();
  for (let d = 0; d < totalDays; d++) {
    const recencyWeight = 0.35 + 0.45 * (1 - d / totalDays);
    if (rand() < recencyWeight && activeDaySet.size < activeDaysTarget) {
      activeDaySet.add(d);
    }
  }
  // Ensure at least a few recent days are active
  activeDaySet.add(0);

  for (let daysAgo = totalDays - 1; daysAgo >= 0; daysAgo--) {
    if (!activeDaySet.has(daysAgo)) continue;

    const ts = new Date(now.getTime() - daysAgo * 864e5);
    const subject = subjects[Math.floor(rand() * subjects.length)] || subjects[0];
    const durationMinutes = 25 + Math.floor(rand() * 45);
    studyMinutes += durationMinutes;

    tasks.push({
      title: `${subject} — practice & review`,
      subject,
      topic: subject,
      scheduledFor: ts,
      durationMinutes,
      priority: (daysAgo % 3) + 1,
      completed: true,
      completedAt: ts,
      autoScheduled: daysAgo % 4 === 0,
      note: "Synthetic 8-week study session",
    });

    // ~65% of active days also include a quiz attempt
    if (rand() < 0.65) {
      const total = 10;
      // Slight upward improvement trend over the 8 weeks
      const progressBoost = Math.round(((totalDays - daysAgo) / totalDays) * 2);
      const score = Math.min(total, Math.max(3, 4 + Math.floor(rand() * 5) + progressBoost));
      attempts.push({
        subject,
        topic: `${subject} — Core Concepts`,
        score,
        total,
        percentage: Math.round((score / total) * 100),
        durationSeconds: 150 + Math.floor(rand() * 240),
        daysAgo,
      });
    }
  }

  return { attempts, tasks, studyMinutes };
}
