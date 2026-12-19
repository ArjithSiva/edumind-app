import { Redis } from "@upstash/redis";
import { User, UserStats } from "../../models/index.js";
import { getConfig } from "../../config/index.js";
import { getIsoWeekKey } from "./xp.config.js";

/**
 * LeaderboardStore interface with MongoLeaderboardStore + RedisLeaderboardStore (Phase 6A.5, Q27).
 * Shows username, avatarColor, and level only. Excludes isDemo accounts from global top-20.
 */

const CACHE_TTL_MS = 30 * 1000;
const memCache = new Map();

class MongoLeaderboardStore {
  async recordWeeklyXp() {
    // UserStats is already updated atomically by recordActivity
  }

  async getGlobalTop({ weekKey, limit = 20, userId }) {
    const cacheKey = `global:${weekKey}:${limit}`;
    const cached = memCache.get(cacheKey);
    let rows;

    if (cached && Date.now() - cached.ts < CACHE_TTL_MS) {
      rows = cached.rows;
    } else {
      const stats = await UserStats.find({ weekKey, weeklyXp: { $gt: 0 } })
        .sort({ weeklyXp: -1 })
        .limit(limit * 2)
        .lean();

      const userIds = stats.map((s) => s.userId);
      const users = await User.find({
        _id: { $in: userIds },
        isDemo: { $ne: true },
        "gamification.globalLeaderboardOptIn": true,
      })
        .select("_id name username avatarColor gamification.activeTitle gamification.activeFrame")
        .lean();

      const userMap = new Map(users.map((u) => [String(u._id), u]));
      rows = [];
      for (const s of stats) {
        const u = userMap.get(String(s.userId));
        if (!u) continue;
        rows.push({
          userId: String(u._id),
          username: u.username || u.name,
          avatarColor: u.avatarColor || "#2f5bea",
          title: u.gamification?.activeTitle || "",
          frame: u.gamification?.activeFrame || "none",
          level: s.level || 1,
          weeklyXp: s.weeklyXp || 0,
        });
        if (rows.length >= limit) break;
      }
      memCache.set(cacheKey, { ts: Date.now(), rows });
    }

    return rows.map((r, idx) => ({
      ...r,
      rank: idx + 1,
      isMe: userId ? r.userId === String(userId) : false,
    }));
  }
}

class RedisLeaderboardStore {
  constructor(redis, fallback) {
    this.redis = redis;
    this.fallback = fallback;
  }

  key(weekKey) {
    return `edumind:lb:${weekKey}`;
  }

  async recordWeeklyXp({ userId, weekKey, weeklyXp, optedIn, isDemo }) {
    if (isDemo || !optedIn) {
      await this.redis.zrem(this.key(weekKey), String(userId));
      return;
    }
    await this.redis.zadd(this.key(weekKey), { score: weeklyXp, member: String(userId) });
    await this.redis.expire(this.key(weekKey), 14 * 86400);
  }

  async getGlobalTop({ weekKey, limit = 20, userId }) {
    try {
      const raw = await this.redis.zrange(this.key(weekKey), 0, limit - 1, {
        rev: true,
        withScores: true,
      });
      if (!raw || raw.length === 0) {
        return this.fallback.getGlobalTop({ weekKey, limit, userId });
      }
      const pairs = [];
      for (let i = 0; i < raw.length; i += 2) {
        pairs.push({ id: String(raw[i]), weeklyXp: Number(raw[i + 1]) || 0 });
      }
      const users = await User.find({
        _id: { $in: pairs.map((p) => p.id) },
        isDemo: { $ne: true },
        "gamification.globalLeaderboardOptIn": true,
      })
        .select("_id name username avatarColor gamification.activeTitle gamification.activeFrame")
        .lean();
      const stats = await UserStats.find({ userId: { $in: pairs.map((p) => p.id) } })
        .select("userId level")
        .lean();

      const uMap = new Map(users.map((u) => [String(u._id), u]));
      const lMap = new Map(stats.map((s) => [String(s.userId), s.level || 1]));

      const out = [];
      for (const p of pairs) {
        const u = uMap.get(p.id);
        if (!u) continue;
        out.push({
          rank: out.length + 1,
          userId: p.id,
          username: u.username || u.name,
          avatarColor: u.avatarColor || "#2f5bea",
          title: u.gamification?.activeTitle || "",
          frame: u.gamification?.activeFrame || "none",
          level: lMap.get(p.id) || 1,
          weeklyXp: p.weeklyXp,
          isMe: userId ? p.id === String(userId) : false,
        });
      }
      return out;
    } catch {
      return this.fallback.getGlobalTop({ weekKey, limit, userId });
    }
  }
}

let cachedStore = null;

export function getLeaderboardStore() {
  if (cachedStore) return cachedStore;
  const mongo = new MongoLeaderboardStore();
  const cfg = getConfig();
  if (cfg.UPSTASH_REDIS_REST_URL && cfg.UPSTASH_REDIS_REST_TOKEN) {
    const redis = new Redis({
      url: cfg.UPSTASH_REDIS_REST_URL,
      token: cfg.UPSTASH_REDIS_REST_TOKEN,
    });
    cachedStore = new RedisLeaderboardStore(redis, mongo);
  } else {
    cachedStore = mongo;
  }
  return cachedStore;
}

export async function getFriendsLeaderboard({ userId, friendIds = [], weekKey = getIsoWeekKey() }) {
  const ids = Array.from(new Set([String(userId), ...friendIds.map(String)]));
  const [users, stats] = await Promise.all([
    User.find({ _id: { $in: ids } })
      .select("_id name username avatarColor streak gamification.activeTitle gamification.activeFrame")
      .lean(),
    UserStats.find({ userId: { $in: ids } }).lean(),
  ]);

  const statMap = new Map(stats.map((s) => [String(s.userId), s]));
  const rows = users.map((u) => {
    const s = statMap.get(String(u._id));
    const weeklyXp = s?.weekKey === weekKey ? s.weeklyXp || 0 : 0;
    return {
      userId: String(u._id),
      username: u.username || u.name,
      avatarColor: u.avatarColor || "#2f5bea",
      title: u.gamification?.activeTitle || "",
      frame: u.gamification?.activeFrame || "none",
      level: s?.level || 1,
      weeklyXp,
      streak: u.streak || 0,
      isMe: String(u._id) === String(userId),
    };
  });

  rows.sort((a, b) => b.weeklyXp - a.weeklyXp || b.streak - a.streak);
  return rows.map((r, i) => ({ ...r, rank: i + 1 }));
}
