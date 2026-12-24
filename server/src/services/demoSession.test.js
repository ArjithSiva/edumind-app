import { describe, it, expect, beforeEach } from "vitest";
import { setAuthCookie, AUTH_COOKIE_NAME } from "../middleware/auth.js";
import { cleanupExpiredDemoUsers, resetCleanupThrottleForTests } from "./demoSession.js";

describe("ephemeral demo sessions & session-only cookies (Phase 5)", () => {
  beforeEach(() => {
    resetCleanupThrottleForTests();
  });

  it("omits maxAge and expires on session-only demo auth cookies", () => {
    const captured = {};
    const res = {
      cookie(name, value, opts) {
        captured.name = name;
        captured.value = value;
        captured.opts = opts;
      },
    };
    setAuthCookie(res, "jwt-demo", { sessionOnly: true });
    expect(captured.name).toBe(AUTH_COOKIE_NAME);
    expect(captured.opts.httpOnly).toBe(true);
    expect(captured.opts.sameSite).toBe("lax");
    expect(captured.opts.maxAge).toBeUndefined();
    expect(captured.opts.expires).toBeUndefined();

    setAuthCookie(res, "jwt-regular");
    expect(captured.opts.maxAge).toBe(7 * 24 * 60 * 60 * 1000);
  });

  it("erases only expired ephemeral demo users via eraseFn", async () => {
    const now = Date.now();
    const users = [
      { _id: "exp1", isEphemeralDemo: true, demoExpiresAt: new Date(now - 1000) },
      { _id: "live1", isEphemeralDemo: true, demoExpiresAt: new Date(now + 60_000) },
      { _id: "real1", isEphemeralDemo: false, demoExpiresAt: null },
    ];
    const erased = [];
    const fakeModel = {
      find(filter) {
        const matched = users.filter(
          (u) =>
            u.isEphemeralDemo === filter.isEphemeralDemo &&
            u.demoExpiresAt &&
            u.demoExpiresAt < filter.demoExpiresAt.$lt
        );
        return {
          select() {
            return {
              async lean() {
                return matched;
              },
            };
          },
        };
      },
    };

    const count = await cleanupExpiredDemoUsers({
      force: true,
      model: fakeModel,
      eraseFn: async (id) => erased.push(id),
      now,
    });
    expect(count).toBe(1);
    expect(erased).toEqual(["exp1"]);

    // Second call inside throttle window skips DB scan
    const second = await cleanupExpiredDemoUsers({
      model: fakeModel,
      eraseFn: async (id) => erased.push(id),
      now: now + 1000,
    });
    expect(second).toBe(0);
    expect(erased).toEqual(["exp1"]);
  });
});
