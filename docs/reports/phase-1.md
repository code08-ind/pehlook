# Phase 1 review

Reviewed from `cda854e` to `9d62ac9` on 30 and 31 December 2026 by `code-reviewer`, `manual-qa` and `e2e-tester`. No Blocker, 5 Major.

**Status: closed on 31 December 2026, for the parts that can be built now.** No Blocker or Major is open. Two Major fixes, the Android keyboard and 200% text, wait for the phone in phase 9 and are not yet proven. `pnpm check` and all 158 browser tests pass.

## Major

| Found by | Problem | Fix | Proof |
| --- | --- | --- | --- |
| code-reviewer | An unexpected error in a function was logged with its message, which can repeat what a person sent | Only the kind of error, its code and where it happened are logged | `http_logs_test.ts` |
| code-reviewer, manual-qa | Home stayed on "Checking the service" when the server never answered or the browser was offline | Every call stops after 5 seconds. The app tries once more, then shows Try again. The website asks once, then shows it too | `api.failure.test.ts`, `fixes.spec.ts` |
| manual-qa | The Android keyboard covered the message field and Send | `Screen` keeps its content above the keyboard | Waits for the phone, in phase 9 |
| manual-qa | Letters were cut off at 200% text on Android | The font's own line height is used when text is enlarged | Waits for the phone, in phase 9 |
| e2e-tester | Turbo reused old builds after a change in a shared package | Every task now depends on the packages it uses | A changed shared file changes the fingerprint of every app and website task |

## Minor, fixed

| Problem | Proof |
| --- | --- |
| Invalid JSON answered 500, and a method named `toString` was accepted | `http_logs_test.ts` |
| `limitByTrust` said yes for a label it did not know | `trust.test.ts` |
| Lint missed raw colours, raw text and outside code in the checks | Each example from the review was tried and refused |
| One raw colour and one named colour in the website's styles | `styles.test.ts` |
| The picture test skipped its exceptions | Each exception now has an expected position |
| The release guards were not tested, and the release listed all its pages at `/_sitemap` | `release/guards.spec.ts` |
| A release could be built with old app settings from Metro's cache | Release builds start clean |
| Unused storage permissions on Android | Read from the built app on 31 December: neither is there |
| Sliders and the drop-down ignored the keyboard, and the website's slider ignored Home and End | `fixes.spec.ts`, `states.test.tsx` |
| Unknown addresses showed English default pages | `opening.spec.ts`, `release/guards.spec.ts` |
| Example words stayed grey in higher contrast | `states.spec.ts` |
| Every card title was a first-level heading | `fixes.spec.ts` |
| The picture covered a figure on a narrow card | `fixes.spec.ts` |
| Pop-ups faded with reduced motion on, and screen readers could not resize the chart range | By reading the code. Not tried with a screen reader |
| Content ran under the clock and the bottom bar, dragging the range scrolled the page, a long message left half a line, and text was cut short at 200% | Waits for the phone, in phase 9 |
| The website gallery kept its right column at 1,024 wide | Not tested: the page exists only in development |
| A test failed by chance when a random ID held `123` | The test uses a word an ID cannot hold |

## Second look, 31 December

`code-reviewer` read the fixes and `manual-qa` tried them in Chrome. Three of the five Major fixes are confirmed. The keyboard and the 200% text wait for the phone.

| Severity | Found by | Problem | Proof of the fix |
| --- | --- | --- | --- |
| Major | manual-qa | In a browser, swiping up or down from one of the app's sliders did not scroll the page. The gesture library drops this setting after each change, so the gesture now carries it itself | `fixes.spec.ts`, with a finger |
| Minor | manual-qa | The app's sliders reacted only on the thin bar in a browser | `fixes.spec.ts`, with a finger |
| Minor | manual-qa | The website had no Try again | `opening.spec.ts` |
| Minor | manual-qa | The pink answer above a narrow website chart did not hold its figure | `service.spec.ts` |
| Minor | manual-qa | Links that look like buttons were underlined | `opening.spec.ts` |
| Minor | code-reviewer | Lint missed words inside conditions and templates | `rules/lint.spec.ts` |
| Minor | code-reviewer | No test proved that the app asks a second time | `fixes.spec.ts` counts the calls |
| Minor | e2e-tester | A mouse click on an app slider left the keyboard outline | `fixes.spec.ts` |
| Minor | e2e-tester | Turbo did not know that the browser tests use the shared words | `e2e` now depends on `@pehlook/shared` |

`e2e-tester` confirmed the Turbo fix by comparing fingerprints, ran the browser tests three more times without a chance failure, and added 37 tests, among them the lint rules (`rules/lint.spec.ts`).

## Left, and why

| Problem | Why |
| --- | --- |
| A release without a backend address points at this computer | There is no real address before staging (P1-05). Do it there |
| Browser tests do not run on GitHub | The owner decided on 31 December 2026 to do as Sambhal does: they stay on the Mac. GitHub runs the quick checks now, and the database and function tests against a local Supabase from phase 3 |
| The design pages' code is inside the Android release, though it cannot be opened | Harmless, only size |
| `VIBRATE` permission is unused | A normal permission that asks nothing of the person |

## Not covered

iPhone, a release build on a phone, TalkBack, a real loss of signal, and the website's development pages in a browser test.
