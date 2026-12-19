import { Router } from "express";
import { protect } from "../middleware/auth.js";
import { asyncHandler } from "../middleware/error.js";
import { getCatalog } from "../services/ai.js";

const router = Router();
router.use(protect);

/** GET /api/models?refresh=1&capability=chat */
router.get("/", asyncHandler(async (req, res) => {
  const forceRefresh = req.query.refresh === "1";
  const capability = req.query.capability ? String(req.query.capability) : null;
  const models = await getCatalog({ forceRefresh, capability });
  res.json({ models });
}));

export default router;
