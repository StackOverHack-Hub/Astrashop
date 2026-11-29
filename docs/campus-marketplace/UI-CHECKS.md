# Responsive UI checks

Date: 26 November 2026. Target: the local Docker app at `http://localhost:8080`.

## Changes

Buying and Selling now have separate navigation buttons, clear selected states, and descriptions on desktop. Buying contains Browse, Sellers, and Saved offers. Selling contains My listings and the Post a listing action. The inbox labels each conversation with the student's buying or selling role. Listing status badges distinguish active offers from completed exchanges.

Inbox and My profile use a shared account navigation bar. This bar stays the same after a refresh and when opened from either area. Each main page has its own hash URL. Navigation returns the page to the top.

All pages use the same type, controls, panel borders, card spacing, and section headings. Missing seller and listing pages now use the same error panel treatment. The Programme label keeps Optional on the same line. Listing category badges keep their natural width.

At 320 CSS pixels, Reserve another overlapped the supplies price. A narrow-screen rule now puts the price and button on separate rows. At 390 and 1440 pixels, they keep the compact row with a 16-pixel gap.

## Browser coverage

Checks used Chrome with viewport overrides of 1440 × 900 and 390 × 844. Further checks used 320 × 800. The final card regression check at 390 pixels used a height of 900 pixels. The browser returned to its normal viewport after testing.

Each row below was checked at both 1440 and 390 CSS pixels. Checks included visible layout, heading hierarchy, control spacing, navigation, and horizontal overflow.

| Page or flow | States checked |
| --- | --- |
| Buying | Guest and signed-in browse; all categories; title search; results; empty results; Clear |
| Seller directory | Seller cards and links to public profiles |
| Public seller | Profile with reviews; profile without reviews; active offers |
| Listing details | Item, service, favor, and completed item; public questions and seller reply |
| Listing actions | Contact seller form and report form |
| Saved offers | Populated list and empty list |
| Selling | Active listings; active and completed listings; status and edit actions |
| Listing editor | New item, service, and favor; existing service; completed item |
| Profile | Create and edit; profile prerequisite before publishing |
| Inbox | Empty and populated; buying and selling role labels |
| Conversation | Buyer and seller; pending exchange; completed exchange; review form and published review |
| Sign-in gates | Guest Selling, Saved offers, Inbox, and My profile |
| Missing records | Listing unavailable and Seller unavailable panels with retry controls |
| Find supplies | Catalog, search, empty search, and reservation action |
| Pickup passes | Reserved, set aside, and collected |
| Shop counter | Locked and unlocked; pickups, shelf count, and pilot numbers |

The 320-pixel checks covered Buying, the seller directory, service details, Saved offers, Selling, the new listing form, profile editing, a seller conversation, supplies, and the unlocked counter. No horizontal viewport overflow or off-screen primary controls remained in these checks. The supplies price and reservation button were also checked for overlap, since a viewport overflow check alone did not detect the original problem.

There were 118 recorded browser observations: 56 at 1440 pixels, 48 at 390 pixels, 13 at 320 pixels, and one at the restored normal desktop width. These include repeated observations after fixes.

## Navigation and local behavior

- Selling kept its selected state and content after reload.
- Back and Forward restored the previous marketplace page.
- Contact seller opened the resulting conversation in Inbox.
- Inbox and My profile kept the same navigation when opened from Buying or Selling and after reload.
- Switching pages returned the scroll position to the top.
- Local buyer and seller messages, completed exchanges, reviews, and saved offers remained available after the application image changed.
- The final preview interruption came from a clean stop of all three runtime containers. The stack was started again. The final browser reload showed Buying and its offers without an error notice.

These were local Chrome checks with sample accounts and stock. They did not test physical mobile devices, other browser engines, hosted Cognito pages, or an AWS deployment. The report form was inspected without submitting a report.

## Build checks

The final TypeScript check, production frontend build, and all seven client tests passed. The local Docker image was rebuilt and started with Compose health checks. Backend behavior was unchanged by this UI refinement. See [stress test results](STRESS-TEST.md) for the earlier concurrent buyer and seller checks.

## Creative design verification — 28 November 2026

The Campus supply club design was checked in the in-app browser against the local Docker stack. Desktop checks used 1440 CSS pixels. Mobile checks used 390 pixels, with further checks at 320 pixels. The tight catalog layout was checked at 992 and 1024 pixels. The browser returned to its normal size after testing.

| Area | Coverage |
| --- | --- |
| Storefront | Welcome panel, both main links, search, course filters, catalog, empty search, and empty passes |
| Product cards | Local illustrations, prices, stock, and Reserve another at desktop, phone, and tablet widths |
| Shop item | Item details, pickup facts, sticky mobile action, successful reservation, and pickup pass |
| Marketplace | Buying and Selling states, guest sign-in panel, saved offers, seller directory, and public seller profile |
| Listing | Category artwork, service details, public comments, and listing form |
| Account | Profile editor, inbox roles, and a completed seller conversation |
| Shop console | Counter, catalog, staff, activity, moderation, and platform Shops pages at desktop and mobile widths |

