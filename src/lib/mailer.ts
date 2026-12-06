// Sending email over Gmail SMTP.
// - sendTestEmail: always goes to TEST_RECIPIENT (you). Safe to click any time.
// - sendToFounder: emails the founder for real. Only works when ALLOW_REAL_SEND=true,
//   and the /api/send-real route adds the other guards (confirmed address, no "guess"
//   addresses, no double sends, daily cap).
import nodemailer from "nodemailer";

export function testRecipient() {
  const to = process.env.TEST_RECIPIENT;
  if (!to) throw new Error("TEST_RECIPIENT is not set — refusing to send.");
  return to;
}

/** Real sending is off unless ALLOW_REAL_SEND is exactly "true". */
export function realSendEnabled() {
  return process.env.ALLOW_REAL_SEND === "true";
}

/** Max real emails per calendar day (default 20) — protects your Gmail reputation. */
export function dailySendCap() {
  const n = Number(process.env.DAILY_SEND_CAP);
  return Number.isInteger(n) && n > 0 ? n : 20;
}

function transport() {
  const { SMTP_USER, SMTP_PASS } = process.env;
  if (!SMTP_USER || !SMTP_PASS) throw new Error("Email is not configured: set SMTP_USER and SMTP_PASS (Gmail app password).");
  return {
    from: SMTP_USER,
    smtp: nodemailer.createTransport({
      host: "smtp.gmail.com",
      port: 465,
      secure: true,
      auth: { user: SMTP_USER, pass: SMTP_PASS },
    }),
  };
}

export async function sendTestEmail(opts: { intendedTo: string | null; founderName: string; subject: string; body: string }) {
  const { from, smtp } = transport();
  const to = testRecipient(); // never opts.intendedTo
  const banner = `[Doot test send — would go to ${opts.founderName}${opts.intendedTo ? ` <${opts.intendedTo}>` : ""}]\n\n`;
  await smtp.sendMail({ from, to, subject: `[TEST] ${opts.subject}`, text: banner + opts.body });
  return { to };
}

export async function sendToFounder(opts: { to: string; subject: string; body: string }) {
  if (!realSendEnabled()) throw new Error("Real sending is off. Set ALLOW_REAL_SEND=true in .env to enable it.");
  const { from, smtp } = transport();
  await smtp.sendMail({ from, to: opts.to, subject: opts.subject, text: opts.body });
  return { to: opts.to };
}
