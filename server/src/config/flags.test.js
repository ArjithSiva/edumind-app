import { describe, it, expect, beforeEach } from "vitest";
import {
  clearFlagCache,
  getAllFlagsAsync,
  isFlagEnabled,
  setFlagOverrideAsync,
} from "./flags.js";

function makeFakeFlagModel() {
  const store = new Map();
  return {
    find() {
      return {
        select() {
          return {
            async lean() {
              return Array.from(store.values()).map((v) => ({ ...v }));
            },
          };
        },
      };
    },
    async findOneAndUpdate(filter, update) {
      const existing = store.get(filter.name) || { name: filter.name };
      const next = { ...existing, ...(update.$set || {}) };
      store.set(filter.name, next);
      return { ...next };
    },
  };
}

describe("serverless-safe FeatureFlags", () => {
  let model;

  beforeEach(() => {
    clearFlagCache();
    model = makeFakeFlagModel();
  });

  it("persists flag overrides across cache clears", async () => {
    const initial = await getAllFlagsAsync({ force: true, model });
    expect(initial.streamingTutor).toBe(false);

    const ok = await setFlagOverrideAsync("streamingTutor", true, { model });
    expect(ok).toBe(true);
    expect(isFlagEnabled("streamingTutor")).toBe(true);

    // Simulate a new serverless instance with empty in-memory cache
    clearFlagCache();
    expect(isFlagEnabled("streamingTutor")).toBe(false);

    const reloaded = await getAllFlagsAsync({ model });
    expect(reloaded.streamingTutor).toBe(true);
    expect(isFlagEnabled("streamingTutor")).toBe(true);
  });

  it("rejects unknown flag names", async () => {
    const ok = await setFlagOverrideAsync("doesNotExist", true, { model });
    expect(ok).toBe(false);
  });
});
