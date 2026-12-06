// zod schemas shared by the AI layer (tool input schemas) and the UI (form validation).
import { z } from "zod";

export const EducationSchema = z.object({
  institution: z.string(),
  degree: z.string().describe("e.g. B.Tech, M.S. Empty string if unknown"),
  field: z.string().describe("e.g. Computer Science. Empty string if unknown"),
  year: z.string().describe("Graduation year or range. Empty string if unknown"),
});

export const CompanySchema = z.object({
  name: z.string(),
  role: z.string(),
  period: z.string().describe("e.g. 'Jun 2024 – Aug 2024'. Empty string if unknown"),
  highlights: z.array(z.string()).describe("Concrete things built or achieved, one per item, max 3"),
});

export const ProfileSchema = z.object({
  summary: z.string().describe("2–3 sentences, third person, factual: who they are and what they build"),
  location: z.string().describe("City, country if stated. Empty string if unknown"),
  education: z.array(EducationSchema),
  companies: z.array(CompanySchema).describe("Jobs, internships and significant projects/startups"),
  skills: z.array(z.string()).describe("Technical skills: languages, frameworks, tools. Short lowercase-friendly names"),
  interests: z.array(z.string()).describe("Domains they care about, e.g. 'fintech', 'developer tools', 'climate'"),
  targetRoles: z.array(z.string()).describe("Roles they want, e.g. 'full-stack engineer intern'"),
});
export type ProfileData = z.infer<typeof ProfileSchema>;

export const RankingSchema = z.object({
  ranked: z
    .array(
      z.object({
        personId: z.string(),
        score: z.number().min(0).max(100).describe("Fit score 0–100"),
        reason: z.string().describe("1–2 sentences naming concrete overlaps"),
      }),
    )
    .describe("Every candidate, best fit first"),
});
export type Ranking = z.infer<typeof RankingSchema>;

export const EmailDraftSchema = z.object({
  subject: z.string().describe("Under 8 words, no clickbait"),
  body: z.string().describe("Plain text, under 120 words, signed with the sender's first name"),
});
export type EmailDraft = z.infer<typeof EmailDraftSchema>;

export const TONES = ["direct", "warm", "technical"] as const;
export type Tone = (typeof TONES)[number];
