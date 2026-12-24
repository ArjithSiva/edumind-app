import { describe, it, expect, vi, beforeEach } from "vitest";
import { savedQuestions } from "../routes/quiz.js";

const taskFindMock = vi.fn();
const notifUpdateOneMock = vi.fn();
const notifCreateMock = vi.fn();
const sendPushMock = vi.fn(async () => ({ sent: 1, removed: 0 }));

vi.mock("../models/index.js", () => ({
  Task: { find: (...args) => taskFindMock(...args) },
  Notification: {
    updateOne: (...args) => notifUpdateOneMock(...args),
    create: (...args) => notifCreateMock(...args),
  },
  RateLimitBucket: {},
}));

vi.mock("./push.js", () => ({
  sendPushToUser: (...args) => sendPushMock(...args),
}));

const { dueTasks, remindDueTasks } = await import("./notify.js");

describe("dueTasks", () => {
  const now = new Date("2026-12-24T01:00:00Z"); // 06:30 on the 24th in India
  const tasks = [
    { title: "overdue", scheduledFor: "2026-12-22T06:00:00Z" },
    { title: "tonight", scheduledFor: "2026-12-24T17:00:00Z" },
    { title: "tomorrow", scheduledFor: "2026-12-24T19:00:00Z" }, // 00:30 on the 25th in India
    { title: "done", scheduledFor: "2026-12-22T06:00:00Z", completed: true },
  ];

  it("uses the learner's local day", () => {
    expect(dueTasks(tasks, "Asia/Kolkata", now).map((t) => t.title)).toEqual(["overdue", "tonight"]);
  });
});

describe("remindDueTasks soft-dismiss non-resurrection", () => {
  beforeEach(() => {
    taskFindMock.mockReset();
    notifUpdateOneMock.mockReset();
    sendPushMock.mockReset();
  });

  function mockDueTask() {
    taskFindMock.mockReturnValue({
      select: () => ({
        sort: () => ({
          limit: () => ({
            lean: async () => [{ title: "Revise Trees", scheduledFor: new Date().toISOString(), completed: false }],
          }),
        }),
      }),
    });
  }

  it("dedupes across ALL docs (including dismissedAt != null) and does not re-push when already present", async () => {
    mockDueTask();
    notifUpdateOneMock.mockResolvedValue({ matchedCount: 1, upsertedCount: 0 });

    await remindDueTasks({ _id: "u1", timezone: "UTC" }, "UTC");

    expect(notifUpdateOneMock).toHaveBeenCalledTimes(1);
    const [filter, update, opts] = notifUpdateOneMock.mock.calls[0];
    expect(filter).toEqual({ userId: "u1", dedupeKey: expect.stringMatching(/^due:\d{4}-\d{2}-\d{2}$/) });
    expect("dismissedAt" in filter).toBe(false);
    expect(update.$setOnInsert.dismissedAt).toBeNull();
    expect(opts).toEqual({ upsert: true });
    expect(sendPushMock).not.toHaveBeenCalled();
  });

  it("dispatches Web Push only when a new reminder is actually inserted", async () => {
    mockDueTask();
    notifUpdateOneMock.mockResolvedValue({ matchedCount: 0, upsertedCount: 1 });

    await remindDueTasks({ _id: "u1", timezone: "UTC" }, "UTC");

    expect(sendPushMock).toHaveBeenCalledTimes(1);
    expect(sendPushMock).toHaveBeenCalledWith("u1", expect.objectContaining({ url: "/?tab=planner" }));
  });
});

describe("savedQuestions", () => {
  const quizzes = [{ _id: "q1", topic: "Joins", bookmarkedIndices: [0], questions: [{ q: "Pick", options: ["a", "b"], answerIndex: 1 }] }];

  it("hides answers until the quiz has been submitted", () => {
    expect(savedQuestions(quizzes, new Set())).toEqual([]);
    expect(savedQuestions(quizzes, new Set(["q1"]))[0].answer).toBe("b");
  });
});
