/**
 * Per-(provider, model) circuit breaker (Phase 3.16).
 * Opens after `THRESHOLD` consecutive failures for `COOLDOWN_MS`, then allows a half-open probe.
 */
const THRESHOLD = 3;
const COOLDOWN_MS = 60 * 1000;

const state = new Map();

function keyOf(provider, model) {
  return `${provider}:${model || "default"}`;
}

export function isCircuitOpen(provider, model) {
  const entry = state.get(keyOf(provider, model));
  if (!entry || !entry.openedAt) return false;
  if (Date.now() - entry.openedAt >= COOLDOWN_MS) {
    // Half-open: allow one probe
    return false;
  }
  return true;
}

export function recordSuccess(provider, model) {
  state.delete(keyOf(provider, model));
}

export function recordFailure(provider, model) {
  const k = keyOf(provider, model);
  const entry = state.get(k) || { failures: 0, openedAt: 0 };
  entry.failures += 1;
  if (entry.failures >= THRESHOLD) {
    entry.openedAt = Date.now();
  }
  state.set(k, entry);
}
