import { getConfig } from "../../config/index.js";
import { ResendMailProvider, MailError } from "./resend.js";
import { MockMailProvider } from "./mock.js";

class DisabledMailProvider {
  constructor() {
    this.id = "disabled";
    this.from = "";
  }

  isConfigured() {
    return false;
  }

  async send() {
    throw new MailError("Transactional email is not configured on this server.", {
      code: "MAIL_NOT_CONFIGURED",
      status: 503,
    });
  }
}

let cachedProvider = null;

export function getMailProvider() {
  if (cachedProvider) return cachedProvider;
  const cfg = getConfig();
  const mode = (cfg.MAIL_PROVIDER || "disabled").toLowerCase();
  if (mode === "resend" && cfg.MAIL_API_KEY && cfg.MAIL_FROM) {
    cachedProvider = new ResendMailProvider({ apiKey: cfg.MAIL_API_KEY, from: cfg.MAIL_FROM });
  } else if (mode === "mock") {
    cachedProvider = new MockMailProvider({ from: cfg.MAIL_FROM || "no-reply@edumind.local" });
  } else {
    cachedProvider = new DisabledMailProvider();
  }
  return cachedProvider;
}

export function resetMailProviderForTests() {
  cachedProvider = null;
}

export function getMailStatus() {
  const provider = getMailProvider();
  const from = provider.from || "";
  const domainMatch = from.match(/@([^>\s]+)/);
  return {
    provider: provider.id,
    configured: provider.isConfigured(),
    fromDomain: domainMatch ? domainMatch[1].toLowerCase() : null,
  };
}

export async function sendMail(opts) {
  return getMailProvider().send(opts);
}

/** Fire-and-forget safe wrapper: logs warnings and never fails the caller. */
export async function sendMailSafe(opts) {
  try {
    if (!getMailProvider().isConfigured()) return { skipped: true };
    return await sendMail(opts);
  } catch (err) {
    console.warn(`[mail] failed to send "${opts?.subject}": ${err?.message || err}`);
    return { skipped: false, error: err?.code || "MAIL_ERROR" };
  }
}

export { MailError };
