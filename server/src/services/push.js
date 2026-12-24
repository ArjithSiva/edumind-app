import * as webPush from "web-push";
import { getConfig } from "../config/index.js";
import { PushSubscription, User } from "../models/index.js";
import { logger } from "../lib/logger.js";

let configuredKey = "";

export function isPushConfigured() {
  const cfg = getConfig();
  return Boolean(
    cfg.VAPID_PUBLIC_KEY?.trim() &&
    cfg.VAPID_PRIVATE_KEY?.trim() &&
    cfg.VAPID_SUBJECT?.trim()
  );
}

export function getVapidPublicKey() {
  if (!isPushConfigured()) return null;
  return getConfig().VAPID_PUBLIC_KEY.trim();
}

function ensureVapid() {
  if (!isPushConfigured()) return false;
  const cfg = getConfig();
  const subject = cfg.VAPID_SUBJECT.trim();
  const pub = cfg.VAPID_PUBLIC_KEY.trim();
  const priv = cfg.VAPID_PRIVATE_KEY.trim();
  const sig = `${subject}|${pub}`;
  if (configuredKey === sig) return true;
  try {
    webPush.setVapidDetails(subject, pub, priv);
    configuredKey = sig;
    return true;
  } catch (err) {
    logger.warn({ err: err.message }, "VAPID configuration invalid; push disabled");
    return false;
  }
}

/**
 * Validates that a Web Push subscription endpoint is a public HTTPS URL
 * (rejects HTTP, localhost, IPv4/IPv6 literals, and private/internal hosts).
 */
export function isSafePushEndpoint(rawUrl) {
  if (typeof rawUrl !== "string") return false;
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.length > 2048) return false;
  let parsed;
  try {
    parsed = new URL(trimmed);
  } catch {
    return false;
  }
  if (parsed.protocol !== "https:") return false;
  if (parsed.username || parsed.password) return false;

  const host = parsed.hostname.toLowerCase().replace(/\.$/, "");
  if (!host || !host.includes(".")) return false;
  if (
    host === "localhost" ||
    host.endsWith(".localhost") ||
    host.endsWith(".local") ||
    host.endsWith(".internal") ||
    host.endsWith(".home.arpa")
  ) {
    return false;
  }
  // Reject IPv6 literals (e.g. [::1], [fe80::1])
  if (host.startsWith("[") || host.includes(":")) return false;
  // Reject IPv4 literals (e.g. 127.0.0.1, 10.0.0.1, 169.254.169.254)
  if (/^\d{1,3}(?:\.\d{1,3}){3}$/.test(host)) return false;

  return true;
}

/** Ensures tap-through URLs are always same-origin relative paths. */
export function normalizePushUrl(raw) {
  if (!raw || typeof raw !== "string") return "/";
  const trimmed = raw.trim();
  if (!trimmed || !trimmed.startsWith("/") || trimmed.startsWith("//") || /^https?:/i.test(trimmed)) {
    return "/";
  }
  return trimmed;
}

/**
 * Sends a Web Push notification to all subscribed devices for `userId`.
 * Automatically removes subscriptions rejected with HTTP 404 or 410 (Gone).
 * Never throws into caller flows.
 */
export async function sendPushToUser(userId, payload = {}, deps = {}) {
  const result = { sent: 0, removed: 0, skipped: false };
  try {
    const pushLib = deps.webPush || webPush;
    const SubModel = deps.PushSubscription || PushSubscription;
    const UserModel = deps.User || User;
    const skipVapidInit = Boolean(deps.webPush);

    if (!skipVapidInit && !ensureVapid()) {
      return { ...result, skipped: true };
    }

    const user = await UserModel.findById(userId).select("pushPrefs").lean();
    if (user?.pushPrefs?.enabled === false) {
      return { ...result, skipped: true };
    }

    const subs = await SubModel.find({ userId }).lean();
    if (!subs.length) return result;

    const message = JSON.stringify({
      title: String(payload.title || "EduMind AI").slice(0, 120),
      body: String(payload.body || "").slice(0, 240),
      url: normalizePushUrl(payload.url || payload.link),
      tag: String(payload.tag || "edumind-notification").slice(0, 80),
      icon: "/icon-192.png",
      badge: "/icon-192.png",
    });

    for (const sub of subs) {
      try {
        await pushLib.sendNotification(
          { endpoint: sub.endpoint, keys: sub.keys },
          message,
          { TTL: 86400 }
        );
        result.sent += 1;
        await SubModel.updateOne({ _id: sub._id }, { $set: { lastUsedAt: new Date() } }).catch(() => {});
      } catch (err) {
        const status = err?.statusCode ?? err?.status;
        if (status === 404 || status === 410) {
          await SubModel.deleteOne({ _id: sub._id }).catch(() => {});
          result.removed += 1;
        } else {
          logger.warn({ err: err?.message, status }, "web push send failed");
        }
      }
    }
  } catch (err) {
    logger.warn({ err: err?.message }, "web push dispatch failed");
  }
  return result;
}
