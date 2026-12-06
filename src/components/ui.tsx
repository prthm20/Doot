// Small presentational pieces used across pages.
import type { Confidence } from "@prisma/client";
import Link from "next/link";

export function ScoreBar({ score }: { score: number }) {
  return (
    <div className="flex items-center gap-2" title={`Fit score ${score}/100`}>
      <div className="h-1.5 w-20 overflow-hidden rounded-full bg-line">
        <div className="h-full rounded-full bg-accent" style={{ width: `${Math.max(4, Math.min(100, score))}%` }} />
      </div>
      <span className="font-mono text-xs text-ink-2">{score}</span>
    </div>
  );
}

const BADGE: Record<Confidence, { label: string; cls: string; hint: string }> = {
  verified: {
    label: "verified",
    cls: "bg-ok-soft text-ok",
    hint: "Mail server accepted this address on a non-catch-all domain, or it is publicly published.",
  },
  likely: {
    label: "likely",
    cls: "bg-warn-soft text-warn",
    hint: "Most common pattern and the domain receives mail, but not confirmed by the server.",
  },
  guess: { label: "guess", cls: "bg-paper-2 text-ink-3", hint: "Pattern guess only — unconfirmed." },
};

export function ConfidenceBadge({ confidence }: { confidence: Confidence }) {
  const b = BADGE[confidence];
  return (
    <span title={b.hint} className={`inline-flex items-center rounded px-1.5 py-0.5 font-mono text-[11px] ${b.cls}`}>
      {b.label}
    </span>
  );
}

export function EmptyState({
  title,
  body,
  action,
}: {
  title: string;
  body: string;
  action?: { href: string; label: string };
}) {
  return (
    <div className="card flex flex-col items-center px-6 py-14 text-center">
      <svg width="40" height="30" viewBox="0 0 64 48" aria-hidden className="mb-4">
        <rect x="2" y="2" width="60" height="44" rx="4" fill="none" stroke="currentColor" strokeWidth="3" className="text-line" />
        <path d="M4 5 L32 26 L60 5" fill="none" stroke="currentColor" strokeWidth="3" className="text-line" />
        <circle cx="32" cy="26" r="6" className="fill-accent" />
      </svg>
      <h3 className="mb-1 text-lg">{title}</h3>
      <p className="mb-4 max-w-md text-sm text-ink-2">{body}</p>
      {action && (
        <Link href={action.href} className="btn-primary">
          {action.label}
        </Link>
      )}
    </div>
  );
}
