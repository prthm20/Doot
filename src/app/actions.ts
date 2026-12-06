"use server";

// Outreach mutations shared by the compose page and the tracker.
import type { OutreachStatus } from "@prisma/client";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { STATUSES, withHistory } from "@/lib/outreach";
import { TONES } from "@/lib/schemas";
import { getSessionId } from "@/lib/session";

/** Saves a manually edited draft (creates the outreach row if needed). */
export async function saveDraft(input: { personId: string; subject: string; body: string; tone: string }) {
  const d = z.object({ personId: z.string(), subject: z.string(), body: z.string(), tone: z.enum(TONES) }).parse(input);
  const sessionId = await getSessionId();
  await db.outreach.upsert({
    where: { sessionId_personId: { sessionId, personId: d.personId } },
    create: { ...d, sessionId, history: withHistory([], "drafted") },
    update: { subject: d.subject, body: d.body, tone: d.tone },
  });
  revalidatePath("/tracker");
}

/** Changes status; "sent" also stamps sentAt and suggests a follow-up 5 days later. */
export async function setStatus(personId: string, status: OutreachStatus) {
  if (!STATUSES.includes(status)) throw new Error("Unknown status");
  const where = { sessionId_personId: { sessionId: await getSessionId(), personId } };
  const current = await db.outreach.findUniqueOrThrow({ where });
  if (current.status === status) return;

  const sentNow = status === "sent" && !current.sentAt;
  await db.outreach.update({
    where,
    data: {
      status,
      history: withHistory(current.history, status),
      ...(sentNow ? { sentAt: new Date(), followUpAt: current.followUpAt ?? new Date(Date.now() + 5 * 86_400_000) } : {}),
      // A reply/meeting/rejection closes the loop, so clear the follow-up reminder.
      ...(["replied", "meeting", "rejected"].includes(status) ? { followUpAt: null } : {}),
    },
  });
  revalidatePath("/tracker");
  revalidatePath(`/people/${personId}`);
}

export async function updateOutreachMeta(personId: string, data: { notes?: string; followUpAt?: string | null }) {
  await db.outreach.update({
    where: { sessionId_personId: { sessionId: await getSessionId(), personId } },
    data: {
      ...(data.notes !== undefined ? { notes: data.notes } : {}),
      ...(data.followUpAt !== undefined ? { followUpAt: data.followUpAt ? new Date(data.followUpAt) : null } : {}),
    },
  });
  revalidatePath("/tracker");
}
