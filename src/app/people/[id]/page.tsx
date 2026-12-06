import Link from "next/link";
import { notFound } from "next/navigation";
import { ConfidenceBadge, ScoreBar } from "@/components/ui";
import { db } from "@/lib/db";
import { ensureCandidates, PATTERNS } from "@/lib/email-finder";
import { getSessionId } from "@/lib/session";

export const dynamic = "force-dynamic";

async function loadPerson(id: string) {
  const sessionId = await getSessionId();
  const p = await db.person.findUnique({
    where: { id },
    include: { startup: true, emails: true, matches: { where: { sessionId } }, outreaches: { where: { sessionId } } },
  });
  return p && { ...p, match: p.matches[0] ?? null, outreach: p.outreaches[0] ?? null };
}

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const p = await db.person.findUnique({ where: { id }, include: { startup: true } });
  return { title: p ? `${p.name} · ${p.startup.name}` : "Founder" };
}

const host = (url: string) => {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
};

export default async function PersonPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  let person = await loadPerson(id);
  if (!person) notFound();

  // Candidates are normally created at seed time; generate lazily if missing.
  if (person.emails.length === 0) {
    await ensureCandidates(person.id);
    person = (await loadPerson(id))!;
  }

  const { startup } = person;
  const patternRank = (p: string) => (p === "public" ? -1 : PATTERNS.findIndex((x) => x.key === p));
  const emails = [...person.emails].sort((a, b) => patternRank(a.pattern) - patternRank(b.pattern));
  const mxOk = emails.some((e) => e.mxOk);

  return (
    <div className="grid gap-6 lg:grid-cols-[1.3fr_1fr]">
      <div className="space-y-6">
        {/* Founder */}
        <section className="card p-6">
          <Link href="/matches" className="mb-3 inline-block text-sm text-ink-3 hover:text-accent">
            ← Matches
          </Link>
          <h1 className="text-3xl">{person.name}</h1>
          <p className="mb-4 text-ink-2">
            {person.role} · <span className="font-medium text-ink">{startup.name}</span>
          </p>
          <p className="leading-relaxed">{person.bio}</p>
          <div className="mt-4 flex flex-wrap gap-3 text-sm">
            {person.linkedinUrl && <a className="text-accent underline" href={person.linkedinUrl} target="_blank" rel="noreferrer">LinkedIn</a>}
            {person.twitterUrl && <a className="text-accent underline" href={person.twitterUrl} target="_blank" rel="noreferrer">X / Twitter</a>}
            {person.githubUrl && <a className="text-accent underline" href={person.githubUrl} target="_blank" rel="noreferrer">GitHub</a>}
          </div>
        </section>

        {/* Why this founder */}
        <section className="card p-6">
          <div className="mb-2 flex items-center justify-between">
            <h2 className="text-xl">Why them</h2>
            {person.match && <ScoreBar score={person.match.score} />}
          </div>
          {person.match ? (
            <>
              <p className="leading-relaxed">{person.match.reason}</p>
              <p className="mt-2 font-mono text-xs text-ink-3">
                {person.match.reason.startsWith("Ranked on keyword overlap only")
                  ? `local overlap ${person.match.localScore} · final ${person.match.score} (keyword overlap only)`
                  : `local overlap ${person.match.localScore} · final ${person.match.score} (70% AI, 30% local)`}
              </p>
            </>
          ) : (
            <p className="text-sm text-ink-2">
              Not in your current top matches. You can still write to them —{" "}
              <Link href="/matches" className="text-accent underline">refresh matches</Link> to re-rank.
            </p>
          )}
          <div className="mt-5 flex gap-2">
            <Link href={`/compose/${person.id}`} className="btn-primary">
              {person.outreach ? "Open draft" : "Draft email"}
            </Link>
            {person.outreach && <span className="chip self-center">status: {person.outreach.status.replace("_", " ")}</span>}
          </div>
        </section>

        {/* Email candidates */}
        <section className="card p-6">
          <h2 className="mb-1 text-xl">Email candidates</h2>
          <p className="mb-4 text-sm text-ink-2">
            Generated from name patterns at <span className="font-mono">{startup.domain}</span>.{" "}
            {mxOk ? "The domain accepts mail (MX found)." : "No MX records found — this domain may not receive mail."} Doot
            doesn&apos;t buy or scrape email databases.
          </p>
          <table className="w-full text-sm">
            <thead className="text-left text-xs uppercase tracking-wide text-ink-3">
              <tr>
                <th className="pb-2 font-medium">Address</th>
                <th className="pb-2 font-medium">Pattern</th>
                <th className="pb-2 font-medium">SMTP</th>
                <th className="pb-2 font-medium">Confidence</th>
              </tr>
            </thead>
            <tbody>
              {emails.map((e) => (
                <tr key={e.id} className="border-t border-line">
                  <td className="py-2 font-mono text-xs">{e.email}</td>
                  <td className="py-2 font-mono text-xs text-ink-2">{e.pattern}</td>
                  <td className="py-2 font-mono text-xs text-ink-2">{e.smtpResult.replace("_", "-")}</td>
                  <td className="py-2">
                    <ConfidenceBadge confidence={e.confidence} />
                    {e.evidence && (
                      <a href={e.evidence} target="_blank" rel="noreferrer" className="ml-2 text-xs text-accent underline">
                        source
                      </a>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="mt-3 text-xs text-ink-3">
            Upgrade “likely/guess” by running <span className="font-mono">npm run verify:smtp -- --domain {startup.domain}</span> locally.
            Last checked {emails[0]?.checkedAt.toLocaleDateString("en-IN") ?? "never"}.
          </p>
        </section>
      </div>

      {/* Startup sidebar */}
      <aside className="space-y-6">
        <section className="card p-6">
          <p className="label">Company</p>
          <h2 className="text-2xl">{startup.name}</h2>
          <a href={startup.website} target="_blank" rel="noreferrer" className="font-mono text-xs text-accent underline">
            {host(startup.website)}
          </a>
          <p className="mt-3 leading-relaxed text-ink">{startup.description}</p>
          <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
            <dt className="text-ink-3">Sector</dt>
            <dd>{startup.sector} · {startup.subSector}</dd>
            <dt className="text-ink-3">Stage</dt>
            <dd>{startup.stage}</dd>
            <dt className="text-ink-3">City</dt>
            <dd>{startup.city}</dd>
            <dt className="text-ink-3">Founded</dt>
            <dd>{startup.foundedYear ?? "—"}</dd>
          </dl>
          <div className="mt-4 flex flex-wrap gap-1.5">
            {startup.tags.map((t) => (
              <span key={t} className="chip">{t}</span>
            ))}
          </div>
          {startup.techStack.length > 0 && (
            <>
              <p className="label mt-4">Public tech stack</p>
              <div className="flex flex-wrap gap-1.5">
                {startup.techStack.map((t) => (
                  <span key={t} className="chip font-mono">{t}</span>
                ))}
              </div>
            </>
          )}
        </section>

        <section className="card p-6">
          <p className="label">Sources</p>
          <p className="mb-3 text-xs text-ink-3">Verified {startup.verifiedAt.toLocaleDateString("en-IN")} from public pages.</p>
          <ul className="space-y-1.5 text-sm">
            {[...new Set([...person.sourceUrls, ...startup.sourceUrls])].map((u) => (
              <li key={u} className="truncate">
                <a href={u} target="_blank" rel="noreferrer" className="text-accent underline" title={u}>
                  {host(u)}
                </a>
                <span className="ml-1 text-xs text-ink-3">{person.sourceUrls.includes(u) ? "· founder" : "· company"}</span>
              </li>
            ))}
          </ul>
        </section>
      </aside>
    </div>
  );
}
