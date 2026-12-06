// POST /api/matches/refresh
// 1. Score every founder locally (free).  2. Take the top 20.
// 3. ONE fast-model call re-ranks them and writes a specific reason each.
// 4. Replace this visitor's matches. Final score = 70% AI + 30% local, so one odd AI
//    judgement can't completely override the deterministic signal.
import { NextResponse } from "next/server";
import { MODELS, structured } from "@/lib/ai";
import { errorResponse } from "@/lib/api";
import { db } from "@/lib/db";
import { localScore } from "@/lib/matching";
import { getProfile, profileBlock, toProfileData } from "@/lib/profile";
import { RANK_MATCHES } from "@/lib/prompts";
import { RankingSchema } from "@/lib/schemas";
import { getSessionId } from "@/lib/session";

export const runtime = "nodejs";
export const maxDuration = 60;

const SHORTLIST = 20;
const roleWeight = (role: string) => (/ceo|founder/i.test(role) ? 2 : /cto|technology/i.test(role) ? 1.5 : 1);

export async function POST() {
  try {
    const sessionId = await getSessionId();
    const row = await getProfile();
    if (!row) return NextResponse.json({ error: "Add your profile first." }, { status: 400 });
    const profile = toProfileData(row);

    const people = await db.person.findMany({ include: { startup: true } });
    const scored = people
      .map((p) => ({ person: p, ...localScore(profile, p.startup) }))
      // Tie-break on role so CEOs/CTOs come before other team members of the same company.
      .sort((a, b) => b.score - a.score || roleWeight(b.person.role) - roleWeight(a.person.role))
      .slice(0, SHORTLIST);

    // Short refs ("f1".."f20") instead of long cuids: the model copies them back
    // reliably, while a single mistyped cuid would silently lose that founder's reason.
    const ref = (i: number) => `f${i + 1}`;
    const shortlist = scored
      .map(
        ({ person: p, score, overlaps }, i) =>
          `personId: ${ref(i)}
name: ${p.name} — ${p.role}, ${p.startup.name}
company: ${p.startup.description} (${p.startup.sector} / ${p.startup.subSector}; ${p.startup.stage}; ${p.startup.city})
tags: ${p.startup.tags.join(", ")}${p.startup.techStack.length ? `\ntech stack: ${p.startup.techStack.join(", ")}` : ""}
founder bio: ${p.bio}
local overlap score: ${score} (matched: ${overlaps.join(", ") || "none"})`,
      )
      .join("\n\n");

    const ranking = await structured({
      purpose: "rank_matches",
      model: MODELS.fast,
      system: { instructions: RANK_MATCHES },
      user: `CANDIDATE PROFILE\n${profileBlock(profile)}\n\nSHORTLIST\n${shortlist}`,
      toolName: "save_ranking",
      toolDescription: "Save a fit score and a specific reason for every founder on the shortlist.",
      schema: RankingSchema,
      maxTokens: 8000,
    });

    const aiById = new Map(ranking.ranked.map((r) => [r.personId.trim().toLowerCase(), r]));
    const rows = scored.map(({ person, score }, i) => {
      const ai = aiById.get(ref(i).toLowerCase());
      return {
        sessionId,
        personId: person.id,
        localScore: score,
        // If the model skipped someone, fall back to the local score and say so.
        score: ai ? Math.round(0.7 * ai.score + 0.3 * score) : score,
        reason: ai?.reason ?? "Ranked on keyword overlap only (the AI didn't return a reason for this founder).",
      };
    });

    await db.$transaction([db.match.deleteMany({ where: { sessionId } }), db.match.createMany({ data: rows })]);
    return NextResponse.json({ count: rows.length });
  } catch (err) {
    return errorResponse(err);
  }
}
