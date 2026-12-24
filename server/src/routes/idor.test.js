import { describe, it, expect, vi, beforeEach } from "vitest";
import express from "express";
import request from "supertest";
import mongoose from "mongoose";

const USER_ID = new mongoose.Types.ObjectId();
const OTHER_USER_ID = new mongoose.Types.ObjectId();
const TARGET_ID = new mongoose.Types.ObjectId();

const goalDeleteOneMock = vi.fn();
const chatMsgFindOneAndUpdateMock = vi.fn();
const studyGroupFindByIdMock = vi.fn();

vi.mock("../middleware/auth.js", async () => {
  const actual = await vi.importActual("../middleware/auth.js");
  return {
    ...actual,
    protect: (req, _res, next) => {
      req.user = { _id: USER_ID, isDemo: false, timezone: "UTC", subjects: ["CS"] };
      next();
    },
  };
});

vi.mock("../models/index.js", () => ({
  Goal: { deleteOne: (...args) => goalDeleteOneMock(...args), findOne: vi.fn(), create: vi.fn() },
  Task: { find: vi.fn(), deleteOne: vi.fn(), deleteMany: vi.fn() },
  Attempt: { find: vi.fn() },
  ChatMessage: { findOneAndUpdate: (...args) => chatMsgFindOneAndUpdateMock(...args) },
  ChatSessionMeta: { findOneAndUpdate: vi.fn() },
  StudyGroup: { findById: (...args) => studyGroupFindByIdMock(...args) },
  GroupMember: { findOne: vi.fn(), find: vi.fn(), deleteMany: vi.fn(), deleteOne: vi.fn() },
  GroupPost: { deleteMany: vi.fn() },
  GroupReply: { deleteMany: vi.fn() },
  StudyProfile: {},
  User: {},
  UserStats: {},
  RateLimitBucket: {
    findOneAndUpdate: vi.fn().mockResolvedValue({ hits: 1, resetAt: new Date(Date.now() + 60_000) }),
    deleteOne: vi.fn().mockResolvedValue({}),
  },
}));

const { default: plannerRoutes } = await import("./planner.js");
const { default: tutorRoutes } = await import("./tutor.js");
const { default: groupsRoutes } = await import("./groups.js");

function makeApp() {
  const app = express();
  app.use(express.json());
  app.use("/api/planner", plannerRoutes);
  app.use("/api/tutor", tutorRoutes);
  app.use("/api/groups", groupsRoutes);
  return app;
}

describe("IDOR & ownership checks", () => {
  beforeEach(() => {
    goalDeleteOneMock.mockReset();
    chatMsgFindOneAndUpdateMock.mockReset();
    studyGroupFindByIdMock.mockReset();
  });

  it("DELETE /api/planner/goals/:id returns 404 when goal belongs to another user or does not exist", async () => {
    goalDeleteOneMock.mockResolvedValue({ deletedCount: 0 });
    const res = await request(makeApp()).delete(`/api/planner/goals/${TARGET_ID}`);
    expect(res.status).toBe(404);
    expect(goalDeleteOneMock).toHaveBeenCalledWith({ _id: String(TARGET_ID), user: USER_ID });
  });

  it("POST /api/tutor/messages/:id/feedback returns 404 for another user's message", async () => {
    chatMsgFindOneAndUpdateMock.mockReturnValue({ lean: async () => null });
    const res = await request(makeApp())
      .post(`/api/tutor/messages/${TARGET_ID}/feedback`)
      .send({ feedback: "up" });
    expect(res.status).toBe(404);
    expect(chatMsgFindOneAndUpdateMock).toHaveBeenCalledWith(
      { _id: String(TARGET_ID), user: USER_ID, role: "assistant" },
      { $set: { feedback: "up" } },
      { returnDocument: "after" }
    );
  });

  it("DELETE /api/groups/:id returns 403 when requester is not the group owner", async () => {
    studyGroupFindByIdMock.mockResolvedValue({
      _id: TARGET_ID,
      ownerId: OTHER_USER_ID,
      deleteOne: vi.fn(),
    });
    const res = await request(makeApp()).delete(`/api/groups/${TARGET_ID}`);
    expect(res.status).toBe(403);
  });
});
