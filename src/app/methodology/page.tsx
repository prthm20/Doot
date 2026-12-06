import type { Confidence } from "@prisma/client";
import { ConfidenceBadge } from "@/components/ui";
import { db } from "@/lib/db";
import { bestCandidate } from "@/lib/email-finder";
import { costPer1000Founders } from "@/lib/costs";
import { PRICES_INR_PER_M } from "@/lib/prices";

export const metadata = { title: "Methodology" };
export const dynamic = "force-dynamic";

const inr = (n: number, digits = 2) => `₹${n.toLocaleString("en-IN", { minimumFractionDigits: digits, maximumFractionDigits: digits })}`;
const host = (u: string) => {
  try {
    return new URL(u).hostname.replace(/^www\./, "");
  } catch {
    return u;
  }
};

function countBy<T>(xs: T[], key: (x: T) => string) {
  const m = new Map<string, number>();
  xs.forEach((x) => m.set(key(x), (m.get(key(x)) ?? 0) + 1));
  return [...m.entries()].sort((a, b) => b[1] - a[1]);
}

export default async function MethodologyPage() {
  const [startups, people, calls, totals] = await Promise.all([
    db.startup.findMany({ select: { sector: true, stage: true, sourceUrls: true, verifiedAt: true } }),
    db.person.findMany({ select: { sourceUrls: true, emails: true } }),
    db.aiCall.findMany({ orderBy: { createdAt: "desc" }, take: 50 }),
    db.aiCall.aggregate({ _sum: { costInr: true, inputTokens: true, outputTokens: true, cacheReadTokens: true }, _count: true }),
  ]);
  const cost = await costPer1000Founders();

  const allSources = [...startups.flatMap((s) => s.sourceUrls), ...people.flatMap((p) => p.sourceUrls)];
  const uniqueSources = [...new Set(allSources)];
  const sourceHosts = countBy(uniqueSources, host).slice(0, 10);

  const best = people.map((p) => bestCandidate(p.emails)).filter((b): b is NonNullable<typeof b> => !!b);
  const confDist = Object.fromEntries(countBy(best, (b) => b.confidence)) as Partial<Record<Confidence, number>>;
  const allEmails = people.flatMap((p) => p.emails);
  const mxDomains = new Set(allEmails.filter((e) => e.mxOk).map((e) => e.email.split("@")[1]));
  const smtpChecked = allEmails.filter((e) => e.smtpResult !== "unknown").length;

  return (
    <div className="space-y-10">
      <header>
        <h1 className="mb-1 text-3xl">Methodology</h1>
        <p className="max-w-2xl text-ink-2">
          How Doot&apos;s data was built, how much to trust each email, and what it costs to run, computed live from this
          database.
        </p>
      </header>

      {/* Data */}
      <section>
        <h2 className="mb-3 text-2xl">Data</h2>
        <div className="grid gap-4 sm:grid-cols-4">
          <Stat label="Startups" value={startups.length} />
          <Stat label="Founders / leaders" value={people.length} />
          <Stat label="Unique source URLs" value={uniqueSources.length} />
          <Stat
            label="Last verified"
            value={startups[0] ? startups[0].verifiedAt.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : "—"}
          />
        </div>
        <div className="mt-4 grid gap-4 md:grid-cols-3">
          <Breakdown title="By sector" rows={countBy(startups, (s) => s.sector)} />
          <Breakdown title="By stage" rows={countBy(startups, (s) => s.stage)} />
          <Breakdown title="Top source sites" rows={sourceHosts} mono />
        </div>
        <p className="mt-3 max-w-3xl text-sm text-ink-2">
          Researched by hand from public pages only: company about/team pages, Y Combinator profiles and reputable press. No
          scraping against site terms and no purchased lists. Every person has at least one source. Companies were left out
          if they had been acquired, were shutting down, or were no longer led by their founders in India.
        </p>
      </section>

      {/* Emails */}
      <section>
        <h2 className="mb-3 text-2xl">Email confidence</h2>
        <div className="grid gap-4 sm:grid-cols-4">
          {(["verified", "likely", "guess"] as const).map((c) => (
            <div key={c} className="card p-4">
              <ConfidenceBadge confidence={c} />
              <p className="mt-2 font-mono text-2xl">{confDist[c] ?? 0}</p>
              <p className="text-xs text-ink-3">founders (best address)</p>
            </div>
          ))}
          <div className="card p-4">
            <p className="label">Signals</p>
            <p className="font-mono text-sm">{mxDomains.size} domains with MX</p>
            <p className="font-mono text-sm">{smtpChecked} addresses SMTP-checked</p>
          </div>
        </div>
        <ol className="mt-4 max-w-3xl list-decimal space-y-1 pl-5 text-sm text-ink-2">
          <li>Generate 7 name patterns per founder (first@, first.last@, firstlast@, f.last@, flast@, first_last@, last@).</li>
          <li>Look up MX records for the company domain. This is free and runs in the app.</li>
          <li>
            Locally, <span className="font-mono">npm run verify:smtp</span> asks the mail server about each address with
            RCPT TO, without sending anything, and probes a random address to detect catch-all domains.
          </li>
          <li>
            <b>verified</b> = accepted on a non-catch-all domain, or published publicly. <b>likely</b> = top pattern and the
            domain receives mail. <b>guess</b> = everything else. The app never shows a guess as verified.
          </li>
        </ol>
      </section>

      {/* Cost */}
      <section>
        <h2 className="mb-3 text-2xl">Cost per 1,000 founders</h2>
        <div className="card max-w-3xl overflow-hidden">
          <table className="w-full text-sm">
            <tbody>
              {cost.lines.map((l) => (
                <tr key={l.item} className="border-b border-line">
                  <td className="px-4 py-3">
                    {l.item}
                    <div className="font-mono text-xs text-ink-3">{l.detail}</div>
                  </td>
                  <td className="px-4 py-3 text-xs text-ink-3">{l.measured ? "measured" : "estimate"}</td>
                  <td className="px-4 py-3 text-right font-mono">{inr(l.inr)}</td>
                </tr>
              ))}
              <tr className="bg-paper-2">
                <td className="px-4 py-3 font-medium" colSpan={2}>
                  Total for 1,000 founders
                </td>
                <td className="px-4 py-3 text-right font-mono text-lg font-medium text-accent">{inr(cost.total)}</td>
              </tr>
            </tbody>
          </table>
        </div>
        <p className="mt-3 max-w-3xl text-sm text-ink-2">
          “Measured” rows average the real token usage logged below ({cost.rank.calls} ranking and {cost.draft.calls}{" "}
          drafting calls so far). Average draft: {cost.draft.avgIn.toLocaleString()} input /{" "}
          {cost.draft.avgOut.toLocaleString()} output tokens
          {cost.draft.avgCacheRead > 0 && `, ${cost.draft.avgCacheRead.toLocaleString()} read from cache`}. Prices per 1M
          tokens: Haiku {inr(PRICES_INR_PER_M.haiku.input)} in / {inr(PRICES_INR_PER_M.haiku.output)} out, Sonnet{" "}
          {inr(PRICES_INR_PER_M.sonnet.input)} in / {inr(PRICES_INR_PER_M.sonnet.output)} out. Profile extraction is a
          one-time cost per user, so it isn&apos;t counted here. Email finding costs ₹0 because it is DIY. A paid
          verification API could replace the local SMTP step at a per-check fee, which makes sense when port 25 is blocked
          or at large volume.
        </p>
      </section>

      {/* Usage log */}
      <section>
        <h2 className="mb-3 text-2xl">AI usage</h2>
        <div className="mb-3 flex flex-wrap gap-4 font-mono text-sm text-ink-2">
          <span>{totals._count} calls</span>
          <span>{(totals._sum.inputTokens ?? 0).toLocaleString()} in</span>
          <span>{(totals._sum.outputTokens ?? 0).toLocaleString()} out</span>
          <span>{(totals._sum.cacheReadTokens ?? 0).toLocaleString()} cache-read</span>
          <span className="text-accent">{inr(totals._sum.costInr ?? 0, 3)} total</span>
        </div>
        {calls.length === 0 ? (
          <p className="card p-6 text-sm text-ink-2">No AI calls yet. Extract a profile or refresh matches to see real usage here.</p>
        ) : (
          <div className="card overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="border-b border-line text-left text-xs uppercase tracking-wide text-ink-3">
                <tr>
                  <th className="px-4 py-2 font-medium">When</th>
                  <th className="px-4 py-2 font-medium">Purpose</th>
                  <th className="px-4 py-2 font-medium">Model</th>
                  <th className="px-4 py-2 text-right font-medium">In</th>
                  <th className="px-4 py-2 text-right font-medium">Out</th>
                  <th className="px-4 py-2 text-right font-medium">Cache</th>
                  <th className="px-4 py-2 text-right font-medium">Cost</th>
                </tr>
              </thead>
              <tbody className="font-mono text-xs">
                {calls.map((c) => (
                  <tr key={c.id} className="border-b border-line last:border-0">
                    <td className="px-4 py-2 text-ink-2">{c.createdAt.toLocaleString("en-IN", { dateStyle: "short", timeStyle: "short" })}</td>
                    <td className="px-4 py-2">{c.purpose}</td>
                    <td className="px-4 py-2 text-ink-2">{c.model}</td>
                    <td className="px-4 py-2 text-right">{c.inputTokens.toLocaleString()}</td>
                    <td className="px-4 py-2 text-right">{c.outputTokens.toLocaleString()}</td>
                    <td className="px-4 py-2 text-right">{c.cacheReadTokens.toLocaleString()}</td>
                    <td className="px-4 py-2 text-right">{inr(c.costInr, 4)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="card p-4">
      <p className="label">{label}</p>
      <p className="font-mono text-2xl">{value}</p>
    </div>
  );
}

function Breakdown({ title, rows, mono }: { title: string; rows: [string, number][]; mono?: boolean }) {
  const max = Math.max(1, ...rows.map((r) => r[1]));
  return (
    <div className="card p-4">
      <p className="label">{title}</p>
      <ul className="space-y-1.5">
        {rows.map(([k, v]) => (
          <li key={k} className="flex items-center gap-2 text-sm">
            <span className={`w-36 truncate ${mono ? "font-mono text-xs" : ""}`} title={k}>
              {k}
            </span>
            <span className="h-1.5 rounded-full bg-accent/70" style={{ width: `${(v / max) * 100}px` }} />
            <span className="font-mono text-xs text-ink-3">{v}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
