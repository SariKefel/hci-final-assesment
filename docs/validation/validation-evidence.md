# AquaDispatch Prototype Validation Evidence

**Ticket:** [#6 — Validate and deploy the complete prototype](https://github.com/SariKefel/hci-final-assesment/issues/6)  
**Validation date:** 20 December 2026  
**Deployed URL (signed-out public):** `https://aquadispatch.sarikefel.workers.dev`  
**Cloudflare Worker:** `aquadispatch` (Workers Static Assets, Version ID `eece5be9-c26a-4b31-9618-3d64a545a0a2`)  
**Backup walkthrough recording:** [`backup-walkthrough.webm`](backup-walkthrough.webm) (`1366 × 768`, 64.3 s presenter-paced recording captured against the live signed-out Cloudflare deployment)

---

## 1. Build, deployment & signed-out verification

- **Typecheck & production build:** `tsc --noEmit && vite build` passed cleanly (`0` errors).
- **Cloudflare static deployment:** Configured in [`wrangler.jsonc`](../../wrangler.jsonc) (`"directory": "./dist"`, `"not_found_handling": "single-page-application"`). Dry-run and `wrangler deploy` uploaded all 17 static assets cleanly.
- **Signed-out public access:** Verified via unauthenticated `curl -sSI https://aquadispatch.sarikefel.workers.dev` (`HTTP/2 200`, `content-type: text/html`, `server: cloudflare`) and by running the entire Playwright browser suite in clean signed-out Chromium contexts against `https://aquadispatch.sarikefel.workers.dev` (**29/29 passed**).
- **Unit test suite:** `bun test src` (**17/17 passed**, 161 assertions across 5 test files).

---

## 2. Discrepancies discovered & fixed during audit

| Area | Finding | Fix applied | Verification |
| --- | --- | --- | --- |
| **NFR-02 · Normal text contrast** | Panel UI `NavRail.Group` rendered the `Dispatch` navigation section heading with `text-muted-foreground/70`, producing `rgb(128, 143, 162)` on `#ffffff` (**3.31:1 contrast**, below the 4.5:1 WCAG AA requirement across all 7 views). | Added `.app-rail [data-slot="nav-rail-group-label"] > span:first-child { color: var(--muted-foreground); }` in [`src/index.css`](../../src/index.css), restoring full `--muted-foreground` (`#4a607a` on `#ffffff`, **6.45:1 contrast**). | Automated WCAG AA contrast audit in [`test/prototype-validation.spec.ts`](../../test/prototype-validation.spec.ts) passed with **0 violations** across all 7 views, `RequestDetails`, `TankerDetails`, inline validation errors, awaiting-receipt delivery, open incident, and all review/reset dialogs. |
| **NFR-01 / FR-07 · Nested Escape on assignment review** | Pressing `Escape` immediately after opening `Review assignment` inside `RequestDetails` could dismiss both the review dialog and the parent request drawer before Radix's nested layer effect settled. | Wired `onCancelReviewRef` between [`src/components/assignment.tsx`](../../src/components/assignment.tsx) and [`src/components/request-details.tsx`](../../src/components/request-details.tsx) so `RequestDetails` intercepts `Escape` while an assignment review is open and cancels only the review dialog. | Keyboard traversal test in [`test/prototype-validation.spec.ts`](../../test/prototype-validation.spec.ts) verified both `Escape` and `Cancel` close only `Review assignment`, leave `R-101` queued with zero trips, and return focus to `Review assignment`. |

---

## 3. Functional requirements verification (`FR-01` to `FR-13`)

| ID | Requirement summary | Automated & live verification evidence | Result |
| --- | --- | --- | --- |
| FR-01 | Derive Overview totals from current records and link each metric to its filtered list. | `test/request-workflow.spec.ts` (`overview shows the seeded operations...`) verified `3 queued`, `1 active`, `3 available`, `22,000 L outstanding` and every KPI drilldown link on live build. | Pass |
| FR-02 | Keep map and list selections consistent across site, tanker, and status filters. | `test/operations-map.spec.ts` + `src/domain/operations-map.test.ts` verified synchronized filters, markers, list rows, multi-request popups, and R-101 drawer parity. | Pass |
| FR-03 | Create request from predefined site, whole litres 1–10,000, and priority with inline validation. | `test/request-workflow.spec.ts` + `src/domain/commands.test.ts` verified rejection of blanks, `0`, `10001`, and `12.5`, and creation of `R-105` at current simulation time. | Pass |
| FR-04 | Permit site/volume corrections only before first dispatch, preserving creation time. | `test/request-workflow.spec.ts` + `src/domain/commands.test.ts` verified Escape cancel leaves data unchanged, correction retains original timestamp, and `R-104` / post-dispatch `R-101` lock fields with explanation. | Pass |
| FR-05 | Show priority, age, and reasons; oldest-first sort; require reason when skipping rank 1. | `test/request-workflow.spec.ts` + `src/domain/scenario.test.ts` verified `R-102` ranks 1st, oldest-first surfaces `R-101` (`3 hours`), and queue rank/override reason check still applies. | Pass |
| FR-06 | Compare availability, capacity, and simulated ETA for remaining volume. | `test/operations-map.spec.ts` + `test/prototype-validation.spec.ts` verified `T-02` (`Too small`), `T-04` (`Busy serving R-104`), and `R-103` (`Only T-05 has enough capacity and it is out of service.`). | Pass |
| FR-07 | Recheck eligibility at confirmation and commit trip + reservation together. | `test/prototype-validation.spec.ts` verified both `Escape` and `Cancel` on `Review assignment` create nothing and return focus, rapid double-click on `Confirm dispatch` creates only one trip (`D-101`), and all views reflect it. | Pass |
| FR-08 | Show trip progress and trigger timestamped breakdown once per en-route trip. | `test/incident-workflow.spec.ts` + `src/domain/commands.test.ts` verified incident `I-100` opens, `T-01` becomes out of service, and second breakdown is disabled with explanation. | Pass |
| FR-09 | Replace failed tanker on existing trip, preserving previous vehicle and ETA in history. | `test/incident-workflow.spec.ts` + `test/prototype-validation.spec.ts` verified `T-03` replaces `T-01` on `D-101` (`09:35 MYT`), incident resolves, `T-01` stays out of service, and history retains previous ETA `09:20 MYT`. | Pass |
| FR-10 | Preserve interrupted trip if replacement is unavailable or cancelled. | `test/incident-workflow.spec.ts` verified stale ETA/availability rejection keeps `D-101` blocked, incident actionable, and arrival/receipt controls disabled. | Pass |
| FR-11 | Accept one receipt per arrived trip for positive whole litres up to planned volume. | `test/delivery-analytics.spec.ts` + `src/domain/receipts.test.ts` verified rejection of blank/`0`/`12.5`/`-5`/`5001`, and `3,500 L` releases vehicle while queuing `1,500 L`. | Pass |
| FR-12 | Close request only at zero balance and retain every trip and receipt. | `test/delivery-analytics.spec.ts` + `test/prototype-validation.spec.ts` verified second trip (`1,500 L`) fulfils `R-101`, history retains both trips/receipts, and duplicate/cross-tab receipt replay is blocked. | Pass |
| FR-13 | Recompute district figures from requests and receipts without double counting. | `test/delivery-analytics.spec.ts` + `src/domain/analytics.test.ts` verified Petaling finishes with `15,000 L` original demand (counted once), `5,000 L` delivered, and `10,000 L` outstanding. | Pass |

---

## 4. Non-functional & quality verification (`NFR-01` to `NFR-07`)

| ID | Check | Evidence | Result |
| --- | --- | --- | --- |
| NFR-01 | Keyboard order, visible `:focus-visible` outline, Escape cancel, focus return across dispatch, recovery, and receipts. | `test/prototype-validation.spec.ts` (full `Tab` traversal, `:focus-visible` outline assertions, `Escape` cancel, and focus return across dispatch, recovery, and receipts) + `test/request-workflow.spec.ts`, `test/incident-workflow.spec.ts`, `test/delivery-analytics.spec.ts`, `test/operations-map.spec.ts`. | Pass |
| NFR-02 | `≥ 4.5:1` normal text contrast, status colour paired with text + icons, labelled fields, live announcements, chart tables. | `test/prototype-validation.spec.ts` (0 contrast violations across all 7 views, `RequestDetails`, `TankerDetails`, inline errors, awaiting-receipt delivery, open incident, and all review/reset dialogs), `src/components/record-ui.tsx`, `src/components/analytics.tsx`. | Pass |
| NFR-03 | No horizontal page scroll at `1280 × 720` and `1440 × 900`; oldest queued site & urgent incident above the fold at `1366 × 768`; 200% zoom (`683 × 384`, `640 × 360`) panel reflow & contained table scrolling. | `test/prototype-validation.spec.ts` + `test/responsive-ui.spec.ts` verified across all 7 views and table regions. | Pass |
| NFR-04 | Visible local feedback within `200 ms` in `≥ 19/20` trials; list dispatch works while map tiles load or fail. | **20 of 20 trials** passed within `200 ms` on the live build (`15.5 ms`–`83.9 ms`, median `53.9 ms`; see Section 5). Pending-tile list dispatch verified in `test/prototype-validation.spec.ts`; failed-tile keyboard list dispatch verified in `test/operations-map.spec.ts`. | Pass |
| NFR-05 | Reload persistence, confirmed reset restores scenario/filters/Overview, session-only fallback notice when storage is blocked. | `test/request-workflow.spec.ts`, `test/incident-workflow.spec.ts`, `test/delivery-analytics.spec.ts`, `test/data-table.spec.ts`. | Pass |
| NFR-06 | Fictional simulation data labelled throughout, no personal data collected, synthetic locations & predefined reasons. | `test/prototype-validation.spec.ts` + `test/operations-map.spec.ts` verified `Simulation`, `Fictional sites and fleet`, and `Simulation · Synthetic Klang Valley locations`. | Pass |
| NFR-07 | Separate Demo controls with advance 5 min, advance to selected ETA, trigger breakdown, and reset; invalid actions disabled with explanations. | `test/prototype-validation.spec.ts` + `test/incident-workflow.spec.ts` verified disabled menu items with explicit explanations and separation from dispatch controls. | Pass |

---

## 5. Local feedback latency measurements (20 trials on live build)

Measured on the test laptop against `https://aquadispatch.sarikefel.workers.dev` (Chrome, `1366 × 768`) from interaction start through visible DOM update and next animation frame paint.

- **Target:** `≤ 200 ms` in at least `19 of 20` trials
- **Result:** **20 of 20 passed** · Min: `15.5 ms` · Median: `53.9 ms` · Max: `83.9 ms`

| Trial | Local action | Measured latency (ms) | ≤ 200 ms |
| ---: | --- | ---: | --- |
| 1 | Open Water requests | 59.8 | Pass |
| 2 | Sort oldest first | 16.2 | Pass |
| 3 | Sort priority order | 15.5 | Pass |
| 4 | Filter Petaling district | 17.4 | Pass |
| 5 | Clear district filter | 16.7 | Pass |
| 6 | Open R-101 drawer | 66.2 | Pass |
| 7 | Select tanker T-01 | 49.4 | Pass |
| 8 | Select override reason | 15.8 | Pass |
| 9 | Open Review assignment | 50.4 | Pass |
| 10 | Confirm T-01 dispatch | 83.9 | Pass |
| 11 | Open Delivery D-101 | 82.2 | Pass |
| 12 | Open Fleet view | 55.1 | Pass |
| 13 | Open Analytics view | 83.2 | Pass |
| 14 | Inspect Petaling in Analytics | 52.6 | Pass |
| 15 | Inspect Klang in Analytics | 45.3 | Pass |
| 16 | Open Incidents view | 81.1 | Pass |
| 17 | Return to Overview | 67.5 | Pass |
| 18 | Open Demo controls menu | 47.2 | Pass |
| 19 | Advance clock 5 minutes | 66.0 | Pass |
| 20 | Open Deliveries view | 71.5 | Pass |

---

## 6. Twice-replayed walkthrough checkpoints (live Cloudflare build)

Verified twice consecutively from reset in `test/prototype-validation.spec.ts` against `https://aquadispatch.sarikefel.workers.dev` and recorded in [`backup-walkthrough.webm`](backup-walkthrough.webm).

| Checkpoint | Queued | Active | Available | Outstanding | Additional invariants verified | Screenshot |
| --- | ---: | ---: | ---: | ---: | --- | --- |
| 1. Reset at `09:00 MYT` | 3 | 1 | 3 | 22,000 L | `0 open incidents`, `Cedar Flats` oldest wait (`3 hours`) | [`01-reset-0900.png`](checkpoints/01-reset-0900.png) |
| 2. Assign `T-01` to `R-101` ("Longest wait"), ETA `09:20` | 2 | 2 | 2 | 22,000 L | `T-02` disabled (too small), `T-04` disabled (busy), `D-101` en route | [`02-assigned-t01-0920.png`](checkpoints/02-assigned-t01-0920.png) |
| 3. Breakdown & replace with `T-03` at `09:05`, ETA `09:35` | 2 | 2 | 1 | 22,000 L | Retains trip ID `D-101`, `I-100` resolved, `T-01` stays out of service | [`03-replaced-t03-0935.png`](checkpoints/03-replaced-t03-0935.png) |
| 4. Confirm `3,500 L` at `09:35`, leaving `1,500 L` | 3 | 1 | 2 | 18,500 L | `D-100` stays active `Awaiting receipt` after `09:15`, `T-03` released | [`04-partial-receipt-3500.png`](checkpoints/04-partial-receipt-3500.png) |
| 5. Dispatch `T-02` with reason & confirm `1,500 L` at `09:50` | 2 | 1 | 2 | 17,000 L | `R-101` closes at `09:50`, `D-100` stays `Awaiting receipt`, Petaling `10,000 L` outstanding & `5,000 L` delivered | [`05-final-analytics-0950.png`](checkpoints/05-final-analytics-0950.png) |
