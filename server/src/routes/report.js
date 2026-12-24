import { Router } from "express";
import { protect, denyDemo } from "../middleware/auth.js";
import { DailyRollup, TopicMastery, UserStats } from "../models/index.js";
import { computeTopicMastery } from "../services/engine/mastery.js";
import { computeConsistency, buildNextActions } from "../services/engine/behaviour.js";
import { toLocalDay, previousDayString as previousDay } from "../services/activity.js";
import { checkCooldown } from "../services/cacheStore.js";
import { sendMail } from "../services/mail/index.js";
import { weeklyReportEmail } from "../services/mail/templates.js";
import { getConfig } from "../config/index.js";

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
    const consistency = computeConsistency(rollups, { timezone: tz });
    const nextActions = buildNextActions({
      topics: computedMastery,
      consistency,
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

router.post("/weekly/email", denyDemo, async (req, res, next) => {
  try {
    const cd = await checkCooldown(`weekly-report:${req.user._id}`, 60);
    if (!cd.allowed) {
      return res.status(429).json({ message: "Please wait a minute before emailing your report again." });
    }
    const tz = req.headers["x-timezone"] || req.user.timezone || "UTC";
    const today = toLocalDay(new Date(), tz);
    const [rollups, stats] = await Promise.all([
      DailyRollup.find({ userId: req.user._id }).sort({ localDay: -1 }).limit(14).lean(),
      UserStats.findOne({ userId: req.user._id }).lean(),
    ]);
    const dayMinus = (n) => { let d = today; for (let i = 0; i < n; i++) d = previousDay(d); return d; };
    const weekStart = dayMinus(6);
    const last7 = rollups.filter((r) => r.localDay >= weekStart && r.localDay <= today);
    const sum = (arr, key) => arr.reduce((acc, r) => acc + (Number(r[key]) || 0), 0);
    const minutes = sum(last7, "minutes");
    const questions = sum(last7, "questions");
    const correct = sum(last7, "correct");
    const xp = sum(last7, "xp");
    const activeDays = last7.filter((r) => (r.minutes || 0) > 0 || (r.questions || 0) > 0).length;
    const accuracy = questions ? Math.round((correct / questions) * 100) : 0;
    const baseUrl = getConfig().CLIENT_URL.split(",")[0].trim().replace(/\/$/, "");
    await sendMail({
      to: req.user.email,
      ...weeklyReportEmail({
        name: req.user.name,
        periodEndDay: today,
        minutes,
        questions,
        accuracy,
        activeDays,
        streak: req.user.streak || 0,
        xp: stats?.weeklyXp ?? xp,
        reportUrl: `${baseUrl}/report`,
      }),
    });
    res.json({ ok: true, message: `Weekly report sent to ${req.user.email}.` });
  } catch (err) {
    res.status(err?.status || 502).json({ code: err?.code || "MAIL_ERROR", message: err?.message || "Could not send weekly report." });
  }
});

export default router;
