import type { OutreachStatus, Prisma } from "@prisma/client";

export const STATUSES: OutreachStatus[] = ["drafted", "sent", "replied", "meeting", "rejected", "no_reply"];

export type HistoryEntry = { status: OutreachStatus; at: string; note?: string };

/** Appends a status change to the outreach history (stored as JSON). */
export function withHistory(history: Prisma.JsonValue, status: OutreachStatus, note?: string): HistoryEntry[] {
  const list = Array.isArray(history) ? (history as HistoryEntry[]) : [];
  return [...list, { status, at: new Date().toISOString(), ...(note ? { note } : {}) }];
}

export const wordCount = (s: string) => s.trim().split(/\s+/).filter(Boolean).length;
