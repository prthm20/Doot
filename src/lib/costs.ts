// "Cost per 1,000 founders" — computed from logged AiCall rows when available,
// otherwise from conservative estimates (clearly labelled as such).
import { db } from "./db";
import { MODELS } from "./ai";
import { costInr } from "./prices";

// Fallback token estimates per call, used only until real calls are logged.
const ESTIMATES = {
  rank_matches: { model: MODELS.fast, inputTokens: 7000, outputTokens: 3000 },
  draft_email: { model: MODELS.write, inputTokens: 1800, outputTokens: 600 },
};
const FOUNDERS_PER_RANK_CALL = 20;

async function avgCost(purpose: keyof typeof ESTIMATES) {
  const agg = await db.aiCall.aggregate({
    where: { purpose },
    _avg: { costInr: true, inputTokens: true, outputTokens: true, cacheReadTokens: true },
    _count: true,
  });
  if (agg._count > 0) {
    return {
      measured: true,
      calls: agg._count,
      costPerCall: agg._avg.costInr ?? 0,
      avgIn: Math.round(agg._avg.inputTokens ?? 0),
      avgOut: Math.round(agg._avg.outputTokens ?? 0),
      avgCacheRead: Math.round(agg._avg.cacheReadTokens ?? 0),
    };
  }
  const e = ESTIMATES[purpose];
  return {
    measured: false,
    calls: 0,
    costPerCall: costInr(e.model, { inputTokens: e.inputTokens, outputTokens: e.outputTokens, cacheReadTokens: 0, cacheWriteTokens: 0 }),
    avgIn: e.inputTokens,
    avgOut: e.outputTokens,
    avgCacheRead: 0,
  };
}

export async function costPer1000Founders() {
  const rank = await avgCost("rank_matches");
  const draft = await avgCost("draft_email");
  const lines = [
    {
      item: "Ranking + reasons (fast model)",
      detail: `${1000 / FOUNDERS_PER_RANK_CALL} calls × ₹${rank.costPerCall.toFixed(3)}`,
      inr: (1000 / FOUNDERS_PER_RANK_CALL) * rank.costPerCall,
      measured: rank.measured,
    },
    {
      item: "Personalised drafts (write model)",
      detail: `1,000 drafts × ₹${draft.costPerCall.toFixed(3)}`,
      inr: 1000 * draft.costPerCall,
      measured: draft.measured,
    },
    {
      item: "Email finding (patterns + MX + SMTP, DIY)",
      detail: "DNS and SMTP from your own machine",
      inr: 0,
      measured: true,
    },
  ];
  return { lines, total: lines.reduce((s, l) => s + l.inr, 0), rank, draft };
}
