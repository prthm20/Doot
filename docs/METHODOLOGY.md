# Doot (दूत): Methodology

*Your messenger to Indian founders.* This is a cold-outreach tool for getting a job at an Indian startup, modelled on mpped.com.

## Approach

The brief has five steps: understand the user, rank people, show a profile, draft an email, and track what happened. I built all five end to end before polishing any of them. Three principles shaped the decisions:

1. **Credibility over volume.** A tool that tells someone "write to this person" is only useful if the person exists, still holds that role, and the email is labelled honestly. I chose 47 startups I could check by hand over 500 I couldn't.
2. **Deterministic first, AI where it adds judgement.** Scoring, email patterns, MX checks, confidence labels and cost maths are plain code. The model does three narrow jobs: reading a CV, writing a specific "why this founder" reason, and drafting a short email.
3. **Frugal by design.** One ranking call covers 20 founders. The profile sits in a cached system prompt. Email finding uses DNS and SMTP instead of a paid API. Every model call is logged with its ₹ cost.

The target user is a student or early-career engineer, which was me for this assignment. Startups were chosen with a full-stack engineer in mind: dev tools, infrastructure, fintech, AI, SaaS, consumer and climate/EV.

## Data sourcing

- **What's in it:** 47 Indian startups and 86 founders or leaders (`data/startups.json`). For each startup: domain, sector/sub-sector, stage, city, founding year, description, tags, public tech stack (only where open-source repos show it), and source URLs. For each person: role, a short bio, and their own source URLs.
- **How it was built:** manual web research on 6 Dec 2026, using public pages only: company about/team/leadership pages, Y Combinator company profiles, and reputable press (TechCrunch, Inc42, YourStory, Business Standard, Entrepreneur India and others). No scraping against site terms, no LinkedIn scraping, no purchased lists.
- **Verification rule:** I confirmed each person's *current* role (as of December 2026) in at least one dated source, preferring the company's own site. Where sources conflicted, I used the most recent primary source or left the detail out. Any bio detail that wasn't in a cited source was removed.
- **What I excluded:** companies that had been acquired (Portkey, by Palo Alto Networks), were announced to shut down (Rocket.new), or were no longer founder-led in India (Freshworks), plus US-headquartered companies (Plivo). Leadership changes are reflected, not hidden: Kunal Shah left CRED to lead WhatsApp, so CRED lists the interim CEO. Khadim Batti of Whatfix passed away and Vara Kumar is now CEO. Sridhar Vembu moved to Chief Scientist at Zoho.
- **Loading:** `prisma db seed` upserts everything idempotently, so the dataset can be edited and re-seeded safely.

## Email-finding method

Doot never stores personal emails it hasn't earned the right to claim. Candidates are generated and labelled honestly:

1. **Patterns:** 7 candidates per person from name + company domain: `first@`, `first.last@`, `firstlast@`, `f.last@`, `flast@`, `first_last@`, `last@`. Names are normalised (accents, punctuation, single-word names).
2. **MX lookup:** `dns.resolveMx` in the app (free). It confirms the domain receives mail at all.
3. **SMTP verification:** a local script (`npm run verify:smtp`), because Vercel and many ISPs block outbound port 25. For each domain it connects to the primary MX host and sends `EHLO` / `MAIL FROM`. It probes a random address first to detect **catch-all** domains, then sends `RCPT TO` for each candidate, then `QUIT`. Nothing is sent. It pauses 3 seconds between domains, contacts each server once, and works on a small sample by default.
4. **Public evidence:** an address the person or company published themselves can be recorded with its URL (`data/email-evidence.json`). It counts as verified and the UI links the source.

**Confidence rules** live in one function (`computeConfidence`):

- **verified**: the SMTP server accepted the address on a non-catch-all domain, *or* it is publicly published.
- **likely**: the most common pattern (`first@`) on a domain with MX that is catch-all or unchecked.
- **guess**: everything else, including addresses the server rejected.

The UI shows the badge next to every address, explains each label on hover, and never presents a guess as verified. The real email-finding results (MX coverage, how many checked, confidence distribution) are shown live on `/methodology`.

## Matching and personalisation

**Stage 1: local score (0–100, free).** `matching.ts` compares the profile with each startup:

