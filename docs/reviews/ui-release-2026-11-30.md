# UI release checks — 30 November 2026

The four accessibility regressions from PR #2 are fixed. The release uses the existing AWS APIs and Cognito client. The backend has no changes since the current AWS release.

## Changes

- Give the featured product image link a clear accessible name.
- Keep native, labeled stock forms. Remove the invalid table roles.
- Increase text contrast for the accent button hover state and sidebar text.
- Give marketplace views a main heading. Use offer headings that fit each section.
- Keep the existing visual sizes for headings whose HTML levels changed.

The counter note has a contrast ratio of 5.34:1. The sidebar label has a ratio of 4.87:1. The accent button hover text has a ratio of 4.86:1. Each exceeds the 4.5:1 requirement for normal text.

## Verification

- All 19 client tests passed.
- All six [CI jobs](https://github.com/StackOverHack-Hub/Astrashop/actions/runs/46444512562) passed for the released source commit, including real-service integration and container stress tests.
- All 89 local backend tests passed. Three tests that require local services were skipped.
- All ten existing browser regression groups passed, including account isolation, sign-in focus, item error recovery, and large text layout.
- All 12 feature workflow groups passed against the disposable local API.
- All 42 accessibility scans passed with no axe violations. Checks include 320 px, 390 px, and 1440 px layouts, guest and member views, editors, detail pages, the counter, and the accent hover state.
- The TypeScript check and production build passed with the current AWS API and Cognito settings.
- The public catalog, shop list, and marketplace API returned HTTP 200. Each allowed the exact production frontend origin.

The feature checks cover reservations, set-aside and collection, hold limits, shelf recount, catalog editing, photo upload and removal, saved offers, comments, private messages, exchange confirmation, buyer reviews, profiles, listings, staff invites, access removal, shop plans, suspension, and moderation.

The local browser evidence is under the ignored `artifacts/ui-release-2026-11-30/` folder. The scan harness waits for the active view to finish loading before it checks headings. It excludes the hidden student view when it counts visible main headings.

## AWS release

Target: Amplify app `d122punxfnd0ue`, branch `main`, in `ap-southeast-2`.

Amplify job `2` reached `SUCCEED` on 30 November 2026 at 20:52 IST. The released source is `aa7de7f9daf905d99b03a8f5e3119bbb3534ed55`. The [public site](https://main.d122punxfnd0ue.amplifyapp.com/) now shows the new interface.

CloudShell rebuilt the pinned commit. The HTML, main JavaScript, and CSS matched the locally tested files before upload. Fresh HTTP requests then confirmed the same hashes on the public site:

- JavaScript: `/assets/index-CpN9CeCk.js`.
- CSS: `/assets/index-EzxgeI4L.css`.
- Admin and credits chunks, plus a reference product photo, returned HTTP 200.

Live browser checks passed for catalog search, item details, the marketplace, the guest saved-offers gate, staff sign-in protection, and image credits. A guest reservation focused the campus sign-in control. It opened the real Cognito sign-in page with the correct client, callback, and S256 PKCE method. No browser errors were recorded.

Public API routes returned HTTP 200. Private reservation and inbox routes returned HTTP 401 without a token. Each response allowed the exact production origin. CSP, HSTS, and `nosniff` headers remained present.

The release uses the existing shop API, marketplace API, photo origin, and Cognito client. No production application records were changed during testing. The full live verification record is in `artifacts/ui-release-2026-11-30/live-verification.json`.

A full campus sign-in and an authenticated reservation still require a real campus account. Local feature checks use disposable demo accounts.
