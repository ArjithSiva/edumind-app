import { Notification, Task } from "../models/index.js";
import { toLocalDay, normalizeTimezone } from "./activity.js";
import { sendPushToUser } from "./push.js";
import { logger } from "../lib/logger.js";

/** Adds a bell notification and dispatches Web Push. Never fails the request that triggered it. */
export async function notify(userId, { kind = "info", title, body = "", link = "" }) {
  try {
    const cleanBody = String(body).slice(0, 200);
    await Notification.create({ userId, kind, title, body: cleanBody, link });
    void sendPushToUser(userId, {
      title,
      body: cleanBody,
      url: link || "/",
      tag: `edumind:${kind}`,
    });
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
 * (no cron job needed). Matches across ALL docs for that dedupeKey (including
 * soft-dismissed ones) so deleted reminders are never recreated.
 */
export async function remindDueTasks(user, timezone) {
  try {
    const tz = normalizeTimezone(timezone || user.timezone);
    const open = await Task.find({ user: user._id, completed: false })
      .select("title scheduledFor completed").sort({ scheduledFor: 1 }).limit(200).lean();
    const due = dueTasks(open, tz);
    if (!due.length) return;
    const today = toLocalDay(new Date(), tz);
    const dedupeKey = `due:${today}`;
    const title = due.length === 1 ? "1 study task due" : `${due.length} study tasks due`;
    const body = due.slice(0, 3).map((t) => t.title).join(", ").slice(0, 200);
    const link = "/?tab=planner";
    const result = await Notification.updateOne(
      { userId: user._id, dedupeKey },
      {
        $setOnInsert: {
          userId: user._id,
          dedupeKey,
          kind: "reminder",
          title,
          body,
          link,
          dismissedAt: null,
        },
      },
      { upsert: true }
    );
    if (result?.upsertedCount > 0) {
      void sendPushToUser(user._id, {
        title,
        body,
        url: link,
        tag: `edumind:${dedupeKey}`,
      });
    }
  } catch (err) {
    logger.warn({ err: err.message }, "due reminder not saved");
  }
}
