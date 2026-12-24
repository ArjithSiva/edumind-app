import { Router } from "express";
import { protect } from "../middleware/auth.js";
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

export default router;
