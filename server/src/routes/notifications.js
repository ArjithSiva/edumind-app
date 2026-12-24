import { Router } from "express";
import mongoose from "mongoose";
import { protect, denyDemoWrites } from "../middleware/auth.js";
import { Notification } from "../models/index.js";
import { remindDueTasks } from "../services/notify.js";

const router = Router();
router.use(protect);

router.get("/", async (req, res, next) => {
  try {
    const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 20));
    await remindDueTasks(req.user, req.get("x-timezone"));
    const [items, unreadCount] = await Promise.all([
      Notification.find({ userId: req.user._id }).sort({ createdAt: -1 }).limit(limit).lean(),
      Notification.countDocuments({ userId: req.user._id, read: false }),
    ]);
    res.json({ items, unreadCount });
  } catch (err) {
    next(err);
  }
});

router.post("/read-all", async (req, res, next) => {
  try {
    await Notification.updateMany({ userId: req.user._id, read: false }, { $set: { read: true } });
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

router.delete("/", denyDemoWrites, async (req, res, next) => {
  try {
    const result = await Notification.deleteMany({ userId: req.user._id });
    res.json({ ok: true, deletedCount: result.deletedCount ?? 0 });
  } catch (err) {
    next(err);
  }
});

router.post("/:id/read", async (req, res, next) => {
  try {
    const doc = await Notification.findOneAndUpdate(
      { _id: req.params.id, userId: req.user._id },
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
    const deleted = await Notification.findOneAndDelete({
      _id: req.params.id,
      userId: req.user._id,
    }).lean();
    if (!deleted) return res.status(404).json({ message: "Notification not found" });
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

export default router;
