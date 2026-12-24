import { describe, it, expect, beforeAll, vi } from "vitest";
import request from "supertest";

vi.mock("./lib/mongo.js", () => ({
  ensureMongo: (_req, _res, next) => next(),
  connectMongo: async () => {},
}));

vi.mock("./services/rateLimitStore.js", () => ({
  createRateLimitStore: () => undefined,
}));

let app;

beforeAll(async () => {
  process.env.MONGO_URI = "mongodb://127.0.0.1:27017/edumind_test";
  process.env.JWT_SECRET = "test-secret-key-at-least-32-characters-long";
  process.env.AI_PROVIDER = "mock";
  process.env.NODE_ENV = "test";
  const mod = await import("./app.js");
  app = mod.default;
});

describe("API core & OpenAPI contract (Phase 9)", () => {
  it("GET /api/health returns ok", async () => {
    const res = await request(app).get("/api/health");
    expect(res.status).toBe(200);
    expect(res.body.status).toBe("ok");
  });

  it("GET /api/docs returns valid OpenAPI 3.1 spec", async () => {
    const res = await request(app).get("/api/docs");
    expect(res.status).toBe(200);
    expect(res.body.openapi).toMatch(/^3\./);
    expect(res.body.paths).toBeTruthy();
  });

  it("rejects unauthenticated access to protected routes with 401", async () => {
    const res = await request(app).get("/api/auth/me");
    expect(res.status).toBe(401);
  });

  it("mounts DELETE /api/notifications routes (401 unauth, not 404)", async () => {
    const clearRes = await request(app).delete("/api/notifications");
    expect(clearRes.status).toBe(401);
    const oneRes = await request(app).delete("/api/notifications/507f1f77bcf86cd799439011");
    expect(oneRes.status).toBe(401);
  });

  it("returns 404 JSON on unknown API routes", async () => {
    const res = await request(app).get("/api/does-not-exist-xyz");
    expect(res.status).toBe(404);
  });
});

describe("regressions found in the pre-deploy audit", () => {
  it("rejects unauthenticated ai-check (it makes a billable upstream call)", async () => {
    const res = await request(app).get("/api/health/ai-check");
    expect(res.status).toBe(401);
  });

  it("maps a disallowed CORS origin to 403, not 500", async () => {
    const res = await request(app).get("/api/health").set("Origin", "https://evil.example");
    expect(res.status).toBe(403);
  });

  it("maps invalid ObjectIds to 400 via the error handler", async () => {
    const { errorHandler } = await import("./middleware/error.js");
    const out = {};
    const res = { statusCode: 200, status(c) { out.status = c; return this; }, json(b) { out.body = b; return this; } };
    errorHandler(Object.assign(new Error("Cast to ObjectId failed"), { name: "CastError" }), {}, res, () => {});
    expect(out.status).toBe(400);
  });
});
