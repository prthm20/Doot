// POST /api/draft { personId, tone } — writes a draft with the write model and saves it.
import { NextResponse } from "next/server";
import { z } from "zod";
import { MODELS, structured } from "@/lib/ai";
import { errorResponse } from "@/lib/api";
import { db } from "@/lib/db";
import { withHistory } from "@/lib/outreach";
import { getProfile, profileBlock, toProfileData } from "@/lib/profile";
import { DRAFT_EMAIL, TONE_GUIDE } from "@/lib/prompts";
import { EmailDraftSchema, TONES } from "@/lib/schemas";
import { getSessionId } from "@/lib/session";

export const runtime = "nodejs";
export const maxDuration = 60;

const Body = z.object({ personId: z.string(), tone: z.enum(TONES) });

export async function POST(req: Request) {
  try {
    const { personId, tone } = Body.parse(await req.json());
    const sessionId = await getSessionId();
    const row = await getProfile();
    if (!row) return NextResponse.json({ error: "Add your profile first." }, { status: 400 });

    const person = await db.person.findUniqueOrThrow({
      where: { id: personId },
      include: { startup: true, matches: { where: { sessionId } } },
    });
    const s = person.startup;

    const draft = await structured({
      purpose: "draft_email",
      model: MODELS.write,
      // Instructions + profile are identical for every draft → cached prefix.
      system: { instructions: DRAFT_EMAIL, cachedContext: profileBlock(toProfileData(row)) },
      user: `Write to this founder.
Founder: ${person.name}, ${person.role} at ${s.name}
About the founder: ${person.bio}
Company: ${s.description}
Sector: ${s.sector} / ${s.subSector}; stage: ${s.stage}; city: ${s.city}
Tags: ${s.tags.join(", ")}${s.techStack.length ? `\nPublic tech stack: ${s.techStack.join(", ")}` : ""}
Why the sender is a fit: ${person.matches[0]?.reason ?? "not ranked yet — find the most relevant overlap yourself"}

Tone — ${TONE_GUIDE[tone]}`,
      toolName: "save_email",
      toolDescription: "Save the email subject and plain-text body.",
      schema: EmailDraftSchema,
      maxTokens: 4000,
    });

    const outreach = await db.outreach.upsert({
      where: { sessionId_personId: { sessionId, personId } },
      create: { sessionId, personId, ...draft, tone, history: withHistory([], "drafted") },
      update: { ...draft, tone }, // keep status/history if it was already sent etc.
    });
    return NextResponse.json({ subject: outreach.subject, body: outreach.body });
  } catch (err) {
    return errorResponse(err);
  }
}
