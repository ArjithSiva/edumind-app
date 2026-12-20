import { Router } from "express";
import { CATALOG } from "@edumind/shared/catalog";
import { getCacheStore } from "../services/cacheStore.js";

const router = Router();
const ONE_DAY = 86400;

/** GET /api/catalog — public course catalog (streams -> programmes -> subjects -> topics) */
router.get("/", async (_req, res) => {
  const cache = getCacheStore();
  const cached = await cache.get("catalog:v1");
  if (cached) return res.json(cached);
  await cache.set("catalog:v1", CATALOG, ONE_DAY);
  res.json(CATALOG);
});

export default router;
