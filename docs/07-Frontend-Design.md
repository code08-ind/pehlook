# 7. Frontend design

[Index](README.md) · Previous: [Backend design](06-Backend-Design.md) · Next: [Design doc (UI/UX)](08-UI-UX-Design.md)

How the mobile app and website are built. For what they look like, see the [UI/UX design](08-UI-UX-Design.md).

## 1. Two apps

| App | Used for | Technology |
| --- | --- | --- |
| Mobile | Shopping, spaces, checks, Shopkeeper Mode | React Native, Expo, TypeScript |
| Web | Vote and gift links, QR landing pages, shop dashboard, staff tools | Next.js, TypeScript |

They share `packages/tokens` (colours, sizes, shapes) and `packages/shared` (text, the function caller, check rules). Screens and components aren't shared, because the phone and web draw differently.

## 2. Main libraries

| Need | Choice |
| --- | --- |
| Navigation | Expo Router |
| Server data and caching | TanStack Query |
| Small local state | Zustand |
| Forms and validation | React Hook Form with Zod |
| Local database | SQLite |
| Secure storage | iOS Keychain and Android Keystore |
| Camera and barcodes | VisionCamera |
| AR | Native modules for ARKit and ARCore |
| Images | Expo Image |
| Fonts | Urbanist, with Poppins for ₹ and Hindi |
| Drawn shapes and charts | React Native SVG on mobile, SVG on web |
| Blur | Expo Blur, with solid colours on older phones |

Versions are fixed at project start and updated on purpose, not automatically.

## 3. Mobile code layout

```text
apps/mobile/
├── app/                      Screens and routes
│   ├── (auth)/
│   ├── (tabs)/               home, scan, menu
│   ├── product/[id].tsx
│   ├── preview/[id].tsx
│   ├── check/[kind].tsx
│   └── shop/                 Shopkeeper Mode
├── src/
│   ├── ui/                   Shared components
│   ├── lib/                  API, sync, storage, permissions
│   └── features/             One folder per feature: scan, preview, spaces,
│                             checks, decisions, shopkeeper, assistant
└── modules/                  Native AR and photo-quality code
```

The website uses the same idea: `app/` for pages, `src/` for everything else. It is exported as plain files, so private pages such as `/v/[token]` are one page that reads the token in the browser.

A feature can use `src/ui`, `src/lib` and shared packages, but not another feature's private files.

## 4. Screens

### 4.1 Mobile

| Route | Screen | Requirements |
| --- | --- | --- |
| `/`, `/onboarding` | Brand opening, then three short pages on first use only | – |
| `/sign-in`, `/sign-in/email`, `/sign-in/code` | Google, or a code sent by email | FR-40 |
| `/new-account`, `/consent` | Name, language, adult check, consent | FR-40 |
| `/home` | Recent items, reminders, suggestions | FR-06, FR-17, FR-18 |
| `/menu` | Links to spaces, lists, checks, assistant, shop and profile | – |
| `/reminders` | History, Reality Checks and warranties by date | FR-06, FR-09 |
| `/scan` | QR, barcode, photo or link | FR-01 |
| `/scan/link` | Paste a link from a shop website | FR-01 |
| `/scan/confirm` | Check details found | FR-01, FR-21 |
| `/product/[id]` | Facts, offers, checks, previews | FR-12, FR-20, FR-38, FR-39 |
| `/capture` | Guided photo of a person or room | FR-02 |
| `/preview/new` | Choose photo, items, style and light | FR-03, FR-11 to FR-16, FR-19, FR-30, FR-32, FR-33 |
| `/preview/[id]` | Result, labels and guesses | FR-03, FR-04 |
| `/previews` | All saved previews | FR-03 |
| `/ar/[productId]` | Live view | FR-36 |
| `/compare` | Two to four side by side | FR-05 |
| `/spaces`, `/spaces/new`, `/spaces/[id]`, `/spaces/[id]/route` | Measurements, route home, layouts | FR-22, FR-24, FR-31 |
| `/things` | Owned items used in checks | FR-06, FR-23 |
| `/history` | Every scan, by date or shop | FR-06 |
| `/check/[kind]` | Questions, answer and evidence | FR-23 to FR-29 |
| `/match/[productId]` | Matches for a set | FR-34 |
| `/lists`, `/lists/new`, `/lists/[id]` | Favourites, budget, warnings | FR-06, FR-07 |
| `/shops`, `/shops/[id]` | Nearby partner shops and their items | FR-38 |
| `/report` | Report a preview, item, shop or poll | NFR-06 |
| `/polls/new`, `/polls/[id]`, `/gift/new`, `/gift/[id]` | Family Verdict, gift requests and their answers | FR-08 |
| `/reality-check/[previewId]` | Compare with the real item | FR-09 |
| `/assistant` | Ask by text or voice | FR-37 |
| `/profile`, `/settings/...` | Language, notifications, consents, delete, export | FR-41 |
| `/sign-out`, `/delete-account` | Sign out of this phone or all, and delete everything | FR-40, FR-41 |
| `/feedback` | Rate the app and write to the team | – |
| `/credits`, `/credits/history` | Balance, packs, failed payments and history | FR-42 |
| `/prices` | Free allowance, preview packs and shop plans | FR-42 |
| `/search`, `/alerts`, `/help` | Find saved things, see updates, get help | FR-06 |
| `/occasion/[id]`, `/occasion/join/[token]` | Family members, and each person's own approval | FR-15 |
| `/for-you` | Suggestions, why they appear, and reset | FR-17, FR-18 |
| `/shop/...` | Setup in two steps, waiting for the shop check, items, stock, QR tags, insights, planner, plan | FR-10, FR-35, FR-38, FR-42 |

