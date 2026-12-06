<p align="center">
  <img src="src/app/icon.svg" width="56" alt="Doot — a sealed letter" />
</p>

# Doot (दूत)

**Your messenger to Indian founders.**

*Doot* is Sanskrit for "messenger". It is a cold-outreach tool for one specific job: getting an internship or early role at an Indian startup. You give it your background. It ranks 86 founders and leaders from 47 Indian startups, all checked against public sources, explains why each one fits you, finds their likely email honestly, drafts a short personal note, and tracks what happens next.

It is modelled on mpped.com, aimed at startups instead of investment banks.

> 🔒 **Safe by default.** **Send test to me** always goes to `TEST_RECIPIENT` (you). **Send to founder** emails the founder only when `ALLOW_REAL_SEND=true`, after a confirm dialog that shows the exact address. It never sends to `guess` addresses, never emails the same founder twice, and stops at `DAILY_SEND_CAP` emails a day.

| Onboarding | Matches |
| --- | --- |
| ![Onboarding stepper](docs/screenshots/home.png) | ![Ranked matches with reasons](docs/screenshots/matches.png) |

| Founder | Compose |
| --- | --- |
| ![Founder page with sources and email candidates](docs/screenshots/founder.png) | ![Compose with tone, test send and send to founder](docs/screenshots/compose.png) |

| Profile | Tracker |
| --- | --- |
| ![Profile: upload CV and edit](docs/screenshots/profile.png) | ![Outreach tracker](docs/screenshots/tracker.png) |

| Methodology: dataset | Methodology: email confidence |
| --- | --- |
| ![Dataset stats](docs/screenshots/methodology.png) | ![Email confidence](docs/screenshots/email-confidence.png) |

![Cost per 1,000 founders and AI usage log](docs/screenshots/cost.png)

---

## The flow

Each browser gets its own anonymous session (a cookie), so every visitor has their own profile, matches, drafts and tracker. Nobody sees anyone else's data, and there is no sign-up.

1. **Profile** (`/profile`): upload a CV as a PDF or paste text. The server extracts the text with `unpdf`, and a fast model turns it into education, companies, skills, interests and target roles. You edit everything before saving.
2. **Matches** (`/matches`): a deterministic overlap score ranks all founders. The top 20 go to **one** fast-model call, which re-ranks them and writes a 1–2 sentence reason for each that names concrete overlaps. You can filter, search, and press `/` to focus search.
3. **Founder** (`/people/[id]`): founder and company facts, every source URL, the match reason with its score breakdown, and the email candidates with `verified` / `likely` / `guess` badges.
4. **Compose** (`/compose/[personId]`): a write-model draft under 120 words with one specific hook, one thing you built and one small ask. Switch tone, regenerate, edit, check the word count, save with `Ctrl+S`, **Send test to me** to see it in your own inbox, then **Send to founder** (confirm dialog; marks it as sent in the tracker). If you send from Gmail yourself instead, use **Mark as sent**.
5. **Tracker** (`/tracker`): status pipeline (drafted → sent → replied / meeting / rejected / no reply), status history, notes, follow-up dates, a **Follow-ups due** filter and CSV export.
6. **Methodology** (`/methodology`): dataset stats, confidence distribution, **cost per 1,000 founders** computed from logged token usage, and the AI call log.

## Setup

