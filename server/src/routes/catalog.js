import { Router } from "express";
import { CATALOG } from "@edumind/shared/catalog";

const router = Router();

/** GET /api/catalog — public course catalog (streams -> programmes -> subjects -> topics) */
router.get("/", (_req, res) => {
  res.json(CATALOG);
});

export default router;
