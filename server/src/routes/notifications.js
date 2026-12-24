import { Router } from "express";
import mongoose from "mongoose";
import rateLimit from "express-rate-limit";
import { z } from "zod";
import { protect, denyDemoWrites } from "../middleware/auth.js";
import { Notification, PushSubscription } from "../models/index.js";
import { remindDueTasks } from "../services/notify.js";
import {
  isPushConfigured,
  getVapidPublicKey,
  isSafePushEndpoint,
  sendPushToUser,
} from "../services/push.js";
import { createRateLimitStore } from "../services/rateLimitStore.js";

const router = Router();
router.use(protect);

const pushTestLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 5,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => String(req.user?._id || req.ip),
  store: createRateLimitStore({ prefix: "rl:pushtest:", windowMs: 60 * 1000 }),
  message: { message: "Too many test pushes. Wait a minute and try again." },
});

const subscribeSchema = z.object({
  endpoint: z.string().trim().min(1).max(2048).refine(isSafePushEndpoint, {
    message: "Push endpoint must be a valid public HTTPS URL.",
  }),
  keys: z.object({
    p256dh: z.string().trim().min(1).max(512),
    auth: z.string().trim().min(1).max(512),
  }),
});

const unsubscribeSchema = z.object({
  endpoint: z.string().trim().min(1).max(2048).optional(),
});

router.get("/", async (req, res, next) => {
  try {
    const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 20));
    await remindDueTasks(req.user, req.get("x-timezone"));
    const [items, unreadCount] = await Promise.all([
      Notification.find({ userId: req.user._id, dismissedAt: null })
        .sort({ createdAt: -1 })
        .limit(limit)
        .lean(),
      Notification.countDocuments({ userId: req.user._id, dismissedAt: null, read: false }),
    ]);
    res.json({ items, unreadCount });
  } catch (err) {
    next(err);
  }
});

/* ----------------------------------------------------- Web Push (VAPID) */
router.get("/push/config", async (req, res, next) => {
  try {
    const configured = isPushConfigured();
    const subscribedCount = await PushSubscription.countDocuments({ userId: req.user._id });
    res.json({
      configured,
      publicKey: configured ? getVapidPublicKey() : null,
      subscribedCount,
    });
  } catch (err) {
    next(err);
  }
});

router.post("/push/subscribe", denyDemoWrites, async (req, res, next) => {
  try {
    const parsed = subscribeSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        message: parsed.error.issues[0]?.message || "Invalid push subscription.",
      });
    }
    const { endpoint, keys } = parsed.data;
    const userAgent = String(req.get("user-agent") || "").slice(0, 300);
    await PushSubscription.findOneAndUpdate(
      { userId: req.user._id, endpoint },
      {
        $set: {
          userId: req.user._id,
          endpoint,
          keys: { p256dh: keys.p256dh, auth: keys.auth },
          userAgent,
          lastUsedAt: new Date(),
        },
        $setOnInsert: { createdAt: new Date() },
      },
      { upsert: true, returnDocument: "after" }
    );
    const subscribedCount = await PushSubscription.countDocuments({ userId: req.user._id });
    res.json({ ok: true, subscribedCount });
  } catch (err) {
    next(err);
  }
});

router.delete("/push/unsubscribe", denyDemoWrites, async (req, res, next) => {
  try {
    const parsed = unsubscribeSchema.safeParse(req.body || {});
    if (!parsed.success) {
      return res.status(400).json({ message: "Invalid unsubscribe request." });
    }
    const filter = { userId: req.user._id };
    if (parsed.data.endpoint) filter.endpoint = parsed.data.endpoint;
    const result = await PushSubscription.deleteMany(filter);
    const subscribedCount = await PushSubscription.countDocuments({ userId: req.user._id });
    res.json({ ok: true, removed: result.deletedCount ?? 0, subscribedCount });
  } catch (err) {
    next(err);
  }
});

router.post("/push/test", denyDemoWrites, pushTestLimiter, async (req, res, next) => {
  try {
    if (!isPushConfigured()) {
      return res.status(503).json({
        message: "Push notifications are not configured on this server yet (missing VAPID keys).",
      });
    }
    const result = await sendPushToUser(req.user._id, {
      title: "EduMind AI",
      body: "Push notifications are working on this device.",
      url: "/settings",
      tag: "edumind:test",
    });
    res.json({ sent: result.sent, removed: result.removed });
  } catch (err) {
    next(err);
  }
});

/* ----------------------------------------------------- Bell notifications */
router.post("/read-all", async (req, res, next) => {
  try {
    await Notification.updateMany(
      { userId: req.user._id, dismissedAt: null, read: false },
      { $set: { read: true } }
    );
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

router.delete("/", denyDemoWrites, async (req, res, next) => {
  try {
    const result = await Notification.updateMany(
      { userId: req.user._id, dismissedAt: null },
      { $set: { dismissedAt: new Date(), read: true } }
    );
    res.json({ ok: true, deletedCount: result.modifiedCount ?? 0 });
  } catch (err) {
    next(err);
  }
});

router.post("/:id/read", async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: "Invalid notification ID" });
    }
    const doc = await Notification.findOneAndUpdate(
      { _id: req.params.id, userId: req.user._id, dismissedAt: null },
      { $set: { read: true } },
      { returnDocument: "after" }
    ).lean();
    if (!doc) return res.status(404).json({ message: "Notification not found" });
    res.json(doc);
  } catch (err) {
    next(err);
  }
});

router.delete("/:id", denyDemoWrites, async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: "Invalid notification ID" });
    }
    const dismissed = await Notification.findOneAndUpdate(
      { _id: req.params.id, userId: req.user._id, dismissedAt: null },
      { $set: { dismissedAt: new Date(), read: true } },
      { returnDocument: "after" }
    ).lean();
    if (!dismissed) return res.status(404).json({ message: "Notification not found" });
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

export default router;
