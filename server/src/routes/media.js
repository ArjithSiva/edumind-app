import { Router } from "express";
import { z } from "zod";
import { protect, denyDemo } from "../middleware/auth.js";
import { validateBody } from "../middleware/validate.js";
import { asyncHandler } from "../middleware/error.js";
import { MediaAsset } from "../models/index.js";
import {
  PURPOSE_RULES,
  signUpload,
  isOwnedPublicId,
  buildAvatarTransformUrl,
  resolveCloudinaryCreds,
  deleteAsset,
  getMediaStatus,
} from "../services/media/cloudinary.js";

const router = Router();
router.use(protect);

const signSchema = z.object({
  purpose: z.enum(Object.keys(PURPOSE_RULES)),
});

const attachAvatarSchema = z.object({
  publicId: z.string().min(1).max(300),
  bytes: z.number().int().min(0).max(5 * 1024 * 1024).optional().default(0),
});

/** GET /api/media/status */
router.get("/status", (_req, res) => {
  res.json(getMediaStatus());
});

/** POST /api/media/sign — generates short-lived direct browser upload signature */
router.post("/sign", denyDemo, validateBody(signSchema), asyncHandler(async (req, res) => {
  const payload = signUpload({ userId: req.user._id, purpose: req.body.purpose });
  res.json(payload);
}));

/** POST /api/media/avatar — attach validated Cloudinary avatar to caller profile */
router.post("/avatar", denyDemo, validateBody(attachAvatarSchema), asyncHandler(async (req, res) => {
  const { publicId, bytes } = req.body;
  if (!isOwnedPublicId(req.user._id, publicId)) {
    return res.status(403).json({ message: "Invalid media publicId for this account." });
  }
  const creds = resolveCloudinaryCreds();
  if (!creds) {
    return res.status(503).json({ code: "CLOUDINARY_NOT_CONFIGURED", message: "Cloudinary is not configured." });
  }

  const prevPublicId = req.user.avatarPublicId;
  const avatarUrl = buildAvatarTransformUrl(creds.cloudName, publicId);

  req.user.avatarUrl = avatarUrl;
  req.user.avatarPublicId = publicId;
  await req.user.save({ validateBeforeSave: false });

  await MediaAsset.findOneAndUpdate(
    { publicId },
    { $set: { userId: req.user._id, resourceType: "image", purpose: "avatar", bytes, url: avatarUrl } },
    { upsert: true, returnDocument: "after" }
  );

  if (prevPublicId && prevPublicId !== publicId) {
    await deleteAsset(prevPublicId, "image");
    await MediaAsset.deleteOne({ userId: req.user._id, publicId: prevPublicId });
  }

  res.json({ avatarUrl, avatarPublicId: publicId });
}));

/** DELETE /api/media/avatar — remove custom avatar and revert to initials */
router.delete("/avatar", denyDemo, asyncHandler(async (req, res) => {
  const prevPublicId = req.user.avatarPublicId;
  req.user.avatarUrl = "";
  req.user.avatarPublicId = "";
  await req.user.save({ validateBeforeSave: false });

  if (prevPublicId) {
    await deleteAsset(prevPublicId, "image");
    await MediaAsset.deleteOne({ userId: req.user._id, publicId: prevPublicId });
  }

  res.json({ avatarUrl: "", avatarPublicId: "" });
}));

export default router;
