# 9. Progress: development to deployment

[Index](README.md) · Previous: [Design doc (UI/UX)](08-UI-UX-Design.md)

**Last updated:** 1 January 2027
**Current phase:** 3, Core backend, on the local Supabase. Phases 0 and 1 still have tasks that wait for people or accounts
**Next tasks:** phase 4, starting with P4-01. Phase 3 is built and [reviewed](reports/phase-3.md). P3-04 runs on a local stand-in until the Cloudflare account exists. P3-02 has Google and Apple switched off until their accounts exist. Waiting for people: P0-01 and P0-05 (lawyer), P0-03 and P0-04 (interviews). Everything needed is in the [phase 0 kit](phase-0-kit.md)

These phases are the order of building, not separate releases. Users get one complete launch in phase 11.

## 1. Overview

| Phase | Name | Tasks | Done | Status |
| --- | --- | --- | --- | --- |
| 0 | [Decisions and preparation](#phase-0-decisions-and-preparation) | 8 | 1 | In progress |
| 1 | [Design and foundations](#phase-1-design-and-foundations) | 8 | 0 | In progress |
| 2 | [Accuracy lab](#phase-2-accuracy-lab) | 7 | 0 | Not started |
| 3 | [Core backend](#phase-3-core-backend) | 9 | 0 | In progress |
| 4 | [Core apps](#phase-4-core-apps) | 8 | 0 | Not started |
| 5 | [Previews on people](#phase-5-previews-on-people) | 8 | 0 | Not started |
| 6 | [Previews in spaces](#phase-6-previews-in-spaces) | 8 | 0 | Not started |
| 7 | [Measuring and checks](#phase-7-measuring-and-checks) | 9 | 0 | Not started |
| 8 | [Shops, advice and billing](#phase-8-shops-advice-and-billing) | 9 | 0 | Not started |
| 9 | [Full testing](#phase-9-full-testing) | 9 | 0 | Not started |
| 10 | [Deployment preparation](#phase-10-deployment-preparation) | 9 | 0 | Not started |
| 11 | [Launch](#phase-11-launch) | 6 | 0 | Not started |
| 12 | [After launch](#phase-12-after-launch) | 6 | 0 | Not started |
| | **Total** | **104** | **1** | |

**Status words:** Not started, In progress, Blocked, In review, Done. A task is Done only when its "Done when" is true and someone else has checked it.

## 2. Order of work

```mermaid
flowchart LR
  P0[0 Prepare] --> P1[1 Foundations]
  P1 --> P2[2 Accuracy lab]
  P1 --> P3[3 Core backend]
  P3 --> P4[4 Core apps]
  P2 --> P5[5 People previews]
  P4 --> P5
  P2 --> P6[6 Space previews]
  P4 --> P6
  P4 --> P7[7 Checks]
  P4 --> P8[8 Shops and billing]
  P5 --> P9[9 Full testing]
  P6 --> P9
  P7 --> P9
  P8 --> P9
  P9 --> P10[10 Deploy prep]
  P10 --> P11[11 Launch]
  P11 --> P12[12 After launch]
```

Phases 5 to 8 can run side by side. No dates are set, because the team size and budget are not decided.

## 3. Phases

### Phase 0: Decisions and preparation

**Goal:** remove the questions that could waste later work.

| ID | Task | Needs | Done when | Status |
| --- | --- | --- | --- | --- |
| P0-01 | Check the Pehlook name and logo trademark | – | A lawyer gives a written answer | Not started |
| P0-02 | Buy web addresses and reserve store and social names | P0-01 | All are in the company's name | Not started |
| P0-03 | Interview 15 shoppers | – | Findings are recorded and the PRD is updated | Not started |
| P0-04 | Interview 10 shop owners, including price | – | Findings and price range are recorded | Not started |
| P0-05 | Get legal advice on photos, AI labels, retention and AI providers abroad | – | Each point in PRD section 10 has an answer | Not started |
| P0-06 | Decide team, budget and launch city | P0-04 | Decisions are written down | Not started |
| P0-07 | Write the planning documents | – | Nine documents exist and agree with each other | Done |
| P0-08 | Review and approve the documents | P0-03, P0-05, P0-07 | The product owner signs off | Not started |

**Exit gate:** name, legal position, budget and scope are approved.

### Phase 1: Design and foundations

**Goal:** a tested design and a working, empty system.

| ID | Task | Needs | Done when | Status |
| --- | --- | --- | --- | --- |
| P1-01 | Design the main journeys in English and Hindi | P0-08 | All screens in Frontend section 4 are drawn from the UI/UX screen map, with no new styles | In review |
| P1-02 | Test the design with shoppers and shop owners | P1-01 | The first two and fourth tests in UI/UX section 16.2 pass | Not started |
| P1-03 | Create the repository and code rules | P0-08 | The layout matches Architecture section 3 | In review |
| P1-04 | Set up automatic build and tests | P1-03 | Every pull request is checked | In progress |
| P1-05 | Create staging on Supabase and Cloudflare | P1-03 | It can be deleted and rebuilt by script | Not started |
| P1-06 | Build the design system | P1-01 | Components show every listed state, and pass the image match in UI/UX section 16.1 | In progress |
| P1-07 | Set up logs, metrics and error reports | P1-05 | A test error raises an alert | Not started |
| P1-08 | Build an empty app that calls the API | P1-04, P1-05 | It runs on Android, iPhone and web | In progress |

**Exit gate:** a small change can go from code to staging automatically.

### Phase 2: Accuracy lab

**Goal:** find out whether previews can be trusted before building around them.

| ID | Task | Needs | Done when | Status |
| --- | --- | --- | --- | --- |
| P2-01 | Collect at least 300 real products and licensed photos | P0-05 | Every preview group has at least 30 products | Not started |
| P2-02 | Agree how people rate a preview | P2-01 | Two raters agree at least 80% of the time | Not started |
| P2-03 | Test image models on soft items and surfaces | P2-02 | Results by group, cost and speed are recorded | Not started |
| P2-04 | Build and test real-photo placement for firm items | P2-02 | Results by group are recorded | Not started |
| P2-05 | Build the automatic accuracy checks | P2-03, P2-04 | They agree with human ratings at an approved level | Not started |
| P2-06 | Choose models and pass marks | P2-05 | Decision and settings version are recorded | Not started |
| P2-07 | Measure real cost and time per preview | P2-06 | System design section 6 is updated | Not started |

**Exit gate:** each group reaches 80% rated true, or the product owner approves a plan for it. **This is the most important gate in the project.**

### Phase 3: Core backend

**Goal:** a secure base for every feature.

| ID | Task | Needs | Done when | Status |
| --- | --- | --- | --- | --- |
| P3-01 | Apply the database schema | P1-05 | Migration and rule tests pass | In review |
| P3-02 | Build sign-in, sessions and adult check (FR-40) | P3-01 | Security tests pass | In review |
| P3-03 | Build consent records (FR-40) | P3-02 | Withdrawal stops new use at once | In review |
| P3-04 | Build private photo upload (FR-02) | P3-02 | Location data is removed and links expire | In review |
| P3-05 | Build products, facts and scans (FR-01, FR-21) | P3-01 | QR, barcode, photo and manual paths work | In review |
| P3-06 | Build queues and the preview job flow (FR-03) | P3-04 | A test job survives a crash without repeating | In review |
| P3-07 | Build credits (FR-42) | P3-01 | Both balances match their entries after 1,000 parallel requests, and a month reset leaves paid previews untouched | In review |
| P3-08 | Build lists and history (FR-06, FR-07) | P3-05 | Contract tests pass | In review |
| P3-09 | Build deletion and export (FR-41) | P3-04 | A test account leaves no files or personal data | In review |

**Exit gate:** no endpoint lets one user see another user's data.

### Phase 4: Core apps

**Goal:** the main journey works from scan to shortlist.

| ID | Task | Needs | Done when | Status |
| --- | --- | --- | --- | --- |
| P4-01 | Build start, sign-in and consent (FR-40) | P1-06, P3-03 | Journey 1 passes | Not started |
| P4-02 | Build the scanner and confirm screen (FR-01) | P3-05 | All five scan methods work | Not started |
| P4-03 | Build guided photo capture (FR-02) | P3-04 | Dark, blurred and cropped photos are caught | Not started |
| P4-04 | Build the product and preview screens (FR-03, FR-04) | P3-06 | Every state is shown | Not started |
| P4-05 | Build compare and lists (FR-05, FR-06, FR-07) | P3-08 | Journey 6 passes | Not started |
| P4-06 | Build offline storage and sync | P3-08 | No change is lost after repeated disconnections | Not started |
| P4-07 | Build profile, privacy and delete screens (FR-41) | P3-09 | Journey 10 passes | Not started |
| P4-08 | Build the web base and QR landing page | P3-05 | The page meets its speed target | Not started |

**Exit gate:** a tester can scan, preview with a test model, compare and shortlist.

### Phase 5: Previews on people

**Goal:** trustworthy previews for clothing, jewellery and accessories.

| ID | Task | Needs | Done when | Status |
| --- | --- | --- | --- | --- |
| P5-01 | Clothing previews (FR-03) | P2-06, P4-04 | Group passes the accuracy test | Not started |
| P5-02 | Fabric to Finished (FR-11) | P5-01 | Pattern size is kept, and tailors approve the metre range | Not started |
| P5-03 | Jewellery at true size, with gold price (FR-12) | P2-06, P4-04 | Group passes, and prices match hand calculations | Not started |
| P5-04 | Eyewear, footwear and bags (FR-13) | P2-06, P4-04 | Group passes | Not started |
| P5-05 | Complete outfits (FR-14) | P5-01, P5-03, P5-04 | Changing one item keeps the rest | Not started |
| P5-06 | Whole Occasion (FR-15) | P5-05 | Refusal and withdrawal are tested | Not started |
| P5-07 | True Colour and reference card (FR-16) | P2-05 | Colour error is within the approved limit on five phones | Not started |
| P5-08 | Old Gold, New Design (FR-19) | P5-03 | Two jewellers approve the brief format | Not started |

**Exit gate:** each group passes across skin tones and body shapes, not only on average.

### Phase 6: Previews in spaces

**Goal:** trustworthy previews for homes, vehicles and shops.

| ID | Task | Needs | Done when | Status |
| --- | --- | --- | --- | --- |
| P6-01 | Furniture and dimensions (FR-20) | P2-06, P4-04 | Group passes | Not started |
| P6-02 | Kitchen, decor and appliances (FR-03) | P6-01 | All three groups pass | Not started |
| P6-03 | Vehicles and shop fittings (FR-03) | P6-01 | Both groups pass | Not started |
| P6-04 | Walls and floors, with quantity (FR-30) | P2-06, P4-04 | Group passes, and quantities match hand calculations | Not started |
| P6-05 | Arrangements and Make Space (FR-31) | P6-01 | Three layouts can be saved and compared | Not started |
| P6-06 | People in the Room (FR-32) | P6-01 | Heights are correct against a real photo | Not started |
| P6-07 | Three Years Later (FR-33) | P6-02 | Testers understand it is an illustration | Not started |
| P6-08 | Real-time AR (FR-36) | P6-01 | Works on listed phones, with a working fallback | Not started |

**Exit gate:** every home, vehicle and shop group passes.

### Phase 7: Measuring and checks

**Goal:** answers people can act on.

| ID | Task | Needs | Done when | Status |
| --- | --- | --- | --- | --- |
| P7-01 | Spaces and measuring (FR-22) | P4-06 | Works offline | Not started |
| P7-02 | Measure the error of phone scans | P7-01 | Tolerances are updated from tests on 10 phone models | Not started |
| P7-03 | Check engine and fit check (FR-21) | P7-01 | API and phone give the same answers | Not started |
| P7-04 | Way Home (FR-24) | P7-03 | It matches 50 real moves with no wrong `yes` | Not started |
| P7-05 | Open and Use, and Parking Fit (FR-25, FR-28) | P7-03 | Meets NFR-05 | Not started |
| P7-06 | Works With Mine (FR-23) | P7-03 | Each pair type meets NFR-05 | Not started |
| P7-07 | Right Size and Real Cost (FR-26, FR-27) | P7-03 | Matches hand-worked examples | Not started |
| P7-08 | Safe at Home (FR-29) | P7-03 | A safety expert reviews the list and wording | Not started |
| P7-09 | Match My Set (FR-34) | P3-05 | Poor matches return "none good enough" | Not started |

**Exit gate:** at most 1 wrong `yes` in 100, shown by at least 300 known `yes` cases for each check.

### Phase 8: Shops, advice and billing

**Goal:** real products to scan, and a way to pay for the service.

| ID | Task | Needs | Done when | Status |
| --- | --- | --- | --- | --- |
| P8-01 | Shopkeeper Mode and QR tags (FR-10) | P4-02 | Five owners each publish in under 2 minutes | Not started |
| P8-02 | Stock and price comparison (FR-38, FR-39) | P8-01 | Old data is marked, and similar items are kept apart | Not started |
| P8-03 | Shop Planner (FR-35) | P6-03, P7-03 | Walkway widths match tape measurements | Not started |
| P8-04 | Family Verdict and gift mode (FR-08) | P4-05, P4-08 | Journey 7 passes | Not started |
| P8-05 | Reality Check and scores (FR-09) | P4-04 | Scores stay hidden below 20 checks | Not started |
| P8-06 | Matching items and style ideas (FR-17, FR-18) | P3-05 | Reasons, opt-in and reset work | Not started |
| P8-07 | Shopping assistant (FR-37) | P8-02 | It never suggests an item that doesn't exist, in 200 test questions | Not started |
| P8-08 | Preview packs and shop plans (FR-42) | P3-07 | Purchase, repeat and refund tests pass | Not started |
| P8-09 | Staff tools for reports and shop checks | P3-02 | Every photo view is logged with a reason | Not started |

**Exit gate:** launch-city shops have enough real items for shoppers to scan.

### Phase 9: Full testing

**Goal:** prove the complete app works together.

| ID | Task | Needs | Done when | Status |
| --- | --- | --- | --- | --- |
| P9-01 | Run all ten journeys on all test phones | Phases 5 to 8 | All pass in English and Hindi | Not started |
| P9-02 | Repeat the full accuracy test on new products | Phases 5 and 6 | Every group meets NFR-04 | Not started |
| P9-03 | Repeat the check test | Phase 7 | Every check meets NFR-05 | Not started |
| P9-04 | Outside security test | Phases 5 to 8 | No high or critical problem remains | Not started |
| P9-05 | Load and failure tests | Phases 5 to 8 | Festival peak plus 50% meets NFR-01 and NFR-02 | Not started |
| P9-06 | Accessibility test | P9-01 | WCAG 2.2 AA checks pass, apart from the exception in NFR-09. The higher-contrast mode has no exceptions. User tests pass | Not started |
| P9-07 | Privacy and AI-label test | Phases 5 to 8 | NFR-06 to NFR-08 are proven with evidence | Not started |
| P9-08 | Private test of the full app with 100 invited people and real shops | P9-01 to P9-04, P9-07 | Main measures are recorded and major problems fixed | Not started |
| P9-09 | Final legal review | P9-07 | The lawyer approves in writing | Not started |

**Waiting for the phone.** Written and checked as far as Chrome can show. Try these on the virtual phone in P9-01, then on real phones:

- [ ] The keyboard does not cover the message field or Send (Major in the phase 1 review)
- [ ] No letters are cut off at 200% text, in English and Hindi (Major in the phase 1 review)
- [ ] Content does not run under the clock or the bottom bar
- [ ] Dragging the chart range or the before and after slider does not scroll the page
- [ ] A touch just above or below a slider still moves it, and an up or down swipe that starts on one scrolls the page
- [ ] A long message shows whole lines, and text wraps at 200%
- [ ] TalkBack can change the chart range and the slider
- [ ] A real loss of signal shows Try again, and a release build opens

**Exit gate:** all Must requirements pass. Every unfinished Should has a product owner's decision.

### Phase 10: Deployment preparation

**Goal:** make production safe to open.

| ID | Task | Needs | Done when | Status |
| --- | --- | --- | --- | --- |
| P10-01 | Build production from the same scripts as staging | P9-05 | Settings are compared and approved | Not started |
| P10-02 | Set up secrets, access and staff two-step sign-in | P10-01 | Access is reviewed by two people | Not started |
| P10-03 | Turn on backups and practise a restore | P10-01 | Data is restored within 1 hour | Not started |
| P10-04 | Set alerts, spending limits and on-call duty | P10-01 | Each alert has been tested | Not started |
| P10-05 | Write guides for common failures | P10-04 | Someone else follows each guide successfully | Not started |
| P10-06 | Practise gradual release and rollback | P10-01 | Rollback takes under 10 minutes | Not started |
| P10-07 | Prepare store pages, privacy forms and help pages | P9-09 | English and Hindi are approved | Not started |
| P10-08 | Submit to Google Play and the App Store | P10-07 | Both approve the app | Not started |
| P10-09 | Train support staff and partner shops | P9-08 | Practice cases are answered correctly | Not started |

**Exit gate:** product, engineering, legal and support each say yes.

### Phase 11: Launch

**Goal:** release the complete app to the public.

| ID | Task | Needs | Done when | Status |
| --- | --- | --- | --- | --- |
| P11-01 | Hold the final go or no-go meeting | Phase 10 | The decision is recorded | Not started |
| P11-02 | Deploy the backend and website | P11-01 | Health checks and journeys 1 to 10 pass in production | Not started |
| P11-03 | Release the complete app in both stores | P11-02 | Anyone in India can install it | Not started |
| P11-04 | Watch closely for 72 hours | P11-03 | No critical alert is open | Not started |
| P11-05 | Check costs, declines and reports each day for two weeks | P11-03 | Daily notes are recorded | Not started |
| P11-06 | Hold a launch review | P11-05 | Lessons and next steps are agreed | Not started |

**Exit gate:** the service is stable, within budget, and has no open critical problem.

### Phase 12: After launch

**Goal:** keep it accurate, safe and useful. These tasks repeat.

| ID | Task | How often | Done when | Status |
| --- | --- | --- | --- | --- |
| P12-01 | Run accuracy tests | Weekly, and before any model change | Results are recorded and drops are fixed | Not started |
| P12-02 | Review Reality Checks and wrong answers | Weekly | Each confirmed wrong `yes` has a fix | Not started |
| P12-03 | Review cost and income | Monthly | Limits and prices are adjusted | Not started |
| P12-04 | Update libraries and fix security problems | Monthly, or at once if critical | No known critical problem remains | Not started |
| P12-05 | Practise a restore | Every three months | It finishes within 1 hour | Not started |
| P12-06 | Review laws, consent text and access | Every three months | Changes are recorded | Not started |

## 4. Risks to watch

| Risk | Early sign | Phase | Action |
| --- | --- | --- | --- |
| A product group fails accuracy | Below 70% halfway through phase 2 | 2 | Try another method, or bring the choice to the product owner |
| Trademark conflict | Lawyer finds a similar mark | 0 | Choose another checked name before design starts |
| One slow phase delays the single launch | Phases 5 to 8 drift apart | 5 to 8 | Move people, or cut Should items |
| Too few shop items | Under half the target when phase 8 ends | 8 | Add items for shops in person |
| Cost is higher than planned | Above ₹10 a preview | 2, 9 | Use cheaper models or change prices |

## 5. Blockers

| Date | Task | Problem | Owner | Next step |
| --- | --- | --- | --- | --- |
| 30 Dec 2026 | P1-05 | Staging needs a Supabase project, and the free plan allows only two active ones | Product owner | Put off by the product owner until the application is built. Then say which Supabase account to use, or approve the paid plan |
| 30 Dec 2026 | P1-08 | Runs on a virtual Android phone and in a browser. Not yet run on an iPhone, which waits because Android comes first | Product owner | Install Xcode when iPhone work starts |

## 6. Decision log

| Date | Decision |
| --- | --- |
| 1 Jan 2027 | The product owner confirmed: sign-in codes have 8 digits, because Supabase can't stop after 5 wrong tries for one code |
| 1 Jan 2027 | Phase 3 starts before staging (P1-05) exists, on the local Supabase, as the product owner agreed. Phase 2 waits for the lawyer (P0-05) |
| 31 Dec 2026 | The virtual phone is not used while building, as in Haikya and Sambhal. It runs once, in phase 9 (P9-01), when the whole app is complete. Until then screens are tested in Chrome, and what only a phone can show is listed under phase 9 |
| 31 Dec 2026 | GitHub runs what Sambhal's does: the quick checks on every push, and from phase 3 a second job with the database and function tests against a local Supabase. Browser journeys stay on the Mac, before each push and at the end of a phase |
| 30 Dec 2026 | Staging on Supabase (P1-05), and the alerts that need it (P1-07), wait until the application is built. Until then everything runs on the local backend |
| 30 Dec 2026 | Android comes first. iPhone testing waits, so Xcode is not needed for now |
| 30 Dec 2026 | The product owner approved black glass, button groups and chart lines, and the building of pop-up questions and the before and after slider |
| 30 Dec 2026 | Icons come from Hugeicons Free (MIT licence), because its thin rounded lines match R2 and R4. Only the ones in use are copied in, as the full package is 88 MB |
| 30 Dec 2026 | Testing follows Sambhal: journeys are tested in Chrome while building, and three agents (code reviewer, manual QA, end-to-end tester) check every finished phase. The next phase waits until no Blocker or Major is open. The steps are in `CLAUDE.md` |
| 30 Dec 2026 | Pehlook follows Sambhal's approach: its folder layout, Supabase for sign-in, database and functions, and Cloudflare for the website and files. AWS, NestJS and Terraform are dropped |
| 29 Dec 2026 | Coding starts before the documents are signed off (P0-08). Changes to the name, logo or legal answers may mean some rework |
| 29 Dec 2026 | All 186 screen designs are approved for the app, website, shop dashboard and admin, on the product owner's condition that every screen is designed. Prices, legal text, photos and the Hindi check stay open |
| 28 Dec 2026 | The P-eye logo is approved. Its trademark is not yet checked |
| 28 Dec 2026 | People sign in with Google or a code sent by email. Phone codes are dropped. iPhones also offer Apple |
| 28 Dec 2026 | The app and website have a prices and plans page |
| 28 Dec 2026 | Hindi designs are made for the main screens only. The others follow them during development |
| 28 Dec 2026 | Paid previews never expire. Unused free monthly previews still do. Free and paid balances are kept apart, and free previews are used first |
| 28 Dec 2026 | Components never overlap and gaps are even, even where a reference image differs. Buttons in a group are always separate, with 8 gaps. This changes the "no variations" decision below |
| 28 Dec 2026 | Browsing screens use the Lilac set. Tasks, camera, chat, charts and all web pages use the Glass set |
| 28 Dec 2026 | The supplied designs are licensed for this use, as confirmed by the product owner |
| 28 Dec 2026 | Five low-contrast text colours stay exactly as designed, as an exception to NFR-09. They change only when a user turns on higher contrast |
| 28 Dec 2026 | The app, website and dashboards copy the five supplied designs exactly, with no variations |
| 27 Dec 2026 | All product groups and features launch together, with no staged versions |
| 27 Dec 2026 | The app is named Pehlook. The trademark is not yet checked |
| 27 Dec 2026 | Jachega was dropped because a competing service uses it |

## 7. Change log

| Date | Change |
| --- | --- |
| 1 Jan 2027 | End of phase 3: reviewed by the three agents. No Blocker and 4 Major: three fixed, and one that belongs to the sign-in service is described as a risk. All Minor ones that can be fixed now are. See the [report](reports/phase-3.md) |
| 1 Jan 2027 | P3-09: deletion and export. A photo goes with its previews, and an account with everything: one test fills every table that can belong to a person, deletes the account and searches the whole database, and another does it with real files. The sign-in service's own log held emails, and is cleared too. Exports are ZIP files for 7 days. Files that nothing needs are deleted by a timer, also those that a crash left. 43 database tests and 5 tests with real storage. **Left:** the real email sender (P1-02), the alert for a deletion older than 20 hours (P1-07), what happens to a shop whose only owner leaves (P8), deletion for a paused account, and the lawyer's answer on what must be kept |
| 1 Jan 2027 | P3-08: lists with a total, a budget and the Honest No (too expensive, already owned, doesn't fit), things people own with bills and warranties, and history of scans and previews. The answers have strict shapes in `packages/shared/src/answers.ts`, which the live tests check. 37 database tests and 6 live tests (the one for the list of previews runs alone, in `tests/load`, because workers in other tests would take its previews). **Left:** the repair warning, which needs repair facts about products; the words for the warnings (P4-05); shapes for the answers of earlier tasks |
| 1 Jan 2027 | P3-07: credits. Five free previews each month in India, paid ones that never expire, shop-paid ones by tag, and every preview without a picture given back. 1,000 requests at once took exactly the 305 credits there were, and another 1,000 mixed ones lost none. 32 database tests and 4 load tests (`tests/load`, part of `pnpm db:test`). Lists now have pages (`_shared/pages.ts`). **Left:** buying packs, refunds and shop plans (P8-08), credits from staff (P8-09), and an alert for the nightly comparison (P1-07) |
| 1 Jan 2027 | P3-06: preview queues and the job flow, with `POST /previews`, reading and cancelling. A worker was stopped at every step, and a real worker process was killed: nothing that was saved is made again. 35 database tests and 9 live tests. **Left:** the real picture maker and its checks (phase 2), the list of previews (P3-08), deleting one, and pictures left behind by a crash (P3-09), push messages, and `occasion` (P5-06) |
| 1 Jan 2027 | P3-05: scans by QR tag, barcode, photo and known link, public tag pages, and a person's own items with their facts. Only a tag or an exact barcode selects a product. Photos are read by recorded answers in tests, and by nothing outside them until a model is chosen (P2-06). 7 unit tests, 28 database tests and 13 live tests. **Left:** the real model (P2-06), image similarity (P2-03), and reading a shop's page from a link (P4-02) |
| 1 Jan 2027 | P1-04: GitHub runs the checks again, for the code and for the database, so its blocker is removed |
| 1 Jan 2027 | P3-04: private photo upload, with signed links that end after 10 minutes (sending) and 5 minutes (viewing). Location, phone details and hidden films are removed from JPEG, PNG, WebP and HEIC without changing the picture, its turn or its colours. The local Supabase storage stands in for R2. 16 cleaning tests, 17 database tests and 11 live tests. **Left:** the real bucket with its one-day rule for `new/` (P1-05), the hourly removal of expired photos and leftover files (P3-09), and the dark, blurred and cropped checks, which come with capture (P4-03) |
| 1 Jan 2027 | P3-03: consent for each purpose, with a record of every change. The database itself refuses a photo, preview or AI try without a live consent, and withdrawing cancels what is running. The consent text is a draft (`POLICY_VERSION`) until the lawyer approves it (P0-05) |
| 1 Jan 2027 | P3-02: sign-in with an email code in both languages, no passwords, sessions that end at once, the adult declaration, and `GET` and `PATCH /me`. 12 live security tests and 17 database tests |
| 1 Jan 2027 | P3-01: the 48 designed tables are a migration, closed to the apps, with 70 database tests (`pnpm db:test`) and a GitHub job for them. Corrected two gaps in the design: a phone scan or typed number could be saved as `confirmed`, which allows a wrong `yes`, and doors and corridors did not record how they were measured |
| 31 Dec 2026 | Reviewed phase 1 with the three agents and fixed what they found: see [the report](reports/phase-1.md). The virtual phone now waits for phase 9 |
| 30 Dec 2026 | P1-06: built the Lilac and Glass parts for the app and the R4 parts for the website, with one icon family, every state in UI/UX section 9.5, and a page showing them all (`/design/lilac`, `/design/glass` and `/design/camera` in the app, `/design` on the website). Checked in Chrome and on the virtual Android phone, which showed that charts did not redraw when the range moved; fixed. Added pop-up questions and the before and after slider. Rebuilt four reference screens (R1 home and calendar, R2 tasks and chat) and measured them against the pictures: every item starts within 2 units, apart from those moved by the spacing rules, which the test lists. This corrected several text sizes in the design doc. The test runs with `pnpm test:e2e`. Then added R1 detail and R2 call to that test, with flat colours checked on the Lilac calendar and detail screens. Rebuilt the R4 dashboard (`/design/dashboard` on the website, development only) and measured it once by hand: text within 2 units and colours within 3 per channel, except the small words on course cards, which are 14 like other labels and sit about 4 off. R3 is tilted in its picture, so it was compared by eye only (`/design/r3-chart`). R5 shows the same parts as R3 and R4, so it was not rebuilt. **Left:** real product pictures, and a check by someone else |
| 30 Dec 2026 | Ran the app on a virtual Android phone, where it reaches the local backend. Added journey tests in Chrome, a check on every commit, the three end-of-phase agents, and an Android script that builds only when something native changed |
| 30 Dec 2026 | Moved the code to Sambhal's layout: Supabase functions replace the NestJS API, the website is exported as plain files for Cloudflare, and shared code is in `packages/shared` and `packages/tokens`. Created the private GitHub repository. Updated the architecture, API, database, backend and frontend documents |
| 29 Dec 2026 | Started phase 1. Created the repository, a small API, the first design-system parts, a website and a phone app that both call the API, and automatic checks. TypeScript 5.9 and NestJS 11 are used because the lint and API-schema tools don't support newer versions yet |
| 29 Dec 2026 | Added the [phase 0 kit](phase-0-kit.md): interview questions, lawyer brief, costs behind each price, and sign-off list |
| 29 Dec 2026 | Checked the docs against the designs again and drew 8 more screens. Applied the last fixes to Join Picture, My Previews and five staff pages. Added endpoints for reading and deleting gift answers, a 7-day limit on keeping them, and shop opening hours, languages and what it sells |
| 28 Dec 2026 | Checked the designs against the PRD, API and database, and drew the 47 screens that were missing for the app, website, shop dashboard and admin. Added staff roles (reviewer, support, admin), their endpoints, and the `staff_members` and `app_settings` tables |
| 28 Dec 2026 | Drew 126 more screens in Stitch: the logo, brand opening, onboarding, login, account screens and landing page; loading, empty and error states; prices and plans; every feature that had no screen; the rest of the web pages; and 8 Hindi screens. Sign-in changed from a phone code to Google or an email code in the PRD, API, database and frontend design. Added the new routes to the frontend design. See [section 7.3](#73-screens-drawn-in-stitch) |
| 28 Dec 2026 | Created 16 detail screens in Stitch: welcome, photo consent, single space, single list, eight check pages, AI Guesses, Fabric to Finished, Price Breakdown and True Colour. Checked them and fixed faults on seven. See [section 7.3](#73-screens-drawn-in-stitch) |
| 28 Dec 2026 | Drew 13 more mobile screens and 2 web pages in Stitch, including guided photo, AR and Shopkeeper Mode. Changed the Vote Page so votes stay hidden until the visitor chooses (FR-08) |
| 28 Dec 2026 | Drew the rest of the UI/UX screen map in Stitch: 14 more mobile screens and 5 web pages. See [section 7.3](#73-screens-drawn-in-stitch) |
| 28 Dec 2026 | Separated every joined button group in the design and frontend docs |
| 28 Dec 2026 | Fixed both Stitch screens and removed all overlaps. Corrected `grad.sub` and added the spacing rule to the design doc. See [section 7.2](#72-stitch-fixes-and-spacing) |
| 28 Dec 2026 | Compared the Home and Checks test screens with R1 and R2. Style and colours are close, but neither passes on position. See [section 7.1](#71-stitch-test-screens-compared-with-the-references) |
| 28 Dec 2026 | Started test screens in [Stitch](https://stitch.google.com/projects/4943430436014831562): Home (Lilac) was generated, and Checks (Glass) was requested. Neither has been compared with the reference images yet |
| 28 Dec 2026 | Rewrote the design doc to match the five supplied designs |
| 27 Dec 2026 | Created the planning documents |

### 7.1 Stitch test screens compared with the references

**First check on 28 December 2026, before the fixes in section 7.2:** neither screen meets the 2-unit position mark in [UI/UX section 16.1](08-UI-UX-Design.md#161-match-with-the-images). This was an early check, not the formal test, because the screens use Pehlook content instead of the original text.

**Method:** screenshots of the Stitch canvas were scaled to 375 × 812 and placed beside the left screens of R1 and R2. Positions are accurate to about ±1 unit. The capture shifted labelled Stitch swatches by up to 9 per channel, so small colour differences can't be judged. The font was judged by eye.

| Part | Home (Lilac) against R1 | Checks (Glass) against R2 |
| --- | --- | --- |
| Overall layout and font | Match | Match |
| Main colours | No clear difference, allowing for the capture shift | No clear difference, except the inner panel below |
| Main sizes | Feature card and rows match | Closed rows and gaps match. The black row is 3 shorter |
| Signature parts | Bottom bar is in the right place | Joined search and alert buttons, and black glass, are present |
| Vertical position | Title 17 too high, chips 31, card and rows about 35 | Title 15 too high, first row 14, last row 39 |
| Frame | About 390 × 882 instead of 375 × 812 | The same, and the background gradient stops short, leaving a visible edge |

**To fix on Home**

- The title starts 13 units too far left, so it no longer lines up with the greeting.
- "More" icons use vertical dots, not horizontal. The one on the card has a dark outline instead of a pale one.
- The second figure is staggered by 36 units instead of 56, and the first divider runs the full height.
- The time sits beside its icon instead of below it.
- The saree row says "Rs 4,200" instead of using ₹.

**To fix on Checks**

- The progress ring is 41 wide instead of 50.
- The search icon and the ticks are smaller than in R2.
- The open row's inner panel is darker and greyer than R2.

**Found in the design doc:** `grad.sub` (`#E7DEEA` to `#F7E5E6`) seems to have been sampled from the shaded right side of R2. The unshaded part measures about `#F6F2FF` to `#FFEEED`. Stitch used the documented value, so this explains the darker panel. Corrected in the design doc on 28 December 2026.

### 7.2 Stitch fixes and spacing

Both screens were edited in Stitch and checked again from screenshots on 28 December 2026. No overlaps were found.

| Screen | Fixed |
| --- | --- |
| Home | The bottom bar has its own space, about 20 below the Induction Pan row. The arrow button no longer covers the sofa. "Today" is clear of the card edge. The card and rows have 12 gaps. The last chip runs to the screen edge. "More" icons, figures, title and ₹ are corrected |
| Checks | Search and bell are separate buttons, and the red dot is clear of the bell. Rows have 12 gaps. Sub-rows are evenly spaced with their icons in line. The ring, icons, inner panel colour and background are corrected |

**Position against the references:** before the spacing changes, the main parts were within about 2.5 units of R1 and R2. The spacing rule then moved some parts away from the images on purpose, so the position test in UI/UX section 16.1 needs to allow for it.

**Still open**

- Stitch's frame is about 390 × 884, not 375 × 812. Both screens now fill it. On a 375 × 812 phone, Home must scroll.
- The sofa photo has a very faint background box. Real products need cut-out pictures.

### 7.3 Screens drawn in Stitch

Designs for 186 screens, counting the logo board, are in [Stitch](https://stitch.google.com/projects/4943430436014831562). They cover UI/UX section 10 and the main screens in Frontend section 4. All were checked by eye from screenshots for overlaps and spacing. None have been measured against the reference images, apart from Home and Checks. Approved on 29 December 2026.

| Set | Screens |
| --- | --- |
| Lilac, mobile | Home, Product, Spaces, Lists, Reminders, Menu |
| Glass, mobile | Checks, Scan, Preview, Real Cost, Compare, Reality Check, Assistant, Family Verdict, Sign-in, Profile, Photo Guide Room, Photo Guide Person, AR View, Confirm Scan, New Preview, Match My Set, Credits, New Vote |
| Glass, mobile, Shopkeeper Mode | Shop Items, Shop Add Item, Shop QR Tag, Shop Insights, Shop Planner |
| Detail screens, Lilac | Space Detail, List Detail |
| Detail screens, Glass | Welcome, Photo Consent, Check Fit, Way Home, Open and Use, Works With Mine, Right Size, Parking Fit, Safe at Home, Quantity, AI Guesses, Fabric to Finished, Price Breakdown, True Colour |
| Glass, web | Shop Dashboard, Staff Tools, Website Home, QR Product Page, Vote Page, Gift Page, Invitation Page |
| States | Home Loading, Checks Loading, Home Empty, Lists Empty, Spaces Empty, Reminders Empty, Shop Items Empty, Making Preview, Preview Declined, Preview Failed, Photo Too Dark, Previews Paused, Out of Previews, Offline, Camera Off, No Match, Enter Code (wrong code), Link Expired (web) |
| Prices and plans | Prices, Shop Plans, Buy Pack, Purchase Done, My Shop Plan, Pricing Page (web), Dashboard Plan (web) |
| More features, Glass | Choose Match, Any Item, Offers, Honest No, Bill and Warranty, Measure Space, Layouts, Complete Outfit, Whole Occasion, Old Gold, People in the Room, Three Years Later, For You, My Data, Help, Shop Setup, Shop Stock |
| More features, Lilac | Search, Alerts |
| More web pages, Glass | How It Works, For Shops, Help, Dashboard Items, Dashboard Insights, Staff Shops, Staff Accuracy, Staff Costs |
| Brand | Logo board, Opening, Onboarding 1, Onboarding 2, Onboarding 3, Login, Email, Email Code, New Account, Welcome In, Signed Out, Account Deleted |
| Account, Glass | Settings, Feedback, Feedback Sent, Sign Out, Delete Account |
| Landing page | Landing Page (web), Landing Page (mobile web) |
| Settings and previews, Glass | Language, Notifications, Delete Photo, Copy Requested, Wall Preview, On Me Preview, Voice Assistant |
| Saved things and shops, Glass | My Previews, Scan History, My Things, Add Room, Route Home, New List, Preview History, Nearby Shops, Shop Page, Report Problem, Gift Request, Join Picture |
| Account states, Brand | Account Paused, Update Needed |
| Website | Privacy, Terms, Not Found, Shop Page, Accuracy, Vote Results, Gift Sent, Report Problem, Delete Account |
| Shop dashboard, web | Web Login, Tags, Messages, Settings, Add Item |
| Admin, web | Staff Login, Staff Report, Shop Review, People, Person, Data Requests, Credits, Feedback, Products, Prices, Activity Log, System |
| Added 29 December, Glass | Paste Link, Gift Answers, Picture Joined, Payment Failed, Shop Setup 2, Shop Waiting |
| Added 29 December, web | Dashboard Welcome, Admin Add Staff |
| Hindi | Home, Product, Scan, Preview, Checks, Check Fit, Sign-in, Prices |

**Fixed on the detail screens:** Works With Mine and List Detail (wrong pictures), Parking Fit, Open and Use, and Quantity (drawings not to scale), Right Size (wrapped line), Safe at Home (check boxes too faint).

**Fixed on the newer screens:** Search, Alerts, For You, My Data and Help (wrong content), Home (sofa depth), Home and Product in Hindi (title too tight), Any Item (wrong picture), nine screens with smaller button text, the onboarding titles (uneven height), and the landing page phone (blank).

**If Stitch previews are blank:** the designs are saved. Switch to another browser tab and back. If they stay blank, reload the page.

P1-01 was started early, before the documents are signed off in P0-08.

**Left for P1-01**

- Gold rate, making charge and tax on Price Breakdown are examples. The tax needs checking before launch.
- Every pack and plan price shows ₹00 until P0-04 sets them.
- Pack sizes (10, 30, 100), shop plan names (Starter, Regular, Busy), their preview limits (50, 200, 600), their phone limits and their features are examples to confirm.
- A native Hindi speaker needs to check the 8 Hindi screens.
- Figures, messages and accounts on the staff and admin pages are examples.
- Privacy and Terms are short drafts. A lawyer must write the real text (P0-05).
- Real product cut-outs and licensed photos. The current pictures and people are placeholders.
- The approved P-eye logo needs a trademark check, as part of P0-01.
- The shop dashboard also reuses the shopper's photo.

## 8. Weekly update template

```text
Week of:
Finished:       task IDs
In progress:    task IDs, and who
Blocked:        task ID, reason, help needed
Accuracy:       change by product group
Decisions:      needed or made
Next week:      task IDs
```

After each update, change the task's status, the counts in section 1 and the date at the top.
