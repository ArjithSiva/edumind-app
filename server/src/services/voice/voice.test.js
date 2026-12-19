import { describe, it, expect } from "vitest";
import {
  markdownToSpeech,
  negotiateAudioMime,
  MAX_AUDIO_BYTES,
} from "../../../../packages/shared/src/voice.js";

describe("Voice Tutor — speech text & MIME negotiation (7V.1, 7V.6, 7V.11)", () => {
  it("strips markdown/tables and replaces code blocks with 'code shown on screen'", () => {
    const md = `## Binary Search\nUse **divide and conquer**:\n\`\`\`js\nfunction bs(a, x) { return -1; }\n\`\`\`\n| Step | Value |\n|---|---|\n| 1 | mid |\nSee [docs](https://example.com).`;
    const spoken = markdownToSpeech(md);
    expect(spoken).toContain("Binary Search");
    expect(spoken).toContain("divide and conquer");
    expect(spoken).toContain("code shown on screen");
    expect(spoken).not.toContain("function bs");
    expect(spoken).not.toContain("| Step |");
    expect(spoken).toContain("See docs.");
  });

  it("negotiates first supported MediaRecorder MIME type", () => {
    expect(negotiateAudioMime((m) => m === "audio/mp4")).toBe("audio/mp4");
    expect(negotiateAudioMime((m) => m.startsWith("audio/webm"))).toBe("audio/webm;codecs=opus");
    expect(negotiateAudioMime(() => false)).toBe("");
    expect(MAX_AUDIO_BYTES).toBe(2 * 1024 * 1024);
  });
});
