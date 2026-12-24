import { describe, it, expect } from "vitest";
import { generateEmailToken, hashEmailToken } from "./tokens.js";
import { MockMailProvider } from "./mock.js";
import { escapeHtml, resetPasswordEmail, weeklyReportEmail } from "./templates.js";

describe("mail service (Phase 3)", () => {
  it("generates unique 32-byte tokens and stores only SHA-256 hashes", () => {
    const a = generateEmailToken();
    const b = generateEmailToken();
    expect(a.raw).not.toBe(b.raw);
    expect(a.tokenHash).toMatch(/^[a-f0-9]{64}$/);
    expect(a.tokenHash).not.toBe(a.raw);
    expect(hashEmailToken(a.raw)).toBe(a.tokenHash);
  });

  it("escapes dynamic HTML values in templates", () => {
    expect(escapeHtml(`<script>alert("x")</script>`)).toBe(
      "&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt;"
    );
    const mail = resetPasswordEmail({
      name: `<img src=x onerror=alert(1)>`,
      resetUrl: "https://edumind.dev/reset-password?token=abc",
    });
    expect(mail.html).not.toContain("<img");
    expect(mail.html).toContain("&lt;img");
    expect(mail.text).toContain("https://edumind.dev/reset-password?token=abc");
  });

  it("captures outgoing emails in MockMailProvider", async () => {
    const mock = new MockMailProvider();
    const tpl = weeklyReportEmail({
      name: "Alice",
      periodEndDay: "2026-12-20",
      minutes: 120,
      questions: 30,
      accuracy: 80,
      activeDays: 5,
      streak: 7,
      xp: 450,
      reportUrl: "https://edumind.dev/report",
    });
    const res = await mock.send({ to: "alice@example.com", ...tpl });
    expect(res.provider).toBe("mock");
    expect(mock.sent).toHaveLength(1);
    expect(mock.sent[0].to).toBe("alice@example.com");
    expect(mock.sent[0].html).toContain("120 min");
  });
});