| Signal | Points |
| --- | --- |
| Profile skills ↔ startup tech stack + tags (3+ overlaps = full) | 35 |
| Profile interests ↔ sector, sub-sector, tags, description (2+ = full) | 35 |
| Target roles ↔ company focus (e.g. "ML" ↔ AI/LLM tags) | 15 |
| Stage (Seed/Series A highest: more ownership for an intern) | 10 |
| Same city | 5 |

**Stage 2: one AI re-rank.** The top 20 founders (CEOs and CTOs first on ties), with company facts and the overlaps already found, go to the fast model in **one** call. It returns a 0–100 fit score and a 1–2 sentence reason per founder. The reason must name a concrete item from the profile *and* a concrete fact about the company, with no generic praise, and it must say plainly when a fit is weak. The final score is **70% AI + 30% local**, so one odd model judgement can't override the deterministic signal. The UI shows both numbers.

**Drafting.** The write model gets the user's profile, the founder's bio, company facts, the match reason, and a tone (direct / warm / technical). Constraints: under 120 words, subject under 8 words, plain text, open with a specific hook about the company, mention one relevant thing the user built, end with one small ask (a 15-minute chat, or whether they take interns), no flattery clichés, and no invented facts. The user can switch tone, regenerate, and edit freely. Live word counts and a checklist sit beside the editor.

## Tools and AI used

- **Model provider: Claude via AICredits**, an Anthropic-compatible proxy billed in INR over UPI. This was a deliberate **quality-vs-cost trade-off**. Claude writes noticeably better short, specific emails than cheaper options, and paying in rupees with no international card made it practical. The app uses the official `@anthropic-ai/sdk` with only `baseURL` changed.
  - **Claude Haiku 5.5** (fast, cheap) for CV extraction and ranking.
  - **Claude Sonnet 5.5** (better writer) for drafting only.
- **All model calls are isolated in one file (`src/lib/ai.ts`)**, so the provider can be swapped by editing that file alone. It exposes two functions:
  - `structured<T>()`: tool use with a JSON schema generated from a zod schema. The tool input is validated with zod, with one retry that tells the model what was wrong. Current Sonnet models reject a *forced* `tool_choice`, so the tool is offered with `tool_choice: auto` plus an explicit instruction to call it, and zod validation is the safety net.
  - `text()`: plain completion.
- **Prompt caching:** drafting puts the stable instructions and the user's profile in the system prompt and marks them `cache_control: ephemeral`. The tone and founder details go in the user turn, so the cached prefix survives tone switches and moving between founders. Cache reads are logged.
- **Effort:** these are short, well-specified tasks, so requests use `effort: low` to keep thinking tokens and cost down (configurable).
- **Cost logging:** every call writes `input / output / cache-read tokens` and ₹ cost to an `AiCall` table, using AICredits prices kept in one config file.
- **PDFs** are parsed to text on the server with `unpdf`. The PDF itself is never sent to the model.
- **AI used in building:** I used an AI coding assistant to scaffold and write code, and for web research while building the dataset. Every founder and role was checked against the cited public sources, and I reviewed all of the code.

## Tech stack and architecture

- **Next.js 15** (App Router) + **TypeScript (strict)** + **Tailwind v4**. Server components read from the database directly. Route handlers serve the AI, upload, send and CSV endpoints so errors map cleanly to toasts. Server actions handle simple writes.
- **Prisma 6 + Postgres on Neon**: a pooled URL at runtime and a direct URL for schema pushes and seeding. Models: `Profile`, `Startup`, `Person`, `EmailCandidate`, `Match`, `Outreach` (status, notes, follow-up, JSON status history), `AiCall`.
- **Per-visitor data:** middleware gives every browser an anonymous `doot_sid` cookie (random UUID, httpOnly, 1 year). `Profile`, `Match` and `Outreach` are keyed by that session, so each visitor sees only their own CV, matches, drafts and tracker. The founder dataset and the AI cost log are shared. Clearing cookies starts a fresh session.
- **Email:** nodemailer over Gmail SMTP with an app password. **Test sends** always go to `TEST_RECIPIENT`, with the founder's inferred address shown inside the email. **Real sends** ("Send to founder", `/api/send-real`) are off unless `ALLOW_REAL_SEND=true`, and the server checks every send: the address must not be a `guess`, it must match the address the user confirmed in the dialog, the founder must not have been emailed already, and the day's count must be under `DAILY_SEND_CAP` (default 20). A successful send marks the outreach as sent and sets a follow-up date. "Mark as sent" records an email the user sent themselves.
- **Deployment:** Vercel. The SMTP verification script runs locally. An optional `APP_PASSCODE` middleware stops a public URL from spending the AI balance.

