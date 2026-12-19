import { randomUUID } from "crypto";
import {
  ActivityEvent,
  TopicMastery,
  DailyRollup,
  UserStats,
  UserBadge,
  Friendship,
  DuoStreak,
  User,
} from "../models/index.js";
import {
  getIsoWeekKey,
  levelFromXp,
  computeRawEventXp,
  applyXpCaps,
  XP_RULES,
} from "./gamification/xp.config.js";
import { evaluateNewBadges } from "./gamification/badges.config.js";
import { getLeaderboardStore } from "./gamification/leaderboard.js";

/**
 * Validates an IANA timezone string; falls back to "UTC" if invalid.
 */
export function normalizeTimezone(tz) {
  if (!tz || typeof tz !== "string") return "UTC";
  try {
    Intl.DateTimeFormat("en-CA", { timeZone: tz }).format(new Date());
    return tz;
  } catch {
    return "UTC";
  }
}

/**
 * Formats a Date into YYYY-MM-DD in the given IANA timezone.
 */
export function toLocalDay(date = new Date(), timezone = "UTC") {
  const tz = normalizeTimezone(timezone);
  // en-CA produces YYYY-MM-DD natively
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: tz,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

/**
 * Returns the previous calendar day (YYYY-MM-DD) for a given YYYY-MM-DD string.
 */
export function previousDayString(localDay) {
  const [y, m, d] = localDay.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d - 1));
  return dt.toISOString().slice(0, 10);
}

/**
 * Pure streak transition function (supports optional weekly streak freeze).
 */
export function computeNextStreak({
  lastActiveDay,
  streak = 0,
  longestStreak = 0,
  localDay,
  freezeAvailable = 0,
}) {
  if (lastActiveDay === localDay) {
    const nextLongest = Math.max(longestStreak, streak);
    return { streak, longestStreak: nextLongest, lastActiveDay, changed: false };
  }
  // Travelling west / a differing timezone header can make "today" earlier than the last active day.
  if (lastActiveDay && localDay < lastActiveDay) {
    return { streak, longestStreak: Math.max(longestStreak, streak), lastActiveDay, changed: false };
  }
  const yesterday = previousDayString(localDay);
  const twoDaysAgo = previousDayString(yesterday);

  if (lastActiveDay === yesterday) {
    const nextStreak = streak + 1;
    const nextLongest = Math.max(longestStreak, nextStreak);
    return {
      streak: nextStreak,
      longestStreak: nextLongest,
      lastActiveDay: localDay,
      changed: true,
    };
  }

  // Missed exactly 1 day and has a weekly freeze available -> preserve & increment
  if (lastActiveDay === twoDaysAgo && streak > 0 && freezeAvailable > 0) {
    const nextStreak = streak + 1;
    const nextLongest = Math.max(longestStreak, nextStreak);
    return {
      streak: nextStreak,
      longestStreak: nextLongest,
      lastActiveDay: localDay,
      changed: true,
      freezeUsed: true,
    };
  }

  const nextStreak = 1;
  const nextLongest = Math.max(longestStreak, nextStreak);
  return {
    streak: nextStreak,
    longestStreak: nextLongest,
    lastActiveDay: localDay,
    changed: true,
  };
}

/**
 * Single choke point for all learning activity (Phase 1.4, 1.11, 5B.2).
 * Writes an idempotent ActivityEvent, updates TopicMastery & DailyRollup,
 * and updates the user's timezone-aware streak.
 */
