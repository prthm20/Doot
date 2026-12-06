// The ONLY file that talks to a language model. Swap providers by changing this file.
//
// Provider: Claude via AICredits — an Anthropic-compatible proxy billed in ₹ (UPI).
// We use the official Anthropic SDK and just point baseURL at the proxy.
//
// Two helpers:
//   structured<T>() — asks the model to call a single tool whose input schema comes from a
//                     zod schema, then validates the tool input with zod (one retry on failure).
//   text()          — plain text completion.
// Every call is logged to the AiCall table with token counts and ₹ cost.
import Anthropic from "@anthropic-ai/sdk";
import type { ZodType } from "zod";
import { zodToJsonSchema } from "zod-to-json-schema";
import { db } from "./db";
import { costInr } from "./prices";

export const MODELS = {
  fast: process.env.AI_MODEL_FAST ?? "anthropic/claude-haiku-5.5", // extraction, ranking
  write: process.env.AI_MODEL_WRITE ?? "anthropic/claude-sonnet-5.5", // email drafting
};

// Current Claude models think adaptively by default. "low" effort keeps these short,
// well-specified tasks fast and cheap. Set AI_EFFORT="" to omit the parameter entirely.
const EFFORT = (process.env.AI_EFFORT ?? "low") as "low" | "medium" | "high" | "";

let _client: Anthropic | null = null;
function client() {
  if (!process.env.AICREDITS_API_KEY) {
    throw new AiError("AI is not configured: set AICREDITS_API_KEY in .env.", 500);
  }
  _client ??= new Anthropic({
    baseURL: process.env.AI_BASE_URL ?? "https://api.aicredits.in", // no /v1 — the SDK appends /v1/messages
    apiKey: process.env.AICREDITS_API_KEY,
  });
  return _client;
}

/** An error with a message that is safe and useful to show the user in a toast. */
export class AiError extends Error {
  constructor(
    message: string,
    public status = 500,
  ) {
    super(message);
  }
}

/**
 * System prompt = stable instructions, plus an optional long stable block (e.g. the user's
 * profile) marked for prompt caching. Repeated drafting calls then re-read it from cache
 * at ~10% of the input price.
 */
export type SystemPrompt = { instructions: string; cachedContext?: string };

function systemBlocks(s: SystemPrompt): Anthropic.TextBlockParam[] {
  const blocks: Anthropic.TextBlockParam[] = [{ type: "text", text: s.instructions }];
  if (s.cachedContext) {
    blocks.push({ type: "text", text: s.cachedContext, cache_control: { type: "ephemeral" } });
  }
  return blocks;
}

async function logUsage(purpose: string, model: string, usage: Anthropic.Usage) {
  const u = {
    inputTokens: usage.input_tokens,
    outputTokens: usage.output_tokens,
    cacheReadTokens: usage.cache_read_input_tokens ?? 0,
    cacheWriteTokens: usage.cache_creation_input_tokens ?? 0,
  };
  await db.aiCall.create({
    data: {
      purpose,
      model,
      inputTokens: u.inputTokens + u.cacheWriteTokens, // all non-cached-read input
      outputTokens: u.outputTokens,
      cacheReadTokens: u.cacheReadTokens,
      costInr: costInr(model, u),
    },
  });
}

/** Turns SDK/proxy errors into short, actionable messages. */
function toAiError(err: unknown): AiError {
  if (err instanceof AiError) return err;
  if (err instanceof Anthropic.AuthenticationError) {
    return new AiError("AICredits rejected the API key. Check AICREDITS_API_KEY.", 401);
  }
  if (err instanceof Anthropic.RateLimitError) {
    return new AiError("Rate limited by the AI provider. Wait a minute and try again.", 429);
  }
  if (err instanceof Anthropic.APIConnectionError) {
    return new AiError("Couldn't reach the AI provider. Check your connection or AI_BASE_URL.", 503);
  }
  if (err instanceof Anthropic.APIError) {
    const msg = String(err.message ?? "");
    if (err.status === 402 || /insufficient|balance|credit/i.test(msg)) {
      return new AiError("AICredits balance is too low. Top up (UPI) and try again.", 402);
    }
    return new AiError(`AI request failed (${err.status ?? "?"}): ${msg.slice(0, 200)}`, err.status ?? 500);
  }
  return new AiError("Unexpected AI error. Check the server logs.", 500);
}

