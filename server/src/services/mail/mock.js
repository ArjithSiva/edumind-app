export class MockMailProvider {
  constructor({ from = "no-reply@edumind.local" } = {}) {
    this.id = "mock";
    this.from = from;
    this.sent = [];
  }

  isConfigured() {
    return true;
  }

  async send({ to, subject, html, text, replyTo, headers }) {
    const entry = {
      id: `mock-${this.sent.length + 1}`,
      from: this.from,
      to,
      subject,
      html,
      text,
      replyTo,
      headers,
      sentAt: new Date().toISOString(),
    };
    this.sent.push(entry);
    return { id: entry.id, provider: this.id };
  }

  clear() {
    this.sent = [];
  }
}
