// GET /api/tracker/export — this visitor's outreach as CSV.
import { db } from "@/lib/db";
import { bestCandidate } from "@/lib/email-finder";
import { getSessionId } from "@/lib/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const csvCell = (v: unknown) => {
  const s = v == null ? "" : v instanceof Date ? v.toISOString() : String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

export async function GET() {
  const rows = await db.outreach.findMany({
    where: { sessionId: await getSessionId() },
    orderBy: { updatedAt: "desc" },
    include: { person: { include: { startup: true, emails: true } } },
  });

  const header = ["founder", "role", "company", "email_candidate", "email_confidence", "status", "subject", "body", "tone", "sent_at", "follow_up_at", "notes"];
  const lines = rows.map((o) => {
    const best = bestCandidate(o.person.emails);
    return [
      o.person.name,
      o.person.role,
      o.person.startup.name,
      best?.email,
      best?.confidence,
      o.status,
      o.subject,
      o.body,
      o.tone,
      o.sentAt,
      o.followUpAt,
      o.notes,
    ]
      .map(csvCell)
      .join(",");
  });

  return new Response([header.join(","), ...lines].join("\n"), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="doot-outreach-${new Date().toISOString().slice(0, 10)}.csv"`,
    },
  });
}
