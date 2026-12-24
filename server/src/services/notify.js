import { Notification, Task } from "../models/index.js";
import { toLocalDay, normalizeTimezone } from "./activity.js";
import { logger } from "../lib/logger.js";

/** Adds a bell notification. Never fails the request that triggered it. */
export async function notify(userId, { kind = "info", title, body = "", link = "" }) {
  try {
    await Notification.create({ userId, kind, title, body: String(body).slice(0, 200), link });
  } catch (err) {
    logger.warn({ err: err.message }, "notification not saved");
  }
}

/** Open tasks scheduled for today or earlier, judged in the learner's timezone. */
export function dueTasks(tasks, timezone, now = new Date()) {
  const tz = normalizeTimezone(timezone);
  const today = toLocalDay(now, tz);
  return tasks.filter((t) => !t.completed && toLocalDay(new Date(t.scheduledFor), tz) <= today);
}

/**
 * One "tasks due" reminder per learner per local day, created when the bell loads
 * (no cron job needed).
 */
export async function remindDueTasks(user, timezone) {
  try {
    const tz = normalizeTimezone(timezone || user.timezone);
    const open = await Task.find({ user: user._id, completed: false })
      .select("title scheduledFor completed").sort({ scheduledFor: 1 }).limit(200).lean();
    const due = dueTasks(open, tz);
    if (!due.length) return;
    const dedupeKey = `due:${toLocalDay(new Date(), tz)}`;
    await Notification.updateOne(
      { userId: user._id, dedupeKey },
      {
        $setOnInsert: {
          userId: user._id,
          dedupeKey,
          kind: "reminder",
          title: due.length === 1 ? "1 study task due" : `${due.length} study tasks due`,
          body: due.slice(0, 3).map((t) => t.title).join(", ").slice(0, 200),
          link: "/?tab=planner",
        },
      },
      { upsert: true }
    );
  } catch (err) {
    logger.warn({ err: err.message }, "due reminder not saved");
  }
}
