# 4. API design

[Index](README.md) · Previous: [Architecture](03-Architecture.md) · Next: [Database design](05-Database-Design.md)

A JSON REST API, used by the mobile app and the website. Each function is named after the first word of its path. Both apps call it through `packages/shared`, which holds the shapes.

## 1. Basics

| Topic | Rule |
| --- | --- |
| Base address | `https://<project>.supabase.co/functions/v1` |
| Format | JSON, UTF-8, `camelCase` fields |
| IDs | UUID strings |
| Time | ISO 8601 in UTC, such as `2026-12-27T10:15:00Z` |
| Money | Whole paise, such as `"pricePaise": 2999900` for ₹29,999 |
| Length | Whole millimetres, such as `"widthMm": 2100` |
| Language | Errors carry a `code`. The apps show their own English or Hindi words for it |
| Key | Every request sends Supabase's publishable key in `apikey` |
| Tracing | Every response has `X-Request-Id` |

## 2. Sign-in and access

- Access tokens last 15 minutes and go in `Authorization: Bearer <token>`.
- Refresh tokens last 30 days and change on every use. Using an old one again after 10 seconds signs out that whole token family, and our own functions refuse its access token at once. One exception belongs to the sign-in service and can't be switched off: the token just before the newest one still works, and returns the newest, so that a phone that lost the answer is not signed out. **The risk:** somebody who steals a token can go on using it beside its owner, as long as both keep renewing in turn. It is found only if one of them uses a token that is two renewals old. Signing out ends it for both. The phone keeps the token in its locked storage; the website keeps it in `sessionStorage`, which any script on the page could read, so the website must never run foreign scripts.
- There are no passwords. The database empties any password the sign-in service would save, and an address counts only after its code was used.
- Every request also checks that the sign-in still exists, so signing out, pausing or deleting an account works at once, not after 15 minutes.
- Supabase Auth issues and renews both tokens. The phone keeps them in Keychain or Keystore. The website keeps them in `sessionStorage`, so closing the tab signs out.

| Access | Who |
| --- | --- |
| Public | Anyone |
| Account | Signed in, but the adult declaration may be missing |
| User | A signed-in adult |
| Shop | A member of that shop |
| Link | Anyone holding a valid private link |
| Staff | Pehlook staff with two-step sign-in |
| Reviewer, Support, Admin | Staff with that role. An Admin can do everything the other two can |

Asking for something that belongs to another user returns `404`, so the API never confirms that it exists.

## 3. Common behaviour

**Safe retries.** Requests marked † need an `Idempotency-Key` header with a UUID. The same key and body return the first result for 24 hours. The same key with a different body returns `409`.

**Lists.** Use `?limit=20&cursor=...`, with a maximum limit of 100.

```json
{ "items": [], "nextCursor": null }
```

**Errors.** All use the `application/problem+json` format.

```json
{
  "type": "about:blank",
  "title": "The photo is too dark",
  "status": 422,
  "code": "PHOTO_TOO_DARK",
  "requestId": "0193f0c2-7a51-7cc0-9d57-1f0a5b1d2e3f"
}
```

| Status | Code | Meaning |
| --- | --- | --- |
| 400 | `INVALID_REQUEST` | A field is missing or wrong |
| 401 | `SIGN_IN_REQUIRED` | No valid token |
| 402 | `NO_CREDITS` | No previews left |
| 403 | `CONSENT_REQUIRED` | The needed consent is missing |
| 403 | `ADULTS_ONLY` | Adult declaration is missing |
| 403 | `ACCOUNT_PAUSED` | Staff paused the account |
| 403 | `FORBIDDEN` | Not for you, such as the timer's address |
| 404 | `NOT_FOUND` | Missing, or not yours |
| 405 | `WRONG_METHOD` | The address exists, but not for this method |
| 409 | `IDEMPOTENCY_CONFLICT` | Same key, different body |
| 409 | `WRONG_STATE` | Not allowed in the current state |
| 410 | `LINK_EXPIRED` | The private link has ended |
| 422 | `PHOTO_TOO_DARK`, `PHOTO_BLURRED`, `PHOTO_CROPPED` | Photo problem the user can fix |
| 422 | `PHOTO_UNREADABLE` | Damaged, or not a JPEG, PNG, WebP or HEIC photo |
| 422 | `PHOTO_NOT_ALLOWED` | Fails the safety rules |
| 429 | `TOO_MANY_REQUESTS` | Wait for `Retry-After` seconds. Repeating a request with the same key doesn't count |
| 500 | `SERVER_ERROR` | Our fault. Trying again may help |
| 503 | `PREVIEWS_PAUSED` | AI providers are unavailable |

