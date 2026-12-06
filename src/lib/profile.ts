import type { Profile } from "@prisma/client";
import { db } from "./db";
import { ProfileSchema, type ProfileData } from "./schemas";

/** Reads the single profile row (or null if the user hasn't added one yet). */
export async function getProfile() {
  const p = await db.profile.findUnique({ where: { id: 1 } });
  return p && hasProfile(p) ? p : null;
}

export function hasProfile(p: Profile) {
  return p.skills.length > 0 || p.summary.length > 0;
}

/** Profile row -> typed data (Json columns validated). */
export function toProfileData(p: Profile): ProfileData {
  return ProfileSchema.parse({
    summary: p.summary,
    location: p.location,
    education: p.education,
    companies: p.companies,
    skills: p.skills,
    interests: p.interests,
    targetRoles: p.targetRoles,
  });
}

/** A compact, stable text block describing the user — used in ranking and drafting prompts. */
export function profileBlock(p: ProfileData) {
  const lines = [
    `Summary: ${p.summary}`,
    p.location && `Location: ${p.location}`,
    `Target roles: ${p.targetRoles.join(", ") || "not stated"}`,
    `Skills: ${p.skills.join(", ")}`,
    `Interests: ${p.interests.join(", ") || "not stated"}`,
    "Education:",
    ...p.education.map((e) => `- ${[e.degree, e.field].filter(Boolean).join(" ")} at ${e.institution} ${e.year}`.trim()),
    "Experience and projects:",
    ...p.companies.map((c) => `- ${c.role} at ${c.name} ${c.period ? `(${c.period})` : ""}: ${c.highlights.join("; ")}`),
  ];
  return lines.filter(Boolean).join("\n");
}
