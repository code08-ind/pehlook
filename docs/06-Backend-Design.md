# 6. Backend design

[Index](README.md) · Previous: [Database design](05-Database-Design.md) · Next: [Frontend design](07-Frontend-Design.md)

How the API, workers, calculations and AI steps are built. Table names refer to [Database design](05-Database-Design.md).

## 1. Inside a function

```text
supabase/functions/
├── _shared/
│   ├── http.ts               Request ID, errors, logging
│   └── previews/
│       ├── service.ts        Rules
│       ├── repository.ts     Database queries
│       └── schemas.ts        Input and output shapes
├── previews/index.ts         HTTP only: read input, return output
└── tests/
```

| Layer | May do | Must not do |
| --- | --- | --- |
| `index.ts` | Validate, call one service | Contain business rules |
| Service | Apply rules | Build SQL or HTTP responses |
| Repository | Read and write its own tables | Touch another module's tables |

**Who may call.** Each address is made with `open`, `account` or `adult`, so a function can't be written without saying who may call it. `account` is for a signed-in person who may not have declared their age yet.

**Order of work on each request:** request ID → rate limit → sign-in → input check → ownership → consent → service → response → log.

## 2. Creating a preview safely

One database function does all of this in a single transaction:

1. Lock or insert the row in `idempotency_keys`. If it is finished, return the saved response.
2. Check the adult declaration and `preview_processing` consent.
3. Check that the photo, space and items belong to the user or are public.
4. Pick who pays: the shop, if a valid tag was used and its plan has previews left; otherwise the user.
5. Lock the `credit_accounts` row. Take 1 from `free_balance` if it is above 0, otherwise from `paid_balance`. If both are 0, return `402`.
6. Insert `credit_entries`, `previews`, `preview_items` and one `outbox_events` row, and add the job to the queue.
7. Save the response against the idempotency key.

The queue is in the same database, so the job and the credit are saved together or not at all. `outbox_events` is only for messages to outside services, sent by a timed job.

## 3. Jobs

| Queue | Job | Worker | Retries |
| --- | --- | --- | --- |
| `preview_paid` | Make a preview | Python, to be confirmed in phase 2 | Given out 5 times, with 3 tries in all, then put aside |
| `preview_free` | Make a preview | The same | The same |
| `media` | Check a photo and make thumbnails | Python | 3 |
| `matching` | Find similar products | Python | 3 |
| `general` | Push messages, exports, price updates | Function | 5 |
| `deletion` | Remove files and rows | Function | Until done, with an alert at 20 hours |

Queues can deliver a job twice, so each job checks the saved state first. A preview worker continues from the last saved attempt, and never makes a fourth. The other queues are created by the tasks that need them.

**How a preview job survives a crash**

1. A worker takes a job for 3 minutes, and every step gives it 3 more. A silent worker has crashed, and the job goes to another.
2. Each time a job is given out it gets a new key. A slow worker that wakes up late is refused at its next step, before it can call an AI.
3. A try is saved before the AI is called, and its picture is stored under the try's own ID (`made/<id>`). The next worker looks there first and uses the picture that was already paid for.
4. Only an answer that was lost on its way is paid for twice. It still counts as one of the three tries.

The worker is in `workers/preview`. `pnpm worker` runs it with a test picture, which says that it is one.

**Scheduled jobs**

| Job | When |
| --- | --- |
| Send due reminders | Every 15 minutes |
| Recalculate accuracy scores | Daily |
| Delete expired photos, exports and keys | Hourly |
| Delete files that nothing needs, and work on exports and deletions | Every 5 minutes |
| Compare both credit balances with their entries | Daily |
| Mark old prices and stock as out of date | Hourly |
| Run the weekly accuracy test | Weekly |

## 4. Preview pipeline

