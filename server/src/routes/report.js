import { Router } from "express";
import { protect } from "../middleware/auth.js";
import { DailyRollup, TopicMastery, UserStats } from "../models/index.js";
import { computeTopicMastery } from "../services/engine/mastery.js";
import { computeConsistency, recommendNextActions } from "../services/engine/behaviour.js";
import { toLocalDay, previousDayString as previousDay } from "../services/activity.js";

const router = Router();
router.use(protect);

router.get("/weekly", async (req, res, next) => {
  try {
    const tz = req.headers["x-timezone"] || req.user.timezone || "UTC";
    const today = toLocalDay(new Date(), tz);
    const [rollups, masteries, stats] = await Promise.all([
      DailyRollup.find({ userId: req.user._id }).sort({ localDay: -1 }).limit(28).lean(),
      TopicMastery.find({ userId: req.user._id }).lean(),
      UserStats.findOne({ userId: req.user._id }).lean(),
    ]);

    // Rollup rows exist only for active days, so window by calendar day, not by row count.
    const dayMinus = (n) => { let d = today; for (let i = 0; i < n; i++) d = previousDay(d); return d; };
    const weekStart = dayMinus(6);
    const prevStart = dayMinus(13);
    const last7 = rollups.filter((r) => r.localDay >= weekStart && r.localDay <= today);
    const prev7 = rollups.filter((r) => r.localDay >= prevStart && r.localDay < weekStart);
    const sum = (arr, key) => arr.reduce((acc, r) => acc + (Number(r[key]) || 0), 0);

    const thisWeek = {
      minutes: sum(last7, "minutes"),
      questions: sum(last7, "questions"),
      correct: sum(last7, "correct"),
      xp: sum(last7, "xp"),
      activeDays: last7.filter((r) => (r.minutes || 0) > 0 || (r.questions || 0) > 0).length,
    };
    const prevWeek = {
      minutes: sum(prev7, "minutes"),
      questions: sum(prev7, "questions"),
      correct: sum(prev7, "correct"),
      xp: sum(prev7, "xp"),
      activeDays: prev7.filter((r) => (r.minutes || 0) > 0 || (r.questions || 0) > 0).length,
    };

    const computedMastery = masteries.map((m) => ({
      ...m,
      ...computeTopicMastery(m),
    }));
    const weakTopics = computedMastery.filter((m) => m.status === "weak").slice(0, 5);
    const strongTopics = computedMastery.filter((m) => m.status === "strong").slice(0, 5);
    const consistency = computeConsistency(rollups, today);
    const nextActions = recommendNextActions({
      weakTopics,
      consistency,
      dropOffDays: consistency.daysSinceLastActive || 0,
    });

    res.json({
      generatedAt: new Date().toISOString(),
      periodEndDay: today,
      streak: req.user.streak || 0,
      longestStreak: stats?.longestStreak || req.user.longestStreak || 0,
      level: stats?.level || 1,
      xp: stats?.xp || 0,
      thisWeek,
      prevWeek,
      weakTopics,
      strongTopics,
      nextActions,
      dailyBreakdown: last7.reverse(),
    });
  } catch (err) {
    next(err);
  }
});

export default router;
