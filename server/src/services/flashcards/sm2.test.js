import { describe, it, expect } from "vitest";
import { computeSm2 } from "./sm2.js";

describe("SM-2 spaced repetition", () => {
  const baseDate = new Date("2026-12-18T10:00:00.000Z");

  it("resets repetitions and sets 1-day interval when quality < 3", () => {
    const next = computeSm2({ ease: 2.5, interval: 12, repetitions: 4 }, 1, baseDate);
    expect(next.repetitions).toBe(0);
    expect(next.interval).toBe(1);
    expect(next.dueAt.toISOString()).toBe("2026-12-19T10:00:00.000Z");
  });

  it("progresses 1 -> 6 -> ~15 days on repeated good recalls", () => {
    const r1 = computeSm2({ ease: 2.5, interval: 0, repetitions: 0 }, 4, baseDate);
    expect(r1.repetitions).toBe(1);
    expect(r1.interval).toBe(1);

    const r2 = computeSm2(r1, 4, baseDate);
    expect(r2.repetitions).toBe(2);
    expect(r2.interval).toBe(6);

    const r3 = computeSm2(r2, 5, baseDate);
    expect(r3.repetitions).toBe(3);
    expect(r3.interval).toBeGreaterThanOrEqual(14);
  });

  it("never drops ease below 1.3", () => {
    let state = { ease: 1.35, interval: 6, repetitions: 2 };
    for (let i = 0; i < 5; i++) {
      state = computeSm2(state, 0, baseDate);
    }
    expect(state.ease).toBeGreaterThanOrEqual(1.3);
  });
});
