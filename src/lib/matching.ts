// Deterministic first-pass score (0–100) between the user's profile and a startup.
// Cheap, explainable, and it decides which ~20 founders the AI re-ranks.
//
//   Skills ↔ tech stack + tags     35 pts  (3+ overlaps = full)
//   Interests ↔ sector/tags/text    35 pts  (2+ overlaps = full)
//   Target roles ↔ company focus   15 pts
//   Stage (earlier = more ownership for an intern)  10 pts
//   Same city                        5 pts
import type { Startup } from "@prisma/client";
import type { ProfileData } from "./schemas";

const norm = (s: string) => s.toLowerCase().replace(/postgresql/g, "postgres").replace(/[^a-z0-9+#.]+/g, " ").trim();

/** Loose match: "react" ~ "react native", "llm" ~ "llm", "developer tools" ~ "developer tools". */
function termMatches(term: string, haystack: string[]) {
  const t = norm(term);
  if (t.length < 2) return false;
  return haystack.some((h) => {
    const x = norm(h);
    if (x === t) return true;
    if (t.length < 3 || x.length < 3) return false; // short words only match exactly ("go", "ai")
    return x.includes(t) || t.includes(x);
  });
}

const STAGE_POINTS: Record<string, number> = {
  Seed: 10,
  "Series A": 10,
  "Series B": 8,
  "Series C": 6,
  "Series D": 5,
  "Series E": 5,
  Growth: 5,
  Bootstrapped: 6,
  Public: 3,
};

// Words in a target role that hint at what kind of company fits.
const ROLE_HINTS: Record<string, string[]> = {
  "full-stack": ["saas", "developer tools", "api", "fintech", "consumer"],
  backend: ["api", "infrastructure", "payments", "cloud", "developer tools"],
  frontend: ["consumer", "design", "saas", "web"],
  ml: ["ai", "machine learning", "llm", "computer vision", "speech"],
  ai: ["ai", "llm", "agents", "machine learning"],
  data: ["data", "analytics", "ai"],
  devops: ["infrastructure", "observability", "cloud", "kubernetes", "devops"],
  mobile: ["mobile", "consumer"],
  embedded: ["hardware", "iot", "embedded", "ev"],
  product: ["consumer", "saas", "design"],
};

export function localScore(profile: ProfileData, s: Pick<Startup, "tags" | "techStack" | "sector" | "subSector" | "description" | "stage" | "city">) {
  const stackHay = [...s.techStack, ...s.tags];
  const domainHay = [s.sector, s.subSector, ...s.tags, ...s.description.toLowerCase().split(/\W+/)];

  const skillHits = profile.skills.filter((k) => termMatches(k, stackHay));
  const interestHits = profile.interests.filter((k) => termMatches(k, domainHay));

  const roleHits = profile.targetRoles.flatMap((role) =>
    Object.entries(ROLE_HINTS)
      .filter(([hint]) => role.toLowerCase().includes(hint))
      .flatMap(([, wanted]) => wanted.filter((w) => termMatches(w, domainHay))),
  );

  const city = profile.location.split(",")[0]?.trim().toLowerCase();
  const sameCity = !!city && s.city.toLowerCase().includes(city);

  const points =
    35 * Math.min(1, skillHits.length / 3) +
    35 * Math.min(1, interestHits.length / 2) +
    15 * Math.min(1, new Set(roleHits).size / 2) +
    (STAGE_POINTS[s.stage] ?? 4) +
    (sameCity ? 5 : 0);

  return {
    score: Math.round(points),
    overlaps: [...new Set([...skillHits, ...interestHits, ...roleHits])],
  };
}
