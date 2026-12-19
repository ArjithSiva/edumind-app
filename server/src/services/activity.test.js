import { describe, it, expect } from "vitest";
import { toLocalDay, computeNextStreak, normalizeTimezone } from "./activity.js";

describe("activity timezone & streak logic", () => {
  it("normalizes invalid timezones to UTC", () => {
    expect(normalizeTimezone("Asia/Kolkata")).toBe("Asia/Kolkata");
    expect(normalizeTimezone("Invalid/Zone")).toBe("UTC");
    expect(normalizeTimezone("")).toBe("UTC");
  });

  it("handles DST-free IST day boundaries around 23:59 -> 00:01 IST", () => {
    // 2026-12-18 18:29:00 UTC = 2026-12-18 23:59:00 IST
    const beforeMidnightIST = new Date("2026-12-18T18:29:00.000Z");
    // 2026-12-18 18:31:00 UTC = 2026-12-19 00:01:00 IST
    const afterMidnightIST = new Date("2026-12-18T18:31:00.000Z");

    const day1 = toLocalDay(beforeMidnightIST, "Asia/Kolkata");
    const day2 = toLocalDay(afterMidnightIST, "Asia/Kolkata");

    expect(day1).toBe("2026-12-18");
    expect(day2).toBe("2026-12-19");

    const res = computeNextStreak({
      lastActiveDay: day1,
      streak: 3,
      longestStreak: 5,
      localDay: day2,
    });
    expect(res).toEqual({
      streak: 4,
      longestStreak: 5,
      lastActiveDay: "2026-12-19",
      changed: true,
    });
  });

  it("starts streak at 1 on first activity", () => {
    const res = computeNextStreak({
      lastActiveDay: undefined,
      streak: 0,
      longestStreak: 0,
      localDay: "2026-12-18",
    });
    expect(res.streak).toBe(1);
    expect(res.longestStreak).toBe(1);
    expect(res.changed).toBe(true);
  });

  it("does not increment streak twice on the same local day", () => {
    const res = computeNextStreak({
      lastActiveDay: "2026-12-18",
      streak: 4,
      longestStreak: 4,
      localDay: "2026-12-18",
    });
    expect(res.streak).toBe(4);
    expect(res.changed).toBe(false);
  });

  it("resets streak to 1 on a missed day while preserving longestStreak", () => {
    const res = computeNextStreak({
      lastActiveDay: "2026-12-16",
      streak: 7,
      longestStreak: 7,
      localDay: "2026-12-18",
    });
    expect(res.streak).toBe(1);
    expect(res.longestStreak).toBe(7);
    expect(res.changed).toBe(true);
  });

  it("does not reset the streak when the local day moves backwards (timezone change)", () => {
    const res = computeNextStreak({
      lastActiveDay: "2026-12-19",
      streak: 5,
      longestStreak: 7,
      localDay: "2026-12-18",
    });
    expect(res.streak).toBe(5);
    expect(res.changed).toBe(false);
    expect(res.lastActiveDay).toBe("2026-12-19");
  });
});