```mermaid
flowchart TD
  A[Load job] --> B[Photo and safety checks]
  B -- Not allowed --> X[Decline and return credit]
  B --> C{Preview method}
  C -- Firm --> D[Cut out real product photo<br/>set size, angle, light and shadow]
  C -- Soft --> E[Generate fit and folds]
  C -- Surface --> F[Find wall or floor<br/>apply colour or pattern]
  D --> G[Product check]
  E --> G
  F --> G
  G --> H[Person or room check]
  H -- Fails, tries left --> C
  H -- Fails, no tries left --> X
  H -- Passes --> I[List guesses]
  I --> J[Add visible label and origin data]
  J --> K[Save and notify]
```

### 4.1 Accuracy checks

| Check | Measure | Applies to |
| --- | --- | --- |
| Colour | CIEDE2000 difference between product and result, after light correction | All |
| Pattern and logo | Matching image features, plus vision model questions | Clothing, surfaces, decor |
| Shape | Outline overlap after matching the angle | Firm items |
| Scale | Item pixels compared with a known length in the photo | Items marked true scale |
| Identity | Face area must match the original photo | Person previews |
| Untouched area | Difference outside the edited area | All |

The original face pixels are placed back after generation unless the product covers them, as glasses do. Pass marks live in versioned settings for each group, chosen from the test set in phase 2.

### 4.2 What the AI guessed (FR-04)

The list is built from facts, not by asking a model to describe itself:

- Views missing from `product_media` become "the back was not shown".
- Facts marked `estimated` or `unknown` are listed by name.
- Generated areas with no matching part in the product photo are marked "invented".

### 4.3 Origin label (NFR-08)

Every result gets a visible "AI preview" mark, C2PA origin data, and `origin_label_id`. Many messaging apps strip hidden data, so the visible mark is part of the image itself. The export and share functions only use the labelled file.

## 5. Check engine

A pure TypeScript package with no network or database code. Every result has a verdict, the margin, the weakest trust label, reasons and a next step.

### 5.1 Choosing the answer

Let `margin` be the space left after the item and its required gap. Let `error` be the sum of the tolerances of every measurement used.

| Condition | Answer |
| --- | --- |
| A needed fact is missing | `unsure` |
| `margin` is below `-error` | `no` |
| `margin` is between `-error` and `+error` | `unsure` |
| `margin` is above `error`, and every fact is measured or confirmed | `yes` |
| `margin` is above `error`, but a fact is estimated | `unsure` |

**Starting tolerances**, to be replaced by test results:

| Source | Tolerance |
| --- | --- |
| Tape measure | 5 mm |
| Maker's figure | 5 mm |
| Phone scan | 85 mm |

