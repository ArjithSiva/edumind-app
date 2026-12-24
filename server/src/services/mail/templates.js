/**
 * Branded navy/violet responsive HTML + plain-text email templates.
 * Every dynamic value is HTML-escaped to prevent injection.
 */
export function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function layout({ heading, bodyHtml, ctaLabel, ctaUrl, footerNote }) {
  const cta = ctaLabel && ctaUrl
    ? `<p style="margin:24px 0;"><a href="${escapeHtml(ctaUrl)}" style="display:inline-block;padding:12px 22px;border-radius:9px;background:#2f5bea;color:#ffffff;font-weight:600;text-decoration:none;font-size:14px;">${escapeHtml(ctaLabel)}</a></p>`
    : "";
  return `<!doctype html>
<html>
  <body style="margin:0;padding:24px;background:#f4f6fc;font-family:Inter,system-ui,-apple-system,Segoe UI,sans-serif;color:#121a2e;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;margin:0 auto;background:#ffffff;border:1px solid #e4e9f4;border-radius:14px;overflow:hidden;">
      <tr>
        <td style="background:#152253;padding:20px 26px;color:#ffffff;font-size:18px;font-weight:700;">
          EduMind <span style="color:#8fb0ff;font-weight:600;">AI</span>
        </td>
      </tr>
      <tr>
        <td style="padding:26px;">
          <h1 style="margin:0 0 12px;font-size:20px;line-height:1.3;color:#121a2e;">${escapeHtml(heading)}</h1>
          <div style="font-size:14px;line-height:1.65;color:#4b5468;">${bodyHtml}</div>
          ${cta}
          ${footerNote ? `<p style="margin:20px 0 0;font-size:12px;line-height:1.5;color:#6b7488;">${escapeHtml(footerNote)}</p>` : ""}
        </td>
      </tr>
    </table>
    <p style="text-align:center;font-size:11px;color:#6b7488;margin:14px 0 0;">EduMind AI — Personalized Learning Platform</p>
  </body>
</html>`;
}

export function resetPasswordEmail({ name, resetUrl }) {
  const safeName = escapeHtml(name || "there");
  return {
    subject: "Reset your EduMind AI password",
    html: layout({
      heading: "Reset your password",
      bodyHtml: `<p style="margin:0 0 10px;">Hi ${safeName},</p><p style="margin:0;">We received a request to reset the password for your EduMind AI account. This link expires in 30 minutes and can only be used once.</p>`,
      ctaLabel: "Reset password",
      ctaUrl: resetUrl,
      footerNote: "If you did not request this, you can safely ignore this email — your password has not been changed.",
    }),
    text: `Hi ${name || "there"},\n\nReset your EduMind AI password using this link (expires in 30 minutes):\n${resetUrl}\n\nIf you did not request this, ignore this email.`,
  };
}

export function passwordChangedEmail({ name }) {
  const safeName = escapeHtml(name || "there");
  return {
    subject: "Your EduMind AI password was changed",
    html: layout({
      heading: "Password updated",
      bodyHtml: `<p style="margin:0 0 10px;">Hi ${safeName},</p><p style="margin:0;">Your EduMind AI password was just changed and all other active sessions have been signed out.</p>`,
      footerNote: "If you did not make this change, contact the administrator immediately.",
    }),
    text: `Hi ${name || "there"},\n\nYour EduMind AI password was just changed and all other sessions were signed out.`,
  };
}

export function verifyEmailTemplate({ name, verifyUrl }) {
  const safeName = escapeHtml(name || "there");
  return {
    subject: "Verify your EduMind AI email",
    html: layout({
      heading: "Verify your email address",
      bodyHtml: `<p style="margin:0 0 10px;">Hi ${safeName},</p><p style="margin:0;">Confirm your email address so you can receive weekly reports and account security alerts.</p>`,
      ctaLabel: "Verify email",
      ctaUrl: verifyUrl,
      footerNote: "This link expires in 24 hours.",
    }),
    text: `Hi ${name || "there"},\n\nVerify your EduMind AI email address:\n${verifyUrl}\n\nThis link expires in 24 hours.`,
  };
}

export function welcomeEmail({ name, appUrl }) {
  const safeName = escapeHtml(name || "there");
  return {
    subject: "Welcome to EduMind AI",
    html: layout({
      heading: `Welcome, ${name || "learner"}!`,
      bodyHtml: `<p style="margin:0 0 10px;">Hi ${safeName},</p><p style="margin:0;">Your personalized learning workspace is ready. Take a quick quiz and EduMind will automatically build your study plan around how you perform.</p>`,
      ctaLabel: "Open EduMind AI",
      ctaUrl: appUrl,
    }),
    text: `Welcome to EduMind AI, ${name || "learner"}!\n\nOpen your workspace: ${appUrl}`,
  };
}

export function weeklyReportEmail({ name, periodEndDay, minutes, questions, accuracy, activeDays, streak, xp, reportUrl }) {
  const safeName = escapeHtml(name || "there");
  return {
    subject: `Your EduMind Weekly Report (${periodEndDay})`,
    html: layout({
      heading: "Weekly Learning Report",
      bodyHtml: `<p style="margin:0 0 12px;">Hi ${safeName}, here is your 7-day summary ending <strong>${escapeHtml(periodEndDay)}</strong>:</p>
        <ul style="margin:0;padding-left:18px;">
          <li><strong>${escapeHtml(minutes)} min</strong> studied across <strong>${escapeHtml(activeDays)} / 7</strong> active days</li>
          <li><strong>${escapeHtml(questions)}</strong> questions answered (<strong>${escapeHtml(accuracy)}%</strong> accuracy)</li>
          <li><strong>${escapeHtml(streak)}-day</strong> streak · <strong>+${escapeHtml(xp)} XP</strong> earned this week</li>
        </ul>`,
      ctaLabel: "View full report",
      ctaUrl: reportUrl,
    }),
    text: `Hi ${name || "there"},\n\nWeekly summary ending ${periodEndDay}:\n- ${minutes} min across ${activeDays}/7 days\n- ${questions} questions (${accuracy}% accuracy)\n- ${streak}-day streak, +${xp} XP\n\nView full report: ${reportUrl}`,
  };
}

export function testEmailTemplate({ sentAt }) {
  return {
    subject: "EduMind AI — Resend test email",
    html: layout({
      heading: "Transactional email is live",
      bodyHtml: `<p style="margin:0;">This is a test message sent from EduMind Owner Ops at <strong>${escapeHtml(sentAt)}</strong>.</p>`,
    }),
    text: `EduMind AI test email sent from Owner Ops at ${sentAt}.`,
  };
}
