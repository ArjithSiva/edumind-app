import axios from "axios";
import { clearRuntimeCaches } from "./lib/pwaCache";
import { clearOfflineStore } from "./lib/offlineStore";
import { safeLocal } from "./lib/safeStorage";

/**
 * In production, client/vercel.json rewrites /api/* same-origin to the server project.
 * In local dev, Vite proxies /api to localhost:5000.
 * Optional VITE_API_URL override is supported for local or custom setups.
 */
export const apiBaseUrl = (import.meta.env.VITE_API_URL || "").replace(/\/$/, "");

/** Build a full API URL respecting VITE_API_URL when set (else relative). */
export function apiUrl(path) {
  const clean = path.startsWith("/") ? path : `/${path}`;
  return `${apiBaseUrl}${clean}`;
}

export const api = axios.create({ baseURL: apiBaseUrl, timeout: 45000, withCredentials: true });

api.interceptors.request.use((config) => {
  if (!config.headers["X-AI-Model"]) {
    try {
      const sel = JSON.parse(safeLocal.get("edumind-ai-selection") || "{}");
      const url = String(config.url || "");
      const feat =
        url.includes("/tutor") ? "tutor" :
        url.includes("/quiz") ? "quiz" :
        url.includes("/planner") ? "planner" :
        url.includes("/assignments") ? "assignments" :
        url.includes("/assessment") ? "assessment" : null;
      const chosen = (feat && sel.features?.[feat]) || sel.default;
      if (chosen?.model) config.headers["X-AI-Model"] = chosen.model;
      if (chosen?.provider) config.headers["X-AI-Provider"] = chosen.provider;
    } catch { /* ignore */ }
  }
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (tz) config.headers["X-Timezone"] = tz;
  } catch { /* ignore */ }
  return config;
});

api.interceptors.response.use(
  (res) => res,
  async (err) => {
    // A 401 anywhere means the session cookie is missing/expired — bounce to login.
    const url = String(err.config?.url || "");
    const isAuthForm = ["/auth/login", "/auth/me", "/auth/register", "/auth/demo", "/auth/password", "/auth/email"]
      .some((p) => url.includes(p));
    if (err.response?.status === 401 && !isAuthForm) {
      // Never leave a signed-out user's cached API or IndexedDB data on the device
      await Promise.allSettled([clearRuntimeCaches(), clearOfflineStore()]);
      if (!window.location.pathname.startsWith("/login")) window.location.href = "/login";
    }
    return Promise.reject(err);
  }
);

/** Pull a readable message out of any axios failure. */
export function errMsg(err, fallback = "Something went wrong. Try again.") {
  if (err?.code === "ECONNABORTED") return "The request timed out. Please try again.";
  if (err?.message === "Network Error") return "Can't reach the server. Check your connection and try again.";
  return err?.response?.data?.message || fallback;
}
