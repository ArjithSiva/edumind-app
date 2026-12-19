import { Redis } from "@upstash/redis";
import { AiQuota } from "../models/index.js";

/**
 * QuotaStore interface:
 *   consume(userId, day, limit) -> Promise<{ allowed: boolean, remaining: number, limit: number }>
 */
export class MongoQuotaStore {
  async consume(userId, day, limit) {
    const incremented = await AiQuota.findOneAndUpdate(
      { userId, day, count: { $lt: limit } },
      { $inc: { count: 1 } },
      { returnDocument: "after" }
    );
    if (incremented) {
      return { allowed: true, remaining: Math.max(0, limit - incremented.count), limit };
    }

    try {
      const created = await AiQuota.create({ userId, day, count: 1 });
      return { allowed: true, remaining: Math.max(0, limit - created.count), limit };
    } catch (err) {
      if (err.code === 11000) {
        const retry = await AiQuota.findOneAndUpdate(
          { userId, day, count: { $lt: limit } },
          { $inc: { count: 1 } },
          { returnDocument: "after" }
        );
        if (retry) {
          return { allowed: true, remaining: Math.max(0, limit - retry.count), limit };
        }
      }
      return { allowed: false, remaining: 0, limit };
    }
  }
}

export class RedisQuotaStore {
  constructor(redisClient) {
    this.redis = redisClient;
  }

  async consume(userId, day, limit) {
    const key = `edumind:quota:${userId}:${day}`;
    const count = await this.redis.incr(key);
    if (count === 1) {
      await this.redis.expire(key, 2 * 86400);
    }
    if (count > limit) {
      return { allowed: false, remaining: 0, limit };
    }
    return { allowed: true, remaining: Math.max(0, limit - count), limit };
  }
}

function createQuotaStore() {
  if (process.env.UPSTASH_REDIS_REST_URL && process.env.UPSTASH_REDIS_REST_TOKEN) {
    const client = new Redis({
      url: process.env.UPSTASH_REDIS_REST_URL,
      token: process.env.UPSTASH_REDIS_REST_TOKEN,
    });
    return new RedisQuotaStore(client);
  }
  return new MongoQuotaStore();
}

export const quotaStore = createQuotaStore();
