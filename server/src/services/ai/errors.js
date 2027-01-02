export class AIUnavailable extends Error {
  constructor(message = "AI provider unavailable", retryAfter = 30) {
    super(message);
    this.name = "AIUnavailable";
    this.code = "AI_UNAVAILABLE";
    this.status = 503;
    this.retryAfter = retryAfter;
  }
}

export function stripThinkingTags(text) {
  return String(text || "").replace(/<think>[\s\S]*?<\/think>/gi, "").trim();
}

export function getAiTimeoutMs() {
  const raw = Number(process.env.AI_PROVIDER_TIMEOUT_MS);
  if (Number.isFinite(raw) && raw >= 1000 && raw <= 60000) return raw;
  return 9000;
}

export function sanitizeUrlForLog(rawUrl) {
  try {
    const u = new URL(rawUrl);
    u.search = "";
    return u.toString();
  } catch {
    return String(rawUrl || "").replace(/([?&](?:key|api_key|token)=)[^&\s]+/gi, "$1[REDACTED]");
  }
}

export async function postJSON(url, headers, body, timeoutMs = getAiTimeoutMs()) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const safeUrl = sanitizeUrlForLog(url);
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...headers },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    const text = await res.text();
    if (!res.ok) {
      console.error(`[ai] ${safeUrl} -> ${res.status}: ${text.slice(0, 500)}`);
      const err = new AIUnavailable(`${res.status} ${text.slice(0, 300)}`);
      err.upstreamStatus = res.status;
      throw err;
    }
    return JSON.parse(text);
  } catch (err) {
    if (err instanceof AIUnavailable) throw err;
    console.error(`[ai] request to ${safeUrl} failed:`, err.message);
    throw new AIUnavailable(err.name === "AbortError" ? "AI request timed out" : err.message);
  } finally {
    clearTimeout(timer);
  }
}

export async function getJSON(url, headers = {}, timeoutMs = Math.min(getAiTimeoutMs(), 9000)) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { headers, signal: controller.signal });
    const text = await res.text();
    if (!res.ok) {
      throw new AIUnavailable(`${res.status} ${text.slice(0, 300)}`);
    }
    return JSON.parse(text);
  } catch (err) {
    if (err instanceof AIUnavailable) throw err;
    throw new AIUnavailable(err.name === "AbortError" ? "Request timed out" : err.message);
  } finally {
    clearTimeout(timer);
  }
}
