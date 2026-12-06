// SMTP verification — run LOCALLY, not on Vercel (outbound port 25 is blocked there
// and on many home ISPs). Usage:
//   npm run verify:smtp -- --limit 10          (first 10 people with MX-ok domains)
//   npm run verify:smtp -- --domain signoz.io  (one company)
//
// How it works, per domain:
//   1. Connect to the lowest-priority MX host on port 25.
//   2. EHLO, MAIL FROM, then RCPT TO a random address that cannot exist.
//      If the server accepts it, the domain is "catch-all" and RCPT tells us nothing.
//   3. Otherwise RCPT TO each candidate: 250/251 = valid, 550/551/553 = invalid.
//   4. QUIT without sending anything. Wait between domains to be polite.
import net from "node:net";
import { resolveMx } from "node:dns/promises";
import { randomBytes } from "node:crypto";
import type { SmtpResult } from "@prisma/client";
import { db } from "../src/lib/db";
import { computeConfidence } from "../src/lib/email-finder";

const TIMEOUT_MS = 10_000;
const PAUSE_BETWEEN_DOMAINS_MS = 3_000;
const HELO_NAME = "doot.local";
const MAIL_FROM = process.env.SMTP_USER ?? "";

function arg(name: string) {
  const i = process.argv.indexOf(`--${name}`);
  return i > -1 ? process.argv[i + 1] : undefined;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Minimal SMTP conversation: send a line, wait for the full (possibly multi-line) reply. */
class SmtpSession {
  private socket: net.Socket;
  private buffer = "";
  private waiter: ((reply: { code: number; text: string }) => void) | null = null;

  constructor(host: string) {
    this.socket = net.createConnection({ host, port: 25 });
    this.socket.setTimeout(TIMEOUT_MS);
    this.socket.on("data", (chunk) => {
      this.buffer += chunk.toString();
      // A reply is complete when its last line is "NNN text" (space, not dash, after the code).
      const lines = this.buffer.split("\r\n").filter(Boolean);
      const last = lines[lines.length - 1];
      if (last && /^\d{3} /.test(last) && this.waiter) {
        const reply = { code: Number(last.slice(0, 3)), text: this.buffer.trim() };
        this.buffer = "";
        const w = this.waiter;
        this.waiter = null;
        w(reply);
      }
    });
  }

  read(): Promise<{ code: number; text: string }> {
    return new Promise((resolve, reject) => {
      this.waiter = resolve;
      this.socket.once("timeout", () => reject(new Error("timeout")));
      this.socket.once("error", reject);
    });
  }

  async send(line: string) {
    this.socket.write(line + "\r\n");
    return this.read();
  }

  close() {
    this.socket.write("QUIT\r\n");
    this.socket.end();
  }
}

async function verifyDomain(domain: string, emails: string[]) {
  const mx = (await resolveMx(domain)).sort((a, b) => a.priority - b.priority)[0];
  if (!mx) throw new Error("no MX");

  const s = new SmtpSession(mx.exchange);
  const results = new Map<string, SmtpResult>();
  try {
    const greeting = await s.read();
    if (greeting.code !== 220) throw new Error(`greeting ${greeting.code}`);
    await s.send(`EHLO ${HELO_NAME}`);
    const from = await s.send(`MAIL FROM:<${MAIL_FROM}>`);
    if (from.code !== 250) throw new Error(`MAIL FROM refused (${from.code})`);

    // Catch-all probe: an address that cannot exist.
    const probe = await s.send(`RCPT TO:<doot-${randomBytes(6).toString("hex")}@${domain}>`);
    if (probe.code === 250 || probe.code === 251) {
      emails.forEach((e) => results.set(e, "catch_all"));
      return { mx: mx.exchange, results };
    }

    for (const email of emails) {
      const r = await s.send(`RCPT TO:<${email}>`);
      if (r.code === 250 || r.code === 251) results.set(email, "valid");
      else if ([550, 551, 553].includes(r.code)) results.set(email, "invalid");
      else results.set(email, "unknown"); // 4xx greylisting, 252, policy blocks…
    }
    return { mx: mx.exchange, results };
  } finally {
    s.close();
  }
}

async function main() {
  if (!MAIL_FROM) throw new Error("Set SMTP_USER in .env — it is used as the MAIL FROM address.");
  const limit = Number(arg("limit") ?? 10);
  const onlyDomain = arg("domain");

  const people = await db.person.findMany({
    where: { emails: { some: { mxOk: true } }, ...(onlyDomain ? { startup: { domain: onlyDomain } } : {}) },
    include: { startup: true, emails: true },
    take: limit,
  });

  // Group candidates by domain so each mail server is contacted once.
  const byDomain = new Map<string, typeof people[number]["emails"]>();
  for (const p of people) {
    const list = byDomain.get(p.startup.domain) ?? [];
    list.push(...p.emails);
    byDomain.set(p.startup.domain, list);
  }

  console.log(`Checking ${byDomain.size} domain(s), ${people.length} people…\n`);
  for (const [domain, candidates] of byDomain) {
    try {
      const { mx, results } = await verifyDomain(domain, candidates.map((c) => c.email));
      console.log(`${domain}  (mx: ${mx})`);
      for (const c of candidates) {
        const smtpResult = results.get(c.email) ?? "unknown";
        const confidence = computeConfidence({ pattern: c.pattern, mxOk: c.mxOk, smtpResult, evidence: c.evidence });
        await db.emailCandidate.update({
          where: { id: c.id },
          data: { smtpResult, confidence, checkedAt: new Date() },
        });
        console.log(`  ${smtpResult.padEnd(9)} ${confidence.padEnd(8)} ${c.email}`);
      }
    } catch (err) {
      const msg = (err as Error).message;
      console.log(`${domain}  skipped: ${msg}`);
      if (msg === "timeout" || msg.includes("ECONNREFUSED") || msg.includes("ETIMEDOUT")) {
        console.log("  (Port 25 is probably blocked on this network. Try another network; results stay 'unknown'.)");
      }
    }
    await sleep(PAUSE_BETWEEN_DOMAINS_MS);
  }
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(() => db.$disconnect());
