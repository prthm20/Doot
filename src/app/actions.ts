"use server";

// Outreach mutations shared by the compose page and the tracker.
import type { OutreachStatus } from "@prisma/client";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { STATUSES, withHistory } from "@/lib/outreach";
import { TONES } from "@/lib/schemas";

/** Saves a manually edited draft (creates the outreach row if needed). */
export async function saveDraft(input: { personId: string; subject: string; body: string; tone: string }) {
  const d = z.object({ personId: z.string(), subject: z.string(), body: z.string(), tone: z.enum(TONES) }).parse(input);
  await db.outreach.upsert({
    where: { personId: d.personId },
    create: { ...d, history: withHistory([], "drafted") },
    update: { subject: d.subject, body: d.body, tone: d.tone },
  });
  revalidatePath("/tracker");
}

/** Changes status; "sent" also stamps sentAt and suggests a follow-up 5 days later. */
export async function setStatus(personId: string, status: OutreachStatus) {
  if (!STATUSES.includes(status)) throw new Error("Unknown status");
  const current = await db.outreach.findUniqueOrThrow({ where: { personId } });
  if (current.status === status) return;

  const sentNow = status === "sent" && !current.sentAt;
  await db.outreach.update({
    where: { personId },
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
    where: { personId },
    data: {
      ...(data.notes !== undefined ? { notes: data.notes } : {}),
      ...(data.followUpAt !== undefined ? { followUpAt: data.followUpAt ? new Date(data.followUpAt) : null } : {}),
    },
  });
  revalidatePath("/tracker");
}
