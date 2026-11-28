# Project test report — 28 November 2026

**Status update — 29 November 2026:** All six defects below are fixed and retested. See the [fix and retest report](project-retest-2026-11-29.md). The original findings are retained here as audit history.

The main local workflows pass. The current version still has six confirmed defects. Fix the account isolation defect before release. Then fix the reservation sign-in flow, item error states, and the layout defects below.

This review covers the current working tree, including its existing uncommitted design and photo changes. No application source files were changed during the review.

## Confirmed defects

| Priority | Defect | Effect |
| --- | --- | --- |
| P1 | A delayed reservation response crosses an account change | Another student can see and retain the previous student's pickup passes and codes. |
| P2 | Reserve inserts the sign-in prompt outside the current view | A guest can press Reserve and see no clear way to continue. |
| P2 | An invalid encoded item link crashes the app | The page becomes blank. |
| P2 | An item API failure is shown as a removed item | The student gets the wrong explanation and no direct retry action. |
| P2 | Enlarged marketplace text breaks the mobile layout | Controls overlap, and category buttons extend outside the page. |
| P2 | The desktop header covers the sticky pass heading | The pass heading and part of its controls disappear while scrolling. |

### 1. P1: Keep reservation responses within their original account

Source: `frontend/src/Student.tsx:119`, `:142`, `:162`, and `:230`; `frontend/src/api.ts:83`.

Reproduction:

1. Give Asha at least one reservation.
2. Open the marketplace in a fresh browser context.
3. Delay Asha's `GET /me/reservations` response.
4. Change from Asha to Ravi while the response is pending.
5. Deliver Asha's response.
6. Open Find supplies.

Observed: Asha's three passes and pickup codes appeared under Ravi. The browser also wrote them to `astrashop.reservations.demo-ravi`. A later refresh did not remove those extra passes.

The session event changes `saved.current`, but it does not invalidate the pending operation. `save()` selects the storage key when the response arrives. The `checking` flag also prevents the new account from starting its own refresh while the old request is pending. The reservation write path has the same missing account guard.

Recommended change: capture the account and storage key when each operation starts. Reject a result if its account or session generation changed. Cancel old reads on a session change. Apply this rule to reservation creation, account refresh, and individual status refresh. Add a regression test that delays the response across an account change.

Evidence: `artifacts/project-audit-2026-11-28/edge-results.json` and `account-switch-pass-leak.png`. This reproduction used local demo accounts. The affected response and storage logic is also used by campus sign-in.

### 2. P2: Show the sign-in action where the guest can use it

Source: `frontend/src/Student.tsx:211` and `:323`.

Reproduction: use a guest session at 390 × 844 pixels. Scroll to the last product and press Reserve.

Observed: the viewport stayed at `scrollY = 5867`. The new account selector was at viewport `y = -5137`. Focus stayed on Reserve. The prompt exists in the DOM, but a sighted user sees no useful response near the action.

Recommended change: move focus to the new sign-in control and bring it into view. An inline prompt near the selected product is another suitable option. Keep the selected item so the student can complete the same reservation after sign-in.

Evidence: `edge-results.json` and `mobile-reserve-no-visible-login.png`.

### 3. P2: Handle an invalid item URL without a crash

Source: `frontend/src/Student.tsx:47`.

Reproduction: open `/#item/campus-shop/%E0%A4%A`.

Observed: `decodeURIComponent()` throws `URI malformed`, and the entire app becomes blank. The student component stays mounted on other screens, so an uncaught route error can affect the shared app shell.

Recommended change: catch decoding errors. Show an invalid-link state with a link to the catalog. Test malformed shop and item segments.

Evidence: `edge-results.json` and `malformed-item-link.png`.

### 4. P2: Separate an unavailable API from a missing item

Source: `frontend/src/Student.tsx:328`.

Reproduction: block `GET /shops/campus-shop/items`, then open an item detail link in a fresh browser context.

Observed: the page says “This item isn’t in the shop’s catalog any more.” It does not show the catalog connection error or a Retry button.

Recommended change: handle `catalog.error` before the missing-item branch. Show a connection message and a retry action. Show the removed-item message only after a successful catalog response.

Evidence: `edge-results.json` and `item-detail-api-outage.png`.

### 5. P2: Let marketplace controls adapt to larger text

Source: `frontend/src/styles.css:459`, `:473`, and `:697`.

Reproduction: use a 390-pixel viewport. Set the root font size to 200%. Confirm that the computed size is 32 pixels. Open the marketplace.

Observed: the document width grows to 515 pixels. The category row extends outside the content panel. Buying and Selling overlap. The account label is crowded by its selector. Storefront, guest admin, and credits pages stayed within 390 pixels under the same check.

Recommended change: let category controls wrap. Stack the account label and selector when their text does not fit. Let Buying and Selling use one column when needed. Verify both text enlargement and browser zoom after the fix.