**Rate limits (proposed)**

| Action | Limit |
| --- | --- |
| Sign-in code | 1 a minute per email address, 30 every 5 minutes per network address |
| Code attempts | 30 every 5 minutes per network address. Codes have 8 digits and work once, for 10 minutes |
| Previews | 10 a minute per user |
| Photo uploads | 60 an hour per user |
| Scans of a photo | 60 an hour per user |
| Votes | 20 a minute per network address |
| Everything else | 120 a minute per user |

Supabase Auth counts the first two, and can't count tries for each code or codes for each quarter of an hour. Eight digits in place of six make guessing 100 times harder to make up for it. The local settings are looser, because all tests come from one address. Staging and production must set: confirm email on, 60 seconds between emails, 8 digits, 600 seconds, 30 sign-ins and 30 code checks every 5 minutes, sessions ending after 30 days without use, and the email text in `supabase/templates`. Add a captcha (Turnstile) before launch.

## 4. Endpoints

### 4.1 Account and data (FR-40, FR-41)

Supabase Auth handles email codes, Google, Apple, token renewal and sign-out, so they need no functions of our own.

| Method and path | Does | Access |
| --- | --- | --- |
| `GET /me` | Read the account and profile | Account |
| `PATCH /me` | Change name, language, profile or adult declaration. Only what is named changes, and both return the whole account | Account |
| `PUT /me/devices/{deviceId}` | Save a push token | User |
| `GET /me/consents` | List consents | User |
| `PUT /me/consents/{purpose}` | Give consent to the text the app showed: `{ "policyVersion": "..." }`. An older text gives `409` | User |
| `DELETE /me/consents/{purpose}` | Withdraw consent, and cancel previews that are still being made | User |
| `POST /feedback` | Send a rating, a comment and an optional screenshot | User |
| `POST /me/data-requests` † | Ask for an export or account deletion: `{ "kind": "export" }` or `"delete_account"`. Also before declaring to be an adult. Asking for deletion signs the person out everywhere, at once | User |
| `GET /me/data-requests/{id}` | Check its progress. A finished export has `files` with links, until `availableUntil` | User |

```json
{
  "id": "0193f0c2-5555-7000-8000-000000000005",
  "email": "asha@example.com",
  "displayName": "Asha",
  "locale": "hi-IN",
  "adult": true,
  "profile": {
    "heightMm": 1620,
    "householdSize": 4,
    "sizes": { "shirt": "M" },
    "stylePreferences": { "colours": ["blue"] }
  }
}
```

`adult` can only be changed to `true`. The first date is kept.

The three consent addresses all return the current `policyVersion` and one item for each purpose, with `purpose`, `granted`, `policyVersion` and `grantedAt`.

### 4.2 Photos (FR-02)

| Method and path | Does | Access |
| --- | --- | --- |
| `POST /media` † | Get a private upload link | User, Shop |
| `POST /media/{id}/complete` | Confirm the upload and start checks | User, Shop |
| `GET /media/{id}` | Get status and a 5-minute view link | User, Shop |
| `DELETE /media/{id}` | Delete the photo and the previews made from it. `previewCount` in `GET /media/{id}` is how many | User, Shop |

### 4.3 Scans and products (FR-01, FR-21, FR-34, FR-38, FR-39)

| Method and path | Does | Access |
| --- | --- | --- |
| `POST /scans` † | Scan by QR, barcode, photo or link | User |
| `GET /scans` | Store history, by shop or date: `shopId`, `from` and `to`, which are times with a time zone. Scans that found nothing are left out | User |
| `GET /scans/{id}` | Read matching status and candidates | User |
| `DELETE /scans/{id}` | Remove a scan from history. An item it added stays, and its photo goes if nothing else shows it | User |
| `POST /scans/{id}/confirm` | Choose a candidate or save a new item | User |
| `GET /tags/{code}` | Open a shop QR tag | Public |
| `POST /products` † | Save Any Item | User |
| `GET /products/{id}` | Read a product, its variants and facts | User |
| `PATCH /products/{id}/facts` | Correct or add facts to your own item | User |
| `GET /products/{id}/offers` | Compare shops, prices and stock | User |
| `GET /products/{id}/similar` | Find matches for a set | User |

