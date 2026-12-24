import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import express from "express";
import request from "supertest";

const userFindMock = vi.fn();
const remindDueTasksMock = vi.fn(async () => {});
const remindStreakSaverMock = vi.fn(async () => true);
const cleanupMock = vi.fn(async () => 2);

vi.mock("../models/index.js", () => ({
  User: {
    find: (...args) => userFindMock(...args),
  },
}));

vi.mock("../services/notify.js", () => ({
  remindDueTasks: (...args) => remindDueTasksMock(...args),
  remindStreakSaver: (...args) => remindStreakSaverMock(...args),
}));

vi.mock("../services/demoSession.js", () => ({
  cleanupExpiredDemoUsers: (...args) => cleanupMock(...args),
}));

const { default: cronRoutes, isValidCronSecret } = await import("./cron.js");

function makeApp() {
  const app = express();
  app.use(express.json());
  app.use("/api/cron", cronRoutes);
  return app;
}

describe("GET/POST /api/cron/daily", () => {
  const prevSecret = process.env.CRON_SECRET;

  beforeEach(() => {
    userFindMock.mockReset();
    remindDueTasksMock.mockReset();
    remindStreakSaverMock.mockReset().mockResolvedValue(true);
    cleanupMock.mockReset().mockResolvedValue(2);
    delete process.env.CRON_SECRET;
  });

  afterEach(() => {
    if (prevSecret === undefined) delete process.env.CRON_SECRET;
    else process.env.CRON_SECRET = prevSecret;
  });

  it("returns 503 when CRON_SECRET is not configured", async () => {
    const res = await request(makeApp()).get("/api/cron/daily");
    expect(res.status).toBe(503);
    expect(userFindMock).not.toHaveBeenCalled();
  });

  it("returns 401 when secret is missing or mismatched", async () => {
    process.env.CRON_SECRET = "super-secret-cron-token";
    const missing = await request(makeApp()).get("/api/cron/daily");
    const wrong = await request(makeApp())
      .get("/api/cron/daily")
      .set("Authorization", "Bearer wrong-token");
    expect(missing.status).toBe(401);
    expect(wrong.status).toBe(401);
    expect(isValidCronSecret("short", "longer-secret")).toBe(false);
    expect(isValidCronSecret("super-secret-cron-token", "super-secret-cron-token")).toBe(true);
  });

  it("runs due reminders, streak savers, and demo cleanup with valid Bearer or x-cron-secret", async () => {
    process.env.CRON_SECRET = "super-secret-cron-token";
    userFindMock.mockReturnValue({
      select: () => ({
        limit: () => ({
          lean: async () => [
            { _id: "u1", timezone: "Asia/Kolkata", streak: 5, lastActiveDay: "2026-12-23" },
            { _id: "u2", timezone: "UTC", streak: 0, lastActiveDay: "2026-12-24" },
          ],
        }),
      }),
    });

    const res = await request(makeApp())
      .post("/api/cron/daily")
      .set("x-cron-secret", "super-secret-cron-token");

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ok: true, dueChecked: 2, streakSent: 2, demoCleaned: 2 });
    expect(remindDueTasksMock).toHaveBeenCalledTimes(2);
    expect(remindStreakSaverMock).toHaveBeenCalledTimes(2);
    expect(cleanupMock).toHaveBeenCalledWith({ force: true });
  });
});