This is a confirmed large-text usability defect. It is relevant to [WCAG 1.4.4, Resize Text](https://www.w3.org/WAI/WCAG22/Understanding/resize-text.html). This test used root text enlargement; it does not establish a full browser-zoom conformance result.

Evidence: `reflow-results.json` and `text-200-marketplace.png`.

### 6. P2: Place sticky passes below the shared header

Source: `frontend/src/styles.css:336`.

Reproduction: open the storefront at 1440 pixels with a pickup pass. Scroll down about 1100 pixels.

Observed: the header occupies viewport `y = 0–77`. The sticky pass panel starts at `y = 20`. Its heading occupies `y = 39–65`, completely behind the header.

Recommended change: set the sticky offset from the header height plus a gap. Check the heading, Refresh control, and focused elements during scrolling.

Evidence: `supplement-results.json` and `desktop-sticky-pass-obscured.png`.

## Verification results

| Check | Result |
| --- | --- |
| Backend default suite | 89 passed; 3 service tests skipped by this command |
| Real DynamoDB and Redis integration tests | All 3 passed, with no skips |
| Frontend tests | All 13 passed |
| TypeScript and production frontend build | Passed |
| CloudFormation/SAM templates | Both passed `cfn-lint` with the CI tool versions |
| Docker build and startup | Passed with fresh, separate test volumes |
| Docker stress test | 12 buyer/seller pairs; 2,110 requests; no failures |
| Dependency outage and recovery | All 5 phases passed |
| Automated accessibility | 36 page/state scans; zero reported violations |
| Default text size | No horizontal overflow in the 36 scanned states |
| Larger text | 3 guest pages fit; marketplace failed as described above |
| Images | All visible images in the scanned states loaded |
| Patch whitespace check | `git diff --check` passed |

There are 105 distinct backend and frontend tests in total, including the three service integration tests. All passed when their dependencies were available.

The stress run included retries, conflicting writes, private conversations, exchanges, invalid inputs, rate limits, stock races, and counter actions. Its 716 responses with status 429 were expected rate-limit results. Local latency was 12 ms at p50 and 423 ms at p95. These values describe this local run, not AWS performance.

The recovery checks covered Redis outage, Redis recovery, database outage, database recovery, and app restart. Unavailable dependencies produced failed readiness and retryable API responses. The services recovered without changes to the normal local app's data.

## User journeys checked

The browser checks covered these workflows:

- Shop search, course filters, no results, reset, student alternatives, and item details.
- Guest reservation prompt, student sign-in, reservation, hold limit, staff set-aside, pickup code check, collection, and student status refresh.
- Marketplace categories, title search, listing details, seller directory, seller pages, saved offers, profile forms, and inbox.
- Publishing, editing, closing, and reopening a listing.
- Buyer and seller messages, exchange confirmation from both accounts, and a buyer review.
- Profile creation, public comments, saving an offer, and removing a saved offer.
- Owner item creation, editing, removal from sale, photo upload, photo display, and photo removal.
- Staff restrictions, invite acceptance, and confirmed access removal.
- Platform shop creation, plan editing, and suspension.
- Listing reports, moderator removal, and removal from the public feed.
- Image credits, keyboard skip link, photo-upload focus, reduced-motion mode, and forced-colors rendering.

The broad browser pass used the lightweight API. Additional workflows used the freshly built Docker app with real DynamoDB Local and Redis. The desktop checks used widths of 1280 and 1440 pixels. Responsive checks used 992, 768, 390, and 320 pixels. The owner console was scanned at 1280, 390, and 320 pixels.

Some first-pass browser assertions used the wrong label, an incorrect photo URL prefix, or a default-dismissed confirmation dialog. These were test harness errors. The affected reservation, save/comment, photo, and staff actions were checked again with corrected selectors and explicit dialog acceptance. The final workflow results passed. Raw first-pass records remain in the evidence directory.

## Design and ease of access

Keep the current shared visual system. The storefront, marketplace, and console use consistent headings, controls, spacing, and colors. Prices, availability, pickup codes, and reservation states are easy to distinguish at the default text size. Photos have stable frames, and reference photos have a visible label. The checked primary controls have useful touch targets.

The main improvements should help users complete tasks:

1. Fix the six defects above.
2. Make account access and pickup passes easy to find from the storefront. A returning student currently reaches sign-in through a reservation prompt or another area.
3. Reduce the amount of mobile marketplace navigation above the offers. In the 390-pixel capture, the first card starts around 893 pixels down the page.
4. Add useful page titles and orientation after route changes. The title stays `Astrashop: campus supplies, reserved`. After keyboard navigation to Marketplace, focus stays on its header link, and the next Tab goes to For shops. Consider a focus target or a short announcement for the new main content. See [W3C focus order guidance](https://www.w3.org/WAI/WCAG22/Understanding/focus-order.html).

The accessibility scans included WCAG A/AA tags through 2.2 and axe best-practice rules. Keyboard checks confirmed that Skip to content moves focus to `main`. The photo upload label shows a visible focus outline. No automated contrast, label, landmark, or target-spacing violations were reported in those states. Small text links are not all 44 pixels high; target-size exceptions and spacing still need to be considered, as described in [W3C target size guidance](https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html).

## Evidence and limits

Generated logs, JSON results, scripts, and screenshots are in `artifacts/project-audit-2026-11-28/`. This directory is ignored by Git. The report is saved separately under `docs/reviews/`.

Key evidence files:

- `browser-results.json`: 36 scans, responsive geometry, image state, and broad workflow results.
- `edge-results.json`: account isolation, invalid link, API outage, and off-screen prompt reproductions.
- `supplement-results.json`: Docker workflow results and sticky-panel geometry.
- `final-checks.json`: successful photo and staff checks. Its initial text-size injection was blocked by CSP; use the separate reflow results for text enlargement.
- `reflow-results.json`: confirmed 32-pixel root text size, geometry, and the marketplace failure. No console errors occurred during this corrected check.
- `stress-current-report.json`, `stress.log`, `integration.log`, and `recovery-*.json`: service and reliability evidence.

Testing used Chromium and simulated screen sizes. Native Safari, Firefox, real phones, and a native screen reader were not tested. Cloud Cognito login, live Razorpay delivery, AWS infrastructure behavior, and production load were not exercised. The backend suites cover token validation and billing logic locally. This report does not claim full accessibility conformance.

The existing app on port 8080 and its application records were kept in place. Browser and stress records used a separate in-memory server and disposable Docker services. The integration tests used temporary tables and isolated Redis keys on the existing local services. Their tables were removed after the run. No cloud deployment or external account data was changed.
