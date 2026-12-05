# Website asset and route audit

**Audit scope:** static HTML routes, published build allowlist, navigation references, page-level script dependencies, and known JSON fallbacks  
**Baseline:** master after gallery UX PR #155 (5 December 2026)  
**Issue:** #136 — Audit and retire obsolete website pages, scripts and JSON safely

## Audit rules

- A file is not obsolete merely because it is old, absent from the visible navigation, or related to a completed event.
- A route is retained if it is linked from a current navigation/page, explicitly included in the Pages build, referenced by automated tests, used by an admin workflow, or may still be reached from saved QR codes, WhatsApp links, bookmarks, or external pages.
- Runtime fallbacks, migration inputs, test fixtures, and historical records are separate categories. Do not remove one because another is now the primary source.
- This first pass is inventory-only. No HTML, JavaScript, CSS, image, JSON, Firestore record, or production route is deleted.

## Published HTML route inventory

The Pages allowlist is maintained in `scripts/build-pages.mjs`. Route and page tests are in `tests/integration/pages.integration.test.js` and `tests/ui/`.

| Route | Classification | Evidence and dependency | Decision |
|---|---|---|---|
| `index.html` | Active public — temple home | Root entry; links to `2026.html`; loads `js/temple-home.js` and shared components | Retain |
| `2026.html` | Active public — Chaturmas hub | Linked from temple home; loads `js/muni-showcase.js`; Chaturmas navigation | Retain |
| `dainik-karyakram.html` | Active public — Chaturmas programme | Linked from Chaturmas navigation; loads `js/program.js` | Retain |
| `kalash.html` | Active public — Chaturmas kalash | Linked from Chaturmas navigation; loads daily data and `js/kalash.js` | Retain |
| `gallery.html` | Active public — Chaturmas gallery | Linked from Chaturmas navigation; loads `data/gallery.json` through `js/gallery.js` | Retain; distinct from temple gallery |
| `team.html` | Active public — Chaturmas team | Linked from Chaturmas navigation; loads team and shared daily-data scripts | Retain |
| `temple-gallery.html` | Active public — temple gallery | Linked from `components/temple-navbar.html`; Firestore-first with static JSON fallback | Retain; distinct from Chaturmas gallery |
| `pratibha-samman.html` | Event public route / historical | Included in Pages build and route integration tests; uses `js/pratibha-samman.js` | Retain pending review of event closure, QR links and historical access |
| `october-event-registration.html` | Event public route / historical | Included in build and integration tests; food/lodging workflow has UI tests and server callables | Retain pending review of event closure, QR links and records |
| `booth-registration.html` | Event public registration | Included in build, integration and Playwright tests; depends on booth config and callable backend | Retain; do not infer obsolescence from event dates alone |
| `404.html` | Error route | Explicit Pages build entry | Retain |
| `admin-7x9p2.html` | Admin-only — Kshamawani | Protected admin page; references `data/kshamawani-2026.json`; unit tests require this route and its backend | Retain; public registration/coordinator routes are separately retired |
| `booth-admin-2026.html` | Admin-only — booth | Explicit build entry and booth Playwright coverage | Retain |
| `pratibha-admin-4f7c9a.html` | Admin-only — Pratibha Samman | Explicit build entry; loads admin and print-record scripts | Retain pending direct admin-workflow and external-link review |
| `food-admin-a7f3c9d2e4b6815f.html` | Admin-only — food coupons | Explicit build entry; shared October admin script; admin Playwright coverage | Retain |
| `stay-admin-b8e1f6a4c9d2730a.html` | Admin-only — lodging | Explicit build entry; shared October admin script; admin Playwright coverage | Retain |
| `admin-8f3c2a91d6b74e05.html` | Admin-only — temple Content Studio | Current Firestore-backed temple admin route; structured editor and authenticated callables | Retain |

### Confirmed retired Kshamawani routes

- `registration.html` and `coordinator-7x9p2.html` are intentionally absent.
- `tests/unit/kshamawani-data.test.js`, `tests/unit/kshamawani-firebase.test.js`, and `tests/integration/pages.integration.test.js` explicitly assert these routes remain retired.
- The protected `admin-7x9p2.html` route and registration records remain in use by admin tooling. Do not remove them as part of public-route retirement.