### 4.4 Spaces and owned items (FR-06, FR-22, FR-31, FR-35)

| Method and path | Does | Access |
| --- | --- | --- |
| `GET /spaces` | List spaces | User, Shop |
| `POST /spaces` † | Add a space | User, Shop |
| `GET /spaces/{id}` | Read a space with its measurements | User, Shop |
| `PATCH /spaces/{id}` | Rename or change the photo | User, Shop |
| `DELETE /spaces/{id}` | Delete a space | User, Shop |
| `PUT /spaces/{id}/measurements` | Replace all measurements | User, Shop |
| `PUT /spaces/{id}/route` | Replace doors, turns, stairs and lifts | User, Shop |
| `GET /spaces/{id}/layouts` | List layouts | User, Shop |
| `POST /spaces/{id}/layouts` † | Save a layout | User, Shop |
| `PATCH /layouts/{id}` | Change a layout | User, Shop |
| `DELETE /layouts/{id}` | Delete a layout | User, Shop |
| `GET /owned-items` | List owned items | User |
| `POST /owned-items` † | Add an owned item, bill or warranty | User |
| `PATCH /owned-items/{id}` | Change an owned item | User |
| `DELETE /owned-items/{id}` | Delete an owned item, with its photo and bill if nothing else shows them | User |

### 4.5 Previews (FR-03, FR-04, FR-11 to FR-16, FR-19, FR-20, FR-30, FR-32, FR-33, FR-36)

| Method and path | Does | Access |
| --- | --- | --- |
| `POST /previews` † | Start a preview | User |
| `GET /previews` | List previews, without cancelled ones | User |
| `GET /previews/{id}` | Read status, result, labels and guesses | User |
| `POST /previews/{id}/cancel` | Stop a queued preview | User |
| `DELETE /previews/{id}` | Delete a preview and its picture. `409` while it is being made | User |
| `POST /previews/{id}/participants` † | Invite adults to a Whole Occasion | User |
| `GET /invites/{token}` | See what is being asked | Link |
| `POST /invites/{token}/respond` | Approve with a photo, or refuse | User and Link |
| `DELETE /previews/{id}/participants/me` | Withdraw from the picture | User |
| `GET /products/{id}/ar-model` | Get a 3D model for live AR, if one exists | User |

### 4.6 Checks (FR-23 to FR-29)

| Method and path | Does | Access |
| --- | --- | --- |
| `POST /checks` † | Run a check | User |
| `GET /checks/{id}` | Read a saved check | User |
| `GET /check-rules` | Download the current offline rules | User |

`kind` is `fit`, `route`, `open_use`, `parking`, `compatibility`, `right_size`, `real_cost` or `safety`.

### 4.7 Decisions (FR-05 to FR-09)

| Method and path | Does | Access |
| --- | --- | --- |
| `POST /comparisons` | Compare two to four previews or products | User |
| `GET /lists` | See lists | User |
| `POST /lists` † | Create a list or kit | User |
| `GET /lists/{id}` | See items, total and warnings | User |
| `PATCH /lists/{id}` | Rename or change the budget | User |
| `DELETE /lists/{id}` | Delete a list | User |
| `PUT /lists/{id}/items/{variantId}` | Add an item, or change its `offerId`, `previewId`, `section` or `state`. Only what is named changes | User |
| `DELETE /lists/{id}/items/{variantId}` | Remove an item | User |
| `POST /polls` † | Create a Family Verdict link | User |
| `GET /polls/{id}` | Owner sees results | User |
| `POST /polls/{id}/close` | End voting | User |
| `GET /vote/{token}` | Open the poll, without results | Link |
| `POST /vote/{token}` | Vote, then see results | Link |
| `POST /gift-requests` † | Ask for private preferences | User |
| `GET /gift-requests/{id}` | Sender reads the answers | User |
| `DELETE /gift-requests/{id}` | Delete the request and its answers | User |
| `GET /gift/{token}` | See what is being asked | Link |
| `POST /gift/{token}` | Share sizes and colours | Link |
| `POST /reality-checks` † | Submit a Reality Check | User |
| `GET /accuracy-scores` | Read public accuracy scores | Public |

### 4.8 Shops (FR-10, FR-38)

