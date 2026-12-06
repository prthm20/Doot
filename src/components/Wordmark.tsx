import Link from "next/link";

// "Doot" in serif with a small Devanagari "दूत" and a vermilion seal dot.
export function Wordmark() {
  return (
    <Link href="/" className="group inline-flex items-baseline gap-1.5" aria-label="Doot home">
      <span className="font-serif text-2xl font-semibold tracking-tight text-ink">Doot</span>
      <span className="font-deva text-sm text-accent">दूत</span>
      <span className="ml-0.5 inline-block h-1.5 w-1.5 -translate-y-0.5 rounded-full bg-accent transition group-hover:scale-125" />
    </Link>
  );
}
