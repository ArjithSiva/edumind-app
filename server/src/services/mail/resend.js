import { Resend } from "resend";

export class MailError extends Error {
  constructor(message, { code = "MAIL_ERROR", status = 502 } = {}) {
    super(message);
    this.name = "MailError";
    this.code = code;
    this.status = status;
  }
}

export class ResendMailProvider {
  constructor({ apiKey, from }) {
    this.id = "resend";
    this.apiKey = apiKey || "";
    this.from = from || "";
    this.client = this.apiKey ? new Resend(this.apiKey) : null;
  }

  isConfigured() {
    return Boolean(this.apiKey && this.from);
  }

  async send({ to, subject, html, text, replyTo, headers }) {
    if (!this.isConfigured()) {
      throw new MailError("Email provider is not configured (missing MAIL_API_KEY or MAIL_FROM).", {
        code: "MAIL_NOT_CONFIGURED",
        status: 503,
      });
    }
    const payload = {
      from: this.from,
      to: Array.isArray(to) ? to : [to],
      subject,
      html,
      text,
      ...(replyTo ? { replyTo } : {}),
      ...(headers ? { headers } : {}),
    };
    const { data, error } = await this.client.emails.send(payload);
    if (error) {
      const msg = error.message || "Resend failed to send email.";
      const isUnverified =
        error.statusCode === 403 ||
        /verify|domain|sandbox|testing emails/i.test(msg);
      throw new MailError(
        isUnverified
          ? "Sending domain is not verified in Resend yet. Verify your domain in the Resend dashboard."
          : msg,
        {
          code: isUnverified ? "MAIL_DOMAIN_UNVERIFIED" : "MAIL_SEND_FAILED",
          status: isUnverified ? 403 : 502,
        }
      );
    }
    return { id: data?.id || null, provider: this.id };
  }
}
