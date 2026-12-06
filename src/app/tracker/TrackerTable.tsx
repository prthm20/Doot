"use client";

import type { OutreachStatus } from "@prisma/client";
import Link from "next/link";
import { useMemo, useState, useTransition } from "react";
import { toast } from "sonner";
import { setStatus, updateOutreachMeta } from "@/app/actions";
import { STATUSES, type HistoryEntry } from "@/lib/outreach";

export type TrackerRow = {
  personId: string;
  name: string;
  startup: string;
  email: string | null;
  subject: string;
  status: OutreachStatus;
  sentAt: string | null;
  followUpAt: string | null;
  notes: string;
  history: HistoryEntry[];
};

const label = (s: string) => s.replace("_", " ");
const fmt = (iso: string | null) =>
  iso ? new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short" }) : "—";

/** A follow-up is due when its date has passed and the thread is still open. */
const isDue = (r: TrackerRow) =>
  !!r.followUpAt && new Date(r.followUpAt) <= new Date() && (r.status === "sent" || r.status === "no_reply");

export function TrackerTable({ rows: initialRows }: { rows: TrackerRow[] }) {
  const [rows, setRows] = useState(initialRows);
  const [filter, setFilter] = useState<"all" | "due" | OutreachStatus>("all");
  const [, startTransition] = useTransition();

  const counts = useMemo(() => {
    const c = Object.fromEntries(STATUSES.map((s) => [s, 0])) as Record<OutreachStatus, number>;
    rows.forEach((r) => c[r.status]++);
    return c;
  }, [rows]);
  const due = rows.filter(isDue).length;

  const visible = rows.filter((r) => (filter === "all" ? true : filter === "due" ? isDue(r) : r.status === filter));
  const patch = (id: string, p: Partial<TrackerRow>) => setRows((rs) => rs.map((r) => (r.personId === id ? { ...r, ...p } : r)));

  function changeStatus(r: TrackerRow, status: OutreachStatus) {
    const prev = r.status;
    patch(r.personId, {
      status,
      history: [...r.history, { status, at: new Date().toISOString() }],
      ...(status === "sent" && !r.sentAt
        ? { sentAt: new Date().toISOString(), followUpAt: r.followUpAt ?? new Date(Date.now() + 5 * 86_400_000).toISOString() }
        : {}),
      ...(["replied", "meeting", "rejected"].includes(status) ? { followUpAt: null } : {}),
    });
    startTransition(async () => {
      try {
        await setStatus(r.personId, status);
        toast.success(`${r.name}: ${label(status)}`);
      } catch (e) {
        patch(r.personId, { status: prev });
        toast.error((e as Error).message);
      }
    });
  }

  function saveMeta(r: TrackerRow, data: { notes?: string; followUpAt?: string | null }) {
    startTransition(async () => {
      try {
        await updateOutreachMeta(r.personId, data);
        toast.success("Saved.");
      } catch (e) {
        toast.error((e as Error).message);
      }
    });
  }

  return (
    <div>
      {/* Pipeline strip doubles as the filter */}
      <div className="mb-4 flex flex-wrap gap-2">
        <FilterPill active={filter === "all"} onClick={() => setFilter("all")} label="All" count={rows.length} />
        <FilterPill active={filter === "due"} onClick={() => setFilter("due")} label="Follow-ups due" count={due} accent />
        {STATUSES.map((s) => (
          <FilterPill key={s} active={filter === s} onClick={() => setFilter(s)} label={label(s)} count={counts[s]} />
        ))}
      </div>

      <div className="card overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="border-b border-line text-left text-xs uppercase tracking-wide text-ink-3">
            <tr>
              <th className="px-4 py-3 font-medium">Founder</th>
              <th className="px-4 py-3 font-medium">Status</th>
              <th className="px-4 py-3 font-medium">Sent</th>
              <th className="px-4 py-3 font-medium">Follow up</th>
              <th className="px-4 py-3 font-medium">Notes</th>
            </tr>
          </thead>
          <tbody>
            {visible.map((r) => (
              <tr key={r.personId} className={`border-b border-line last:border-0 ${isDue(r) ? "bg-accent-soft/40" : ""}`}>
                <td className="px-4 py-3 align-top">
                  <Link href={`/compose/${r.personId}`} className="font-medium hover:text-accent">
                    {r.name}
                  </Link>
                  <div className="text-xs text-ink-2">{r.startup}</div>
                  <div className="mt-1 max-w-56 truncate text-xs text-ink-3" title={r.subject}>
                    “{r.subject}”
                  </div>
                </td>
                <td className="px-4 py-3 align-top">
                  <select
                    className="input w-auto py-1"
                    value={r.status}
                    onChange={(e) => changeStatus(r, e.target.value as OutreachStatus)}
                    aria-label={`Status for ${r.name}`}
                  >
                    {STATUSES.map((s) => (
                      <option key={s} value={s}>
                        {label(s)}
                      </option>
                    ))}
                  </select>
                  <details className="mt-1 text-xs text-ink-3">
                    <summary className="cursor-pointer">history ({r.history.length})</summary>
                    <ul className="mt-1 space-y-0.5 font-mono">
                      {r.history.map((h, i) => (
                        <li key={i}>
                          {fmt(h.at)} · {label(h.status)}
                        </li>
                      ))}
                    </ul>
                  </details>
                </td>
                <td className="px-4 py-3 align-top font-mono text-xs">{fmt(r.sentAt)}</td>
                <td className="px-4 py-3 align-top">
                  <input
                    type="date"
                    className={`input w-auto py-1 font-mono text-xs ${isDue(r) ? "border-accent text-accent" : ""}`}
                    value={r.followUpAt ? r.followUpAt.slice(0, 10) : ""}
                    onChange={(e) => {
                      const v = e.target.value ? new Date(e.target.value).toISOString() : null;
                      patch(r.personId, { followUpAt: v });
                      saveMeta(r, { followUpAt: v });
                    }}
                    aria-label={`Follow-up date for ${r.name}`}
                  />
                  {isDue(r) && <div className="mt-1 text-xs font-medium text-accent">due</div>}
                </td>
                <td className="px-4 py-3 align-top">
                  <textarea
                    className="input min-h-10 py-1 text-xs"
                    defaultValue={r.notes}
                    placeholder="Add a note…"
                    onBlur={(e) => {
                      if (e.target.value !== r.notes) {
                        patch(r.personId, { notes: e.target.value });
                        saveMeta(r, { notes: e.target.value });
                      }
                    }}
                    aria-label={`Notes for ${r.name}`}
                  />
                </td>
              </tr>
            ))}
            {visible.length === 0 && (
              <tr>
                <td colSpan={5} className="px-4 py-10 text-center text-ink-2">
                  {filter === "due" ? "No follow-ups due. Nice." : "Nothing in this column."}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function FilterPill({
  active,
  onClick,
  label,
  count,
  accent,
}: {
  active: boolean;
  onClick: () => void;
  label: string;
  count: number;
  accent?: boolean;
}) {
  return (
    <button
      onClick={onClick}
      className={`rounded-full border px-3 py-1 text-sm capitalize transition ${
        active ? "border-ink bg-ink text-paper" : accent && count > 0 ? "border-accent text-accent" : "border-line text-ink-2 hover:bg-paper-2"
      }`}
    >
      {label} <span className="font-mono text-xs opacity-70">{count}</span>
    </button>
  );
}
