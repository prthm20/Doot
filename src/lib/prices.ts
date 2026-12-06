// AICredits prices in ₹ per 1M tokens. Update here if the price list changes.
// Cache reads/writes follow Anthropic's multipliers (read = 0.1x input, write = 1.25x input).
export const PRICES_INR_PER_M: Record<string, { input: number; output: number }> = {
  haiku: { input: 9.78, output: 48.88 },
  sonnet: { input: 195.51, output: 977.53 },
};

const CACHE_READ_MULT = 0.1;
const CACHE_WRITE_MULT = 1.25;

/** Matches "anthropic/claude-haiku-5.5" → haiku prices, etc. Unknown models fall back to sonnet (safer to over-estimate). */
export function priceFor(model: string) {
  const key = Object.keys(PRICES_INR_PER_M).find((k) => model.toLowerCase().includes(k));
  return PRICES_INR_PER_M[key ?? "sonnet"];
}

export function costInr(
  model: string,
  u: { inputTokens: number; outputTokens: number; cacheReadTokens: number; cacheWriteTokens: number },
) {
  const p = priceFor(model);
  return (
    (u.inputTokens * p.input +
      u.cacheReadTokens * p.input * CACHE_READ_MULT +
      u.cacheWriteTokens * p.input * CACHE_WRITE_MULT +
      u.outputTokens * p.output) /
    1_000_000
  );
}
