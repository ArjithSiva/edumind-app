import { v2 as cloudinary } from "cloudinary";
import { getConfig } from "../../config/index.js";

/**
 * Cloudinary signed direct upload & cleanup helpers (Phase 4, Q23).
 * Gracefully reports `inline-fallback` when env vars are unset.
 */

export const PURPOSE_RULES = {
  avatar: { resourceType: "image", maxBytes: 2 * 1024 * 1024, formats: ["jpg", "jpeg", "png", "webp"] },
  note: { resourceType: "auto", maxBytes: 10 * 1024 * 1024, formats: ["pdf", "jpg", "jpeg", "png", "webp"] },
  doubt_attachment: { resourceType: "image", maxBytes: 3 * 1024 * 1024, formats: ["jpg", "jpeg", "png", "webp"] },
  group_attachment: { resourceType: "image", maxBytes: 3 * 1024 * 1024, formats: ["jpg", "jpeg", "png", "webp"] },
  share_snapshot: { resourceType: "image", maxBytes: 2 * 1024 * 1024, formats: ["png", "jpg", "webp"] },
};

function parseCloudinaryUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== "string") return null;
  try {
    const u = new URL(rawUrl);
    if (u.protocol !== "cloudinary:") return null;
    return {
      cloudName: u.hostname,
      apiKey: decodeURIComponent(u.username),
      apiSecret: decodeURIComponent(u.password),
    };
  } catch {
    return null;
  }
}

export function resolveCloudinaryCreds(env = null) {
  const cfg = env || getConfig();
  if (cfg.CLOUDINARY_CLOUD_NAME && cfg.CLOUDINARY_API_KEY && cfg.CLOUDINARY_API_SECRET) {
    return {
      cloudName: cfg.CLOUDINARY_CLOUD_NAME,
      apiKey: cfg.CLOUDINARY_API_KEY,
      apiSecret: cfg.CLOUDINARY_API_SECRET,
    };
  }
  return parseCloudinaryUrl(cfg.CLOUDINARY_URL);
}

export function isCloudinaryConfigured(env = null) {
  return Boolean(resolveCloudinaryCreds(env));
}

export function getMediaStatus(env = null) {
  const configured = isCloudinaryConfigured(env);
  return {
    mode: configured ? "cloudinary" : "inline-fallback",
    configured,
  };
}

function configureSdk(creds) {
  cloudinary.config({
    cloud_name: creds.cloudName,
    api_key: creds.apiKey,
    api_secret: creds.apiSecret,
    secure: true,
  });
}

export function userFolderPrefix(userId, purpose) {
  return `edumind/${String(userId)}/${purpose}`;
}

export function isOwnedPublicId(userId, publicId) {
  if (!userId || !publicId || typeof publicId !== "string") return false;
  const clean = publicId.trim();
  const safeId = String(userId).replace(/[^a-zA-Z0-9_-]/g, "");
  if (!safeId || safeId !== String(userId)) return false;
  return new RegExp(`^edumind/${safeId}/[a-z_]+/[a-zA-Z0-9_-]+$`).test(clean);
}

export function buildAvatarTransformUrl(cloudName, publicId) {
  return `https://res.cloudinary.com/${encodeURIComponent(cloudName)}/image/upload/c_fill,w_256,h_256,q_auto,f_auto/${publicId}`;
}

/**
 * Generates a short-lived signed direct upload payload scoped to the caller's folder.
 * Never exposes `apiSecret`.
 */
export function signUpload({ userId, purpose, env = null, timestamp = Math.floor(Date.now() / 1000) }) {
  const rule = PURPOSE_RULES[purpose];
  if (!rule) {
    const err = new Error(`Unsupported upload purpose: ${purpose}`);
    err.status = 400;
    throw err;
  }
  const creds = resolveCloudinaryCreds(env);
  if (!creds) {
    const err = new Error("Cloudinary storage is not configured on this server.");
    err.status = 503;
    err.code = "CLOUDINARY_NOT_CONFIGURED";
    throw err;
  }
  const folder = userFolderPrefix(userId, purpose);
  const paramsToSign = {
    folder,
    timestamp,
  };
  const signature = cloudinary.utils.api_sign_request(paramsToSign, creds.apiSecret);
  return {
    cloudName: creds.cloudName,
    apiKey: creds.apiKey,
    timestamp,
    signature,
    folder,
    resourceType: rule.resourceType,
    maxBytes: rule.maxBytes,
    allowedFormats: rule.formats,
  };
}

/**
 * Deletes an asset from Cloudinary. Logs warnings on failure without throwing
 * so database cleanup and account erasure are never blocked by remote errors.
 */
export async function deleteAsset(publicId, resourceType = "image", env = null) {
  if (!publicId) return { ok: false, skipped: true };
  const creds = resolveCloudinaryCreds(env);
  if (!creds) return { ok: false, skipped: true };
  try {
    configureSdk(creds);
    const res = await cloudinary.uploader.destroy(publicId, { resource_type: resourceType });
    return { ok: true, result: res?.result || "unknown" };
  } catch (err) {
    console.warn(`[cloudinary] failed to delete ${publicId}: ${err?.message || err}`);
    return { ok: false, error: err?.message || "delete failed" };
  }
}
