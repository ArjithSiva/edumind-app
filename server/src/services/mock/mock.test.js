import { describe, it, expect } from "vitest";
import { generateQuantAptitude } from "./aptitude.js";
import { buildMockReport } from "./interview.js";

describe("Mock Engine — deterministic quantitative aptitude (7M.2)", () => {
  it("generates seeded quantitative items with valid unique options and exact answerKey", () => {
    const items = generateQuantAptitude({ count: 9, difficulty: "Medium", seed: 42 });
    expect(items).toHaveLength(9);

    for (const item of items) {
      expect(item.kind).toBe("quant");
      expect(item.options).toHaveLength(4);
      expect(new Set(item.options).size).toBe(4);
      expect(item.answerKey).toBeGreaterThanOrEqual(0);
      expect(item.answerKey).toBeLessThanOrEqual(3);
      expect(item.explanation.length).toBeGreaterThan(5);
    }

    // Determinism check: same seed produces identical questions
    const repeat = generateQuantAptitude({ count: 9, difficulty: "Medium", seed: 42 });
    expect(repeat).toEqual(items);
  });

  it("builds a mock report with topic breakdown and top 3 weak-topic actions", () => {
    const report = buildMockReport({
      session: { kind: "aptitude", percentage: 50 },
      items: [
        { topicId: "quant-percentages", userAnswer: 0, answerKey: 0 },
        { topicId: "quant-ratios", userAnswer: 1, answerKey: 2 },
      ],
    });
    expect(report.overallPct).toBe(50);
    expect(report.breakdown).toHaveLength(2);
    expect(report.actions[0].topicId).toBe("quant-ratios");
  });
});
