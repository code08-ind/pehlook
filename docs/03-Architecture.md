# 3. Architecture

[Index](README.md) · Previous: [System design](02-System-Design.md) · Next: [API design](04-API-Design.md)

This document names the parts, where they run, and why they were chosen.

## 1. Context

```mermaid
flowchart TD
  SH[Shopper] --> P((Pehlook))
  FA[Family member] --> P
  SO[Shop owner] --> P
  ST[Pehlook staff] --> P
  P --> IMG[Image AI providers]
  P --> VIS[Vision and language AI]
  P --> STORE[Apple and Google payments]
  P --> BILL[Shop billing provider]
  P --> MSG[Email and push services]
  P --> PRICE[Price and product data partners]
```

## 2. Parts

```mermaid
flowchart TB
  subgraph Clients
    MOB[Mobile app<br/>Expo]
    WEB[Website and dashboards<br/>Next.js, plain files]
  end
  subgraph supa [Supabase, Mumbai]
    AUTH[Sign-in]
    FN[Functions<br/>Deno]
    PG[(PostgreSQL)]
    Q[[Queues]]
    CRON[Timer]
  end
  subgraph cf [Cloudflare]
    HOST[Website hosting]
    PRE[Preview worker<br/>Python container]
    R2[(R2, private files)]
  end
  AI[AI providers]
  HOST --> WEB
  MOB --> AUTH
  WEB --> AUTH
  MOB --> FN
  WEB --> FN
  MOB -. signed upload .-> R2
  FN --> PG
  FN --> Q
  CRON --> FN
  Q --> PRE
  PRE --> PG
  PRE --> R2
  PRE --> AI
```

| Part | Job | Technology |
| --- | --- | --- |
| Mobile app | Shopper app and Shopkeeper Mode | React Native with Expo, TypeScript, native AR modules |
| Website | Landing page, vote links, QR pages, shop dashboard, staff tools | Next.js, exported as plain files to Cloudflare |
| Sign-in | Google, Apple and email codes | Supabase Auth |
| Functions (the API) | Rules, data and check calculations | Supabase Edge Functions, Deno, TypeScript |
| Timed jobs | Reminders, scores, deletion, price updates | `pg_cron` calling functions |
| Preview worker | Photo checks, picture creation and accuracy checks | Python in a Cloudflare Container. To be confirmed in phase 2 |
| Database | All records and similar-product search | Supabase PostgreSQL with pgvector |
| Queues | Preview and background jobs | Supabase Queues (`pgmq`) |
| Files | Photos and generated pictures | Cloudflare R2 |

## 3. Code layout

One repository holds everything, laid out like the owner's Sambhal project.

```text
pehlook/
├── apps/
│   ├── mobile/            Expo app: app/ for routes, src/ui, src/lib and src/features
│   └── web/               Next.js site: app/ for pages, src/ for the rest
├── packages/
│   ├── shared/            Text in i18n/, the function caller, and src/checks
│   └── tokens/            Colours, sizes and shapes for both apps
├── supabase/
│   ├── migrations/        Database changes, as plain SQL
│   ├── functions/         One folder for each function; shared code in _shared
│   └── config.jsonc
├── workers/               Cloudflare Workers, added when needed
├── e2e/                   Journeys through the app and website, in Chrome
├── scripts/               Android tools and helpers
├── .claude/agents/        The three reviewers that run at the end of every phase
└── docs/                  These documents
```

`packages/shared/src/checks` has no network or database code. The functions and the phone run the same rules, so offline answers match online ones.

## 4. API modules

Each module is a group of functions. A function is named after the first word of its path, so `/me/consents` belongs to `me`. A module may use another module's shared code, never its tables.

| Module | Owns | Requirements |
| --- | --- | --- |
| `identity` | Users, sign-in, consent, deletion | FR-40, FR-41 |
| `catalog` | Products, facts, scans, matching | FR-01, FR-21, FR-34 |
| `media` | Uploads, signed links, photo expiry | FR-02 |
| `spaces` | Spaces, routes, owned items, layouts | FR-22, FR-31, FR-35 |
| `previews` | Preview jobs, items, participants | FR-03, FR-04, FR-11 to FR-16, FR-19, FR-20, FR-30, FR-32, FR-33, FR-36 |
| `checks` | Fit, compatibility, cost and safety answers | FR-23 to FR-29 |
| `decisions` | Lists, comparisons, polls, Reality Checks | FR-05 to FR-09 |
| `shops` | Shops, offers, stock, QR tags | FR-10, FR-38, FR-39 |
| `advice` | Assistant and suggestions | FR-17, FR-18, FR-37 |
| `billing` | Credits, packs, shop plans | FR-42 |
| `safety` | Reports, blocks, audit | NFR-06, NFR-08 |

