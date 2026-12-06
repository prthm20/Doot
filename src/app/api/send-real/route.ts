// POST /api/send-real { personId, subject, body, tone, confirmTo }
// Emails the founder for real. Guards, in order:
//   1. ALLOW_REAL_SEND=true
//   2. the founder has an address that is not a "guess"
//   3. confirmTo matches that address exactly (the user saw and confirmed it)
//   4. this founder has not already been emailed (no double sends)
//   5. today's count is under DAILY_SEND_CAP
// On success the draft is saved and the tracker status becomes "sent".
import { NextResponse } from "next/server";
import { z } from "zod";
import { saveDraft, setStatus } from "@/app/actions";
import { errorResponse } from "@/lib/api";
import { db } from "@/lib/db";
import { bestCandidate } from "@/lib/email-finder";
import { dailySendCap, realSendEnabled, sendToFounder } from "@/lib/mailer";
import { TONES } from "@/lib/schemas";
import { getSessionId } from "@/lib/session";

export const runtime = "nodejs";

const Body = z.object({
  personId: z.string(),
  subject: z.string().trim().min(1),
  body: z.string().trim().min(1),
  tone: z.enum(TONES),
  confirmTo: z.string(),
});

function refuse(message: string, status = 400) {
  return NextResponse.json({ error: message }, { status });
}

export async function POST(req: Request) {
  try {
    const { personId, subject, body, tone, confirmTo } = Body.parse(await req.json());

    if (!realSendEnabled()) return refuse("Real sending is off. Set ALLOW_REAL_SEND=true in .env and restart the server.", 403);

    const sessionId = await getSessionId();
    const person = await db.person.findUniqueOrThrow({
      where: { id: personId },
      include: { emails: true, outreaches: { where: { sessionId } } },
    });
    const best = bestCandidate(person.emails);
    if (!best) return refuse("No email address found for this founder.");
    if (best.confidence === "guess") return refuse(`${best.email} is only a guess, so Doot won't send to it. Verify it first.`);
    if (confirmTo !== best.email) return refuse("The address changed since you confirmed it. Reload the page and try again.", 409);
    if (person.outreaches[0]?.sentAt) return refuse(`You already emailed ${person.name}. Doot won't send twice.`, 409);

    const startOfDay = new Date();
    startOfDay.setHours(0, 0, 0, 0);
    // The cap is shared across all visitors: it protects the one Gmail account that sends.
    const sentToday = await db.outreach.count({ where: { sentAt: { gte: startOfDay } } });
    const cap = dailySendCap();
    if (sentToday >= cap) return refuse(`Daily limit reached (${cap} emails). Try again tomorrow.`, 429);

    await saveDraft({ personId, subject, body, tone });
    await sendToFounder({ to: best.email, subject, body });
    await setStatus(personId, "sent");

    return NextResponse.json({ to: best.email, sentToday: sentToday + 1, cap });
  } catch (err) {
    return errorResponse(err);
  }
}
