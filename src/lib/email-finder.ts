// Email finding, step by step:
//   1. Generate likely addresses from the founder's name + company domain.
//   2. Check the domain has MX records (it can receive email at all). Free, runs in-app.
//   3. (Optional, local only) scripts/verify-smtp.ts asks the mail server about each
//      address over SMTP and detects catch-all domains.
//   4. (Optional) Record public evidence (an address shown on the company site / GitHub).
// Confidence is derived from those signals — we never call a guess "verified".
import { resolveMx } from "node:dns/promises";
import type { Confidence, SmtpResult } from "@prisma/client";
import { db } from "./db";

// Ordered from most to least common at Indian startups (rank 0 = our top guess).
export const PATTERNS = [
  { key: "first", build: (f: string, _l: string) => f },
  { key: "first.last", build: (f: string, l: string) => `${f}.${l}` },
  { key: "firstlast", build: (f: string, l: string) => `${f}${l}` },
  { key: "f.last", build: (f: string, l: string) => `${f[0]}.${l}` },
  { key: "flast", build: (f: string, l: string) => `${f[0]}${l}` },
  { key: "first_last", build: (f: string, l: string) => `${f}_${l}` },
  { key: "last", build: (_f: string, l: string) => l },
] as const;

/** "Aadit Palicha" -> { first: "aadit", last: "palicha" }. Strips accents and punctuation. */
export function splitName(fullName: string) {
  const parts = fullName
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z\s-]/g, "")
    .split(/[\s-]+/)
    .filter(Boolean);
  return { first: parts[0] ?? "", last: parts.length > 1 ? parts[parts.length - 1] : "" };
}

/** All pattern candidates for a person. Single-word names only get "first@". */
export function generateCandidates(fullName: string, domain: string) {
  const { first, last } = splitName(fullName);
  if (!first) return [];
  const seen = new Set<string>();
  const out: { email: string; pattern: string; rank: number }[] = [];
  PATTERNS.forEach((p, rank) => {
    if (!last && p.key !== "first") return;
    const email = `${p.build(first, last)}@${domain}`;
    if (seen.has(email)) return;
    seen.add(email);
    out.push({ email, pattern: p.key, rank });
  });
  return out;
}

const mxCache = new Map<string, boolean>();

/** True if the domain publishes MX records (i.e. can receive mail). Cached per process. */
export async function hasMx(domain: string): Promise<boolean> {
  if (mxCache.has(domain)) return mxCache.get(domain)!;
  let ok = false;
  try {
    const records = await resolveMx(domain);
    ok = records.length > 0;
  } catch {
    ok = false; // NXDOMAIN / no MX / DNS error -> treat as not deliverable
  }
  mxCache.set(domain, ok);
  return ok;
}

/** The single place confidence is decided. Kept deliberately conservative. */
export function computeConfidence(c: {
  pattern: string;
  mxOk: boolean;
  smtpResult: SmtpResult;
  evidence: string | null;
}): Confidence {
  if (c.evidence) return "verified"; // publicly published by the person/company
  if (c.smtpResult === "valid") return "verified"; // server accepted it on a non-catch-all domain
  if (c.smtpResult === "invalid") return "guess"; // server rejected it
  if (c.mxOk && c.pattern === PATTERNS[0].key) return "likely"; // top pattern, domain receives mail
  return "guess";
}

/**
 * Creates any missing candidates for a person and refreshes MX status.
 * Keeps SMTP results and evidence that were recorded earlier.
 */
export async function ensureCandidates(personId: string) {
  const person = await db.person.findUniqueOrThrow({
    where: { id: personId },
    include: { startup: true, emails: true },
  });
  const mxOk = await hasMx(person.startup.domain);

  for (const cand of generateCandidates(person.name, person.startup.domain)) {
    const existing = person.emails.find((e) => e.email === cand.email);
    const smtpResult = existing?.smtpResult ?? "unknown";
    const evidence = existing?.evidence ?? null;
    const confidence = computeConfidence({ pattern: cand.pattern, mxOk, smtpResult, evidence });

    await db.emailCandidate.upsert({
      where: { personId_email: { personId, email: cand.email } },
      create: { personId, email: cand.email, pattern: cand.pattern, mxOk, confidence },
      update: { mxOk, confidence, checkedAt: new Date() },
    });
  }
}

/** Best address to show in lists: highest confidence first, then pattern rank. */
export function bestCandidate<T extends { confidence: Confidence; pattern: string }>(emails: T[]): T | undefined {
  const order: Record<Confidence, number> = { verified: 0, likely: 1, guess: 2 };
  const rank = (p: string) => PATTERNS.findIndex((x) => x.key === p);
  return [...emails].sort((a, b) => order[a.confidence] - order[b.confidence] || rank(a.pattern) - rank(b.pattern))[0];
}
