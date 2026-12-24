import { describe, it, expect, vi, afterEach } from "vitest";
import { RedisRateLimitStore, MongoRateLimitStore, createRateLimitStore } from "./rateLimitStore.js";

function makeFakeRedis() {
  const map = new Map();
  return {
    async incr(k) {
      const entry = map.get(k) || { val: 0, exp: null };
      entry.val += 1;
      map.set(k, entry);
      return entry.val;
    },
    async pttl(k) {
      const entry = map.get(k);
      if (!entry || entry.exp == null) return -1;
      return Math.max(0, entry.exp - Date.now());
    },
    async pexpire(k, ms) {
      const entry = map.get(k);
      if (entry) entry.exp = Date.now() + ms;
      return 1;
    },
    async decr(k) {
      const entry = map.get(k) || { val: 0, exp: null };
      entry.val -= 1;
      map.set(k, entry);
      return entry.val;
    },
    async del(k) {
      map.delete(k);
      return 1;
    },
  };
}

function makeFakeModel() {
  const docs = new Map();
  return {
    async findOneAndUpdate(filter, update) {
      const doc = docs.get(filter.key);
      if (!doc) return null;
      if (filter.resetAt?.$gt && !(doc.resetAt > filter.resetAt.$gt)) return null;
      if (filter.resetAt?.$lte && !(doc.resetAt <= filter.resetAt.$lte)) return null;
      if (update.$inc?.hits) doc.hits += update.$inc.hits;
      if (update.$set) Object.assign(doc, update.$set);
      return { ...doc };
    },
    async create(doc) {
      if (docs.has(doc.key)) {
        const err = new Error("duplicate");
        err.code = 11000;
        throw err;
      }
      const saved = { ...doc };
      docs.set(doc.key, saved);
      return { ...saved };
    },
    async updateOne(filter, update) {
      const doc = docs.get(filter.key);
      if (doc && (!filter.hits?.$gt || doc.hits > filter.hits.$gt)) {
        if (update.$inc?.hits) doc.hits += update.$inc.hits;
      }
    },
    async deleteOne(filter) {
      docs.delete(filter.key);
    },
  };
}

describe("serverless-safe rateLimitStore", () => {
  const origUrl = process.env.UPSTASH_REDIS_REST_URL;
  const origToken = process.env.UPSTASH_REDIS_REST_TOKEN;

  afterEach(() => {
    if (origUrl === undefined) delete process.env.UPSTASH_REDIS_REST_URL;
    else process.env.UPSTASH_REDIS_REST_URL = origUrl;
    if (origToken === undefined) delete process.env.UPSTASH_REDIS_REST_TOKEN;
    else process.env.UPSTASH_REDIS_REST_TOKEN = origToken;
    vi.restoreAllMocks();
  });

  it("increments, decrements, and resets keys in RedisRateLimitStore", async () => {
    const store = new RedisRateLimitStore(makeFakeRedis(), { prefix: "test:", windowMs: 60_000 });
    const r1 = await store.increment("u1");
    const r2 = await store.increment("u1");
    expect(r1.totalHits).toBe(1);
    expect(r2.totalHits).toBe(2);
    expect(r2.resetTime).toBeInstanceOf(Date);
    await store.decrement("u1");
    const r3 = await store.increment("u1");
    expect(r3.totalHits).toBe(2);
    await store.resetKey("u1");
    const r4 = await store.increment("u1");
    expect(r4.totalHits).toBe(1);
  });

  it("increments atomically and resets expired windows in MongoRateLimitStore", async () => {
    const model = makeFakeModel();
    const store = new MongoRateLimitStore({ prefix: "rl:", windowMs: 50, model });
    const r1 = await store.increment("ip1");
    const r2 = await store.increment("ip1");
    expect(r1.totalHits).toBe(1);
    expect(r2.totalHits).toBe(2);

    await store.decrement("ip1");
    const r3 = await store.increment("ip1");
    expect(r3.totalHits).toBe(2);

    // Wait for window expiry and verify reset to 1
    await new Promise((r) => setTimeout(r, 70));
    const r4 = await store.increment("ip1");
    expect(r4.totalHits).toBe(1);

    await store.resetKey("ip1");
    const r5 = await store.increment("ip1");
    expect(r5.totalHits).toBe(1);
  });

  it("selects MongoRateLimitStore when Upstash env vars are unset", () => {
    delete process.env.UPSTASH_REDIS_REST_URL;
    delete process.env.UPSTASH_REDIS_REST_TOKEN;
    const store = createRateLimitStore({ prefix: "rl:test:", windowMs: 1000 });
    expect(store).toBeInstanceOf(MongoRateLimitStore);
  });

  it("selects RedisRateLimitStore when Upstash env vars are set", () => {
    process.env.UPSTASH_REDIS_REST_URL = "https://example.upstash.io";
    process.env.UPSTASH_REDIS_REST_TOKEN = "fake-token";
    const store = createRateLimitStore({ prefix: "rl:test:", windowMs: 1000 });
    expect(store).toBeInstanceOf(RedisRateLimitStore);
  });
});
