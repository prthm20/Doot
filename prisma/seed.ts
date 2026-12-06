// Loads data/startups.json into Postgres. Safe to run repeatedly (upserts).
// Run with: npx prisma db seed
import { readFileSync } from "node:fs";
import { PrismaClient } from "@prisma/client";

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

const db = new PrismaClient();

async function main() {
  const file = JSON.parse(readFileSync("data/startups.json", "utf8")) as {
    _meta: { verifiedAt: string };
    startups: StartupJson[];
  };
  const verifiedAt = new Date(file._meta.verifiedAt);
  let peopleCount = 0;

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
      await db.person.upsert({
        where: { startupId_name: { startupId: startup.id, name: p.name } },
        create: { name: p.name, startupId: startup.id, ...data },
        update: data,
      });
      peopleCount++;
    }
  }

  // Make sure the single profile row exists so pages can always read it.
  await db.profile.upsert({ where: { id: 1 }, create: { id: 1 }, update: {} });

  console.log(`Seeded ${file.startups.length} startups and ${peopleCount} people.`);
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(() => db.$disconnect());
