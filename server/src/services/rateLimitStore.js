import { Redis } from "@upstash/redis";
import { RateLimitBucket } from "../models/index.js";

/**
 * Shared serverless-safe rate limit stores compatible with `express-rate-limit` v7.
 *
 * Uses Upstash Redis when `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN`
 * are set; otherwise falls back to atomic MongoDB buckets (`RateLimitBucket`) so
 * limits still hold across warm/cold serverless instances without Redis.
 */
export class RedisRateLimitStore {
  constructor(redisClient, { prefix = "edumind:rl:", windowMs = 60_000 } = {}) {
    this.redis = redisClient;
    this.prefix = prefix;
    this.windowMs = windowMs;
    this.localKeys = false;
  }

  init(options) {
    if (options?.windowMs) this.windowMs = options.windowMs;
  }

  _key(key) {
    return `${this.prefix}${key}`;
  }

  async increment(key) {
    const rKey = this._key(key);
    const totalHits = await this.redis.incr(rKey);
    let ttlMs = await this.redis.pttl(rKey);
    if (totalHits === 1 || ttlMs < 0) {
      await this.redis.pexpire(rKey, this.windowMs);
      ttlMs = this.windowMs;
    }
    return {
      totalHits,
      resetTime: new Date(Date.now() + Math.max(0, ttlMs)),
    };
  }

  async decrement(key) {
    await this.redis.decr(this._key(key));
  }

  async resetKey(key) {
    await this.redis.del(this._key(key));
  }
}

export class MongoRateLimitStore {
  constructor({ prefix = "rl:", windowMs = 60_000, model = RateLimitBucket } = {}) {
    this.prefix = prefix;
    this.windowMs = windowMs;
    this.model = model;
    this.localKeys = false;
  }

  init(options) {
    if (options?.windowMs) this.windowMs = options.windowMs;
  }

  _key(key) {
    return `${this.prefix}${key}`;
  }

  async increment(key) {
    const bKey = this._key(key);
    const now = new Date();
    const nextReset = new Date(now.getTime() + this.windowMs);

    // Fast path: active window exists, atomically increment.
    const active = await this.model.findOneAndUpdate(
      { key: bKey, resetAt: { $gt: now } },
      { $inc: { hits: 1 } },
      { returnDocument: "after" }
    );
    if (active) {
      return { totalHits: active.hits, resetTime: active.resetAt };
    }

    // Window missing or expired: reset it atomically.
    try {
      const reset = await this.model.findOneAndUpdate(
        { key: bKey, resetAt: { $lte: now } },
        { $set: { hits: 1, resetAt: nextReset } },
        { returnDocument: "after" }
      );
      if (reset) {
        return { totalHits: reset.hits, resetTime: reset.resetAt };
      }

      const created = await this.model.create({ key: bKey, hits: 1, resetAt: nextReset });
      return { totalHits: created.hits, resetTime: created.resetAt };
    } catch (err) {
      if (err?.code === 11000) {
        const retry = await this.model.findOneAndUpdate(
          { key: bKey },
          { $inc: { hits: 1 } },
          { returnDocument: "after" }
        );
        if (retry) {
          return { totalHits: retry.hits, resetTime: retry.resetAt };
        }
      }
      throw err;
    }
  }

  async decrement(key) {
    await this.model.updateOne({ key: this._key(key), hits: { $gt: 0 } }, { $inc: { hits: -1 } });
  }

  async resetKey(key) {
    await this.model.deleteOne({ key: this._key(key) });
  }
}

export function createRateLimitStore({ prefix = "rl:", windowMs = 60_000 } = {}) {
  if (process.env.UPSTASH_REDIS_REST_URL && process.env.UPSTASH_REDIS_REST_TOKEN) {
    const client = new Redis({
      url: process.env.UPSTASH_REDIS_REST_URL,
      token: process.env.UPSTASH_REDIS_REST_TOKEN,
    });
    return new RedisRateLimitStore(client, { prefix: `edumind:${prefix}`, windowMs });
  }
  return new MongoRateLimitStore({ prefix, windowMs });
}
