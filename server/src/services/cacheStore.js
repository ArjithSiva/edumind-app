import { Redis } from "@upstash/redis";

/**
 * Shared CacheStore + Cooldown + Live Presence helpers (Phase 2, Q27).
 * Uses Upstash Redis when UPSTASH_REDIS_REST_URL & UPSTASH_REDIS_REST_TOKEN are set;
 * degrades gracefully to an in-memory TTL store (and Mongo fallback elsewhere) so
 * missing credentials or transient Redis errors never crash API routes with 500s.
 */

export class MemoryCacheStore {
  constructor() {
    this.map = new Map();
  }

  async get(key) {
    const entry = this.map.get(key);
    if (!entry) return null;
    if (entry.expiresAt && entry.expiresAt <= Date.now()) {
      this.map.delete(key);
      return null;
    }
    return entry.value;
  }

  async set(key, value, ttlSeconds = 60) {
    const expiresAt = ttlSeconds > 0 ? Date.now() + ttlSeconds * 1000 : null;
    this.map.set(key, { value, expiresAt });
  }

  async del(key) {
    this.map.delete(key);
  }

  clear() {
    this.map.clear();
  }
}

export class RedisCacheStore {
  constructor(redisClient, fallback = new MemoryCacheStore()) {
    this.redis = redisClient;
    this.fallback = fallback;
    this.mode = "redis";
  }

  async get(key) {
    try {
      const val = await this.redis.get(`edumind:c:${key}`);
      if (val === undefined || val === null) return null;
      return val;
    } catch {
      return this.fallback.get(key);
    }
  }

  async set(key, value, ttlSeconds = 60) {
    try {
      await this.redis.set(`edumind:c:${key}`, value, { ex: Math.max(1, Math.round(ttlSeconds)) });
    } catch {
      await this.fallback.set(key, value, ttlSeconds);
    }
  }

  async del(key) {
    try {
      await this.redis.del(`edumind:c:${key}`);
    } catch {
      await this.fallback.del(key);
    }
  }
}

let cachedRedisClient = null;
let cachedStore = null;

export function getRedisClient() {
  if (cachedRedisClient) return cachedRedisClient;
  const url = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!url || !token) return null;
  cachedRedisClient = new Redis({ url, token });
  return cachedRedisClient;
}

export function isRedisConfigured() {
  return Boolean(process.env.UPSTASH_REDIS_REST_URL && process.env.UPSTASH_REDIS_REST_TOKEN);
}

export function getCacheStore() {
  if (cachedStore) return cachedStore;
  const mem = new MemoryCacheStore();
  const redis = getRedisClient();
  cachedStore = redis ? new RedisCacheStore(redis, mem) : mem;
  return cachedStore;
}

export function resetCacheStoreForTests() {
  cachedRedisClient = null;
  cachedStore = null;
}

/**
 * Returns live cache/Redis status for Owner Ops (`/api/ops`). Never exposes credentials.
 */
export async function pingCache() {
  const redis = getRedisClient();
  if (!redis) {
    return { mode: "mongo-fallback", ok: true, latencyMs: null };
  }
  const t0 = Date.now();
  try {
    await redis.ping();
    return { mode: "redis", ok: true, latencyMs: Date.now() - t0 };
  } catch (err) {
    return { mode: "redis", ok: false, latencyMs: Date.now() - t0, error: err?.message || "ping failed" };
  }
}

/**
 * Cooldown helper for email anti-spam (returns `{ allowed, retryAfterSec }`).
 */
export async function checkCooldown(key, ttlSeconds = 60, store = getCacheStore()) {
  const cKey = `cd:${key}`;
  const existing = await store.get(cKey);
  if (existing) {
    return { allowed: false, retryAfterSec: Math.max(1, Math.round(ttlSeconds)) };
  }
  await store.set(cKey, { ts: Date.now() }, ttlSeconds);
  return { allowed: true, retryAfterSec: 0 };
}

/**
 * Lightweight live study presence (60 s TTL). Skips Redis entirely if unconfigured.
 */
export async function touchPresence(groupId, userId, ttlSeconds = 60) {
  const redis = getRedisClient();
  if (!redis || !groupId || !userId) return;
  try {
    await redis.set(`edumind:presence:${groupId}:${userId}`, 1, { ex: ttlSeconds });
  } catch {
    /* non-critical */
  }
}

export async function countGroupPresence(groupId, memberIds = []) {
  const redis = getRedisClient();
  if (!redis || !groupId || !memberIds.length) return 0;
  try {
    const keys = memberIds.map((id) => `edumind:presence:${groupId}:${id}`);
    const values = await redis.mget(...keys);
    return values.filter(Boolean).length;
  } catch {
    return 0;
  }
}
