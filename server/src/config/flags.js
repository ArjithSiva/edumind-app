/**
 * Feature flags (Phase 2.14).
 * Defaults can be overridden via `FLAG_<NAME>=true|false` environment variables.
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

const runtimeOverrides = new Map();

export function isFlagEnabled(name) {
  if (runtimeOverrides.has(name)) return Boolean(runtimeOverrides.get(name));
  const envKey = `FLAG_${String(name).replace(/([A-Z])/g, "_$1").toUpperCase()}`;
  if (process.env[envKey] !== undefined) {
    return process.env[envKey] === "true";
  }
  if (name === "publicRegistration" && process.env.REGISTRATION_OPEN !== undefined) {
    return process.env.REGISTRATION_OPEN !== "false";
  }
  return Boolean(DEFAULTS[name]);
}

export function setFlagOverride(name, value) {
  if (!(name in DEFAULTS)) return false;
  runtimeOverrides.set(name, Boolean(value));
  return true;
}

export function getAllFlags() {
  return Object.fromEntries(Object.keys(DEFAULTS).map((k) => [k, isFlagEnabled(k)]));
}
