import { describe, it, expect, vi, afterEach } from "vitest";
import { getAiTimeoutMs, postJSON, AIUnavailable } from "./errors.js";

describe("AI timeout tuning", () => {
  const origEnv = process.env.AI_PROVIDER_TIMEOUT_MS;
  const origFetch = globalThis.fetch;

  afterEach(() => {
    if (origEnv === undefined) delete process.env.AI_PROVIDER_TIMEOUT_MS;
    else process.env.AI_PROVIDER_TIMEOUT_MS = origEnv;
    globalThis.fetch = origFetch;
  });

  it("defaults to 9000ms and honors valid AI_PROVIDER_TIMEOUT_MS overrides", () => {
    delete process.env.AI_PROVIDER_TIMEOUT_MS;
    expect(getAiTimeoutMs()).toBe(9000);
    process.env.AI_PROVIDER_TIMEOUT_MS = "8500";
    expect(getAiTimeoutMs()).toBe(8500);
    process.env.AI_PROVIDER_TIMEOUT_MS = "100"; // too low -> ignored
    expect(getAiTimeoutMs()).toBe(9000);
  });

  it("aborts slow requests promptly and throws AIUnavailable", async () => {
    globalThis.fetch = vi.fn((_url, { signal }) =>
      new Promise((_resolve, reject) => {
        signal.addEventListener("abort", () => {
          const err = new Error("Aborted");
          err.name = "AbortError";
          reject(err);
        });
      })
    );

    await expect(postJSON("https://example.com/ai", {}, { prompt: "hi" }, 40)).rejects.toThrow(AIUnavailable);
  });
});
