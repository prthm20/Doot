import Link from "next/link";

// Placeholder home — replaced by the live onboarding stepper in a later phase.
export default function Home() {
  return (
    <section className="max-w-2xl">
      <h1 className="mb-3 text-4xl">Your messenger to Indian founders.</h1>
      <p className="mb-6 text-ink-2">
        Tell Doot who you are. It finds founders worth writing to, explains why, and helps you write a short,
        specific note.
      </p>
      <Link href="/profile" className="btn-primary">
        Start with your profile →
      </Link>
    </section>
  );
}
