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

## 2. Containers

```mermaid
flowchart TB
  subgraph Clients
    MOB[Mobile app<br/>React Native]
    WEB[Web app<br/>Next.js]
  end
  subgraph cloud [Pehlook cloud]
    EDGE[CDN and firewall]
    API[API<br/>NestJS]
    WRK[Background workers<br/>TypeScript]
    PRE[Preview workers<br/>Python]
    SQS[[Queues]]
    PG[(PostgreSQL)]
    RED[(Redis)]
    OBJ[(Object storage)]
  end
  AI[AI providers]
  MOB --> EDGE
  WEB --> EDGE
  EDGE --> API
  MOB -. signed upload .-> OBJ
  API --> PG
  API --> RED
  API --> SQS
  SQS --> WRK
  SQS --> PRE
  WRK --> PG
  PRE --> PG
  PRE --> OBJ
  PRE --> AI
```

| Container | Job | Technology |
| --- | --- | --- |
| Mobile app | Shopper app and Shopkeeper Mode | React Native with Expo, TypeScript, native AR modules |
| Web app | Vote links, QR landing pages, shop dashboard, staff tools | Next.js, TypeScript |
| API | Sign-in, rules, data and check calculations | NestJS, TypeScript |
| Background workers | Reminders, scores, deletion, price updates | TypeScript |
| Preview workers | Photo checks, picture creation and accuracy checks | Python |
| Database | All records and similar-product search | PostgreSQL with pgvector |
| Cache | Rate limits, short-lived data | Redis |
| Queues | Preview and background jobs | Amazon SQS |
| Object storage | Photos and generated pictures | Amazon S3 |

## 3. Code layout

One repository holds everything, so shared types and rules stay in step.

```text
pehlook/
├── apps/
│   ├── mobile/            React Native app
│   ├── web/               Next.js site and dashboards
│   ├── api/               NestJS API
│   └── jobs/              Background workers
├── services/
│   └── preview/           Python preview workers
├── packages/
│   ├── api-client/        Generated from the OpenAPI file
│   ├── check-engine/      Fit, cost and compatibility rules
│   ├── design-system/     Tokens and shared components
│   └── i18n/              Text in each language
├── infra/                 Terraform
├── evals/                 Accuracy test sets and scripts
└── docs/                  These documents
```

`check-engine` has no network or database code. The API and the phone run the same rules, so offline answers match online ones.

## 4. API modules

The API is one deployable program with strict internal borders. A module may use another module's public service, never its tables.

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

```mermaid
flowchart TB
  NET[Internet] --> CF[CloudFront and WAF]
  CF --> ALB[Load balancer]
  subgraph region [Mumbai region]
    subgraph net [Private network in two zones]
      ALB --> APIT[API containers]
      JOBS[Job containers]
      PREV[Preview containers]
      RDS[(RDS PostgreSQL<br/>primary and standby)]
      EC[(ElastiCache Redis)]
    end
    S3[(S3, encrypted)]
    SQ[[SQS and dead-letter queues]]
    KMS[KMS and Secrets Manager]
  end
  APIT --> RDS
  APIT --> EC
  APIT --> SQ
  SQ --> JOBS
  SQ --> PREV
  PREV --> S3
  JOBS --> RDS
```

| Environment | Purpose | Data |
| --- | --- | --- |
| Local | Daily development | Invented data |
| Staging | Full tests before release | Invented or licensed photos only |
| Production | Real users | Real data, with limited staff access |

Containers run on ECS Fargate. AI providers may process photos outside India; the lawyer must confirm the consent wording and contracts (task P0-05).

## 6. Build and release

```mermaid
flowchart LR
  A[Pull request] --> B[Lint, types, tests]
  B --> C[Review]
  C --> D[Deploy to staging]
  D --> E[End-to-end and accuracy tests]
  E --> F[Manual approval]
  F --> G[Production, 10% of traffic]
  G --> H{Healthy for 30 minutes?}
  H -- Yes --> I[100%]
  H -- No --> J[Roll back]
```

Database changes are made in two steps: add the new shape first, and remove the old one only after no running code uses it.

## 7. Security layout

- Only the load balancer accepts internet traffic. The database has no public address.
- Each service has its own cloud role with the least access it needs.
- Data is encrypted in transit with TLS 1.2 or later, and at rest with KMS keys.
- Photos and generated pictures live in separate buckets with public access blocked.
- Staff sign in with two-step verification. Opening a user's photo needs a reason and is logged.
- Secrets live in Secrets Manager, never in code or the app.

## 8. Decisions

| ID | Decision | Why | Rejected | Change if |
| --- | --- | --- | --- | --- |
| AD-01 | One API program with modules, not many services | A small team can build, test and run it | Microservices | One module needs very different scaling |
| AD-02 | Separate Python preview workers | Best image tools are in Python, and the load is uneven | Running image work in the API | Provider APIs remove all local image work |
| AD-03 | React Native with native AR modules | One team, shared TypeScript rules offline and online | Flutter, two native apps | AR speed misses its target in tests |
| AD-04 | PostgreSQL for records and similar-product search | One system to run and back up | A separate vector database | Search is too slow at real volume |
| AD-05 | Queue and status polling for previews | Survives lost connections and app restarts | Holding the request open | Never, for work this slow |
| AD-06 | Two preview methods, one accuracy check | Firm products can keep their real photo | One model for everything | Tests show one model passes for all groups |
| AD-07 | A replaceable adapter for each AI provider | Prices and quality change often | Calling one provider directly | Never |
| AD-08 | Structured AI answers, checked against a schema | Text answers break and can carry hidden instructions | Reading free text | Never |
| AD-09 | AWS Mumbai region | Close to users | Other clouds and regions | Cost or legal advice differs |
| AD-10 | Calculations decide fit, never AI | A wrong `yes` costs the buyer money | Asking a vision model | Never |

**Starting AI choices**, to be confirmed by the accuracy tests in phase 2:

| Job | Start with | Backup |
| --- | --- | --- |
| Soft items and surfaces | Gemini 3.1 Flash Image | Gemini 3 Pro Image, or Google Virtual Try-On for clothing |
| Firm items | Real photo placement with light matching | Image model edit |
| Reading labels, checking pictures, assistant | Claude Sonnet 5.6 | A second vision model |
| Simple sorting and tagging | Claude Haiku 5.5 | Claude Sonnet 5.6 |

## 9. Known limits

- One cloud region. A full regional failure would stop the service.
- Accuracy depends on outside AI models that can change without notice, so accuracy tests run weekly.
- AR needs a supported phone. Everyone else gets the photo preview.
