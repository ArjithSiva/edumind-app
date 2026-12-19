import { describe, it, expect } from "vitest";
import {
  getRoleById,
  buildSkillInventory,
  computeRoleGap,
  diffRoadmapVersions,
} from "./gap.js";

describe("Smart Career Roadmap — deterministic gap analysis (7R.2–7R.4)", () => {
  it("never lets inferred mastery silently lower a learner self-rating", () => {
    const inv = buildSkillInventory({
      selfRatings: { "backend-apis": 3 },
      masteryDocs: [{ topicId: "http-rest", attempts: 5, correct: 1, lastSeenAt: new Date() }],
    });
    const backend = inv.find((s) => s.id === "backend-apis");
    expect(backend.selfLevel).toBe(3);
    expect(backend.effectiveLevel).toBe(3);
  });

  it("matches hand calculation for Backend Developer gap and matchPct", () => {
    const role = getRoleById("backend-developer");
    const inv = buildSkillInventory({
      selfRatings: {
        "backend-apis": 2,
        "sql-db": 2,
        dsa: 2,
        "cloud-devops": 1,
        python: 2,
      },
    });
    const res = computeRoleGap({ role, inventory: inv });
    // backend-apis: 3*(3-2)=3, sql-db: 2.5*(3-2)=2.5, dsa: 0, cloud-devops: 1.5*(2-1)=1.5, python: 0 -> totalGap=7
    // maxGap = 3*3 + 2.5*3 + 2*2 + 1.5*2 + 1.5*2 = 9 + 7.5 + 4 + 3 + 3 = 26.5
    expect(res.totalGap).toBe(7);
    expect(res.matchPct).toBe(Math.round(100 * (1 - 7 / 26.5)));
    expect(res.gaps.map((g) => g.skillId)).toEqual(["backend-apis", "sql-db", "cloud-devops"]);
  });

  it("computes version diff between two RoadmapVersion snapshots", () => {
    const diff = diffRoadmapVersions(
      { version: 1, matchPct: 60, gapsSnapshot: [{ skillId: "sql-db", skillName: "SQL", deficit: 2 }] },
      { version: 2, matchPct: 80, gapsSnapshot: [{ skillId: "sql-db", skillName: "SQL", deficit: 1 }] }
    );
    expect(diff.matchDeltaPct).toBe(20);
    expect(diff.improvedSkills).toEqual(["SQL"]);
  });
});
