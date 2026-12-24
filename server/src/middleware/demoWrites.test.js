import { describe, it, expect, vi } from "vitest";
import { denyDemoWrites } from "./auth.js";
import { describeRef } from "../../../packages/shared/src/catalog.js";

function run(method, isDemo) {
  const res = { status: vi.fn().mockReturnThis(), json: vi.fn() };
  const next = vi.fn();
  denyDemoWrites({ method, user: { isDemo } }, res, next);
  return { res, next };
}

describe("denyDemoWrites", () => {
  it("lets demo guests read", () => expect(run("GET", true).next).toHaveBeenCalled());
  it("blocks demo writes", () => expect(run("POST", true).res.status).toHaveBeenCalledWith(403));
  it("lets real accounts write", () => expect(run("POST", false).next).toHaveBeenCalled());
});

describe("describeRef", () => {
  it("names catalog topics", () =>
    expect(describeRef("dsa-recursion")).toEqual({ topic: "Recursion", subject: "Data Structures" }));
  it("reads custom slugs", () => expect(describeRef("custom:signal-flow").topic).toBe("signal flow"));
});
