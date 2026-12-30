# 2. System design

[Index](README.md) · Previous: [PRD](01-PRD.md) · Next: [Architecture](03-Architecture.md)

This document explains how the system behaves: its flows, limits, failures and costs. For the parts and where they run, see [Architecture](03-Architecture.md).

## 1. Design principles

1. **Pictures show, calculations decide.** Size, fit and cost never come from an AI picture.
2. **Unsure is a valid answer.** A wrong `yes` is worse than an honest `unsure`.
3. **Every fact has a source.** Labels travel with the data from capture to screen.
4. **Slow work goes to a queue.** The app never waits on an open request for an AI picture.
5. **Private by default.** Nothing is shared or reused without a separate yes.

## 2. System at a glance

```mermaid
flowchart LR
  U[Shopper app] --> G[API]
  W[Family and shop web] --> G
  G --> D[(PostgreSQL)]
  G --> S[(Private photo storage)]
  G --> Q[[Job queues]]
  Q --> V[Preview workers]
  Q --> B[Background workers]
  V --> M[Image and vision AI]
  V --> S
  V --> D
  B --> D
  B --> N[Push, email]
```

## 3. Main flows

### 3.1 Scan a product (FR-01)

```mermaid
sequenceDiagram
  participant A as App
  participant API
  participant DB as Database
  participant AI as Vision AI
  A->>API: Scan QR, barcode or photo
  alt QR tag or known barcode
    API->>DB: Find offer or product
    API-->>A: Exact product
  else Photo or unknown barcode
    API->>AI: Read visible details
    AI-->>API: Structured details
    API->>DB: Find similar products
    API-->>A: Up to 5 candidates, or a new draft
  end
  A->>API: User confirms or corrects
```

A photo match is always a suggestion. Only the user, a QR tag or an exact barcode can select a product.

### 3.2 Make a preview (FR-03)

```mermaid
sequenceDiagram
  participant A as App
  participant API
  participant Q as Queue
  participant W as Preview worker
  participant AI as Image AI
  A->>API: Create preview with idempotency key
  API->>API: Check consent, ownership and credits
  API->>API: Reserve 1 credit
  API->>Q: Add job
  API-->>A: 202 Accepted, preview ID
  Q->>W: Deliver job
  W->>W: Check photo and safety
  loop Up to 3 attempts
    W->>AI: Create picture
    AI-->>W: Result
    W->>W: Accuracy check
  end
  alt Passed
    W->>W: Add label and origin data
    W->>API: Mark ready, use credit
  else Not accurate enough
    W->>API: Mark declined, return credit
  end
  API-->>A: Push message, or app polls status
```

### 3.3 Preview states

```mermaid
stateDiagram-v2
  [*] --> queued
  queued --> checking_input
  checking_input --> generating
  checking_input --> declined
  generating --> checking_output
  checking_output --> generating: try again
  checking_output --> ready
  checking_output --> declined
  generating --> failed
  queued --> cancelled
  ready --> [*]
  declined --> [*]
  failed --> [*]
  cancelled --> [*]
```

`declined` means the app chose not to show a picture. `failed` means something broke. Both return the credit, but the messages differ.

### 3.4 Run a check (FR-23 to FR-29)

```mermaid
flowchart TD
  A[Product facts, space or owned item] --> B{All needed facts present?}
  B -- No --> U[unsure: say what to measure]
  B -- Yes --> C[Calculate margin]
  C --> D{Clear of the error allowance?}
  D -- Clearly fails --> N[no: name the tightest point]
  D -- Too close --> U
  D -- Clearly passes --> E{All facts measured or confirmed?}
  E -- Yes --> Y[yes: show the margin]
  E -- No --> U
```

Checks are ordinary code and normally return in one request. The same rules run on the phone when it is offline.

### 3.5 Family Verdict (FR-08)

1. The shopper picks two to four previews and creates a poll.
2. The API returns a link with a long random token. Only the token's hash is stored.
3. Relatives open a web page, enter a name and vote.
4. Results appear only after that person votes.
5. The poll closes when the shopper ends it, or after 7 days.

### 3.6 Reality Check (FR-09)

1. The shopper marks an item as bought.
2. After a few days, the app asks for a photo of the real item.
3. The app shows it beside the preview and asks for three ratings.
4. Ratings update accuracy scores for the product group, material and shop.
5. The photo is used to improve the system only with separate consent.
6. The app asks again after six months.

