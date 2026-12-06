// POST /api/send { personId, subject, body } — sends a TEST copy to TEST_RECIPIENT only.
import { NextResponse } from "next/server";
import { z } from "zod";
import { errorResponse } from "@/lib/api";
import { db } from "@/lib/db";
import { bestCandidate } from "@/lib/email-finder";
import { sendTestEmail } from "@/lib/mailer";

export const runtime = "nodejs";

const Body = z.object({ personId: z.string(), subject: z.string().min(1), body: z.string().min(1) });

export async function POST(req: Request) {
  try {
    const { personId, subject, body } = Body.parse(await req.json());
    const person = await db.person.findUniqueOrThrow({ where: { id: personId }, include: { emails: true } });
    const { to } = await sendTestEmail({
      intendedTo: bestCandidate(person.emails)?.email ?? null,
      founderName: person.name,
      subject,
      body,
    });
    return NextResponse.json({ to });
  } catch (err) {
    return errorResponse(err);
  }
}
