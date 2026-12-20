# AquaDispatch Ten-Heuristic Review & Retest Worksheet

Use this worksheet alongside the moderated usability study to inspect AquaDispatch against **Jakob Nielsen’s 10 Usability Heuristics**, rank discovered issues by severity/impact, document the highest-impact design revision, and record retest outcomes.

---

## Severity & impact rating scale (Nielsen)

| Rating | Level | Meaning |
| ---: | --- | --- |
| `0` | Not a usability problem | No action needed. |
| `1` | Cosmetic | Fix only if extra time is available. |
| `2` | Minor | Low priority; causes slight hesitation or extra clicks. |
| `3` | Major | High priority; causes errors, confusion, or significant delay. |
| `4` | Usability catastrophe | Imperative to fix before release; blocks task completion or risks bad dispatch data. |

---

## 1. Ten-heuristic inspection checklist

| # | Nielsen heuristic | AquaDispatch inspection checkpoints | Status (`Pass` / `Issue`) | Max severity (0–4) | Observed findings & screen reference |
| ---: | --- | --- | --- | ---: | --- |
| H1 | **Visibility of system status** | Simulation clock (MYT), open incident count, active/queued/available totals, trip states (`En route`, `Blocked`, `Awaiting receipt`, `Completed`), live announcements after actions, and remaining litres stay synchronised across all 7 views. | | | |
| H2 | **Match between system and the real world** | Uses plain Malaysian water-distribution vocabulary (`litres`, `MYT`, `tanker`, `breakdown`, `receipt`, `outstanding`), fictional Klang Valley districts (`Petaling`, `Klang`), and clearly labels simulated data. | | | |
| H3 | **User control and freedom** | Review steps precede dispatch, replacement, and receipt confirmation; `Cancel` and `Escape` abort cleanly without mutating records; filters clear with one action; Reset requires confirmation; closing drawers preserves list context and returns focus. | | | |
| H4 | **Consistency and standards** | Status colours are always paired with readable text and distinct icons; numeric columns are right-aligned with tabular numerals; `R-10x`, `T-0x`, `D-10x`, `I-10x` IDs and selected request context remain consistent across views. | | | |
| H5 | **Error prevention** | Inline validation blocks blank, zero, fractional, negative, and over-limit volumes; undersized/busy/out-of-service tankers are disabled with reasons; queue-override reason is required when bypassing rank 1; post-dispatch demand fields lock; duplicate confirmations and second breakdowns are blocked. | | | |
| H6 | **Recognition rather than recall** | Oldest waiting site (`Cedar Flats · 3 hours`) and urgent incident appear above the fold on Overview; eligible tankers sort by ETA with restrictions inline; request ID, site, and remaining litres stay visible throughout assignment, recovery, and receipt review. | | | |
| H7 | **Flexibility and efficiency of use** | Overview KPI cards link directly to pre-filtered views; search, district/status filters, oldest-first sorting, Operations map + collapsible list panel, and full keyboard shortcuts (`Tab`, `Enter`, `Space`, `Escape`, nav rail toggle) accelerate frequent task switching. | | | |
| H8 | **Aesthetic and minimalist design** | Light workspace with clear typographic hierarchy, compact KPI cards, separate Demo controls menu kept outside normal dispatch controls, and progressive disclosure via detail drawers and review dialogs. | | | |
| H9 | **Help users recognise, diagnose, and recover from errors** | Actionable inline error messages focus the offending field; no-capacity state (`R-103`) explains that only `T-05` has capacity and is out of service without losing the request; map tile failure displays a non-blocking banner and keeps list dispatch active; blocked storage shows a session-only banner. | | | |
| H10 | **Help and documentation** | Queue ranking rule is explained inline inside request details; field descriptions state valid volume ranges (`1 to 10,000` / up to planned volume); disabled Demo controls explain why they are unavailable; Analytics charts include accessible data tables. | | | |

---

## 2. Ranked problem log (order highest severity/impact first)

| Rank | Issue ID | Heuristic (`H1`–`H10`) | Affected view / workflow | Description of problem | Evidence source (Heuristic / P# task) | Severity (0–4) | Planned revision |
| ---: | --- | --- | --- | --- | --- | ---: | --- |
| 1 | U-01 | | | | | | |
| 2 | U-02 | | | | | | |
| 3 | U-03 | | | | | | |
| 4 | U-04 | | | | | | |
| 5 | U-05 | | | | | | |

---

## 3. Most consequential revision & retest record

*Per the PRD and CSC3024 rubric, revise the highest-impact usability problem, capture before-and-after screenshots, and retest it with participants.*

| Field | Record |
| --- | --- |
| **Target Issue ID & heuristic** | `e.g., U-01 (H1 / H6)` |
| **Baseline failure / friction** | `Describe observed errors, hints, or delays in Round 1` |
| **Design change implemented** | `Describe exact UI/copy/layout/interaction revision and commit/file reference` |
| **Before screenshot file** | `docs/usability-study/screenshots/u01-before.png` |
| **After screenshot file** | `docs/usability-study/screenshots/u01-after.png` |
| **Retest sample & date** | `e.g., 5 participants (P6–P10) · YYYY-MM-DD` |

### Before vs. after retest comparison

| Metric | Before revision (Round 1) | After revision (Retest) | Change |
| --- | ---: | ---: | --- |
| Affected task independent pass rate | `/ 5` | `/ 5` | |
| Affected task median successful time (s) | | | |
| Combined primary measure (Tasks 3 + 4 independent) | `/ 5` | `/ 5` (Target ≥ 4/5) | |
| Errors / hints on affected step | | | |
| Duplicate assignments / incorrect closures | `0 / 0` | `0 / 0` | |
| Participant comments after change | | | |
