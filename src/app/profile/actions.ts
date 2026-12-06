"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { ProfileSchema } from "@/lib/schemas";
import { getSessionId } from "@/lib/session";

const SaveInput = ProfileSchema.extend({ rawText: z.string() });

/** Saves the (user-reviewed) profile to this visitor's Profile row. */
export async function saveProfile(input: z.infer<typeof SaveInput>) {
  const data = SaveInput.parse(input);
  const clean = (xs: string[]) => [...new Set(xs.map((x) => x.trim()).filter(Boolean))];
  const fields = {
    ...data,
    skills: clean(data.skills),
    interests: clean(data.interests),
    targetRoles: clean(data.targetRoles),
  };
  const id = await getSessionId();
  await db.profile.upsert({ where: { id }, create: { id, ...fields }, update: fields });
  revalidatePath("/", "layout");
  return { ok: true };
}
