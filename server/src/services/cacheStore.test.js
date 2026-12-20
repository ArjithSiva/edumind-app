import { describe, it, expect } from "vitest";
import {
  MemoryCacheStore,
  RedisCacheStore,
  checkCooldown,
} from "./cacheStore.js";

describe("cacheStore & graceful Redis fallback (Phase 2)", () => {
  it("stores, reads, deletes, and expires entries in MemoryCacheStore", async () => {
    const store = new MemoryCacheStore();
    await store.set("k1", { ok: true }, 10);
    expect(await store.get("k1")).toEqual({ ok: true });
    await store.del("k1");
    expect(await store.get("k1")).toBeNull();

    await store.set("short", "v", 0.05);
    await new Promise((r) => setTimeout(r, 70));
    expect(await store.get("short")).toBeNull();
  });

  it("degrades gracefully to fallback store when Redis throws", async () => {
    const brokenRedis = {
      async get() { throw new Error("Redis timeout"); },
      async set() { throw new Error("Redis down"); },
      async del() { throw new Error("Redis down"); },
    };
    const fallback = new MemoryCacheStore();
    const store = new RedisCacheStore(brokenRedis, fallback);

    // Must not throw
    await expect(store.set("models:all", [{ id: "m1" }], 60)).resolves.toBeUndefined();
    expect(await store.get("models:all")).toEqual([{ id: "m1" }]);
    await expect(store.del("models:all")).resolves.toBeUndefined();
    expect(await store.get("models:all")).toBeNull();
  });

  it("enforces email cooldown windows cleanly", async () => {
    const store = new MemoryCacheStore();
    const first = await checkCooldown("reset:a@b.com", 60, store);
    const second = await checkCooldown("reset:a@b.com", 60, store);
    expect(first.allowed).toBe(true);
    expect(second.allowed).toBe(false);
    expect(second.retryAfterSec).toBe(60);
  });
});
