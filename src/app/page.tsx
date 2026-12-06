import Link from "next/link";
import { db } from "@/lib/db";
import { realSendEnabled } from "@/lib/mailer";
import { getProfile } from "@/lib/profile";
import { getSessionId } from "@/lib/session";

export const dynamic = "force-dynamic";

// Onboarding stepper: the five steps of the brief, each ticked from real data.
export default async function Home() {
  const sessionId = await getSessionId();
  const [profile, matchCount, firstMatch, drafted, sent, outcomes, startupCount, peopleCount] = await Promise.all([
    getProfile(),
    db.match.count({ where: { sessionId } }),
    db.match.findFirst({ where: { sessionId }, orderBy: { score: "desc" }, select: { personId: true } }),
    db.outreach.count({ where: { sessionId } }),
    db.outreach.count({ where: { sessionId, sentAt: { not: null } } }),
    db.outreach.count({ where: { sessionId, status: { in: ["replied", "meeting", "rejected", "no_reply"] } } }),
    db.startup.count(),
    db.person.count(),
  ]);

  const steps = [
    {
      title: "Tell Doot who you are",
      body: "Upload your CV or paste text. Doot extracts education, companies, skills and interests, and you edit them.",
      done: !!profile,
      href: "/profile",
      cta: profile ? "Edit profile" : "Add your profile",
    },
    {
      title: "See founders ranked for you",
      body: `${peopleCount} verified founders across ${startupCount} Indian startups, each with a specific reason they fit you.`,
      done: matchCount > 0,
      href: "/matches",
      cta: matchCount ? `View ${matchCount} matches` : "Find matches",
    },
    {
      title: "Read their profile",
      body: "Company, stage, sources you can check, and email candidates with honest confidence labels.",
      done: drafted > 0,
      href: firstMatch ? `/people/${firstMatch.personId}` : "/matches",
      cta: "Open top match",
    },
    {
      title: "Write a short, specific email",
      body: "Under 120 words, one concrete hook, one small ask. Edit it, then send a test copy to yourself.",
      done: sent > 0,
      href: firstMatch ? `/compose/${firstMatch.personId}` : "/matches",
      cta: drafted ? `${drafted} draft${drafted > 1 ? "s" : ""}` : "Draft one",
    },
    {
      title: "Track what happens next",
      body: "Status, notes, follow-up reminders and CSV export.",
      done: outcomes > 0,
      href: "/tracker",
      cta: "Open tracker",
    },
  ];
  const current = steps.findIndex((s) => !s.done);

  return (
    <div className="grid gap-12 lg:grid-cols-[1fr_1.2fr]">
      <section className="pt-4">
        <p className="mb-3 font-deva text-lg text-accent">दूत</p>
        <h1 className="mb-4 text-5xl leading-tight">Your messenger to Indian founders.</h1>
        <p className="mb-6 max-w-md text-lg text-ink-2">
          Doot finds founders worth writing to, explains why each one fits you, and helps you write a short note they might
          actually reply to.
        </p>
        <p className="max-w-md text-sm text-ink-3">
          {realSendEnabled()
            ? "Live sending is on. Every email to a founder needs your confirmation, and test sends go to your own inbox."
            : "Test mode is on. Every email goes to your own inbox, never to a founder."}
        </p>
      </section>

      <ol className="relative space-y-3">
        {steps.map((s, i) => {
          const isCurrent = i === current;
          return (
            <li key={s.title} className={`card flex gap-4 p-4 ${isCurrent ? "border-accent bg-white" : ""}`}>
              <span
                className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full font-mono text-sm ${
                  s.done ? "bg-ink text-paper" : isCurrent ? "bg-accent text-white" : "border border-line text-ink-3"
                }`}
                aria-label={s.done ? "done" : undefined}
              >
                {s.done ? "✓" : i + 1}
              </span>
              <div className="flex-1">
                <h2 className="text-lg">{s.title}</h2>
                <p className="text-sm text-ink-2">{s.body}</p>
              </div>
              <Link href={s.href} className={`${isCurrent ? "btn-primary" : "btn"} self-center whitespace-nowrap`}>
                {s.cta}
              </Link>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
