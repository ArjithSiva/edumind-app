import { Router } from "express";
import { Job } from "../models/index.js";
import { protect } from "../middleware/auth.js";
import { asyncHandler } from "../middleware/error.js";

const router = Router();
router.use(protect);

/** GET /api/jobs/:id — poll background job status */
router.get("/:id", asyncHandler(async (req, res) => {
  const job = await Job.findOne({ _id: req.params.id, userId: req.user._id }).lean();
  if (!job) return res.status(404).json({ message: "Job not found" });
  res.json({ job });
}));

export default router;
