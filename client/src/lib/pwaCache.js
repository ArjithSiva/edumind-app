const RUNTIME_CACHE_PREFIX = "edumind-api-";

/**
 * Deletes all EduMind runtime API caches so a shared device never leaks
 * one user's cached responses to the next user.
 */
export async function clearRuntimeCaches() {
  if (typeof caches === "undefined") return;
  try {
    const keys = await caches.keys();
    await Promise.all(
      keys
        .filter((k) => k.startsWith(RUNTIME_CACHE_PREFIX))
        .map((k) => caches.delete(k))
    );
  } catch {
    // Ignore storage access errors in restricted contexts
  }
}
