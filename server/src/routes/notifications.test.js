import { describe, it, expect, vi, beforeEach } from "vitest";
import express from "express";
import request from "supertest";
import mongoose from "mongoose";

const USER_ID = new mongoose.Types.ObjectId();
const OTHER_USER_ID = new mongoose.Types.ObjectId();
const NOTIF_ID = new mongoose.Types.ObjectId();

let currentUser = { _id: USER_ID, isDemo: false };

const findMock = vi.fn();
const countDocumentsMock = vi.fn();
const updateManyMock = vi.fn();
const findOneAndUpdateMock = vi.fn();
const subFindOneAndUpdateMock = vi.fn();
const subDeleteManyMock = vi.fn();
const subCountDocumentsMock = vi.fn();
const isPushConfiguredMock = vi.fn(() => false);
const getVapidPublicKeyMock = vi.fn(() => null);
const sendPushToUserMock = vi.fn(async () => ({ sent: 1, removed: 0 }));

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
    find: (...args) => findMock(...args),
    countDocuments: (...args) => countDocumentsMock(...args),
    updateMany: (...args) => updateManyMock(...args),
    findOneAndUpdate: (...args) => findOneAndUpdateMock(...args),
  },
  PushSubscription: {
    findOneAndUpdate: (...args) => subFindOneAndUpdateMock(...args),
    deleteMany: (...args) => subDeleteManyMock(...args),
    countDocuments: (...args) => subCountDocumentsMock(...args),
  },
  RateLimitBucket: {
    findOneAndUpdate: vi.fn().mockResolvedValue({ hits: 1, resetAt: new Date(Date.now() + 60_000) }),
    deleteOne: vi.fn().mockResolvedValue({}),
  },
}));

vi.mock("../services/notify.js", () => ({
  remindDueTasks: vi.fn().mockResolvedValue(undefined),
}));

vi.mock("../services/push.js", async () => {
  const actual = await vi.importActual("../services/push.js");
  return {
    ...actual,
    isPushConfigured: (...args) => isPushConfiguredMock(...args),
    getVapidPublicKey: (...args) => getVapidPublicKeyMock(...args),
    sendPushToUser: (...args) => sendPushToUserMock(...args),
  };
});

const { default: notificationsRoutes } = await import("./notifications.js");

function makeApp() {
  const app = express();
  app.use(express.json());
  app.use("/api/notifications", notificationsRoutes);
  return app;
}

describe("Notification soft-dismiss routes", () => {
  beforeEach(() => {
    currentUser = { _id: USER_ID, isDemo: false };
    findMock.mockReset();
    countDocumentsMock.mockReset();
    updateManyMock.mockReset();
    findOneAndUpdateMock.mockReset();
  });

  it("GET /api/notifications filters strictly on dismissedAt: null for items and unreadCount", async () => {
    const lean = vi.fn().mockResolvedValue([{ _id: NOTIF_ID, title: "Active", read: false }]);
    const limit = vi.fn().mockReturnValue({ lean });
    const sort = vi.fn().mockReturnValue({ limit });
    findMock.mockReturnValue({ sort });
    countDocumentsMock.mockResolvedValue(1);

    const res = await request(makeApp()).get("/api/notifications?limit=12");

    expect(res.status).toBe(200);
    expect(res.body.unreadCount).toBe(1);
    expect(findMock).toHaveBeenCalledWith({ userId: USER_ID, dismissedAt: null });
    expect(countDocumentsMock).toHaveBeenCalledWith({
      userId: USER_ID,
      dismissedAt: null,
      read: false,
    });
  });

  it("soft-dismisses own notification by id (sets dismissedAt and read: true)", async () => {
    findOneAndUpdateMock.mockReturnValue({
      lean: vi.fn().mockResolvedValue({ _id: NOTIF_ID, userId: USER_ID, read: true }),
    });

    const res = await request(makeApp()).delete(`/api/notifications/${NOTIF_ID}`);

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ok: true });
    expect(findOneAndUpdateMock).toHaveBeenCalledWith(
      { _id: String(NOTIF_ID), userId: USER_ID, dismissedAt: null },
      { $set: { dismissedAt: expect.any(Date), read: true } },
      { returnDocument: "after" }
    );
  });

  it("returns 404 when notification belongs to another user or is already dismissed", async () => {
    findOneAndUpdateMock.mockReturnValue({
      lean: vi.fn().mockResolvedValue(null),
    });

    const res = await request(makeApp()).delete(`/api/notifications/${NOTIF_ID}`);

    expect(res.status).toBe(404);
    expect(res.body.message).toMatch(/not found/i);
    expect(findOneAndUpdateMock).not.toHaveBeenCalledWith(
      expect.objectContaining({ userId: OTHER_USER_ID }),
      expect.anything(),
      expect.anything()
    );
  });

  it("returns 400 for an invalid ObjectId", async () => {
    const res = await request(makeApp()).delete("/api/notifications/not-a-valid-id");

    expect(res.status).toBe(400);
    expect(findOneAndUpdateMock).not.toHaveBeenCalled();
  });

  it("blocks demo users from deleting a single notification with 403", async () => {
    currentUser = { _id: USER_ID, isDemo: true };

    const res = await request(makeApp()).delete(`/api/notifications/${NOTIF_ID}`);

    expect(res.status).toBe(403);
    expect(findOneAndUpdateMock).not.toHaveBeenCalled();
  });

  it("clear-all soft-dismisses all undismissed notifications for the current user", async () => {
    updateManyMock.mockResolvedValue({ modifiedCount: 4 });

    const res = await request(makeApp()).delete("/api/notifications");

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ok: true, deletedCount: 4 });
    expect(updateManyMock).toHaveBeenCalledWith(
      { userId: USER_ID, dismissedAt: null },
      { $set: { dismissedAt: expect.any(Date), read: true } }
    );
  });

  it("blocks demo users from clearing all notifications with 403", async () => {
    currentUser = { _id: USER_ID, isDemo: true };

    const res = await request(makeApp()).delete("/api/notifications");

    expect(res.status).toBe(403);
    expect(updateManyMock).not.toHaveBeenCalled();
  });
});