### 4.2 Web

| Route | Page | Sign-in |
| --- | --- | --- |
| `/` | Landing page: what Pehlook does, trust, shops, questions and app links | No |
| `/how-it-works`, `/for-shops`, `/help` | Explain the app to shoppers and shops | No |
| `/prices` | Preview packs and shop plans | No |
| `/s/[shopId]` | Public shop page | No |
| `/accuracy` | Public accuracy scores | No |
| `/privacy`, `/terms` | Legal pages | No |
| `/delete-account` | Delete an account without the app | Email code |
| `/report` | Report a problem | No |
| `/sign-in`, `/staff/sign-in` | Shop and staff sign-in | No |
| `/t/[code]` | Product from a shop QR tag | No |
| `/v/[token]` | Vote | No |
| `/g/[token]` | Gift preferences | No |
| `/i/[token]` | Whole Occasion invitation, opens the app | No |
| `/dashboard/...` | Shop items, stock, tags, insights, messages, settings, plan | Shop |
| `/staff/...` | Reports, shop checks, people, accuracy, costs, system | Staff, by role |

Pages opened by private link send `noindex` and `Referrer-Policy: no-referrer`, and load no advertising or analytics scripts.

### 4.3 Building the design exactly

The [UI/UX design](08-UI-UX-Design.md) copies five reference images. The only variations allowed are its rules on [spacing](08-UI-UX-Design.md#73-no-overlaps-and-even-gaps) and [button groups](08-UI-UX-Design.md#84-button-groups).

- `packages/tokens` holds every colour, size and corner as a token. Screens may not use raw values, and an automatic check enforces this.
- It has two themes, `lilac` and `glass`. Each route sets one, following the [screen map](08-UI-UX-Design.md#10-screen-map).
- Three parts need custom drawing: `BlackGlass`, `SmoothCorner` and `LineAreaChart`. Build these first.
- `ButtonGroup` is a plain row or column of separate buttons with one shared gap. It needs no custom drawing.
- The app launches in light mode only, because no dark design has been supplied.
- Screenshots are compared with approved ones on each pull request.

## 5. State and data

| Data | Lives in | Example |
| --- | --- | --- |
| Server data | TanStack Query | Products, previews, lists |
| Offline copy | SQLite | Spaces, owned items, lists, check rules |
| Screen state | Component state | Open tab, slider position |
| App-wide state | Zustand | Current photo, items being compared |
| Secrets | Keychain or Keystore | Refresh token |

Photos are kept in the app's private folder, never the public gallery, unless the user saves one.

## 6. Working offline (NFR-11)

| Works offline | Needs internet |
| --- | --- |
| Open saved spaces, items and lists | New previews |
| Run fit, route, parking and compatibility checks on saved products | Product lookup |
| Add measurements and Any Item | Prices, stock, assistant |
| View previews already downloaded | Votes and sharing |

**Sync rules**

1. Each change is saved in a local queue with its own idempotency key.
2. The queue is sent in order when the phone reconnects.
3. If the server copy is newer, the user chooses which measurement to keep. Measurements are never merged silently.
4. A result calculated offline uses the same `rulesVersion`, and is recalculated if the rules have changed.

## 7. Preview screen logic

```mermaid
stateDiagram-v2
  [*] --> Choosing
  Choosing --> Uploading: photo picked
  Uploading --> Fixing: photo problem
  Fixing --> Uploading: new photo
  Uploading --> Waiting: job accepted
  Waiting --> Ready
  Waiting --> Declined
  Waiting --> Failed
  Failed --> Choosing: try again
  Declined --> Choosing: change photo or item
  Ready --> [*]
```

- The app polls using `pollAfterMs`, slows to every 10 seconds after a minute, and stops when it is in the background. A push message brings the user back.
- The user can leave the screen. Waiting previews appear on Home.
- Each `declineReason` maps to one plain message and one next step.

## 8. Camera and measuring

| Step | On the phone |
| --- | --- |
| Framing | Body or room outline with live hints |
| Quality | Brightness, blur and cropping are checked before upload |
| True Colour | Finds the reference card and warns about glare |
| Room scan | Uses depth sensing where available, and saves results as `estimated` |
| Tape check | Asks the user to tape-measure the tightest points |
| Large photos | Resized to 2,048 pixels on the long side before upload |

## 9. AR (FR-36)

- Uses ARKit and ARCore. Support is checked before the button is shown.
- Models are `USDZ` on iPhone and `GLB` on Android, under 8 MB each.
- If no 3D model exists, the app shows a true-size box with the product photo on its front, and says so.
- Distances seen in AR are `estimated` until taped.

## 10. Speed targets

| Measure | Target on a 4 GB Android phone |
| --- | --- |
| Cold start | Under 3 seconds |
| Scan QR to product | Under 1.5 seconds on 4G |
| Scrolling | 60 frames a second |
| Vote page | Usable in 2.5 seconds on 4G |
| Download size | Under 60 MB, with AR models loaded when needed |

## 11. Accessibility and languages

- Every control has a name, role and state for screen readers.
- Text can grow to 200% without hiding content or buttons.
- Previews get a text description built from product facts.
- Trust labels use an icon and a word, never colour alone.
- All text comes from `i18n` files, with no text inside code. Hindi layouts are tested on every main screen.
- Numbers, dates and money use the phone's regional format, such as ₹1,25,000.

## 12. Privacy and security

- Screens showing a person's photo are hidden in the phone's app switcher.
- Links to private photos are never saved in logs or crash reports.
- Analytics record actions, such as "preview ready", never photos, names, search text or product names.
- Shared images always come from the labelled file.
- Deep links are checked, and never perform an action without a tap.

## 13. Testing

| Level | Covers |
| --- | --- |
| Unit | Hooks, formatting, sync queue |
| Component | Every state: loading, empty, error, offline, long Hindi text |
| End to end | The ten journeys in section 14, in Chrome (`pnpm test:e2e`). The virtual phone runs once, in phase 9, for what only a phone can show |
| Devices | Low, mid and high Android phones, plus an older and a current iPhone |
| Accessibility | Automated checks, plus TalkBack and VoiceOver by hand |

## 14. Journeys that must always work

1. Sign in, declare adult age and give consent.
2. Scan a QR tag and get a room preview.
3. Scan fabric and see it as a finished outfit.
4. Save an item with no barcode and check that it fits.
5. Measure a route and find the tightest point.
6. Compare three items and shortlist one.
7. Send a poll and receive votes on the web.
8. Finish a Reality Check.
9. Publish a shop item and print its tag.
10. Delete one photo, then the whole account.
