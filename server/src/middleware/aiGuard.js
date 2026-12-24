import rateLimit from "express-rate-limit";
import { quotaStore } from "../services/quota.js";
import { createRateLimitStore } from "../services/rateLimitStore.js";
import { asyncHandler } from "./error.js";

const perMinMax = Number(process.env.AI_RATE_LIMIT_PER_MIN) || 60;
const dailyUserLimit = Number(process.env.AI_DAILY_USER_LIMIT) || 500;
const dailyDemoLimit = Number(process.env.AI_DAILY_DEMO_LIMIT) || 100;

/**
 * Per-minute AI rate limiter keyed strictly on authenticated user._id
 * (never on client-supplied headers). Must be mounted AFTER `protect`.
 * Backed by Upstash Redis when configured, else MongoDB atomic buckets.
 */
export const aiRateLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: perMinMax,
  standardHeaders: true,
  legacyHeaders: false,
  store: createRateLimitStore({ prefix: "rl:ai:", windowMs: 60 * 1000 }),
  keyGenerator: (req) => (req.user?._id ? String(req.user._id) : req.ip),
  message: {
    code: "RATE_LIMITED",
    message: "You're sending AI requests too quickly. Please wait a minute and try again.",
  },
});

/**
 * Per-user daily AI quota backed by QuotaStore (Mongo-atomic).
 * Must be mounted AFTER `protect`.
 */
export const aiDailyQuota = asyncHandler(async (req, res, next) => {
  if (!req.user?._id) return next();
  const limit = req.user.isDemo ? dailyDemoLimit : dailyUserLimit;
  const day = new Date().toISOString().slice(0, 10); // UTC YYYY-MM-DD
  const result = await quotaStore.consume(req.user._id, day, limit);
  res.setHeader("X-AI-Quota-Limit", String(result.limit));
  res.setHeader("X-AI-Quota-Remaining", String(result.remaining));
  if (!result.allowed) {
    return res.status(429).json({
      code: "DAILY_QUOTA_EXCEEDED",
      message: `Daily AI limit reached (${result.limit} requests/day). Come back tomorrow!`,
    });
  }
  next();
});
