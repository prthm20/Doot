import { EmptyState } from "@/components/ui";
import { db } from "@/lib/db";
import { bestCandidate } from "@/lib/email-finder";
import type { HistoryEntry } from "@/lib/outreach";
import { getSessionId } from "@/lib/session";
import { TrackerTable, type TrackerRow } from "./TrackerTable";

export const metadata = { title: "Tracker" };
export const dynamic = "force-dynamic";

export default async function TrackerPage() {
  const outreach = await db.outreach.findMany({
    where: { sessionId: await getSessionId() },
    orderBy: { updatedAt: "desc" },
    include: { person: { include: { startup: true, emails: true } } },
  });

  const rows: TrackerRow[] = outreach.map((o) => ({
    personId: o.personId,
    name: o.person.name,
    startup: o.person.startup.name,
    email: bestCandidate(o.person.emails)?.email ?? null,
    subject: o.subject,
    status: o.status,
    sentAt: o.sentAt?.toISOString() ?? null,
    followUpAt: o.followUpAt?.toISOString() ?? null,
    notes: o.notes,
    history: (Array.isArray(o.history) ? o.history : []) as HistoryEntry[],
  }));

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="mb-1 text-3xl">Tracker</h1>
          <p className="text-ink-2">Every founder you&apos;ve drafted for, and what happened next.</p>
        </div>
        {rows.length > 0 && (
          <a href="/api/tracker/export" className="btn">
            Export CSV
          </a>
        )}
      </div>
      {rows.length === 0 ? (
        <EmptyState
          title="Nothing to track yet"
          body="Draft an email to a founder and it shows up here, with status, notes and follow-up dates."
          action={{ href: "/matches", label: "Go to matches" }}
        />
      ) : (
        <TrackerTable rows={rows} />
      )}
    </div>
  );
}
