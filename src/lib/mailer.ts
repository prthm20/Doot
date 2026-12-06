// Sending email. HARD SAFETY LOCK: the recipient is always TEST_RECIPIENT (you).
// The founder's address is only mentioned inside the email so you can see what
// would have been sent. There is no code path that emails a founder.
import nodemailer from "nodemailer";

export function testRecipient() {
  const to = process.env.TEST_RECIPIENT;
  if (!to) throw new Error("TEST_RECIPIENT is not set — refusing to send.");
  return to;
}

export async function sendTestEmail(opts: { intendedTo: string | null; founderName: string; subject: string; body: string }) {
  const { SMTP_USER, SMTP_PASS } = process.env;
  if (!SMTP_USER || !SMTP_PASS) throw new Error("Email is not configured: set SMTP_USER and SMTP_PASS (Gmail app password).");

  const to = testRecipient(); // never opts.intendedTo
  const transport = nodemailer.createTransport({
    host: "smtp.gmail.com",
    port: 465,
    secure: true,
    auth: { user: SMTP_USER, pass: SMTP_PASS },
  });

  const banner = `[Doot test send — would go to ${opts.founderName}${opts.intendedTo ? ` <${opts.intendedTo}>` : ""}]\n\n`;
  await transport.sendMail({
    from: SMTP_USER,
    to,
    subject: `[TEST] ${opts.subject}`,
    text: banner + opts.body,
  });
  return { to };
}