### Orphaned Chowka page assets — candidate for retirement

- `chowka.html` is absent from the repository and Pages allowlist.
- No current HTML route references `js/chowka.js` or `css/chowka.css`; code search finds only the script's own dependency on `js/chowka-logic.js` and CSS selectors scoped to the retired Chowka page.
- The Pages build currently copies the complete `js/` and `css/` directories, so these two files are shipped even though no current page loads them.
- `js/chowka-logic.js` is imported by `tests/unit/chowka-logic.test.js`; keep it until the test-only domain logic is intentionally retired or moved to a non-runtime test helper.
- These are strong orphan candidates, but this inventory-only PR does not delete them until external references and saved links have been checked.

### Stale specification reference

- `SPEC.md` previously listed `/chowka.html` as an existing public page.
- No `chowka.html` route is present in the Pages build allowlist or current navigation; `tests/ui/chowka.spec.js` checks that Chowka content is absent from the two home pages.
- This audit updates the current-route list in `SPEC.md`; it does not delete any page or data.

## Shared runtime dependencies

| Asset | Current consumers / evidence | Decision |
|---|---|---|
| `js/components.js` | Shared navbar/footer loader on home, Chaturmas, gallery and team pages | Retain |
| `components/navbar.html` | Chaturmas/default navigation | Retain |
| `components/chaturmas-navbar.html` | `data-site-section="chaturmas"` pages | Retain |
| `components/temple-navbar.html` | `data-site-section="temple"` pages | Retain |
| `components/footer.html` | Shared footer loader | Retain |
| `js/daily-data.js`, `js/app.js` | Loaded by `team.html`, `gallery.html`, and `kalash.html` | Retain until per-page call graph is completed |
| `js/site-utilities.js` | Programme, event registration, Pratibha and Chaturmas utility navigation | Retain |
| `js/temple-home.js` | Temple home; Firestore-first, static-data fallback | Retain |
| `js/gallery.js` | Used by both gallery experiences with page-specific data URL and image path | Retain |
| `js/admin-7x9p2.js`, `js/booth-admin.js`, `js/october-event-admin.js`, `js/pratibha-admin-5h8k2.js` | Admin-only workflows | Retain pending full route-to-script trace |

### Confirmed safe cleanup

- `js/navigation.js` was a zero-byte file (`0` bytes) with no references from any HTML, script, test, or build configuration. The current shared navigation is loaded by `js/components.js`, with page-section selection handled there.
- The empty placeholder is removed in the follow-up cleanup PR. No active navigation behavior or route is changed.

## JSON and migration inputs that must not be removed as a side effect

- `data/temple-highlights.json` — fallback when Firestore memories are unavailable or empty.
- `data/hindu-calendar.json` — fallback when Firestore calendar data is unavailable or empty; also consumed by legacy Chaturmas daily-data code.
- `data/temple-gallery.json` — fallback for the temple gallery when the Firestore content endpoint is unavailable.
- `data/gallery.json` — Chaturmas gallery dataset; not interchangeable with the temple gallery dataset.
- `data/kshamawani-2026.json` — configuration read by the protected Kshamawani admin.
- Migration scripts under `migration/` and test fixtures under `tests/` are not published runtime assets, but may still be required for reproducible migrations and regression coverage.

## Open verification before any deletion

1. Confirm public registration closure/archival behavior for the completed October and booth events, including whether existing registration IDs/QR codes must remain resolvable.
2. Confirm external inbound links, printed QR codes, WhatsApp shares, bookmarks, and saved admin URLs with the temple team. Repository search cannot establish that no external references exist.
3. Complete a recursive asset inventory for every file under `js/`, `css/`, `data/`, `images/`, `assets/`, and `components/`; distinguish runtime files from migration, test, source, and backup inputs.
4. Trace all script imports, dynamic imports, CSS `url()` references, image references, JSON fetches, and build-time copies before proposing removal.
5. Smoke-test temple home, both gallery routes, all Chaturmas pages, active event routes, and every admin workflow after each removal batch.

## Result of this pass

- One stale documentation reference (`/chowka.html`) is corrected.
- No route or asset is deleted in this pass.
- Completed-event pages and admin routes remain protected until external-link and historical-record checks are complete.
