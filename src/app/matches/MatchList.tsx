"use client";

import type { Confidence, OutreachStatus } from "@prisma/client";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { ConfidenceBadge, ScoreBar } from "@/components/ui";

export type MatchRow = {
  personId: string;
  name: string;
  role: string;
  startup: string;
  sector: string;
  stage: string;
  city: string;
  score: number;
  localScore: number;
  reason: string;
  email: string | null;
  confidence: Confidence | null;
  status: OutreachStatus | null;
};

export function MatchList({ rows }: { rows: MatchRow[] }) {
  const [q, setQ] = useState("");
  const [sector, setSector] = useState("");
  const [stage, setStage] = useState("");
  const [conf, setConf] = useState("");
  const search = useRef<HTMLInputElement>(null);

  // "/" focuses search — small keyboard nicety.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "/" && document.activeElement?.tagName !== "INPUT" && document.activeElement?.tagName !== "TEXTAREA") {
        e.preventDefault();
        search.current?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const uniq = (k: "sector" | "stage") => [...new Set(rows.map((r) => r[k]))].sort();
  const filtered = useMemo(() => {
    const needle = q.toLowerCase();
    return rows.filter(
      (r) =>
        (!sector || r.sector === sector) &&
        (!stage || r.stage === stage) &&
        (!conf || r.confidence === conf) &&
        (!needle || `${r.name} ${r.startup} ${r.reason} ${r.city}`.toLowerCase().includes(needle)),
    );
  }, [rows, q, sector, stage, conf]);

  return (
    <div>
      <div className="mb-4 flex flex-wrap gap-2">
        <input
          ref={search}
          className="input max-w-xs"
          placeholder="Search name, company, reason…  ( / )"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
        <Select value={sector} onChange={setSector} label="All sectors" options={uniq("sector")} />
        <Select value={stage} onChange={setStage} label="All stages" options={uniq("stage")} />
        <Select value={conf} onChange={setConf} label="Any email confidence" options={["verified", "likely", "guess"]} />
        <span className="ml-auto self-center text-sm text-ink-3">
          {filtered.length} of {rows.length}
        </span>
      </div>

      {filtered.length === 0 ? (
        <p className="card p-8 text-center text-sm text-ink-2">No founders match these filters.</p>
      ) : (
        <ol className="space-y-3">
          {filtered.map((r, i) => (
            <li key={r.personId} className="card p-4 transition hover:border-ink-3">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex items-baseline gap-3">
                  <span className="w-6 font-mono text-sm text-ink-3">{String(i + 1).padStart(2, "0")}</span>
                  <div>
                    <Link href={`/people/${r.personId}`} className="font-serif text-lg font-medium hover:text-accent">
                      {r.name}
                    </Link>
                    <span className="ml-2 text-sm text-ink-2">
                      {r.role} · <span className="font-medium text-ink">{r.startup}</span>
                    </span>
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  {r.status && <span className="chip border-accent/30 text-accent">{r.status.replace("_", " ")}</span>}
                  <ScoreBar score={r.score} />
                </div>
              </div>
              <p className="mt-2 pl-9 text-sm leading-relaxed text-ink">{r.reason}</p>
              <div className="mt-3 flex flex-wrap items-center gap-2 pl-9">
                <span className="chip">{r.sector}</span>
                <span className="chip">{r.stage}</span>
                <span className="chip">{r.city}</span>
                {r.email && r.confidence && (
                  <span className="ml-1 inline-flex items-center gap-1.5">
                    <span className="font-mono text-xs text-ink-2">{r.email}</span>
                    <ConfidenceBadge confidence={r.confidence} />
                  </span>
                )}
                <div className="ml-auto flex gap-2">
                  <Link href={`/people/${r.personId}`} className="btn">
                    Profile
                  </Link>
                  <Link href={`/compose/${r.personId}`} className="btn-primary">
                    Draft email
                  </Link>
                </div>
              </div>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}

function Select({
  value,
  onChange,
  label,
  options,
}: {
  value: string;
  onChange: (v: string) => void;
  label: string;
  options: string[];
}) {
  return (
    <select className="input w-auto" value={value} onChange={(e) => onChange(e.target.value)} aria-label={label}>
      <option value="">{label}</option>
      {options.map((o) => (
        <option key={o} value={o}>
          {o}
        </option>
      ))}
    </select>
  );
}