| Method and path | Does | Access |
| --- | --- | --- |
| `POST /shops` † | Register a shop | User |
| `GET /shops/nearby` | Find partner shops | User |
| `GET /shops/{id}` | Read a public shop profile | Public |
| `PATCH /shops/{id}` | Change shop details | Shop |
| `GET /shops/{id}/offers` | List its items | Shop |
| `POST /shops/{id}/offers` † | Publish an item | Shop |
| `PATCH /shops/{id}/offers/{offerId}` | Change price or stock | Shop |
| `DELETE /shops/{id}/offers/{offerId}` | Archive an item | Shop |
| `POST /shops/{id}/offers/{offerId}/tag` | Make a printable QR tag | Shop |
| `GET /shops/{id}/insights` | See totals only | Shop |

Insights hide any number based on fewer than 10 shoppers.

### 4.9 Advice and billing (FR-17, FR-18, FR-37, FR-42)

| Method and path | Does | Access |
| --- | --- | --- |
| `GET /suggestions` | Matching items or style ideas, with reasons | User |
| `DELETE /suggestions/profile` | Reset style learning | User |
| `POST /assistant/threads` † | Start a conversation | User |
| `POST /assistant/threads/{id}/messages` † | Ask in text or transcribed speech | User |
| `DELETE /assistant/threads/{id}` | Delete a conversation | User |
| `GET /credits` | See `freeLeft`, `paidLeft`, `freeResetsAt` and `history`, a list with the newest first. `User` now, `Shop` with its dashboard (P8-08) | User, Shop |
| `POST /credits/store-purchases` † | Confirm an app-store purchase | User |
| `POST /shops/{id}/subscription` † | Start or change a shop plan | Shop |

### 4.10 Safety, staff and system

| Method and path | Does | Access |
| --- | --- | --- |
| `POST /reports` † | Report a preview, item, shop or poll | User, Link |
| `GET /staff/reports` | Review reports | Staff |
| `POST /staff/reports/{id}/resolve` | Act on a report | Staff |
| `POST /staff/shops/{id}/verify` | Verify or suspend a shop | Staff |
| `GET /staff/users`, `GET /staff/users/{id}` | Find an account by email or ID, without photos | Support |
| `POST /staff/users/{id}/status` | Pause or restore an account, with a reason | Support |
| `POST /staff/users/{id}/credits` † | Add or return previews, with a reason | Support |
| `GET /staff/data-requests` | Watch export and deletion jobs | Support |
| `GET /staff/feedback` | Read app feedback | Support |
| `GET /staff/products`, `PATCH /staff/products/{id}` | Correct shared product facts and barcodes | Reviewer |
| `PUT /staff/prices` | Set preview pack and shop plan prices | Admin |
| `GET /staff/audit-events` | Read the activity log | Admin |
| `PUT /staff/switches/{name}` | Pause previews or a product group | Admin |
| `GET /staff/members`, `PUT /staff/members/{id}` | Manage staff access | Admin |
| `POST /webhooks/app-store` | Apple purchase and refund news | Signed |
| `POST /webhooks/google-play` | Google purchase and refund news | Signed |
| `POST /webhooks/shop-billing` | Shop payment news | Signed |
| `GET /health` | Is the service running? | Public |

Webhooks check the sender's signature, save the event ID and ignore repeats.

## 5. Key examples

### 5.1 Upload a photo

`POST /media`

```json
{ "kind": "person", "mimeType": "image/jpeg", "byteSize": 2841120 }
```

`201 Created`

```json
{
  "id": "0193f0c2-1111-7000-8000-000000000001",
  "status": "pending",
  "upload": {
    "method": "PUT",
    "url": "https://uploads.example/...",
    "headers": { "Content-Type": "image/jpeg" },
    "expiresAt": "2026-12-27T10:20:00Z"
  }
}
```

Accepts JPEG, PNG, WebP and HEIC up to 15 MB. The app sends the file straight to storage with this method and these headers, within 10 minutes. R2 has no form uploads, so it is a `PUT`. Storage refuses any other size or type. Then the app calls `complete`.

`complete` saves a copy without the location, phone details and everything else that is not the picture, deletes the file that came, and returns the photo. `GET /media/{id}` returns the same:

```json
{
  "id": "0193f0c2-1111-7000-8000-000000000001",
  "kind": "person",
  "status": "ready",
  "widthPx": 1536,
  "heightPx": 2048,
  "view": { "url": "https://uploads.example/...", "expiresAt": "2026-12-27T10:15:00Z" }
}
```

