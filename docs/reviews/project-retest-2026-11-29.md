# Fix and retest report — 29 November 2026

All six defects from the 28 November audit are fixed and verified. The local app on port 8080 now uses the tested Docker build. Its existing data volumes were kept.

## Fixes

| Audit defect | Change | Verification |
| --- | --- | --- |
| Pickup codes crossed an account change | Reservation reads and writes use a fixed account scope. An account change cancels pending requests and resets the operation locks. Late results cannot update the new account's state or cache. Retries retain the original account. | Delayed account reads, individual status reads, pending writes, response decoding, account changes during retry, and cancellation after switching back all pass. |
| Sign-in prompt appeared outside the viewport | Reserve moves focus to the sign-in control and brings the prompt into view. Repeated Reserve actions do the same. Demo sign-in returns focus to the selected product's Reserve button. | The prompt and focus remain visible below the mobile header. Repeated actions and return focus pass. |
| Invalid item links blanked the app | Route decoding catches invalid input and shows an invalid-link page with a catalog link. | Invalid shop encoding, invalid item encoding, and an incomplete route keep the app usable. No page errors occur. |
| API outage looked like a removed item | Item details show a connection error and a Retry item button before checking whether an item is missing. | A blocked catalog request shows the correct error. Removing the block and pressing Retry loads the item. |
| Larger marketplace text broke the layout | Category controls wrap. Search and account controls adapt to available space. Buying and Selling can use one column. Long titles can wrap inside the page. | All 16 width/text-size combinations pass: 320, 390, 768, and 1440 pixels at 100%, 125%, 150%, and 200% root text size. |
| Header covered the sticky pickup-pass heading | The app measures the header with `ResizeObserver`. Sticky passes and scroll targets use that height plus a gap. | Pass headings stay below the header at normal and enlarged text sizes. |

The privacy fix also resets the shop console when its account changes. An obsolete request cannot lock the new account's counter. This case has a browser regression test.

Old reservation arrays did not record response ownership. The app now discards those unscoped caches. It saves new caches with a version and account identifier. Existing server reservations are retained. The account endpoint reloads recent passes when the student connects and signs in.

## Results

| Check | Final result |
| --- | --- |
| Backend tests with in-memory and HTTP coverage | 89 passed |
| Real DynamoDB and Redis integration tests | 3 passed; no skips |
| Frontend tests | 19 passed, including 6 new account isolation tests |
| Total distinct unit and integration tests | **111 passed** |
| Browser regression groups | **10 passed** on the lightweight preview and final Docker build |
| Main browser workflow groups | **12 verified** on the final Docker build |
| Additional Docker workflows | All 6 passed: handover, profile/save/comment, photos, staff invitations, platform shops, and moderation |
| Accessibility scans | **37 states; zero reported violations** |
| Default-size responsive layouts | No horizontal overflow in the scanned states |
| Enlarged marketplace text | All 16 width/text-size combinations fit |
| TypeScript and production build | Passed locally and in Docker |
| CloudFormation/SAM templates | Both passed `cfn-lint` |
| Workflow YAML and Python syntax | Parsed successfully |
| Docker stress test | **1,965 requests; no failures** |
| Dependency outage and recovery | **All 5 phases passed** |
| Patch whitespace check | Passed |

The default backend command skips its three service tests when no service addresses are set. Those tests were run separately against DynamoDB Local and Redis, and all three passed.

The stress run used 12 buyer/seller pairs. It covered conflicting writes, retries, invalid inputs, private conversations, exchanges, reviews, stock races, and counter actions. Its 526 responses with status 429 were expected rate-limit results. The run took 106.3 seconds. Local latency was 186 ms at p50 and 1852 ms at p95 while other local checks were running. These figures are local measurements, not AWS performance results.

Recovery checks covered Redis outage, Redis recovery, database outage, database recovery, and app restart. Each phase passed. Tests used disposable services or temporary integration tables and isolated keys.

## End-to-end coverage

The final build was checked for these tasks:

- Search supplies, filter by course, clear a search, open an item, and find related student offers.
- Sign in from Reserve, make a reservation, reach the hold limit, set an item aside, check its pickup code, collect it, and refresh the student pass.
- Search and filter marketplace offers, open a listing, save it, add a public comment, and remove it from saved offers.
- Publish, edit, close, and reopen a listing.
- Send and refresh buyer/seller messages, confirm completion from both accounts, and publish a buyer review.
- Open seller pages, profiles, saved offers, inbox, and image credits.
- Create and edit a shop item, remove it from sale, upload a photo, display the upload, and remove it.
- Accept a staff invitation, open the counter, and remove that person's access.
- Create a shop, change its plan, suspend it, report a listing, and remove it through moderation.
- Use keyboard focus, Skip to content, mobile controls, enlarged text, and sticky pickup passes.

Main layout checks used widths of 320, 390, 768, 992, 1280, and 1440 pixels as applicable. The accessibility scans covered the storefront, item page, marketplace, listing details, conversation, account pages, owner sections, staff counter, moderation, platform shops, and credits.

The first production conversation check refreshed the buyer before the seller's write had finished. The check was corrected to wait for the sender's confirmed message and each completion write. The focused production retest passed messaging, both completion actions, the buyer review, and the conversation accessibility scan. The initial result and successful retest remain in the evidence files.

## Regression checks and CI

`frontend/test/shop-client.test.mjs` adds six client tests for account-bound reads, decoding, retries, cancellation, and successful same-account retry behavior.

`scripts/test-ui-regressions.py` checks the six fixes through the browser. It also checks cache cleanup, individual status reads, pending writes, and the shop account-change case. It accepts `--url`, `--output`, and an optional browser executable path. These checks use local demo accounts and intercepted race responses. They do not create server records.

The new `browser-regressions` CI job installs Playwright, starts the lightweight API and frontend, runs the browser checks, and uploads results and server logs. The workflow was parsed locally. The GitHub-hosted job has not been run in this session.

## Evidence and scope

Generated evidence is in `artifacts/project-retest-2026-11-29/`, which is ignored by Git.

- `summary.json`: consolidated final results.
- `production/regressions/results.json`: the ten regression groups and text-size geometry.
- `production/browser-results.json`: the broad production browser pass and 36 accessibility scans.
- `production/conversation-retest.json`: the corrected exchange test and the 37th accessibility scan.
- `production/supplement-results.json`: photo, invite, platform, moderation, and handover results.
- `stress-report.json`, `stress.log`, `integration.log`, and `recovery-*.json`: service and recovery results.
- Screenshots show the visible sign-in prompt, error pages, account isolation, normal layouts, enlarged text, and sticky passes.

Testing used Chromium with simulated screen sizes. Native Safari, Firefox, real devices, and a native screen reader were not tested. Root text enlargement was tested; this does not establish a full browser-zoom conformance result. Live Cognito, Razorpay delivery, and AWS infrastructure were not exercised. The backend tests cover token validation and billing logic locally. No cloud deployment was made.

Application edits from earlier work were preserved. The fixes add no application runtime dependencies.
