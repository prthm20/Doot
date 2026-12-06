// All system prompts in one readable place. Kept stable (no dates/IDs) so caching works.
import type { Tone } from "./schemas";

export const EXTRACT_PROFILE = `You extract a structured profile from a candidate's CV or self-description.
Rules:
- Only use facts present in the text. Never invent employers, dates, degrees or skills.
- Use empty strings or empty arrays when something is not stated.
- "interests" are domains/industries (e.g. fintech, developer tools, AI infra, climate), inferred only from clear signals such as projects, jobs or stated goals.
- "targetRoles": use what they state; if nothing is stated, infer at most 2 from their experience (e.g. "full-stack engineer").
- Keep skill names short and canonical (e.g. "TypeScript", "React", "PostgreSQL").`;

export const RANK_MATCHES = `You help a job seeker decide which Indian startup founders to email first.
You get the candidate's profile and a shortlist of founders with their company details and a pre-computed overlap score.
For EVERY founder on the shortlist:
- Give a fit score from 0 to 100. Weigh: does the company build things the candidate has actually built? Does the stack overlap? Does the domain match their interests? Is the stage a place where an intern/new grad can contribute?
- Write a 1–2 sentence reason that names CONCRETE overlaps: a specific skill, project, employer or domain from the profile AND a specific product/fact about the company. Address the candidate as "you".
- No generic praise ("innovative", "fast-growing", "exciting"). If the fit is weak, say plainly why.
- Use the personId exactly as given.`;

// Stable across every draft (tone goes in the user message) so this block + the
// sender profile after it form a cacheable prefix.
export const DRAFT_EMAIL = `You write short cold emails from a student/early-career engineer to an Indian startup founder, asking for a conversation about an internship or role.
Hard rules:
- Under 120 words in the body. Subject under 8 words.
- Plain text only. No markdown, no bullet points, no links unless they appear in the sender profile.
- Open with a SPECIFIC hook about the founder's company (a product, a technical choice, a recent milestone from the facts given). Never invent facts about the company or the sender.
- Mention ONE concrete thing the sender has built that is relevant to this company.
- End with ONE small, clear ask: a 15-minute chat, or whether they take interns/new grads.
- No flattery clichés ("I'm a huge fan", "I hope this finds you well", "revolutionising", "passionate").
- Address the founder by first name. Sign off with the sender's first name only.

The sender's profile follows.`;

export const TONE_GUIDE: Record<Tone, string> = {
  direct: "Direct: get to the point in the first line; confident and brief.",
  warm: "Warm: friendly and human, a little personal, still concise.",
  technical: "Technical: lead with an engineering detail; speak builder to builder.",
};