## 5. Deployment

Nothing runs on servers we manage, and there is no AWS account.

| Part | Goes to | How |
| --- | --- | --- |
| Database and functions | A Supabase project for each environment | `supabase db push` and `supabase functions deploy` |
| Website | Cloudflare Workers static files | `wrangler deploy` |
| Phone app | Google Play and the App Store | EAS Build and Submit |

| Environment | Purpose | Data |
| --- | --- | --- |
| Local | Daily development | Invented data |
| Staging | Full tests before release | Invented or licensed photos only |
| Production | Real users | Real data, with limited staff access |

**What the free plans don't cover.** Supabase's free plan allows two active projects for each owner, pauses quiet ones, and has no automatic backups. Cloudflare Containers need its paid plan. Move Pehlook to Supabase Pro before real users join.

AI providers may process photos outside India; the lawyer must confirm the consent wording and contracts (task P0-05).

## 6. Build and release

```mermaid
flowchart LR
  A[Pull request] --> B[Lint, types, tests]
  B --> C[Review]
  C --> D[Deploy to staging]
  D --> E[End-to-end and accuracy tests]
  E --> F[Manual approval]
  F --> G[Production]
  G --> H{Healthy for 30 minutes?}
  H -- Yes --> I[Done]
  H -- No --> J[Put the last version back]
```

Database changes are made in two steps: add the new shape first, and remove the old one only after no running code uses it.

## 7. Security layout

- Row-level security is on for every table, with no policy that lets an app read directly. Apps reach data only through functions.
- Functions check the signed-in person and the owner of each record before using the service key.
- The service key and all other secrets live in Supabase and Cloudflare settings, never in code or the app. The publishable key is safe in the app.
- Data is encrypted in transit and at rest by Supabase and Cloudflare.
- Photos and generated pictures live in separate private R2 buckets.
- Staff sign in with two-step verification. Opening a user's photo needs a reason and is logged.

## 8. Decisions

| ID | Decision | Why | Rejected | Change if |
| --- | --- | --- | --- | --- |
| AD-01 | Supabase functions, one for each part of the API | No servers to run, the same approach as Sambhal, and free to start | NestJS on AWS, dropped on 30 December 2026 | Function time or memory limits get in the way |
| AD-02 | A separate Python preview worker | Best image tools are in Python, and functions are too small for image work | Running image work in a function | Provider APIs remove all local image work |
| AD-03 | React Native with native AR modules | One team, shared TypeScript rules offline and online | Flutter, two native apps | AR speed misses its target in tests |
| AD-04 | PostgreSQL for records and similar-product search | One system to run and back up | A separate vector database | Search is too slow at real volume |
| AD-05 | Queue and status polling for previews | Survives lost connections and app restarts | Holding the request open | Never, for work this slow |
| AD-06 | Two preview methods, one accuracy check | Firm products can keep their real photo | One model for everything | Tests show one model passes for all groups |
| AD-07 | A replaceable adapter for each AI provider | Prices and quality change often | Calling one provider directly | Never |
| AD-08 | Structured AI answers, checked against a schema | Text answers break and can carry hidden instructions | Reading free text | Never |
| AD-09 | Supabase in Mumbai, with Cloudflare | Close to users, low cost, already used for Sambhal | AWS | Cost, limits or legal advice differ |
| AD-10 | Calculations decide fit, never AI | A wrong `yes` costs the buyer money | Asking a vision model | Never |

**Starting AI choices**, to be confirmed by the accuracy tests in phase 2:

| Job | Start with | Backup |
| --- | --- | --- |
| Soft items and surfaces | Gemini 3.1 Flash Image | Gemini 3 Pro Image, or Google Virtual Try-On for clothing |
| Firm items | Real photo placement with light matching | Image model edit |
| Reading labels, checking pictures, assistant | Claude Sonnet 5.6 | A second vision model |
| Simple sorting and tagging | Claude Haiku 5.5 | Claude Sonnet 5.6 |

## 9. Known limits

- One database region. A full regional failure would stop the service.
- Accuracy depends on outside AI models that can change without notice, so accuracy tests run weekly.
- AR needs a supported phone. Everyone else gets the photo preview.
