import { Router } from "express";
import { protect } from "../middleware/auth.js";
import { validateBody } from "../middleware/validate.js";
import { focusCompleteSchema } from "@edumind/shared/schemas";
import { User } from "../models/index.js";
import { recordActivity } from "../services/activity.js";

const router = Router();
router.use(protect);

router.post("/complete", validateBody(focusCompleteSchema), async (req, res, next) => {
  try {
    const { minutes, subjectId, topicId, idemKey } = req.body;
    const activity = await recordActivity(req.user, {
      type: "focus_session",
      subjectId,
      topicId,
      durationMs: minutes * 60000,
      timezone: req.headers["x-timezone"] || req.user.timezone,
      idemKey: idemKey || `focus:${req.user._id}:${Date.now()}`,
    });
    if (!activity?.duplicate) {
      await User.updateOne({ _id: req.user._id }, { $inc: { studyMinutes: minutes } });
    }
    res.json({ ok: true, minutesAdded: activity?.duplicate ? 0 : minutes, activity });
  } catch (err) {
    next(err);
  }
});

export default router;