A score is shown publicly only after at least 20 checks, so one person can't distort or be identified from it.

## 4. Preview quality system

| Stage | Question | Method |
| --- | --- | --- |
| Input check | Is the photo usable, safe and of an adult? | On-device checks, then server models |
| Method choice | Firm, soft or surface item? | Product group, with overrides |
| Creation | Make the picture | Place the real photo for firm items; generate for soft items |
| Product check | Same colour, pattern, shape and scale? | Colour difference, feature match and a vision model |
| Person or room check | Did anything else change? | Compare everything outside the edited area |
| Label | Is it clearly AI? | Visible label and origin data |
| Reality Check | Was it true? | Buyer ratings |

Pass marks are set for each product group from the test set, not guessed in code. They are stored as versioned settings, and every preview records the version used.

**Test set:** at least 30 real products for each supported group, across skin tones, body shapes, room types, lighting and phone models. The ten preview groups need about 300 products. The `other` group gets size tests only.

**To support the 1-in-100 target (NFR-05):** 300 `yes` answers in a row without a mistake would give about 95% confidence that the true rate is below 1%. Each check therefore needs at least 300 known `yes` cases, or more if any mistake is found.

## 5. Reliability

| Failure | What the user sees | What the system does |
| --- | --- | --- |
| AI provider slow or down | "Taking longer than usual" | Retries, then switches to the backup model |
| All image models down | Previews paused; checks and lists still work | Stops new jobs and returns credits |
| Worker crashes | Nothing | Queue delivers the job again; attempts are saved, so none repeats |
| Duplicate tap | One preview | Idempotency key returns the first result |
| Phone goes offline | Saved items and size checks still work | Changes sync later |
| Database fails | Short interruption | Moves to the standby copy |
| Festival rush | A visible wait time | Adds workers; slows free previews before paid ones |

**Recovery targets (proposed):** lose at most 5 minutes of data, and recover within 1 hour.

## 6. Capacity and cost

These are planning assumptions, not forecasts.

| Item | Working | Result |
| --- | --- | --- |
| Monthly previews | 10,000 active users × 8 | 80,000 |
| Average day | 80,000 ÷ 30 | About 2,700 |
| Busy hour | 10% of a day | About 270 |
| Festival busy hour | 10 times normal | About 2,700, or 45 a minute |
| Workers at festival peak | 45 a minute × 20 seconds × 1.4 tries | About 21 at once |
| New picture storage | 80,000 × 1.5 MB | About 120 GB a month |

**Cost of one finished preview**

| Part | Working | Cost |
| --- | --- | --- |
| Image creation | 1.4 tries × $0.067 | $0.094 |
| Vision checks | Assumed tokens for 1.4 checks | $0.011 |
| **Total** | At about ₹93 to the dollar | **$0.105, or about ₹10** |

At 80,000 previews a month this is roughly $8,400, or ₹7.8 lakh, before servers, storage and support. The image price is Gemini 3.1 Flash Image at 1K size, from [Google Cloud's price list](https://cloud.google.com/vertex-ai/generative-ai/pricing).

**Cost controls:** monthly limits, shop-paid previews, reuse of an identical result for the same user, a daily spending alarm, and a hard stop for free previews.

## 7. Security and privacy

| Threat | Protection |
| --- | --- |
| Someone opens another person's photo | Ownership check on every request; links expire in 5 minutes |
| Photo of someone without consent | Clear rule, consent record, report button and fast removal |
| Photo of a child | Age declaration and an upload check; doubtful cases are declined |
| Sexual or revealing results | Checks on input and output; repeat abuse suspends the account |
| Fake shop or price | Shop verification and a shown "last updated" date |
| Vote link guessed | 256-bit random token, rate limits and expiry |
| Instructions hidden in a product photo or page | AI output is treated as data, must match a schema, and can't trigger actions |
| Stolen access token | 15-minute life, rotating refresh tokens and sign-out from all devices |
| Location data inside photos | Removed on upload |

## 8. Monitoring

| Signal | Alert when |
| --- | --- |
| Preview wait time | 95% mark is above 60 seconds for 10 minutes |
| Declined previews | Any group rises above 25% in a day |
| Wrong `yes` reports | Any confirmed case |
| API errors | Above 1% for 5 minutes |
| AI spending | 80% of the daily budget |
| Deletion jobs | Any job older than 20 hours |
| Queue age | Oldest job is above 2 minutes |

Logs never contain photos, phone numbers, tokens or free text from users.
