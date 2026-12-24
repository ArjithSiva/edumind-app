import crypto from "node:crypto";

/**
 * Generates a 32-byte random URL-safe token and its SHA-256 hash.
 * Only `tokenHash` is ever persisted in MongoDB.
 */
export function generateEmailToken() {
  const raw = crypto.randomBytes(32).toString("base64url");
  return { raw, tokenHash: hashEmailToken(raw) };
}

export function hashEmailToken(raw) {
  return crypto.createHash("sha256").update(String(raw || "")).digest("hex");
}
