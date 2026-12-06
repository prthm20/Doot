// Loads data/startups.json into Postgres, then generates email candidates (+ MX check)
// for every person. Safe to run repeatedly (everything is an upsert).
// Run with: npx prisma db seed
import { readFileSync } from "node:fs";
import { db } from "../src/lib/db";
import { ensureCandidates } from "../src/lib/email-finder";

type PersonJson = {
  name: string;
  role: string;
  bio: string;
  linkedinUrl?: string;
  twitterUrl?: string;
  githubUrl?: string;
  sourceUrls: string[];
};

type StartupJson = {
  name: string;
  domain: string;
  website: string;
  sector: string;
  subSector: string;
  stage: string;
  city: string;
  foundedYear: number | null;
  description: string;
  tags: string[];
  techStack: string[];
  sourceUrls: string[];
  people: PersonJson[];
};

// Addresses a person/company has published themselves, with the URL where they appear.
type EvidenceJson = { person: string; domain: string; email: string; url: string };

async function main() {
  const file = JSON.parse(readFileSync("data/startups.json", "utf8")) as {
    _meta: { verifiedAt: string };
    startups: StartupJson[];
  };
  const verifiedAt = new Date(file._meta.verifiedAt);
  const personIds: string[] = [];

  for (const s of file.startups) {
    const { people, ...fields } = s;
    const startup = await db.startup.upsert({
      where: { domain: s.domain },
      create: { ...fields, verifiedAt },
      update: { ...fields, verifiedAt },
    });

    for (const p of people) {
      const data = {
        role: p.role,
        bio: p.bio,
        linkedinUrl: p.linkedinUrl ?? null,
        twitterUrl: p.twitterUrl ?? null,
        githubUrl: p.githubUrl ?? null,
        sourceUrls: p.sourceUrls,
      };
      const person = await db.person.upsert({
        where: { startupId_name: { startupId: startup.id, name: p.name } },
        create: { name: p.name, startupId: startup.id, ...data },
        update: data,
      });
      personIds.push(person.id);
    }
  }
  console.log(`Seeded ${file.startups.length} startups and ${personIds.length} people.`);

  // Email candidates + MX lookups (free, DNS only).
  for (const id of personIds) await ensureCandidates(id);
  console.log(`Generated email candidates for ${personIds.length} people.`);

  // Public evidence, if any has been recorded.
  const evidence = JSON.parse(readFileSync("data/email-evidence.json", "utf8")) as EvidenceJson[];
  for (const e of evidence) {
    const person = await db.person.findFirst({ where: { name: e.person, startup: { domain: e.domain } } });
    if (!person) continue;
    await db.emailCandidate.upsert({
      where: { personId_email: { personId: person.id, email: e.email } },
      create: { personId: person.id, email: e.email, pattern: "public", mxOk: true, evidence: e.url, confidence: "verified" },
      update: { evidence: e.url, confidence: "verified" },
    });
  }
  if (evidence.length) console.log(`Applied ${evidence.length} public evidence record(s).`);

  // Make sure the single profile row exists so pages can always read it.
  await db.profile.upsert({ where: { id: 1 }, create: { id: 1 }, update: {} });
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(() => db.$disconnect());
