import { EmptyState } from "@/components/ui";
import { db } from "@/lib/db";
import { bestCandidate } from "@/lib/email-finder";
import { getProfile } from "@/lib/profile";
import { getSessionId } from "@/lib/session";
import { MatchList, type MatchRow } from "./MatchList";
import { RefreshButton } from "./RefreshButton";

export const metadata = { title: "Matches" };
export const dynamic = "force-dynamic";

export default async function MatchesPage() {
  const profile = await getProfile();
  const peopleCount = await db.person.count();
  const sessionId = await getSessionId();
  const matches = await db.match.findMany({
    where: { sessionId },
    orderBy: { score: "desc" },
    include: {
      person: { include: { startup: true, emails: true, outreaches: { where: { sessionId }, select: { status: true } } } },
    },
  });

  const rows: MatchRow[] = matches.map((m) => {
    const best = bestCandidate(m.person.emails);
    return {
      personId: m.personId,
      name: m.person.name,
      role: m.person.role,
      startup: m.person.startup.name,
      sector: m.person.startup.sector,
      stage: m.person.startup.stage,
      city: m.person.startup.city,
      score: m.score,
      localScore: m.localScore,
      reason: m.reason,
      email: best?.email ?? null,
      confidence: best?.confidence ?? null,
      status: m.person.outreaches[0]?.status ?? null,
    };
  });

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="mb-1 text-3xl">Matches</h1>
          <p className="text-ink-2">
            Founders ranked for you. Each has a reason you can check against their profile.
            {matches[0] && (
              <span className="ml-1 text-ink-3">Last refreshed {matches[0].createdAt.toLocaleString("en-IN")}.</span>
            )}
          </p>
        </div>
        {profile && <RefreshButton hasMatches={rows.length > 0} />}
      </div>

      {!profile ? (
        <EmptyState
          title="No profile yet"
          body="Doot needs to know what you've built before it can pick founders for you."
          action={{ href: "/profile", label: "Add your profile" }}
        />
      ) : rows.length === 0 ? (
        <EmptyState
          title="No matches yet"
          body={`Click “Find matches” to score ${peopleCount} verified founders against your profile. One small AI call — well under ₹1.`}
        />
      ) : (
        <MatchList rows={rows} />
      )}
    </div>
  );
}
