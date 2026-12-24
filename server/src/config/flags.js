import { FeatureFlag } from "../models/index.js";

/**
 * Feature flags (Phase 2.14, persisted in MongoDB for serverless consistency).
 * Defaults can be overridden via `FLAG_<NAME>=true|false` environment variables
 * or at runtime from `/api/ops` (stored in the `FeatureFlag` collection).
 */
const DEFAULTS = {
  demoLogin: true,
  publicRegistration: true,
  streamingTutor: false,
  learningEngine: false,
  gamification: false,
  studyGroups: false,
  mockInterview: false,
  smartNotes: false,
  voiceTutor: false,
};

const CACHE_TTL_MS = 30_000;
let runtimeOverrides = new Map();
let lastLoadedAt = 0;

function readEnvOrDefault(name) {
  const envKey = `FLAG_${String(name).replace(/([A-Z])/g, "_$1").toUpperCase()}`;
  if (process.env[envKey] !== undefined) {
    return process.env[envKey] === "true";
  }
  if (name === "publicRegistration" && process.env.REGISTRATION_OPEN !== undefined) {
    return process.env.REGISTRATION_OPEN !== "false";
  }
  return Boolean(DEFAULTS[name]);
}

export function clearFlagCache() {
  runtimeOverrides = new Map();
  lastLoadedAt = 0;
}

export async function hydrateFlags({ force = false, model = FeatureFlag } = {}) {
  const now = Date.now();
  if (!force && lastLoadedAt > 0 && now - lastLoadedAt < CACHE_TTL_MS) {
    return runtimeOverrides;
  }
  const rows = await model.find({}).select("name enabled").lean();
  const next = new Map();
  for (const row of rows) {
    if (row?.name && row.name in DEFAULTS) {
      next.set(row.name, Boolean(row.enabled));
    }
  }
  runtimeOverrides = next;
  lastLoadedAt = now;
  return runtimeOverrides;
}

export function isFlagEnabled(name) {
  if (runtimeOverrides.has(name)) return Boolean(runtimeOverrides.get(name));
  return readEnvOrDefault(name);
}

export function setFlagOverride(name, value) {
  if (!(name in DEFAULTS)) return false;
  runtimeOverrides.set(name, Boolean(value));
  return true;
}

export async function setFlagOverrideAsync(name, value, { updatedBy = null, model = FeatureFlag } = {}) {
  if (!(name in DEFAULTS)) return false;
  const enabled = Boolean(value);
  await model.findOneAndUpdate(
    { name },
    { $set: { enabled, updatedBy } },
    { upsert: true, returnDocument: "after" }
  );
  runtimeOverrides.set(name, enabled);
  lastLoadedAt = Date.now();
  return true;
}

export function getAllFlags() {
  return Object.fromEntries(Object.keys(DEFAULTS).map((k) => [k, isFlagEnabled(k)]));
}

export async function getAllFlagsAsync({ force = false, model = FeatureFlag } = {}) {
  await hydrateFlags({ force, model });
  return getAllFlags();
}