export async function recordActivity(user, event = {}) {
  const now = event.ts ? new Date(event.ts) : new Date();
  const tz = normalizeTimezone(event.timezone || user.timezone);
  const localDay = toLocalDay(now, tz);
  const idemKey = event.idemKey || `${event.type || "activity"}:${randomUUID()}`;
  const subjectId = event.subjectId || "general";
  const topicId = event.topicId || undefined;

  try {
    await ActivityEvent.create({
      userId: user._id,
      type: event.type,
      subjectId,
      topicId,
      correct: event.correct,
      durationMs: event.durationMs,
      score: event.score,
      localDay,
      ts: now,
      idemKey,
    });
  } catch (err) {
    // Duplicate idemKey (E11000) -> idempotent no-op
    if (err.code === 11000) {
      return {
        streak: user.streak,
        longestStreak: user.longestStreak || user.streak,
        localDay,
        duplicate: true,
        changedTopics: [],
      };
    }
    throw err;
  }

  // Compute increments for DailyRollup & TopicMastery
  const minutesInc = event.durationMs ? Math.max(0, Math.round(Number(event.durationMs) / 60000)) : 0;
  const hasQuestionCounts = Number(event.questionsCount) > 0;
  const attemptsInc = hasQuestionCounts
    ? Math.max(0, Number(event.questionsCount))
    : typeof event.correct === "boolean" || typeof event.score === "number"
    ? 1
    : 0;
  const correctInc = hasQuestionCounts
    ? Math.max(0, Number(event.correctCount) || 0)
    : typeof event.correct === "boolean"
    ? (event.correct ? 1 : 0)
    : typeof event.score === "number"
    ? (event.score >= 60 ? 1 : 0)
    : 0;

  const changedTopics = [];
  const rollupOps = [
    {
      updateOne: {
        filter: { userId: user._id, localDay },
        update: {
          $inc: {
            minutes: minutesInc,
            questions: attemptsInc,
            correct: correctInc,
          },
          $setOnInsert: { xp: 0 },
        },
        upsert: true,
      },
    },
  ];

  const masteryOps = [];
  if (topicId && attemptsInc > 0) {
    const scoreVal = typeof event.score === "number"
      ? Math.max(0, Math.min(100, Math.round(event.score)))
      : Math.round((correctInc / attemptsInc) * 100);
    masteryOps.push({
      updateOne: {
        filter: { userId: user._id, subjectId, topicId },
        update: {
          $inc: { attempts: attemptsInc, correct: correctInc },
          $set: { score: scoreVal, lastSeenAt: now },
          $setOnInsert: { nextReviewAt: now, interval: 1, ease: 2.5 },
        },
        upsert: true,
      },
    });
    changedTopics.push({ subjectId, topicId });
  }

  const weekKey = getIsoWeekKey(now);
  // Weekly streak freeze grant (1 per ISO week)
  let freezeAvailable = user.streakFreeze?.available ?? 1;
  let freezeGrantUpdated = false;
  if (user.streakFreeze?.lastGrantedWeek !== weekKey) {
    freezeAvailable = 1;
    freezeGrantUpdated = true;
  }

  const next = computeNextStreak({
    lastActiveDay: user.lastActiveDay,
    streak: user.streak || 0,
    longestStreak: user.longestStreak || user.streak || 0,
    localDay,
    freezeAvailable,
  });

  if (next.freezeUsed) {
    freezeAvailable = Math.max(0, freezeAvailable - 1);
  }

  // Server-verified XP calculation with daily + hourly caps (6A.1, 6A.7)
  const rawXp = computeRawEventXp(event);
  let xpAwarded = 0;
  if (rawXp > 0) {
    const oneHourAgo = new Date(now.getTime() - 3600 * 1000);
    const [todayTypeCount, recentEventsCount] = await Promise.all([
      ActivityEvent.countDocuments({ userId: user._id, type: event.type, localDay }),
      ActivityEvent.countDocuments({ userId: user._id, ts: { $gte: oneHourAgo } }),
    ]);
    const basePerEvent = XP_RULES[event.type]?.base || 10;
    const earnedTodayForType = Math.max(0, todayTypeCount - 1) * basePerEvent;
    const earnedLastHour = Math.max(0, recentEventsCount - 1) * basePerEvent;
    const capped = applyXpCaps({ type: event.type, rawXp, earnedTodayForType, earnedLastHour });
    xpAwarded = capped.awarded;
  }

  rollupOps[0].updateOne.update.$inc.xp = xpAwarded;
  delete rollupOps[0].updateOne.update.$setOnInsert;

  const dbWrites = [DailyRollup.bulkWrite(rollupOps, { ordered: false })];
  if (masteryOps.length) {
    dbWrites.push(TopicMastery.bulkWrite(masteryOps, { ordered: false }));
  }

  const tzChanged = event.timezone && normalizeTimezone(event.timezone) !== user.timezone;
  if (next.changed || tzChanged || !user.lastActiveDate || freezeGrantUpdated || next.freezeUsed) {
    user.streak = next.streak;
    user.longestStreak = next.longestStreak;
    user.lastActiveDay = next.lastActiveDay;
    user.lastActiveDate = now;
    if (tzChanged) user.timezone = tz;
    user.streakFreeze = {
      available: freezeAvailable,
      lastGrantedWeek: weekKey,
      restDayUsedDay: user.streakFreeze?.restDayUsedDay || "",
    };
    dbWrites.push(user.save({ validateBeforeSave: false }));
  }

  // Update UserStats (atomic XP + ISO weekKey rollover without cron)
  const existingStats = await UserStats.findOne({ userId: user._id }).lean();
  const nextXp = (existingStats?.xp || 0) + xpAwarded;
  const nextLevel = levelFromXp(nextXp);
  const nextWeeklyXp =
    existingStats?.weekKey === weekKey ? (existingStats.weeklyXp || 0) + xpAwarded : xpAwarded;
  const nextLongest = Math.max(existingStats?.longestStreak || 0, next.longestStreak);

  dbWrites.push(
    UserStats.updateOne(
      { userId: user._id },
      {
        $set: {
          xp: nextXp,
          level: nextLevel,
          weekKey,
          weeklyXp: nextWeeklyXp,
          longestStreak: nextLongest,
        },
      },
      { upsert: true }
    )
  );

  await Promise.all(dbWrites);

  // Sync Redis leaderboard if configured
  getLeaderboardStore()
    .recordWeeklyXp({
      userId: user._id,
      weekKey,
      weeklyXp: nextWeeklyXp,
      optedIn: Boolean(user.gamification?.globalLeaderboardOptIn),
      isDemo: Boolean(user.isDemo),
    })
    .catch(() => {});

  // Update Duo Streaks with accepted friends active in the same UTC day (6.3)
  let maxDuoStreak = 0;
  const utcDay = now.toISOString().slice(0, 10);
  try {
    const friendships = await Friendship.find({
      status: "accepted",
      $or: [{ requester: user._id }, { recipient: user._id }],
    }).lean();

    if (friendships.length > 0) {
      const friendIds = friendships.map((f) =>
        String(f.requester) === String(user._id) ? f.recipient : f.requester
      );
      const friends = await User.find({ _id: { $in: friendIds } })
        .select("_id lastActiveDate")
        .lean();

      const activeFriends = friends.filter(
        (f) => f.lastActiveDate && new Date(f.lastActiveDate).toISOString().slice(0, 10) === utcDay
      );

      for (const f of activeFriends) {
        const pair = [String(user._id), String(f._id)].sort();
        const duo = await DuoStreak.findOne({ users: pair });
        if (!duo) {
          const created = await DuoStreak.create({
            users: pair,
            count: 1,
            lastBothActiveDay: utcDay,
            updatedAt: now,
          });
          maxDuoStreak = Math.max(maxDuoStreak, created.count);
        } else if (duo.lastBothActiveDay !== utcDay) {
          const yesterdayUtc = previousDayString(utcDay);
          duo.count = duo.lastBothActiveDay === yesterdayUtc ? duo.count + 1 : 1;
          duo.lastBothActiveDay = utcDay;
          duo.updatedAt = now;
          await duo.save();
          maxDuoStreak = Math.max(maxDuoStreak, duo.count);
        } else {
          maxDuoStreak = Math.max(maxDuoStreak, duo.count);
        }
      }
    }
  } catch {
    // Non-fatal: duo streak sync should never break core activity recording
  }

  // Evaluate badges (6A.4)
  let newBadges = [];
  try {
    const [earnedDocs, totalEvents, quizCount, tutorCount, taskCount, assignmentCount, doubtCount] =
      await Promise.all([
        UserBadge.find({ userId: user._id }).select("badgeId").lean(),
        ActivityEvent.countDocuments({ userId: user._id }),
        ActivityEvent.countDocuments({ userId: user._id, type: "quiz_submit" }),
        ActivityEvent.countDocuments({ userId: user._id, type: "tutor_ask" }),
        ActivityEvent.countDocuments({ userId: user._id, type: "task_complete" }),
        ActivityEvent.countDocuments({ userId: user._id, type: "assignment_submit" }),
        ActivityEvent.countDocuments({ userId: user._id, type: "doubt_post" }),
      ]);

    const earnedSet = new Set(earnedDocs.map((b) => b.badgeId));
    newBadges = evaluateNewBadges({
      eventType: event.type,
      earnedBadgeIds: earnedSet,
      context: {
        event,
        totalEvents,
        quizCount,
        tutorCount,
        taskCount,
        assignmentCount,
        doubtCount,
        streak: user.streak,
        level: nextLevel,
        maxDuoStreak,
      },
    });

    if (newBadges.length > 0) {
      await UserBadge.insertMany(
        newBadges.map((b) => ({ userId: user._id, badgeId: b.id, earnedAt: now })),
        { ordered: false }
      ).catch(() => {});
    }
  } catch {
    newBadges = [];
  }

  return {
    streak: user.streak,
    longestStreak: user.longestStreak,
    localDay,
    duplicate: false,
    changedTopics,
    xpAwarded,
    level: nextLevel,
    newBadges: newBadges.map((b) => ({ id: b.id, name: b.name, tier: b.tier })),
    freezeUsed: next.freezeUsed,
  };
}
