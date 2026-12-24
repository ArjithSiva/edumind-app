import { describe, it, expect } from "vitest";
import { scoreStudyPartnerMatch } from "./matching.js";

describe("Study Groups — deterministic partner matching (6B.3)", () => {
  it("scores exact match at 100 and partial match proportionally", () => {
    const me = {
      subjectIds: ["dsa", "sql"],
      examOrGoal: "GATE",
      level: 2,
      availabilitySlots: ["evening", "weekend"],
    };

    const exact = scoreStudyPartnerMatch(me, { ...me });
    expect(exact.score).toBe(100);
    expect(exact.breakdown).toEqual({
      subjectOverlapPct: 100,
      examMatch: true,
      levelProximityPct: 100,
      availabilityPct: 100,
    });

    const partial = scoreStudyPartnerMatch(me, {
      subjectIds: ["dsa"],
      examOrGoal: "Placement",
      level: 3,
      availabilitySlots: ["morning"],
    });
    // 0.40*(0.5) + 0.25*(0) + 0.15*(0.5) + 0.20*(0) = 0.275 -> 28
    expect(partial.score).toBe(28);
  });
});
