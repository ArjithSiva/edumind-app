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

const TIMEOUT_MS = 30000;

export async function postJSON(url, headers, body, timeoutMs = TIMEOUT_MS) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...headers },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    const text = await res.text();
    if (!res.ok) {
      console.error(`[ai] ${url} -> ${res.status}: ${text.slice(0, 500)}`);
      const err = new AIUnavailable(`${res.status} ${text.slice(0, 300)}`);
      err.upstreamStatus = res.status;
      throw err;
    }
    return JSON.parse(text);
  } catch (err) {
    if (err instanceof AIUnavailable) throw err;
    console.error(`[ai] request to ${url} failed:`, err.message);
    throw new AIUnavailable(err.name === "AbortError" ? "AI request timed out" : err.message);
  } finally {
    clearTimeout(timer);
  }
}

export async function getJSON(url, headers = {}, timeoutMs = 15000) {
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