The phone figure comes from the average error in [one 2017 test](https://www.nomtek.com/blog/getting-a-room-plan-with-arkit) of phones without depth sensors. Phase 7 measures current phones.

### 5.2 Route check: Way Home (FR-24)

The item is treated as a solid box of its packed size, which is the cautious choice. Every segment is tested, and the smallest margin is the tightest point.

| Segment | Test |
| --- | --- |
| Door, gate | The item's two shorter sides must fit the opening, trying both ways round |
| Lift | The box must fit inside in at least one of six straight positions. Diagonal loading gives `unsure` |
| Straight corridor | The item's shortest usable width must fit |
| Turn | See the formula below |
| Stairs, ramp | Width and height are tested. Landings and tilting give `unsure` unless there is ample space |

For a flat item of length `L` turning a right-angled corner between corridors of widths `a` and `b`, the widest item that can pass is:

```latex
d_{max} = \min_{0 \le \theta \le 90^\circ} \left( a\cos\theta + b\sin\theta - L\sin\theta\cos\theta \right)
```

The margin is `d_max` minus the item's width. The code tries angles in steps of 0.1°.

### 5.3 Other checks

| Check | Core rule | Needs |
| --- | --- | --- |
| Fit | Space minus item minus required air gap, in each direction | Three dimensions of both |
| Open and Use | Item depth plus open part, then walking space left | `open_depth_mm` or `door_swing_mm` |
| Parking | Length, width with mirrors, height, and door opening on the driver's side | Exact vehicle variant |
| Pan and hob | Maker's symbol or magnet test, and a base diameter within the hob maker's range | `induction_ready`, `base_diameter_mm` |
| Mattress and bed | Length and width within the bed maker's allowance | Both sizes |
| Right Size | Published size guides for each product type; no verdict, only a range | Household answers |
| Safety | A list of things to check; no verdict | Product facts and space type |

### 5.4 Real Cost (FR-27)

```text
total = price
      + yearly energy × energy price × years
      + yearly servicing × years
      + refills each year × refill price × years
      + loan interest
      − resale value (only if the user enters one)
```

For vehicles, yearly energy is distance ÷ efficiency. Every input is shown with its source and can be changed. The result has no verdict.

### 5.5 Quantity for walls and floors (FR-30)

`units = ceil(area × (1 + waste) ÷ coverage per unit)`. The app shows a range using 5% and 15% waste. These are starting values for the user to adjust.

## 6. AI use

### 6.1 One adapter for each job

```ts
interface ImageMaker {
  create(input: ImageJob, signal: AbortSignal): Promise<ImageResult>;
}

interface VisionReader {
  read<T>(input: VisionJob, schema: Schema<T>, signal: AbortSignal): Promise<T>;
}
```

Provider and model names live in settings. A circuit breaker switches to the backup after repeated failures. Every call records model, time and cost in `preview_attempts` or the usage log.

### 6.2 Safe use

- Text found in product photos, links and messages is data. Prompts keep it in a separate, marked section.
- Every answer must match a schema. One retry is allowed, then the job falls back.
- Facts read by AI are always saved as `estimated`.
- The assistant can only search products, read the user's own lists and suggest checks. It can't buy, share, delete or message.
- Suggested items must exist in `products`; unknown IDs are dropped.
- Provider contracts must forbid training on user photos.

### 6.3 Shopping assistant (FR-37)

1. The phone turns speech into text and shows it for correction.
2. A model turns the text into filters, such as group, colour, budget and size.
3. Normal database search finds products.
4. A model explains the best matches, using only those records.

## 7. Matching products (FR-01, FR-34, FR-39)

| Step | Method |
| --- | --- |
| Exact | QR tag, then GTIN barcode, then brand with model number |
| Likely | Image similarity within the same group, then label text |
| Decide | The user picks from up to five candidates |

A barcode on a person's own item is not saved, because one wrong entry would mislead everybody who scans it.

**Until phase 2 chooses a model**, no photo is read: the scan gives `no_match` and the person types the item. The model goes behind `VisionReader` in `_shared/catalog/vision.ts`. Look-alikes are found by brand, model number and name. Image similarity needs the Python worker. Matching runs inside the request now, and moves to a `matching` queue when a real model makes it slow.

A pasted link is compared with the addresses of known offers. The page itself is never opened, because an address from a person could point inside our own network.

Price comparison uses exact matches only. Similar items appear under a separate "Similar" heading.

## 8. Credits (FR-42)

| Event | Entry |
| --- | --- |
| First use in a new month | `expiry` for unused free credits, then `monthly_free` of 5. The paid balance is not touched |
| Pack bought | `pack_purchase`, after checking with the app store. These credits never expire |
| Preview starts | `preview_reserve` of −1, from the free balance first, then the paid balance |
| Preview declined, failed or cancelled | `preview_return` of +1, to the balance it came from |

Each account has two balances. `free_balance` holds the monthly allowance, and `paid_balance` holds previews bought in packs. Every entry names its balance in `bucket`.

- A balance and its entry change in the same transaction.
- A month starts at midnight in India. Nothing runs then: the first request of each person in the new month resets their free previews, in the same transaction and with the account locked. `external_reference` holds the account and month, so it can't happen twice.
- A shop pays only while its plan is active, for the item on its own tag, and from its plan previews.
- A free preview returned after the month ends is added to the new month's free balance.
- A store refund lowers only the paid balance. If those credits are already spent, the paid balance goes to zero and the case is flagged.

## 9. Privacy jobs

- **Upload:** location and device data are removed before a photo is used, by `_shared/media/clean.ts`, when the app says the upload is complete. It copies only the parts of the file it knows to be picture, its turn and its colours, so unknown data never stays. The file that came is under `new/` and is never shown; the cleaned one is under `kept/`.
- **Storage settings:** the R2 bucket is private, has a rule that deletes `new/` after one day, and lets the website send `PUT` with `Content-Type`.
- **Withdrawn consent:** new use stops at once, and queued jobs are cancelled. The database enforces it: a worker must save each try in `preview_attempts` *before* it sends a photo to an AI provider, and is refused there. `check_preview` does the same before the first look at the photo. Finished previews stay until the person deletes them. The credit of a cancelled preview goes back.
- **Whole Occasion:** if someone withdraws, the shared picture is deleted and must be made again without them.
- **The timer:** every 5 minutes the database calls `POST /jobs/privacy`, if there is something to do. It deletes due files and works on requests. Its address and secret are in Supabase's vault.
- **Deletion:** files first, then rows, following the [database order](05-Database-Design.md#13-keeping-and-deleting-data). Usually done within 10 minutes; the limit is 24 hours.
- **Export:** private ZIP files with `data.json` and the photos, each of about 40 MB, available for 7 days. Three a day at most. One call makes four files and then asks for the next call itself. Deleting a photo or preview also deletes an export with a copy of it.

## 10. Testing

| Level | Covers |
| --- | --- |
| Unit | All check rules, at the exact limits of every tolerance |
| Generated cases | Thousands of random boxes and routes, compared with a slow reference method |
| Integration | Functions with a local Supabase, in `supabase/functions/tests/live`. Part of `pnpm db:test` |
| Contract | Function answers match the strict shapes in `packages/shared/src/answers.ts`. Checked by the live tests |
| Security | Every endpoint tried as another user, and with no sign-in |
| Accuracy | The preview test set, with human ratings |
| Load | Festival peak, plus 50% |
| Failure | AI provider, queue and database stopped on purpose |

Normal test runs use recorded AI answers. Only accuracy tests call paid models.

## 11. Settings

| Setting | Example |
| --- | --- |
| `free_previews_per_month`, in `app_settings` | 5 if missing. A change counts from each person's next month |
| `PREVIEW_MAX_ATTEMPTS` | 3 |
| `QUALITY_RULES_VERSION` | 2026.1 |
| `IMAGE_MODEL_SOFT`, `IMAGE_MODEL_BACKUP` | Provider model names |
| `VISION_MODEL`, `VISION_MODEL_SMALL` | Provider model names |
| `DAILY_AI_BUDGET_USD` | Set for each environment |
| `JOBS_SECRET` | Secret. The same value as `jobs_secret` in the vault, next to `jobs_url` |
| `MAIL_URL` | Where our own emails go. Only Mailpit on a developer's computer, until the real sender is chosen |
| `VISION_READER` | `recorded`, only on a developer's computer: fixed answers in place of a paid model |
| `R2_ENDPOINT` | `https://<account>.r2.cloudflarestorage.com` |
| `R2_PHOTOS_BUCKET`, `R2_PREVIEWS_BUCKET` | `photos`, `previews`. Kept apart, and both private |
| `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY` | Secret. Only for this bucket |
| `R2_LINK_ENDPOINT` | Only on a developer's computer, where the local Supabase stands in for R2 |

View links last 5 minutes and upload links 10. These are fixed in the code, because the privacy promise depends on them.

A test checks that every setting a function reads is documented and present before a deploy.
