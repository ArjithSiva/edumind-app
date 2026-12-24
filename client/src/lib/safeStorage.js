/**
 * localStorage / sessionStorage can throw (Safari private mode, blocked cookies,
 * some in-app browsers). These helpers never throw.
 */
function make(getStore) {
  return {
    get(key, fallback = null) {
      try { const v = getStore().getItem(key); return v === null ? fallback : v; } catch { return fallback; }
    },
    set(key, value) {
      try { getStore().setItem(key, String(value)); return true; } catch { return false; }
    },
    remove(key) {
      try { getStore().removeItem(key); } catch { /* ignore */ }
    },
  };
}

export const safeLocal = make(() => window.localStorage);
export const safeSession = make(() => window.sessionStorage);