describe("Web Push routes (/api/notifications/push/*)", () => {
  beforeEach(() => {
    currentUser = { _id: USER_ID, isDemo: false };
    subFindOneAndUpdateMock.mockReset();
    subDeleteManyMock.mockReset();
    subCountDocumentsMock.mockReset();
    isPushConfiguredMock.mockReset().mockReturnValue(false);
    getVapidPublicKeyMock.mockReset().mockReturnValue(null);
    sendPushToUserMock.mockReset().mockResolvedValue({ sent: 1, removed: 0 });
  });

  it("GET /push/config reports unconfigured cleanly without leaking keys", async () => {
    subCountDocumentsMock.mockResolvedValue(0);
    const res = await request(makeApp()).get("/api/notifications/push/config");
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ configured: false, publicKey: null, subscribedCount: 0 });
  });

  it("POST /push/subscribe accepts a valid HTTPS push endpoint", async () => {
    subFindOneAndUpdateMock.mockResolvedValue({});
    subCountDocumentsMock.mockResolvedValue(1);

    const res = await request(makeApp())
      .post("/api/notifications/push/subscribe")
      .send({
        endpoint: "https://fcm.googleapis.com/fcm/send/abc123",
        keys: { p256dh: "BNcRdreALRFXTkOOUHK1EtK2wtaz5Ry4YfYCA_0QTpQtUbVlUls0VJXg7A8u-Ts1XbjhazAkj7I99e8QcYP7DkM", auth: "tBHItJI5svbpez7KI4CCXg" },
      });

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ok: true, subscribedCount: 1 });
    expect(subFindOneAndUpdateMock).toHaveBeenCalledWith(
      { userId: USER_ID, endpoint: "https://fcm.googleapis.com/fcm/send/abc123" },
      expect.objectContaining({ $set: expect.objectContaining({ userId: USER_ID }) }),
      { upsert: true, returnDocument: "after" }
    );
  });

  it.each([
    "http://fcm.googleapis.com/fcm/send/abc",
    "https://localhost/push",
    "https://127.0.0.1/push",
    "https://10.0.0.5/push",
    "https://169.254.169.254/latest/meta-data",
    "https://[::1]/push",
    "https://internal.local/push",
  ])("POST /push/subscribe rejects unsafe endpoint %s with 400", async (endpoint) => {
    const res = await request(makeApp())
      .post("/api/notifications/push/subscribe")
      .send({ endpoint, keys: { p256dh: "key", auth: "auth" } });

    expect(res.status).toBe(400);
    expect(subFindOneAndUpdateMock).not.toHaveBeenCalled();
  });

  it("blocks demo users from subscribing or unsubscribing", async () => {
    currentUser = { _id: USER_ID, isDemo: true };
    const subRes = await request(makeApp())
      .post("/api/notifications/push/subscribe")
      .send({ endpoint: "https://fcm.googleapis.com/fcm/send/abc", keys: { p256dh: "k", auth: "a" } });
    const unsubRes = await request(makeApp()).delete("/api/notifications/push/unsubscribe");

    expect(subRes.status).toBe(403);
    expect(unsubRes.status).toBe(403);
  });

  it("DELETE /push/unsubscribe removes subscription scoped to userId", async () => {
    subDeleteManyMock.mockResolvedValue({ deletedCount: 1 });
    subCountDocumentsMock.mockResolvedValue(0);

    const res = await request(makeApp())
      .delete("/api/notifications/push/unsubscribe")
      .send({ endpoint: "https://fcm.googleapis.com/fcm/send/abc123" });

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ok: true, removed: 1, subscribedCount: 0 });
    expect(subDeleteManyMock).toHaveBeenCalledWith({
      userId: USER_ID,
      endpoint: "https://fcm.googleapis.com/fcm/send/abc123",
    });
  });

  it("POST /push/test returns 503 when VAPID is not configured", async () => {
    const res = await request(makeApp()).post("/api/notifications/push/test");
    expect(res.status).toBe(503);
    expect(sendPushToUserMock).not.toHaveBeenCalled();
  });

  it("POST /push/test dispatches when configured", async () => {
    isPushConfiguredMock.mockReturnValue(true);
    const res = await request(makeApp()).post("/api/notifications/push/test");
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ sent: 1, removed: 0 });
    expect(sendPushToUserMock).toHaveBeenCalledWith(USER_ID, expect.objectContaining({ url: "/settings" }));
  });
});
