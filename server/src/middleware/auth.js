import jwt from "jsonwebtoken";
import { User } from "../models/index.js";

export const AUTH_COOKIE_NAME = "edumind_token";

function readCookie(cookieHeader, name) {
  if (!cookieHeader) return null;
  for (const part of cookieHeader.split(";")) {
    const idx = part.indexOf("=");
    if (idx === -1) continue;
    const k = part.slice(0, idx).trim();
    if (k === name) {
      try {
        return decodeURIComponent(part.slice(idx + 1).trim());
      } catch {
        return null;
      }
    }
  }
  return null;
}

export function setAuthCookie(res, token, { sessionOnly = false } = {}) {
  const opts = {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
  };
  if (!sessionOnly) {
    opts.maxAge = 7 * 24 * 60 * 60 * 1000;
  }
  res.cookie(AUTH_COOKIE_NAME, token, opts);
}

export function clearAuthCookie(res) {
  res.clearCookie(AUTH_COOKIE_NAME, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
  });
}

export async function protect(req, res, next) {
  const header = req.headers.authorization || "";
  const bearer = header.startsWith("Bearer ") ? header.slice(7) : null;
  const cookieToken = readCookie(req.headers.cookie, AUTH_COOKIE_NAME);
  const token = bearer || cookieToken;
  if (!token) return res.status(401).json({ message: "Not authorised — no token provided" });

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    const user = await User.findById(decoded.id);
    if (!user) return res.status(401).json({ message: "Account no longer exists" });
    if ((decoded.tv ?? 0) !== (user.tokenVersion ?? 0)) {
      return res.status(401).json({ message: "Session revoked — sign in again" });
    }
    req.user = user;
    next();
  } catch {
    return res.status(401).json({ message: "Session expired — sign in again" });
  }
}

export function signToken(userOrId, tokenVersion = 0, { expiresIn } = {}) {
  const id = typeof userOrId === "object" && userOrId?._id ? userOrId._id : userOrId;
  const tv = typeof userOrId === "object" && userOrId?.tokenVersion !== undefined ? userOrId.tokenVersion : tokenVersion;
  return jwt.sign({ id, tv }, process.env.JWT_SECRET, {
    expiresIn: expiresIn || process.env.JWT_EXPIRES_IN || "7d",
  });
}

/** Blocks destructive account changes on the shared public demo account. Mount after `protect`. */
export function denyDemo(req, res, next) {
  if (req.user?.isDemo) {
    return res.status(403).json({ message: "The shared demo account can't be changed. Create your own account to use this." });
  }
  next();
}

/** Router-level guard: demo guests may read shared features but never write to them. */
export function denyDemoWrites(req, res, next) {
  if (["GET", "HEAD", "OPTIONS"].includes(req.method)) return next();
  return denyDemo(req, res, next);
}
