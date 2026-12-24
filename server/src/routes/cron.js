import crypto from "node:crypto";
import { Router } from "express";
import { User } from "../models/index.js";
import { remindDueTasks, remindStreakSaver } from "../services/notify.js";
import { cleanupExpiredDemoUsers } from "../services/demoSession.js";
import { logger } from "../lib/logger.js";

const router = Router();

export function extractCronToken(req) {
  const auth = req.get("authorization") || "";
  if (auth.toLowerCase().startsWith("bearer ")) {
    return auth.slice(7).trim();
  }
  return (req.get("x-cron-secret") || "").trim();
}

export function isValidCronSecret(provided, expected) {
  if (!expected || !provided) return false;
  const a = Buffer.from(String(provided), "utf8");
  const b = Buffer.from(String(expected), "utf8");
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

async function handleDailyCron(req, res, next) {
  try {
    const secret = (process.env.CRON_SECRET || "").trim();
    if (!secret) {
      return res.status(503).json({ message: "CRON_SECRET is not configured on this server." });
    }
    const provided = extractCronToken(req);
    if (!isValidCronSecret(provided, secret)) {
      return res.status(401).json({ message: "Unauthorized cron request." });
    }

    const activeUsers = await User.find({
      isDemo: { $ne: true },
    })
      .select("_id timezone streak lastActiveDay isDemo pushPrefs")
      .limit(500)
      .lean();

    let dueChecked = 0;
    let streakSent = 0;
    for (const u of activeUsers) {
      await remindDueTasks(u, u.timezone);
      dueChecked += 1;
      const sent = await remindStreakSaver(u);
      if (sent) streakSent += 1;
    }

    const demoCleaned = await cleanupExpiredDemoUsers({ force: true });
    logger.info({ dueChecked, streakSent, demoCleaned }, "daily cron completed");
    res.json({ ok: true, dueChecked, streakSent, demoCleaned });
  } catch (err) {
    next(err);
  }
}

router.get("/daily", handleDailyCron);
router.post("/daily", handleDailyCron);

export default router;
