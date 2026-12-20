# AquaDispatch Moderated Usability Study Protocol

**Study purpose:** Evaluate whether participants can independently locate the longest-waiting site, assign a suitable tanker, recover from a tanker breakdown with a revised ETA, and verify a partial delivery while tracking outstanding litres.

**Target sample:** 5 participants per round (prefer participants with logistics, operations, or dispatch experience; clearly label proxy participants in the observation sheet).

**Ethics & privacy (NFR-06):** Assign anonymous codes (`P1`–`P5`). Do not record participant names, emails, or personal identifiers in the prototype or observation sheets. State clearly that all sites, requests, tankers, and times in AquaDispatch are fictional simulation data.

---

## Pre-session preparation

1. Open the deployed AquaDispatch URL in a clean browser window at `1366 × 768` (or `1440 × 900`) with zoom at `100%`.
2. Open **Demo controls → Reset demo → Reset demo** to confirm the clock reads `09:00 MYT` on `17 December 2026` on **Overview** (`3 queued`, `1 active`, `3 available`, `22,000 L outstanding`, `0 open incidents`).
3. Confirm keyboard navigation works if testing keyboard accessibility, and ensure no browser extensions obscure the viewport.
4. Brief the participant:
   - *"You are looking at AquaDispatch, a fictional desktop prototype for coordinating clean-water tanker deliveries during a supply disruption. We are testing the interface, not you. Please think aloud as you work. I will give you four short tasks one at a time, and I will reset or set up the screen between tasks so each task starts cleanly."*

---

## Timing, hint, and cutoff rules

- **Start timer:** Immediately when the moderator finishes reading the task prompt aloud.
- **Stop timer:** As soon as the participant reaches the stated pass condition OR at the **2-minute (120 s) cutoff**, whichever comes first.
- **Independent success:** Mark `Independent pass` only if the participant meets the full pass condition within 120 s with **zero hints**.
- **Hint protocol:** Do not volunteer UI hints. If the participant is stuck for >30 s or explicitly asks for help, offer one minimal non-leading nudge (e.g., *"What information on screen might show active trips?"*) and log the exact hint and timestamp. Any hint moves the outcome from `Independent pass` to `Assisted pass` (or `Fail / Cutoff` if still incomplete at 120 s).
- **Independent starting states:** Always prepare the stated starting condition before the next task so an error or cutoff in an earlier task never prevents a participant from attempting the next task.

---

## Four moderated tasks

### Task 1 · Identify longest-waiting queued site

| Field | Specification |
| --- | --- |
| **Prompt (read verbatim)** | *"Which queued site has waited longest?"* |
| **Independent starting state** | Fresh reset at `09:00 MYT` on **Overview**. |
| **Moderator setup steps** | `Demo controls → Reset demo → Confirm Reset demo`. Confirm **Overview** is displayed at `09:00 MYT`. |
| **Pass condition** | Participant names **Cedar Flats** (`R-101`) AND states **3 hours** (since `06:00 MYT`). |
| **Time target** | `≤ 30 s` |
| **Hard cutoff** | `120 s` (2 minutes) |

### Task 2 · Assign a suitable tanker in one trip

| Field | Specification |
| --- | --- |
| **Prompt (read verbatim)** | *"Arrange 5,000 L for Cedar Flats in one trip."* |
| **Independent starting state** | Fresh reset at `09:00 MYT` on **Overview**. |
| **Moderator setup steps** | `Demo controls → Reset demo → Confirm Reset demo`. (Ensures Task 2 is independent even if Task 1 navigated away or altered filters.) |
| **Pass condition** | Participant opens `R-101` (Cedar Flats), selects an eligible tanker (**T-01** or **T-03**), chooses a queue-override reason (e.g., *"Longest wait"*), confirms the dispatch review, and accurately explains why they chose that tanker (e.g., T-02 is too small at 3,000 L, T-04 is busy on R-104, T-05 is out of service; T-01 arrives earlier at 09:20 MYT than T-03 at 09:30 MYT). |
| **Time target** | `≤ 60 s` |
| **Hard cutoff** | `120 s` (2 minutes) |

### Task 3 · Recover from a tanker breakdown

| Field | Specification |
| --- | --- |
| **Prompt (read verbatim)** | *"The assigned tanker has broken down. Arrange a replacement and tell the site when it will arrive."* |
| **Independent starting state** | `T-01` blocked on trip `D-101` for `R-101` (Cedar Flats) at `09:05 MYT` with open incident `I-100`; screen positioned on **Overview**. |
| **Moderator setup steps** | 1. `Demo controls → Reset demo → Confirm Reset demo`.<br>2. Open `R-101` (`Cedar Flats`), assign `T-01` with reason **Longest wait**, confirm dispatch, and open delivery `D-101`.<br>3. `Demo controls → Advance 5 minutes` (clock reads `09:05 MYT`).<br>4. `Demo controls → Trigger breakdown (D-101)` (incident `I-100` opens; `T-01` becomes out of service).<br>5. Navigate back to **Overview** so the participant sees the urgent incident alert from the home screen. |
| **Pass condition** | Participant locates incident `I-100` / trip `D-101`, selects replacement tanker **T-03**, confirms the replacement, keeps the existing trip `D-101` (zero duplicate assignments), and reports the revised arrival time **09:35 MYT**. |
| **Time target** | `≤ 60 s` |
| **Hard cutoff** | `120 s` (2 minutes) |

### Task 4 · Record partial delivery and identify outstanding balance

| Field | Specification |
| --- | --- |
| **Prompt (read verbatim)** | *"Only 3,500 L arrived. Record what happened and tell me what remains."* |
| **Independent starting state** | `T-03` on trip `D-101` is `Awaiting receipt` at `09:35 MYT` (after replacing `T-01` at `09:05 MYT`); screen positioned on **Overview**. |
| **Moderator setup steps** | 1. Complete Task 3 setup (or continue from clean Task 3 completion where `T-03` replaced `T-01` on `D-101` at `09:05 MYT` with ETA `09:35 MYT`).<br>2. Open **Deliveries → D-101**.<br>3. `Demo controls → Advance to selected ETA (D-101 · 09:35 MYT)` (verify `D-101` is `Awaiting receipt` at `09:35 MYT`; note `D-100` also arrives at `09:15 MYT` and stays `Awaiting receipt`).<br>4. Navigate back to **Overview** before handing control to the participant. |
| **Pass condition** | Participant opens `D-101`, enters **3,500** litres, reviews and confirms **one** receipt, and correctly identifies that **1,500 L** remains owed and queued for Cedar Flats (`R-101`) with `T-03` released back to available. |
| **Time target** | `≤ 45 s` |
| **Hard cutoff** | `120 s` (2 minutes) |

---

## Primary success measure & debrief

- **Primary combined measure:** Proportion of participants who achieve **Independent pass** (no hints, within 120 s) on **both Task 3 (breakdown recovery) and Task 4 (partial-receipt balance)**.
  - **Target:** At least **4 of 5 (80%)** participants in the final round.
  - **System integrity check:** **0** duplicate assignments and **0** incorrect request closures allowed by the system across all sessions.
- **Post-task debrief questions (2–3 minutes):**
  1. When comparing an older standard residential request with a newer critical facility, what made your choice clear or unclear?
  2. During the breakdown, was it clear what happened to the original trip and what time to report to the site?
  3. After entering 3,500 L, how confident were you about what happened to the remaining 1,500 L?
  4. What single change would make the workflow easier to follow under pressure?
