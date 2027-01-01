# Phase 3 review

Reviewed from `a539c0d` to `276b4e6` on 1 January 2027 by `code-reviewer`, `manual-qa` and `e2e-tester`. No Blocker, 4 Major.

**Status: closed on 1 January 2027, for the parts that can be built now.** No Blocker is open. Three Major problems are fixed. The fourth belongs to the sign-in service and can't be fixed by us: it is described honestly in the [API design](../04-API-Design.md#2-sign-in-and-access), and the product owner should know of it. The tasks stay "In review" until a person has checked them.

Timing problems were first repeated with two connections at once, then fixed, and the same test passed.

## Major

| Found by | Problem | Fix | Proof |
| --- | --- | --- | --- |
| code-reviewer | An export that was given up after five tries kept its finished ZIP files until the account was deleted | Giving up deletes them | `privacy.test.sql` |
| code-reviewer | The shared shape of the preview list did not know two real states, so an app would refuse the whole page while a preview was being made | The real names | `load/previews_test.ts`, with a preview in every state |
| code-reviewer | A page of 100 said that there was nothing more, because the database API never gave 101 rows | It gives up to 1,000, and photos are read 100 at a time. **The hosted project needs the same setting** | `load/previews_test.ts`, with 101 scans and 200 photos |
| manual-qa | The renewal token just before the newest one still works, so a stolen one can be used beside its owner | Not ours to fix: Supabase does this on purpose, for a phone that lost the answer. The document promised more than is true and now names the risk | `renewal_test.ts` shows what really happens |

## Minor, fixed

| Problem | Proof |
| --- | --- |
| A preview that started while its photo was deleted stayed behind | `same_moment_test.ts` |
| Two pairs of actions could wait for each other for ever, until the database stopped one | `same_moment_test.ts` |
| A waiting export stayed open after the account was deleted | `privacy.test.sql` |
| Deleting an owned thing or a scan left a photo that nobody could find | `lists_test.ts`, `privacy.test.sql` |
| Local storage refused files above 15 MB, so large exports failed | `privacy_test.ts`, with files of 21 MB |
| A worker looked at a photo before it asked for consent again | `previews_test.ts` |
| Two things on one bill, deleted at once, left the bill | `same_moment_test.ts` |
| Broken tokens answered 500 | `careless_test.ts`, 18 kinds |
| An empty character or half an emoji in a text answered 500 | `careless_test.ts` |
| Dates such as the year 0 answered 500 | `careless_test.ts` |
| Repeating a request with the same key used up the limits | `careless_test.ts`, `privacy_test.ts`, `catalog_test.ts` |
| A list lost the shop's price after a later barcode scan | `lists.test.sql` |
| An outfit could have the same item twice, and took a credit for it | `preview_rules_test.ts` |

## Second look

`code-reviewer` and `manual-qa` looked at the fixes. The three Major fixes in the code are confirmed. They found these, all Minor, and most of them made by the fixes:

| Found by | Problem | Proof of the fix |
| --- | --- | --- |
| code-reviewer | Deleting a photo just as its preview ended could still wait for ever | `same_moment_test.ts` |
| code-reviewer | A preview that was starting could outlive the request to delete the account by 3 minutes | `same_moment_test.ts` |
| code-reviewer, manual-qa | Copies of one photo scan, sent at once, each read the photo without being counted | Each reading counts now. `catalog_test.ts` counts scans one after another; copies at the same moment need a slow reader, so they wait for P2-06 |
| manual-qa | Five more kinds of broken token answered 500 | `careless_test.ts` |
| manual-qa | The text about the renewal token made the risk sound smaller than it is | Written again |
| e2e-tester | Many large exports would wait for hours, because one call makes four files | It asks for the next call itself. `privacy_test.ts`, with six files |

These last fixes were not sent for a third look. Each has a test, except where the table says so.

`e2e-tester` added 17 tests: one that tries every address of the API as a stranger, as a child and with a broken token, and that fails when a new address is not listed; whole journeys from sign-in to a deleted account in English and Hindi; and declined, failed, paused and shop-paid previews.

## Left, and why

| Problem | Why |
| --- | --- |
| Signing in while the account is being deleted works, and then every screen says "Please sign in" | Needs words on a screen: phase 4, with sign-in |
| `PUT /me/devices/{deviceId}` and `POST /feedback` are in the API design, and no task has them | Push messages and the feedback screen come later. A task has to be added for each |
| Locally, a request without the app key is answered | The hosted gateway has to be tried on staging (P1-05) |
| Once, 2 of 120 quick requests got 503 from the local function server while other suites ran | Did not happen in three more runs. To be watched on staging |
| The schedules of the hourly clean-up and the nightly comparison of credits | What they run is tested. That they run on time is for the alerts (P1-07) |
| Real storage, email, pictures and hosted limits | The accounts do not exist yet |
| Each task's own "Left" notes | In the [progress document](../09-Progress.md) |
