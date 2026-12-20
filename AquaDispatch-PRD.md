# AquaDispatch

**Product requirements document | High-fidelity web prototype**

CSC3024 Human Computer Interaction · Draft 1.0 · 17 December 2026

> A dispatcher has sent a tanker carrying 5,000 litres to a community.
> It breaks down on the way.
> Can the dispatcher arrange a replacement, tell the community when it will arrive and keep track of every litre still owed?

## 01. Product decision

Build a desktop dashboard for water distribution coordinators handling supply disruptions in the Klang Valley.
The dispatcher should be able to see who is waiting, explain a priority decision, assign a suitable tanker and verify how much water arrived.
A request stays visible until the full volume has been accounted for.

### Why this matters

[Malaysian reporting on Air Selangor](https://www.thestar.com.my/metro/metro-news/2021/10/10/why-are-there-scheduled-maintenance-work-for-water-assets) describes tanker deployment and priority for critical premises during outages.
[Research on truck-based water allocation in China](https://www.inderscience.com/info/e_inarticle.php?artid=99189) examines the trade-off between efficiency and equity.
These sources motivate the design question.
The proposed workflow still needs validation with users.

### Scope and priorities

| Level | Commitment |
| --- | --- |
| P0 · Required for the demo | All seven coordinator views, role-tailored views for Tanker driver and Site representative via a persistent no-login role switcher, one connected dispatch workflow, simulated incidents, delivery receipts, keyboard access, local persistence and reset. |
| P1 · After P0 passes | Optional moving tanker markers, comparison between districts over time and a downloadable activity log. |
| P2 · Future exploration | Multilingual views and concurrent multi-user dispatchers after user research. |
| Outside this prototype | Real dispatch, GPS, traffic routing, automated allocation, water quality assessment, payments, authentication and server infrastructure. |

### How to use this document

Page 2 maps the dispatcher’s tasks to the product requirements.
Use pages 3-4 for design and acceptance checks, pages 5-6 for the simulation, and pages 7-8 for usability testing and assessment evidence.

### What success looks like

**The primary measure** is the proportion of participants who independently replace a failed tanker and correctly identify the remaining balance after a partial delivery.
Aim for at least four of five in the final test round, with zero duplicate assignments or incorrect closures allowed by the system.

The assignment requires a clickable, interactive high-fidelity prototype.
The proposed design uses a coded website, provisional usability targets and fictional dispatch rules.
This document guides development and does not replace the assessed report.

## 02. Users and dispatch workflow

**Primary user · Water distribution coordinator (default role).**
During an outage, the coordinator compares incoming requests, checks limited fleet capacity and responds to interruptions while keeping site contacts informed.
Design for a laptop or desktop, frequent task switching and a need to resume interrupted work.

**Tanker driver (separate role view · simulated trip updates).**
In the Tanker driver view, a participant picks a fictional vehicle (`T-01` to `T-05`) to see its current staging point, maintenance status or active assignment (destination, planned volume, ETA and trip timeline), and to submit simulated trip updates such as reporting a breakdown on an en-route trip or marking arrival.
Drivers cannot triage other requests, reassign fleet vehicles or alter delivery receipts.

**Site representative / community contact (separate role view · delivery status and verification).**
In the Site representative view, a participant picks a fictional delivery site (`Cedar Flats`, `Bay Clinic`, `Lake Hall` or `Hill Court`) to view their site’s queued requests, live delivery status and ETA (including breakdown delays and revised replacement ETAs), and delivered versus outstanding litres still owed.
Site representatives can submit a new water request for their site and confirm received litres when a tanker arrives, without seeing or editing other sites’ allocations or fleet assignments.

**Secondary user · Operations supervisor.**
The supervisor reviews unresolved requests, incident history and differences in waiting times across districts through the coordinator workspace’s Overview, Incidents and Analytics views.
Residents are beneficiaries.

### Hierarchical Task Analysis inputs

Goal 0 is to fulfil a clean-water request and account for the delivered quantity.
Each row links a step in the dispatcher’s workflow to a user need and its acceptance criteria.

| Task and subtasks | User need | Requirements |
| --- | --- | --- |
| 1. Validate demand. 1.1 Locate site, 1.2 check volume, 1.3 save request. | I need to catch missing or incorrect details before dispatch. | FR-03, FR-04 |
| 2. Triage. 2.1 Compare waits, 2.2 inspect urgency, 2.3 justify selection. | I need to explain why a site is next and see who is still waiting. | FR-01, FR-02, FR-05 |
| 3. Allocate. 3.1 Check capacity, 3.2 compare arrivals, 3.3 confirm. | I need to avoid sending a vehicle that cannot fulfil the trip. | FR-06, FR-07 |
| 4. Monitor. 4.1 Locate trip, 4.2 review delay, 4.3 replace tanker. | I need to recover from a breakdown without losing the request. | FR-08 to FR-10 |
| 5. Verify. 5.1 Record receipt, 5.2 check balance, 5.3 close or requeue. | I need to distinguish a completed trip from a fulfilled request. | FR-11 to FR-13 |

**Plan 0** starts with tasks 1, 2 and 3 in order.
If no vehicle qualifies, retain the request and retry 3 when capacity changes.
Repeat 4 until arrival, returning to 3 for a replacement if necessary.
At 5, return any outstanding volume to 2 or finish when the balance reaches zero.

### Questions to validate before polishing screens

- How does a dispatcher decide which request to serve next when an older residential request competes with a critical facility?
- What information is needed to replace a tanker and communicate the revised arrival time?
- Who verifies delivered litres, and how are partial deliveries handled today?

Record what participants actually say and identify proxy users.
The user descriptions and ordering rules are working assumptions.

## 03. Interface and navigation

Open directly on **Overview** in the **Coordinator** role in a labelled simulation.
Use persistent navigation, a persistent no-login **Role switcher** (`Coordinator`, `Tanker driver`, `Site representative`), the simulation time in Malaysia time (MYT), an open incident count and a separate Demo controls menu.
Show the selected request ID, destination and remaining litres throughout assignment and recovery.

### Role views and permissions

Each role renders focused navigation, a role-tailored home view and scoped actions over the same shared browser state so changes in one role immediately update the others.

| Role | Navigation & focus | Permitted actions |
| --- | --- | --- |
| Water distribution coordinator (default) | All seven dispatch views (`Overview`, `Operations map`, `Water requests`, `Fleet`, `Deliveries`, `Incidents`, `Analytics`). | Create/correct requests, triage and assign tankers, replace broken-down tankers, verify receipts and inspect district analytics. |
| Tanker driver | Vehicle selector (`T-01`–`T-05`), `My assignment` overview and `Trip timeline` (read-only route/destination details). | Inspect assigned trip and ETA, report a breakdown on an en-route trip (opening an incident) and report arrival when due. No fleet reassignment or receipt editing. |
| Site representative | Site selector (`Cedar Flats`, `Bay Clinic`, `Lake Hall`, `Hill Court`), `Site status` overview, `My requests` and `Delivery verification`. | Track site queue status, live/revised ETA and remaining litres owed, submit a new request for the selected site and record/confirm delivered litres on an arrived trip. No access to other sites’ requests or fleet allocation. |

### Seven connected views

| View | Main content | Primary action |
| --- | --- | --- |
| Overview | Queued requests, active trips, available tankers, outstanding litres, oldest unassigned site and open incidents. | Open the relevant filtered list from a metric or alert. |
| Operations map | Selectable sites and vehicles, status legend and an equivalent list with matching filters. | Select a marker or row to see its request or trip. |
| Water requests | Search, priority, elapsed wait, district, requested and outstanding litres, status and history. | Add a request or start assignment from the detail panel. |
| Fleet | Tanker ID, capacity, availability, position and linked trip. | Inspect a vehicle or select it for the current request. |
| Deliveries | Trip timeline, tanker, destination, planned volume, estimated arrival time (ETA) and receipt. | Follow a trip or verify an arrival. |
| Incidents | Affected trip, reason, time, current status and replacement history. | Review a breakdown and choose a replacement. |
| Analytics | District comparison of outstanding litres, oldest queued wait and delivered litres with counts and a table. | Inspect the requests behind a district total. |

### Interaction and visual direction

Use a light workspace with navy text, blue actions, teal success, amber delays and red incidents.
Pair every status colour with a label and distinct icon.
Right-align numeric columns and keep litres and times visible.
The first screen should make the oldest waiting site and the most urgent incident easy to find without scrolling at 1366 × 768.

Keep list context when a detail panel closes.
Show a review step before dispatch and recording a receipt.
After a successful action, update the visible row and its history and announce the outcome.
For example, **“T-03 assigned to R-101. New arrival 09:35 MYT.”**

### Empty and failure states

Distinguish an empty queue from a filtered list with no matches.
Offer **Clear filters** for the latter.
If no vehicle qualifies, explain the capacity or availability constraint and keep the request visible.
If map tiles fail, keep all dispatch actions available through the list.

## 04. Functional acceptance criteria

All requirements on this page are P0.
Each row defines an observable result that must hold across views after confirmation.

### Find and validate demand

| ID | The prototype shall | Acceptance check |
| --- | --- | --- |
| FR-01 | Derive overview totals from current records and link each metric to its underlying list. | After reset, show 3 queued, 1 active, 3 available and 22,000 L outstanding. |
| FR-02 | Keep map and list selections consistent across site, tanker and status filters. | Selecting R-101 in either view reveals the same site, balance and action. |
| FR-03 | Create a request from a predefined site, whole litres from 1 to 10,000 and a priority. | Reject blanks, fractions, zero and excess volume inline. On success, save one queued ID at the current simulation time. |
| FR-04 | Permit site and volume corrections only before first dispatch, preserving the original creation time. | Cancelling leaves data unchanged. After dispatch, lock these fields and explain why. |
| FR-05 | Show priority, age and reasons, allow oldest-first sorting and require a reason when skipping the first ranked request. | The default queue starts with R-102. Oldest-first reveals R-101. Sorting cannot bypass the reason check. |

### Assign, recover and verify

| ID | The prototype shall | Acceptance check |
| --- | --- | --- |
| FR-06 | Compare availability, capacity and simulated ETA for the remaining volume. | For R-101, T-02 is too small and T-04 is busy. Both show reasons. |
| FR-07 | Recheck eligibility at confirmation and commit the trip and vehicle reservation together. | Cancelling creates nothing. Two clicks create one trip. All views show the same assignment. |
| FR-08 | Show trip progress and add a timestamped breakdown to an en-route trip on demand. | An open incident appears and the failed tanker becomes unavailable. A second breakdown on that trip is blocked. |
| FR-09 | Replace a failed tanker on the existing trip, preserving the previous vehicle and ETA in history. | The incident resolves, the revised ETA appears and the failed vehicle stays out of service. |
| FR-10 | Preserve the interrupted trip if a replacement is unavailable or cancelled. | The incident remains actionable. No receipt can be recorded while blocked. |
| FR-11 | Accept one receipt per arrived trip for a positive whole number of litres up to its planned volume. | Reject 5,001 L against 5,000 L. Confirming 3,500 L releases the vehicle and queues 1,500 L. |
| FR-12 | Close a request only at zero balance and retain every trip and receipt. | A second trip delivering 1,500 L fulfils R-101. Replaying a receipt changes nothing. |
| FR-13 | Recompute district figures from requests and receipts. | After both receipts, the district gains exactly 5,000 L delivered. The original demand is counted once. |
| FR-14 | Provide a persistent no-login role switcher (`Coordinator`, `Tanker driver`, `Site representative`) with focused navigation, role-tailored views and scoped permissions over the shared state. | Default to Coordinator. Switching to Driver (`T-01` on `D-101`) allows reporting a breakdown; switching to Site representative (`Cedar Flats`) shows the revised `09:35 MYT` ETA and lets the contact confirm `3,500 L` on arrival, leaving `1,500 L` queued across all roles. Reset returns to Coordinator at `09:00 MYT`. |

## 05. Simulation and demonstration

Use the following fictional records for every reset.
The clock starts at 09:00 MYT on 17 December 2026 and advances only through demo controls.
No real site, driver or vehicle data is required.

### Reset state

| Request | Fictional site and district | Priority | Received | Balance | State |
| --- | --- | --- | --- | --- | --- |
| R-101 | Cedar Flats, Petaling | Standard | 06:00 | 5,000 L | Queued |
| R-102 | Bay Clinic, Klang | Critical | 08:30 | 4,000 L | Queued |
| R-103 | Lake Hall, Petaling | Standard | 07:45 | 10,000 L | Queued |
| R-104 | Hill Court, Klang | Standard | 08:00 | 3,000 L | En route |

| Tanker | Capacity | Status | Simulated travel time |
| --- | --- | --- | --- |
| T-01 | 5,000 L | Available | 20 minutes |
| T-02 | 3,000 L | Available | 15 minutes |
| T-03 | 8,000 L | Available | 30 minutes |
| T-04 | 5,000 L | Serving R-104 on trip D-100 | Due at 09:15 MYT |
| T-05 | 10,000 L | Out of service | Unavailable |

### Checkpoints for rehearsal

| After this action | Queued | Active trips | Available | Outstanding |
| --- | --- | --- | --- | --- |
| T-01 assigned | 2 | 2 | 2 | 22,000 L |
| T-03 replaces T-01 | 2 | 2 | 1 | 22,000 L |
| First receipt | 3 | 1 | 2 | 18,500 L |
| Final receipt | 2 | 1 | 2 | 17,000 L |

### Presenter walkthrough · About 90 seconds

| Time | Action | What to show |
| --- | --- | --- |
| 0-15 s | Compare Bay Clinic with Cedar Flats. | The critical site ranks first, while Cedar Flats has waited three hours. |
| 15-30 s | Open R-101 and assign T-01 using the demo reason “Longest wait”. | An undersized tanker is unavailable. The confirmed ETA is 09:20. |
| 30-50 s | Advance five minutes and trigger a breakdown on the new trip. Replace T-01 with T-03. | The new ETA is 09:35. The original trip ID remains visible. |
| 50-70 s | Advance to T-03 arrival and record 3,500 L. | The first receipt leaves 1,500 L in the queue with the original waiting time. |
| 70-90 s | Assign T-02 to the balance with a reason, advance to arrival and confirm 1,500 L. | R-101 closes at 09:50. Petaling has 10,000 L outstanding and 5,000 L delivered. |

For an **alternative test**, open R-103 immediately after reset.
Only T-05 has sufficient capacity and it is out of service.
The interface should explain the constraint without losing the request.

These fictional choices illustrate how the interface behaves.
A real utility would need to define its own allocation policy.

## 06. State and implementation

Use a browser-only website with one local scenario per browser profile.
The proposed stack is React, TypeScript and Vite, with Tailwind CSS, shadcn/ui, MapLibre GL JS and Recharts for presentation.
Use one shared store and a single set of calculations for all views.
A static deployment such as Vercel is sufficient for the planned demo.

### Records and relationships

| Record | Minimum fields and constraints |
| --- | --- |
| Site | ID, fictional name, district, approximate demo coordinates and site type. |
| Request | ID, site ID, creation time, requested litres, priority and decision history. Derive balance from receipts. |
| Tanker | ID, capacity in litres, simulated position, travel minutes and service status. Derive availability from service status and active trips. |
| Trip | ID, request ID, planned litres, assigned tanker ID, state, ETA and ordered events with timestamps and reasons. |
| Incident | ID, trip ID, failed tanker ID, reason, opened time, resolution time and replacement ID if resolved. |
| Receipt | Unique trip ID, confirmed litres and confirmation time. A recorded receipt is final in this prototype. |

### Rules the interface must enforce

- **Queue order** follows priority and age.
  Rank critical before standard, then earliest creation time, then lowest request ID.
  Show the longest-waiting queued site separately, regardless of priority.
  Allow a dispatcher to override the order using a visible reason from a fixed list.
- **Quantity.** Outstanding litres equal requested litres less the sum of confirmed receipts.
  Include every positive balance in outstanding demand, including in-transit water.
  Each planned trip covers the entire current balance.
- **Trip.** Dispatch starts an en-route trip.
  A breakdown moves it to blocked and removes its ETA.
  Replacement returns it to en route.
  Arrival moves it to awaiting receipt and confirmation completes it.
  All states except completed count as active.
- **Availability.** Reserve each tanker for at most one active trip and permit at most one active trip per request.
  A blocked trip retains the failed tanker reference until replacement.
  Receipt confirmation releases the current tanker immediately for this simulation.
- **Time.** ETA equals the simulation time at assignment plus the chosen vehicle’s travel minutes.
  Advancing time moves every due en-route trip to awaiting receipt, including D-100.
  An arrival alone changes no delivered volume.

### Local command contract

Each action takes the relevant record ID and required inputs, validates current state and returns either the updated records and event or an actionable error with no changes.
For example, recording 3,500 L against the arrived R-101 trip returns a completed trip, an available T-03 and a queued R-101 with 1,500 L remaining.
No external application API is required.

## 07. Usability and quality checks

### Prototype quality requirements

| ID | Requirement and verification |
| --- | --- |
| NFR-01 | The site shall support the entire dispatch and recovery path with the keyboard. Check logical focus order, visible focus, Escape to cancel and focus return on close. |
| NFR-02 | Normal text shall meet a 4.5 to 1 contrast target. Pair colour with text and icons, label fields, announce errors and status changes, and provide a table for each chart. |
| NFR-03 | At 1280 × 720 and 1440 × 900, primary actions shall remain reachable without horizontal page scrolling. At 200% zoom, panels shall reflow and long tables may scroll within their region. |
| NFR-04 | Local actions shall give visible feedback within 200 ms in at least 19 of 20 trials on the test laptop. The request list shall remain usable while map tiles load or fail. |
| NFR-05 | Confirmed changes shall survive reload. Reset shall require confirmation, restore the exact scenario, return to the Coordinator role, clear filters and return to Overview. If storage is blocked, show a session-only notice. |
| NFR-06 | The prototype shall label simulated data throughout, collect no personal details and send no operational messages. Use synthetic locations and predefined reason choices. |
| NFR-07 | Demo controls shall offer advance five minutes, advance to selected ETA, trigger breakdown and reset. Disable invalid actions with explanations and keep them outside normal dispatch controls. |

### Moderated usability study

Aim for five participants per round if feasible.
Prefer relevant logistics experience and identify any proxy participants in the report.
Use a fresh reset per person and prepare the stated starting conditions for each task so an earlier failure does not prevent the next test.

| Task prompt | Starting point | Pass condition | Target |
| --- | --- | --- | --- |
| Which queued site has waited longest? | Reset | Names Cedar Flats and three hours. | 30 s |
| Arrange 5,000 L for Cedar Flats in one trip. | Reset | Confirms T-01 or T-03 and explains the selection. | 60 s |
| The assigned tanker has broken down. Arrange a replacement and tell the site when it will arrive. | T-01 blocked at 09:05 | Selects T-03 and reports 09:35 MYT. | 60 s |
| Only 3,500 L arrived. Record what happened and tell me what remains. | T-03 awaiting receipt | Records one receipt and identifies 1,500 L still owed. | 45 s |

Start timing when the prompt ends and stop at the correct outcome or two minutes.
Record independent success separately from time, hints, errors and comments.
Count a participant toward the primary measure only if both final tasks succeed without hints.
Report actual counts, median successful times and limitations.
Review the ten Nielsen heuristics, rank problems by impact, revise the most consequential issue and retest it.

## 08. Delivery and assessment evidence

### Suggested build order

| Dates in December 2026 | Deliverable | Exit check |
| --- | --- | --- |
| 17-19 | Validate assumptions and sketch the queue and assignment flow. | Each task maps to a decision the dispatcher needs to make. |
| 20-21 | Produce static wireframes and test the main decisions informally. | The wireframes show both normal dispatch and recovery from a breakdown. |
| 22-24 | Build the shared scenario, then the seven views and demo controls. | Complete the walkthrough twice from reset and exercise the no-capacity case. |
| 25-27 | Run observed tasks, review accessibility, revise and retest. | Save anonymised findings and before-and-after screenshots. |
| 28-30 | Publish the tested build, check access and record the pitch. | A signed-out reviewer can open the prototype, run the demo and reset. |
| 31 | Submit on Elearn by 11:59 pm MYT. | Check the submission instructions and test the final links. |

### Evidence to preserve for the report

| Selected rubric area | Evidence from this work |
| --- | --- |
| Ideation and research · 20% | Cited operational problem, validated assumptions, user profiles and a numbered HTA covering the dispatch workflow. |
| Visualisation and prototype · 30% | Static wireframes, reason for the iterative framework, clickable URL and annotated screens showing linked changes. |
| Usability · 20% | Heuristic review, keyboard and contrast checks, observed errors, participant outcomes and a retested improvement. |
| User benefits and SDG alignment · 20% | Explain how the oldest-wait cue and unresolved balances support [SDG 6.1](https://sdgs.un.org/goals/goal6). Measure recognition in testing. Actual improvements in equitable delivery need field data. |

### Release checklist

- Confirm every P0 action, validation error, cancellation and state change on the deployed build.
- Verify reset, reload, unavailable storage, map failure and repeated confirmation.
- Record a backup walkthrough and keep the full pitch video within seven minutes.
- Add the final prototype link, wireframes and test notes to the report.

### Open items

Deployed prototype URL: `https://aquadispatch.sarikefel.workers.dev` (signed-out public Cloudflare Workers static deployment).
Validate the priority rules with users and document participants’ experience with logistics.
The brief permits other tools for interactive prototypes and leaves coded websites implicit.

**Course sources** include the CSC3024 assignment brief, September 2026, pp. 2-4, and CSC3024 Academic Assessment Rubric, September 2026, pp. 1-3.