Requirements: Node 20+, a free [Neon](https://neon.tech) Postgres database, an [AICredits](https://aicredits.in) API key, and a Gmail account with an [app password](https://myaccount.google.com/apppasswords).

```powershell
git clone https://github.com/prthm20/Doot.git; cd Doot
npm i                       # also runs `prisma generate`
copy .env.example .env      # then fill it in (see below)
npx prisma db push          # create tables
npx prisma db seed          # load 47 startups / 86 people + generate email candidates + MX checks
npm run dev                 # http://localhost:3000
```

### Environment variables

| Variable | What it is |
| --- | --- |
| `DATABASE_URL` | Neon **pooled** connection string (host contains `-pooler`), used at runtime |
| `DIRECT_URL` | Neon **direct** connection string, used by `db push` and the seed |
| `AICREDITS_API_KEY` | AICredits key |
| `AI_BASE_URL` | `https://api.aicredits.in`, with **no** `/v1` (the SDK appends `/v1/messages`) |
| `AI_MODEL_FAST` | `anthropic/claude-haiku-5.5`, for extraction and ranking |
| `AI_MODEL_WRITE` | `anthropic/claude-sonnet-5.5`, for drafting |
| `AI_EFFORT` | optional, default `low`; set it to empty to omit the `effort` parameter |
| `SMTP_USER` / `SMTP_PASS` | Gmail address + app password |
| `TEST_RECIPIENT` | **your** email; every **test** send goes here |
| `ALLOW_REAL_SEND` | `true` enables **Send to founder**; anything else keeps it off (default off) |
| `DAILY_SEND_CAP` | optional, default `20`; max real emails per day |
| `APP_PASSCODE` | optional; if set, the whole app sits behind a passcode. Leave empty for an open demo |

## SMTP verification (run locally)

MX lookups run inside the app. Checking an individual mailbox needs an SMTP conversation on **port 25**. Vercel and many home ISPs block outbound port 25, so this is a local script:

```powershell
npm run verify:smtp -- --limit 10             # first 10 founders whose domain has MX
npm run verify:smtp -- --domain signoz.io     # one company
```

For each domain, the script connects to the lowest-priority MX host and sends `EHLO` / `MAIL FROM`. It then probes a random address: if the server accepts it, the domain is **catch-all** and individual results mean nothing. Otherwise it sends `RCPT TO` for each candidate and closes with `QUIT`, so nothing is ever sent. It pauses 3 seconds between domains and has no retries or parallelism. Results and confidence labels are written back to the database. If port 25 is blocked, the script says so and leaves the results as `unknown`.

## Architecture

```mermaid
flowchart LR
  subgraph Browser
    UI[Next.js pages<br/>profile · matches · people · compose · tracker · methodology]
  end
  subgraph Server["Next.js server (Vercel)"]
    MW[middleware.ts<br/>anonymous doot_sid session cookie]
    RH[Route handlers<br/>/api/profile/extract · /api/matches/refresh<br/>/api/draft · /api/send · /api/send-real<br/>/api/tracker/export]
    SA[Server actions<br/>saveProfile · saveDraft · setStatus]
    AI["src/lib/ai.ts<br/>(only file that calls a model)"]
    EF[src/lib/email-finder.ts<br/>patterns + MX]
    M[src/lib/matching.ts<br/>local score]
    ML[src/lib/mailer.ts<br/>test → TEST_RECIPIENT<br/>real → founder, guarded]
  end
  DB[(Neon Postgres<br/>Prisma)]
  LLM[[AICredits proxy → Claude<br/>Haiku 5.5 · Sonnet 5.5]]
  SMTP[[Gmail SMTP]]
  Local[scripts/verify-smtp.ts<br/>runs on your machine, port 25]
  Data[data/startups.json<br/>verified, sourced] -->|prisma db seed| DB

  UI --> MW --> RH & SA
  RH --> AI --> LLM
  RH --> M
  RH --> ML --> SMTP
  RH & SA --> DB
  EF --> DB
  AI -->|AiCall: tokens + ₹| DB
  Local --> DB
```

**Code map**: `src/lib/ai.ts` (model calls), `prompts.ts` (all prompts), `schemas.ts` (zod schemas), `matching.ts`, `email-finder.ts`, `mailer.ts`, `prices.ts` / `costs.ts`. Pages live in `src/app/*`.

## Cost estimate

| Item | Per 1,000 founders |
| --- | --- |
| Ranking + reasons (Haiku, 1 call per 20 founders) | ≈ ₹11 |
| Drafts (Sonnet, 1 per founder) | ≈ ₹940 |
| Email finding (patterns + MX + SMTP, DIY) | ₹0 |
| **Total** | **≈ ₹950** |

These are estimates from typical token counts. Once you've used the app, `/methodology` replaces them with averages from the real logged usage. Profile extraction is a one-time cost of about ₹0.1. Drafting dominates the bill. Switching drafts to Haiku would cut the total by about 20×, at a cost in writing quality.

## Limitations

- **Dataset size.** There are 47 startups. Each was checked by hand on 6 Dec 2026, which rules out an automated, scaled crawl. Roles change; `verifiedAt` records when each was checked.
- **Emails are inferred, never scraped or bought.** Many startups use Google Workspace or Microsoft 365. Microsoft often behaves as catch-all, so many addresses can only reach `likely`. Corporate mail domains can also differ from the website domain.
- **SMTP checks need port 25.** They have to run locally, and some mail servers greylist or refuse unknown senders.
- **No accounts.** Each browser gets an anonymous session cookie, so visitors never see each other's data, but clearing cookies or switching browsers starts a fresh, empty session. `APP_PASSCODE` can optionally gate a public deployment.
- **The AI can be wrong.** Reasons and drafts are grounded only in stored facts and the user's profile, and are instructed not to invent anything. Still, **read every draft before you send it**.
- **Real sending is off by default.** **Send to founder** needs `ALLOW_REAL_SEND=true`, never targets `guess` addresses, and is capped per day. "Mark as sent" records an email you sent yourself from Gmail.

See [`docs/METHODOLOGY.md`](docs/METHODOLOGY.md) for the full write-up.
