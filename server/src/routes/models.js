import { Router } from "express";
import { protect } from "../middleware/auth.js";
import { asyncHandler } from "../middleware/error.js";
import { getCatalog } from "../services/ai.js";
import { getCacheStore } from "../services/cacheStore.js";

const router = Router();
router.use(protect);

const ONE_HOUR = 3600;

/** GET /api/models?refresh=1&capability=chat */
router.get("/", asyncHandler(async (req, res) => {
  const forceRefresh = req.query.refresh === "1";
  const capability = req.query.capability ? String(req.query.capability) : null;
  const cache = getCacheStore();
  const key = `models:${capability || "all"}`;

  if (forceRefresh) {
    await cache.del(key);
  } else {
    const cached = await cache.get(key);
    if (Array.isArray(cached) && cached.length > 0) {
      return res.json({ models: cached, cached: true });
    }
  }

  const models = await getCatalog({ forceRefresh, capability });
  await cache.set(key, models, ONE_HOUR);
  res.json({ models });
}));

export default router;
