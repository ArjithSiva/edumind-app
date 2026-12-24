import { describe, it, expect, vi, beforeEach } from "vitest";
import express from "express";
import request from "supertest";
import mongoose from "mongoose";

const USER_ID = new mongoose.Types.ObjectId();
const OTHER_USER_ID = new mongoose.Types.ObjectId();
const NOTIF_ID = new mongoose.Types.ObjectId();

let currentUser = { _id: USER_ID, isDemo: false };

const findOneAndDeleteMock = vi.fn();
const deleteManyMock = vi.fn();

vi.mock("../middleware/auth.js", async () => {
  const actual = await vi.importActual("../middleware/auth.js");
  return {
    ...actual,
    protect: (req, _res, next) => {
      req.user = currentUser;
      next();
    },
  };
});

vi.mock("../models/index.js", () => ({
  Notification: {
    find: vi.fn(),
    countDocuments: vi.fn(),
    updateMany: vi.fn(),
    findOneAndUpdate: vi.fn(),
    findOneAndDelete: (...args) => findOneAndDeleteMock(...args),
    deleteMany: (...args) => deleteManyMock(...args),
  },
}));

vi.mock("../services/notify.js", () => ({
  remindDueTasks: vi.fn().mockResolvedValue(undefined),
}));

const { default: notificationsRoutes } = await import("./notifications.js");

function makeApp() {
  const app = express();
  app.use(express.json());
  app.use("/api/notifications", notificationsRoutes);
  return app;
}

describe("DELETE /api/notifications routes", () => {
  beforeEach(() => {
    currentUser = { _id: USER_ID, isDemo: false };
    findOneAndDeleteMock.mockReset();
    deleteManyMock.mockReset();
  });

  it("deletes own notification by id", async () => {
    findOneAndDeleteMock.mockReturnValue({
      lean: vi.fn().mockResolvedValue({ _id: NOTIF_ID, userId: USER_ID }),
    });

    const res = await request(makeApp()).delete(`/api/notifications/${NOTIF_ID}`);

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ok: true });
    expect(findOneAndDeleteMock).toHaveBeenCalledWith({
      _id: String(NOTIF_ID),
      userId: USER_ID,
    });
  });

  it("returns 404 when notification belongs to another user or does not exist", async () => {
    findOneAndDeleteMock.mockReturnValue({
      lean: vi.fn().mockResolvedValue(null),
    });

    const res = await request(makeApp()).delete(`/api/notifications/${NOTIF_ID}`);

    expect(res.status).toBe(404);
    expect(res.body.message).toMatch(/not found/i);
    expect(findOneAndDeleteMock).toHaveBeenCalledWith({
      _id: String(NOTIF_ID),
      userId: USER_ID,
    });
    expect(findOneAndDeleteMock).not.toHaveBeenCalledWith(
      expect.objectContaining({ userId: OTHER_USER_ID })
    );
  });

  it("returns 400 for an invalid ObjectId", async () => {
    const res = await request(makeApp()).delete("/api/notifications/not-a-valid-id");

    expect(res.status).toBe(400);
    expect(findOneAndDeleteMock).not.toHaveBeenCalled();
  });

  it("blocks demo users from deleting a single notification with 403", async () => {
    currentUser = { _id: USER_ID, isDemo: true };

    const res = await request(makeApp()).delete(`/api/notifications/${NOTIF_ID}`);

    expect(res.status).toBe(403);
    expect(findOneAndDeleteMock).not.toHaveBeenCalled();
  });

  it("clears all notifications scoped to the current user", async () => {
    deleteManyMock.mockResolvedValue({ deletedCount: 4 });

    const res = await request(makeApp()).delete("/api/notifications");

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ok: true, deletedCount: 4 });
    expect(deleteManyMock).toHaveBeenCalledWith({ userId: USER_ID });
  });

  it("blocks demo users from clearing all notifications with 403", async () => {
    currentUser = { _id: USER_ID, isDemo: true };

    const res = await request(makeApp()).delete("/api/notifications");

    expect(res.status).toBe(403);
    expect(deleteManyMock).not.toHaveBeenCalled();
  });
});