```
Browser ── pages (profile · matches · people · compose · tracker · methodology)
   │
   ▼
Next.js server ── route handlers / server actions
   ├── src/lib/ai.ts ──────────► AICredits → Claude (Haiku / Sonnet)   [logs AiCall]
   ├── src/lib/matching.ts       (local score)
   ├── src/lib/email-finder.ts   (patterns + MX)
   ├── src/lib/mailer.ts ──────► Gmail SMTP → TEST_RECIPIENT, or the founder (guarded)
   └── Prisma ─────────────────► Neon Postgres ◄── seed (data/startups.json)
                                              ◄── scripts/verify-smtp.ts (local, port 25)
```

## Costs

Prices (AICredits, per 1M tokens): Haiku ₹9.78 in / ₹48.88 out. Sonnet ₹195.51 in / ₹977.53 out. Cache reads are billed at 10% of the input price.

| Item | Basis | Per 1,000 founders |
| --- | --- | --- |
| Ranking + reasons | 50 Haiku calls (20 founders each), ~7k in / 3k out | ≈ ₹11 |
| Personalised drafts | 1,000 Sonnet calls, ~1.8k in / 0.6k out | ≈ ₹940 |
| Email finding | DNS + SMTP from own machine | ₹0 |
| **Total** | | **≈ ₹950** (≈ ₹0.95 per founder) |

The table above is the estimate. **The `/methodology` page recomputes it from real logged token usage** and labels each line "measured" or "estimate". Profile extraction is a one-time cost per user of about ₹0.1. Hosting costs ₹0 on the Vercel Hobby and Neon free tiers.

**Where the money goes, and the levers:** drafting is about 99% of the cost. Drafting only for founders the user actually picks, rather than all 1,000, is the biggest saving and is how the product works by default. Moving drafts to Haiku would cut the cost about 20×, but I kept Sonnet for drafts because email quality is the product. A paid email-verification API is an alternative to the DIY SMTP step when port 25 is blocked or at high volume. I didn't use one because the DIY route costs ₹0.

## Limitations and trade-offs

- **Small, hand-verified dataset (47 startups).** I traded breadth for being able to defend every row. Scaling up would need a semi-automated pipeline (YC directory + company team pages + periodic re-verification) with human review of role changes.
- **Roles go stale.** Each startup carries `verifiedAt`. A re-verification job would be the next thing to build.
- **Emails are inferred.** Catch-all domains (common with Microsoft 365) cap many addresses at `likely`. Some companies use a mail domain that differs from their website domain. SMTP checks need port 25, which rules them out on Vercel and some ISPs. Some servers greylist or refuse unknown senders, which leaves the result `unknown`.
- **Keyword matching is shallow.** The local score relies on tag overlap, and synonyms beyond simple containment are missed. The AI re-rank partly makes up for this. Embeddings would be the next step if the dataset grew.
- **The AI can still be wrong.** Prompts restrict the model to stored facts, and every draft is editable. The user must read before sending.
- **No accounts.** Data is separated per browser by an anonymous session cookie instead of sign-up. Clearing cookies starts over. `APP_PASSCODE` can optionally protect a public deployment.
- **Real sending is opt-in and guarded.** It is off by default. When on, it is one email per founder, only to `verified`/`likely` addresses, with a confirm dialog and a daily cap, so a bad guess or a stray click can't spam anyone or hurt the sender's Gmail reputation.

## Beyond the product

- **Ethics of cold outreach:** Doot deliberately makes *fewer, better* emails easy and mass email hard. There is no bulk send and no sequences, drafts are capped at 120 words, and there is a checklist. Founders get fewer, more relevant messages.
- **Honest labels as a feature:** showing "guess" next to an email, and "measured vs estimate" next to a cost, builds more trust than a confident number.
- **What I'd build next:**
  1. A re-verification job that flags role changes using the stored source URLs.
  2. Reply detection through Gmail read-only access, so the tracker updates itself.
  3. Warm-path hints, such as a shared college, ex-employer or open-source project between the user and the founder, surfaced before the cold email.
  4. A "why not" view that explains low scores, so users learn what to build next.
  5. Embedding-based matching once the dataset grows past a few hundred companies.
