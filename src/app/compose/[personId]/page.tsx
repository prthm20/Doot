import Link from "next/link";
import { notFound } from "next/navigation";
import { ConfidenceBadge, EmptyState } from "@/components/ui";
import { db } from "@/lib/db";
import { bestCandidate } from "@/lib/email-finder";
import { realSendEnabled, testRecipient } from "@/lib/mailer";
import { getProfile } from "@/lib/profile";
import type { Tone } from "@/lib/schemas";
import { getSessionId } from "@/lib/session";
import { Composer } from "./Composer";

export const dynamic = "force-dynamic";
export const metadata = { title: "Compose" };

export default async function ComposePage({ params }: { params: Promise<{ personId: string }> }) {
  const { personId } = await params;
  const sessionId = await getSessionId();
  const found = await db.person.findUnique({
    where: { id: personId },
    include: { startup: true, emails: true, matches: { where: { sessionId } }, outreaches: { where: { sessionId } } },
  });
  if (!found) notFound();
  const person = { ...found, match: found.matches[0] ?? null, outreach: found.outreaches[0] ?? null };

  const profile = await getProfile();
  const best = bestCandidate(person.emails);
  let recipient: string | null = null;
  try {
    recipient = testRecipient();
  } catch {
    recipient = null;
  }

  return (
    <div>
      <Link href={`/people/${person.id}`} className="mb-3 inline-block text-sm text-ink-3 hover:text-accent">
        ← {person.name}
      </Link>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="mb-1 text-3xl">Write to {person.name.split(" ")[0]}</h1>
          <p className="text-ink-2">
            {person.role} · {person.startup.name}
          </p>
        </div>
        <div className="text-right text-sm">
          <p className="label">Founder&apos;s email</p>
          {best ? (
            <span className="inline-flex items-center gap-2">
              <span className="font-mono text-xs">{best.email}</span>
              <ConfidenceBadge confidence={best.confidence} />
            </span>
          ) : (
            <span className="text-ink-3">no candidate</span>
          )}
          <p className="mt-1 text-xs text-ink-3">
            Test sends go to <span className="font-mono">{recipient ?? "TEST_RECIPIENT (not set)"}</span>
          </p>
        </div>
      </div>

      {!profile ? (
        <EmptyState
          title="Add your profile first"
          body="Drafts are written from your real background — Doot won't invent anything about you."
          action={{ href: "/profile", label: "Add your profile" }}
        />
      ) : (
        <Composer
          personId={person.id}
          reason={person.match?.reason ?? null}
          founder={{
            name: person.name,
            email: best?.email ?? null,
            confidence: best?.confidence ?? null,
            realSendEnabled: realSendEnabled(),
            alreadySent: Boolean(person.outreach?.sentAt),
          }}
          initial={
            person.outreach
              ? {
                  subject: person.outreach.subject,
                  body: person.outreach.body,
                  tone: person.outreach.tone as Tone,
                  status: person.outreach.status,
                }
              : null
          }
        />
      )}
    </div>
  );
}
