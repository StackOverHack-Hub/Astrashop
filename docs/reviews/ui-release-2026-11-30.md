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

The frontend package uses the existing shop API, marketplace API, photo origin, and Cognito client. Publication and public-site verification are pending. No production application records were changed during testing.

A full campus sign-in and an authenticated reservation still require a real campus account. Local feature checks use disposable demo accounts.