`status` is `pending`, `ready` or `rejected`, and only a ready photo has a `view`. Calling `complete` before the file has arrived gives `409`, and calling it twice is fine. So is deleting twice.

### 5.2 Scan an item

`POST /scans`, with one of these:

```json
{ "method": "qr", "code": "https://<domain>/t/PLK7Q2M9XA4T" }
{ "method": "barcode", "code": "8901030865275" }
{ "method": "photo", "mediaId": "0193f0c2-1111-7000-8000-000000000001" }
{ "method": "link", "url": "https://shop.example/sofa" }
```

`201 Created`

```json
{
  "id": "0193f0c2-7777-7000-8000-000000000007",
  "method": "photo",
  "status": "needs_choice",
  "product": null,
  "offer": null,
  "candidates": [
    {
      "productId": "0193f0c2-8888-7000-8000-000000000008",
      "variantId": "0193f0c2-3333-7000-8000-000000000003",
      "name": "Induction Pan 24 cm", "brand": "Hawk", "group": "kitchen", "label": "Standard",
      "photo": { "url": "https://media.example/...", "expiresAt": "2026-12-27T10:25:00Z" }
    }
  ],
  "draft": {
    "name": "Induction Pan 24 cm", "brand": "Hawk", "modelNumber": "HK-24", "group": "kitchen",
    "facts": [{ "key": "base_diameter_mm", "value": 180, "unit": "mm", "trust": "estimated", "source": "ai" }]
  },
  "pricePaise": null,
  "scannedAt": "2026-12-27T10:20:00Z"
}
```

| `status` | Means | The app then |
| --- | --- | --- |
| `confirmed` | A shop's tag or an exact barcode, in `product` | Opens the product |
| `needs_choice` | Up to five `candidates` that may be right | Asks the person to choose |
| `no_match` | Nothing found. This is not an error | Offers a photo, or typing it in |
| `matching` | Still working | Asks `GET /scans/{id}` again |

Everything in `draft` was read by AI, so the app shows "please check". It is missing when there is no model or it saw nothing.

`POST /scans/{id}/confirm` takes `{ "variantId": "..." }` from the candidates, or `{ "item": { ... } }` for a new one. `POST /products` takes the same item and adds a `manual` scan to the history:

```json
{
  "name": "Old tin trunk",
  "group": "furniture",
  "photos": [{ "mediaId": "0193f0c2-1111-7000-8000-000000000001", "view": "front" }],
  "facts": [{ "key": "width_mm", "value": 900, "source": "user_tape" }],
  "pricePaise": 150000
}
```

Only `name` and `group` are needed. A fact's `source` is `user_tape`, `user_typed`, `phone_scan` or `ai`, its `key` is a [standard name](05-Database-Design.md#12-standard-fact-names), and its trust label follows from the source: nobody can send one. In `PATCH /products/{id}/facts`, a `null` value takes the fact away.

### 5.3 Start a preview

`POST /previews`

```json
{
  "kind": "space",
  "subjectMediaId": null,
  "spaceId": "0193f0c2-2222-7000-8000-000000000002",
  "items": [
    { "variantId": "0193f0c2-3333-7000-8000-000000000003", "placement": { "x": 0.42, "y": 0.71 } }
  ],
  "options": { "light": "warm_evening", "quality": "standard" },
  "sponsorTag": "PLK7Q2M9XA4T"
}
```

`202 Accepted`

```json
{
  "id": "0193f0c2-4444-7000-8000-000000000004",
  "status": "queued",
  "pollAfterMs": 2000,
  "creditsLeft": 4
}
```

`creditsLeft` is the person's free and paid previews added together. `sponsorTag` is the shop's tag that the item was scanned from. The shop pays if the item is on that tag and its plan has previews left. If not, the person pays, without an error. An outfit has each item once. `light` is `daylight`, `tube_light`, `warm_evening` or `shade`. A space needs a photo, or the answer is `409`.

| `kind` | Needs | Used for |
| --- | --- | --- |
| `person` | `subjectMediaId` | Clothes, jewellery, glasses, shoes, bags |
| `space` | `spaceId` | Furniture, kitchen, decor, appliances, vehicles, people in the room |
| `fabric` | `subjectMediaId`, `options.garment` | Fabric to Finished |
| `outfit` | `subjectMediaId`, 2 to 6 items | Complete outfits |
| `occasion` | Approved participants | Whole Occasion |
| `redesign` | `subjectMediaId` of a `product` photo, one jewellery item | Old Gold, New Design |
| `ageing` | One item, `options.years` | Three Years Later |
| `surface` | `spaceId` | Paint, tiles, wallpaper |

