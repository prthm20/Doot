"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { postJson } from "@/lib/client";

export function RefreshButton({ hasMatches }: { hasMatches: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  async function refresh() {
    setBusy(true);
    try {
      const { count } = await postJson<{ count: number }>("/api/matches/refresh", {});
      toast.success(`Ranked ${count} founders for you.`);
      router.refresh();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <button className="btn-primary" onClick={refresh} disabled={busy}>
      {busy ? "Ranking founders…" : hasMatches ? "Refresh matches" : "Find matches"}
    </button>
  );
}
