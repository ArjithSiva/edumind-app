import { describe, it, expect } from "vitest";
import { updateMeSchema } from "@edumind/shared/schemas";

describe("updateMeSchema accessibility & emailPrefs persistence", () => {
  it("preserves all 4 accessibility fields instead of stripping them", () => {
    const parsed = updateMeSchema.parse({
      accessibility: {
        dyslexiaFont: true,
        textSize: "lg",
        highContrast: true,
        reducedMotion: true,
      },
    });
    expect(parsed.accessibility).toEqual({
      dyslexiaFont: true,
      textSize: "lg",
      highContrast: true,
      reducedMotion: true,
    });
  });

  it("allows partial accessibility updates", () => {
    const parsed = updateMeSchema.parse({
      accessibility: { highContrast: true },
    });
    expect(parsed.accessibility).toEqual({ highContrast: true });
  });

  it("rejects invalid textSize values", () => {
    expect(() =>
      updateMeSchema.parse({ accessibility: { textSize: "huge" } })
    ).toThrow();
  });

  it("preserves emailPrefs updates", () => {
    const parsed = updateMeSchema.parse({
      emailPrefs: { weeklyReport: false, nudges: true },
    });
    expect(parsed.emailPrefs).toEqual({ weeklyReport: false, nudges: true });
  });
});