An `occasion` preview waits as `queued` until every invited adult has answered.

### 5.4 Read a preview

`GET /previews/{id}`

```json
{
  "id": "0193f0c2-4444-7000-8000-000000000004",
  "status": "ready",
  "isAiGenerated": true,
  "image": { "url": "https://media.example/...", "expiresAt": "2026-12-27T10:25:00Z" },
  "items": [
    {
      "variantId": "0193f0c2-3333-7000-8000-000000000003",
      "trueScale": true,
      "dimensions": {
        "widthMm": { "value": 2100, "trust": "confirmed", "source": "maker" }
      }
    }
  ],
  "guesses": [
    { "part": "sofa back", "kind": "invented", "note": "The product photo did not show the back." }
  ],
  "notices": ["COLOUR_MAY_DIFFER"],
  "accuracy": { "group": "furniture", "matchRate": null, "sampleSize": 0 }
}
```

`pollAfterMs` is there until the preview ends, and then `null`. `accuracy` comes with the scores (P8-05). Only a preview that is still `queued` can be cancelled; later the answer is `409`.

A declined preview returns `"status": "declined"`, a `declineReason` and `"creditReturned": true`. So do failed and cancelled ones, without the reason.

### 5.5 Run a check

`POST /checks`

```json
{
  "kind": "route",
  "variantId": "0193f0c2-3333-7000-8000-000000000003",
  "spaceId": "0193f0c2-2222-7000-8000-000000000002"
}
```

`201 Created`

```json
{
  "id": "0193f0c2-5555-7000-8000-000000000005",
  "kind": "route",
  "verdict": "unsure",
  "weakestTrust": "estimated",
  "marginMm": 14,
  "tightestPoint": { "kind": "door", "position": 2 },
  "reasons": ["The bedroom door width comes from a phone scan."],
  "nextStep": { "action": "measure", "target": "route.2.widthMm" },
  "rulesVersion": "2026.1"
}
```

### 5.6 Read a list

`GET /lists/{id}`, which is also the answer to every change of a list:

```json
{
  "id": "0b6f...",
  "name": "Home",
  "kind": "shortlist",
  "budgetPaise": 2500000,
  "createdAt": "2027-01-01T07:10:00.000Z",
  "totalPaise": 2999900,
  "withoutPrice": 0,
  "items": [
    {
      "variantId": "5d1e...",
      "product": { "name": "Cane Sofa" },
      "offer": { "pricePaise": 2999900 },
      "previewId": null,
      "section": null,
      "state": "considering",
      "boughtAt": null,
      "addedAt": "2027-01-01T07:11:00.000Z",
      "pricePaise": 2999900,
      "priceFrom": "offer"
    }
  ],
  "warnings": [
    { "code": "OVER_BUDGET", "overByPaise": 499900 },
    { "code": "ALREADY_OWNED", "variantId": "5d1e...", "ownedItem": { "id": "77aa...", "name": "Cane sofa" } },
    { "code": "DOES_NOT_FIT", "variantId": "5d1e...", "checkId": "91c0...", "checkKind": "fit", "marginMm": -40 }
  ]
}
```

- **Price:** the shop's price now (`offer`), or else the one seen at the last scan (`scan`). Items without either are counted in `withoutPrice`, so the app can say that the total is not complete.
- **Total:** what was bought counts, what was rejected does not.
- **Warnings:** only for items still being considered, and each names its evidence. `DOES_NOT_FIT` needs a check that said `no`; `unsure` is never a warning.

The exact shapes of this and the other lists are in `packages/shared/src/answers.ts`.

### 5.7 Vote

`POST /vote/{token}`

```json
{
  "optionId": "0193f0c2-6666-7000-8000-000000000006",
  "voterName": "Dadi",
  "comment": "The green one is better."
}
```

The response shows the results. The browser keeps a random voter key in a cookie, so one browser votes once. This limits repeat votes but can't fully prevent them.

## 6. Changes to the API

- New optional fields and endpoints can be added to `/v1` at any time. Apps must ignore fields they don't know.
- Removing or changing a field needs `/v2`, with `/v1` kept for at least six months.
- The app sends `X-App-Version`. Unsupported versions get `426 Upgrade Required`.