The browser checks found a narrow price cell beside Reserve another near the tablet breakpoint. Prices and buttons now share a flex row that can wrap. The final checks confirmed that both fit at 992, 390, and 320 pixels. The button moves below the price when there is not enough room. Stock text stays below the action row. No horizontal page overflow remained in those checks.

The final mobile marketplace uses a shorter header and compact filters. The Buying state keeps a solid blue background while navigation changes. The storefront no longer fades each time a student returns to it.

Two local sample items were reserved through the UI. Their pickup passes appeared with the correct item and code. No real payment was made. Existing local messages and reviews remained available.

Key text color pairs were measured at 5.37:1 or higher. White on the action blue measures 6.76:1. Muted text on white measures 5.87:1. Keyboard focus remains visible, and the decorative artwork is hidden from assistive technology.

Local dependencies timed out during the last checks. Restarting only Astrashop's app, DynamoDB Local, and Redis restored readiness. The final storefront loaded all 12 items without an error notice. All data volumes were kept.

The production frontend build and all eight client tests passed. The Docker image includes the final layout. Backend code and cloud resources were unchanged by this design work.

## Professional design continuity — 28 November 2026

The final design was checked in the in-app browser at 1280, 390, and 320 CSS pixels. Catalog controls were also checked at 992 pixels. The browser returned to its normal viewport after testing.

The storefront, marketplace, and shop console share the same page-header component. At 1280 pixels, their main titles use the same 42.24-pixel type size. At 390 pixels, they use 30.4 pixels. The shared navigation bar is 77 pixels high on desktop and about 106 pixels high on phones.

| Area | Checks |
| --- | --- |
| Storefront | Shared header, catalog link, search, product cards, empty passes, and item details |
| Marketplace | Buying, guest and member Selling, saved offers, sellers, and public seller profile |
| Focused views | Listing details, contact form, listing editor, profile editor, inbox, and conversation |
| Shop console | Catalog on desktop and mobile; counter, staff, and activity on mobile; moderation and platform Shops at narrow widths |
| Price layout | Full price and Reserve another button fit at 320 and 992 pixels |
| Account control | The counter shows one local account selector in the page header |

The sticky navigation revealed an old scroll position when changing areas. Main route changes now start at the top. Contact forms, listing editors, and conversations also start at the top. A browser check confirmed `scrollY: 0` for these transitions.

Back from the marketplace to the catalog link now restores the catalog below the sticky header. At 390 pixels, the catalog heading starts about 128 pixels from the top, below the 106-pixel navigation bar. Forward returns to the marketplace at the top.

The keyboard skip link was checked above the sticky header. Enter moved focus to `main` without changing the hash. No horizontal overflow remained in the final recorded page checks.

Text contrast checks measured 6.92:1 for white on blue, 8.96:1 for the selected blue text on its pale background, 5.93:1 for muted text on white, and 13.15:1 for body text on the page background. The production build and all eight client tests passed. The preview stays local.

## Product photo checks — 28 November 2026

The local Docker build was checked in the in-app browser at 1280, 992, 390, and 320 CSS pixels. The viewport override was cleared after testing.

| Area | Evidence |
| --- | --- |
| Store catalog | Real reference photos replace all current sample placeholders. Frames keep a 4:3 ratio. Prices and reservation controls fit at 992 pixels. |
| Shop details | The calculator stays fully visible with `object-fit: contain`. The 320-pixel page has no horizontal overflow. The pickup action remains available. |
| Marketplace | All three reference photos load on mobile. At 390 pixels, each image is 356 × 267 pixels. Card headings use the same 18.4-pixel size as shop cards. |
| Offer details | The photo and details use two columns on desktop and one column on mobile. Contact, save, and report actions fit. |
| Admin catalog | Thumbnails are 56 × 42 pixels on desktop and mobile. An inherited flex rule that enlarged them was fixed. The mobile editor preview is 192 × 144 pixels. |
| Credits | All 12 small photo copies load. Source and license links are present. An inherited panel margin was removed; the desktop columns now start at the same height. The page fits at 320 pixels. |
| Image failure | Paper photo URLs were blocked temporarily through browser developer controls. The frame stayed the same size and showed “Photo unavailable,” with no broken image remaining. Blocking and cache overrides were removed, then normal loading was restored. |

All final recorded layouts had no horizontal overflow. No console errors were recorded at the end of the checks. Guest mode was restored. No catalog values or offers were changed by these checks.

All 13 client tests passed. The five photo tests cover responsive JPEG dimensions and attribution, the full sample catalog mapping, upload priority, reference disclosure with local sources, and unknown-name behavior. The production frontend build passed through the Docker rebuild. Backend behavior was outside this visual change.