type StructuredOpts<T> = {
  purpose: string; // logged to AiCall, e.g. "draft_email"
  model: string;
  system: SystemPrompt;
  user: string;
  toolName: string;
  toolDescription: string;
  schema: ZodType<T>;
  maxTokens?: number;
};

/**
 * Structured output via tool use. The model is told to call exactly one tool; its input is
 * validated with zod. If validation fails (or no tool call came back) we retry once and tell
 * the model what was wrong.
 *
 * Note: current Sonnet/Opus models reject a *forced* tool_choice ({type: "tool"}), so we use
 * tool_choice "auto" + an explicit instruction, and rely on zod validation + retry.
 */
export async function structured<T>(opts: StructuredOpts<T>): Promise<T> {
  const inputSchema = zodToJsonSchema(opts.schema, { $refStrategy: "none" }) as Record<string, unknown>;
  delete inputSchema.$schema;

  const tool: Anthropic.Tool = {
    name: opts.toolName,
    description: opts.toolDescription,
    input_schema: inputSchema as Anthropic.Tool.InputSchema,
  };
  const system = systemBlocks({
    ...opts.system,
    instructions: `${opts.system.instructions}\n\nAlways respond by calling the \`${opts.toolName}\` tool exactly once. Do not reply with plain text.`,
  });

  let userText = opts.user;
  for (let attempt = 1; attempt <= 2; attempt++) {
    let res: Anthropic.Message;
    try {
      res = await client().messages.create({
        model: opts.model,
        max_tokens: opts.maxTokens ?? 8000,
        system,
        tools: [tool],
        tool_choice: { type: "auto", disable_parallel_tool_use: true },
        messages: [{ role: "user", content: userText }],
        ...(EFFORT ? { output_config: { effort: EFFORT } } : {}),
      });
    } catch (err) {
      throw toAiError(err);
    }
    await logUsage(opts.purpose, opts.model, res.usage);

    if (res.stop_reason === "refusal") throw new AiError("The model declined this request.", 422);

    const call = res.content.find(
      (b): b is Anthropic.ToolUseBlock => b.type === "tool_use" && b.name === opts.toolName,
    );
    const parsed = call ? opts.schema.safeParse(call.input) : null;
    if (parsed?.success) return parsed.data;

    // Retry once with feedback.
    const problem = !call
      ? `You did not call the ${opts.toolName} tool.`
      : `Your tool input failed validation: ${parsed?.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ")}`;
    userText = `${opts.user}\n\n(Previous attempt problem: ${problem} Call the ${opts.toolName} tool again with valid input.)`;
  }
  throw new AiError("The AI returned an invalid response twice. Please try again.", 502);
}

type TextOpts = { purpose: string; model: string; system: SystemPrompt; user: string; maxTokens?: number };

/** Plain-text completion. */
export async function text(opts: TextOpts): Promise<string> {
  let res: Anthropic.Message;
  try {
    res = await client().messages.create({
      model: opts.model,
      max_tokens: opts.maxTokens ?? 4000,
      system: systemBlocks(opts.system),
      messages: [{ role: "user", content: opts.user }],
      ...(EFFORT ? { output_config: { effort: EFFORT } } : {}),
    });
  } catch (err) {
    throw toAiError(err);
  }
  await logUsage(opts.purpose, opts.model, res.usage);
  if (res.stop_reason === "refusal") throw new AiError("The model declined this request.", 422);
  return res.content
    .filter((b): b is Anthropic.TextBlock => b.type === "text")
    .map((b) => b.text)
    .join("")
    .trim();
}
