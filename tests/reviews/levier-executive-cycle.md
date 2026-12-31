# Levier executive workload review

30 December 2026 · 30 checks completed · **21 pass, 5 partial, 4 fail**

**Levier helps with a single decision and still depends on the executive to reconcile the day.** Funding was clearly next, with a useful latest start. Later, the queue offered a two-hour acquisition review that Day said could not fit. An urgent approval could be lost among routine exclusions. The aggregate score understates the cost of a missed deadline.

## What to change first

1. **Make exceptions visible before finalization.** Reproduce with a Wednesday already over capacity, a 30-minute urgent approval due at 15:15, fixed calls and 44 other backlog tasks. Move the 90-minute memo to Thursday, finalize that change despite the warning, then run Auto-plan for the week. Even though Wednesday is unchanged, show the unplaced urgent request above the review list with its deadline and a way to resolve it. Keep routine exclusions collapsed.
2. **Give Today one chronological agenda.** Show the next feasible task, then the next fixed call. Put infeasible work in a short list of decisions. Include meetings in Radar or rename it Deadline radar. Show the same conflicts across Today and Plan. Keep the full agenda one tap away.
3. **Make reminder coverage explicit.** Show whether reminders can reach a closed app. Support time-zone-aware recurring meetings and advance alerts before relying on Levier as the sole executive calendar.
4. **Reduce administrative work.** Put search and company filtering in Tasks. Allow optional ownership and a follow-up date. Let any planned task carry its remaining estimate without activating accountability.

## Method and limits

The 30 checks below were defined before execution. A check mark means executed. Pass means the outcome was verified, partial means friction or incomplete coverage, and fail means the goal was blocked. This was a role-play, not a participant study. Stress is inferred from missed signals, navigation, repeated entry and manual reconciliation.

Checks 1–16 used an isolated local Orca browser workspace with synthetic Atlas, Beacon and Cedar data. The session began around 12:48 local time on a Wednesday with 48 tasks, four allocated tasks and four fixed calls each day across eight days. The 49th task was entered through the UI. The fixture starts with an existing morning plan. No live overnight wait, real phone, external calendar, actual company data or real notification delivery was involved. The checklist groups results by user goal. The mobile interruption test preceded the final Auto-plan trial.

Checks 17–23 measured the scheduling engine in Node, excluding browser rendering. Checks 24–30 used simulated time, rendering, storage tests and source inspection. Rerun from the project root with `node --import tsx tests/reviews/executiveScale.ts`, `node --import tsx tests/reviews/executiveReminders.tsx`, `node --import tsx src/utils/planning/session.test.ts` and `node --import tsx src/utils/storage.test.ts`. For the browser setup, use a fresh test profile and a local Vite server on 127.0.0.1 port 5489 at /tests/reviews/executive.html. The fixture refuses a populated origin. Dates and remaining capacity depend on local time.

## Scenario log

- [x] 1. Morning | Identify next action and next meeting in Today without hunting
  **Pass** — Today showed the 15m funding task, 13:15 latest start and 13:30 London board without navigation.
- [x] 2. Morning | Find all remaining meetings in order from Today
  **Fail** — Radar listed two task deadlines and none of four fixed calls. Queue showed only the next call. The complete agenda required Plan → Day.
- [x] 3. Capture | Enter an urgent timed request with an estimate
  **Partial** — Created the urgent 15:15 cash request with a 30m estimate. Quick add stopped at High and required Full editor for Urgent and exact time.
- [x] 4. Organise | Retrieve one company’s work from a mixed inbox
  **Partial** — All time exposed 49 mixed tasks with time and sort controls. Plan → Add task → Search found Beacon titles. This depended on a naming convention.
- [x] 5. Organise | Delegate and track a handoff to a chief of staff
  **Fail** — The editor offered notes, links and checklists. No assignee or handoff tracking in the form or task model.
- [x] 6. Plan | Check realistic capacity against fixed meetings
  **Pass** — At 12:50, 370 minutes until 19:00 minus 225 meeting minutes left 145m. Week showed 2h 25m, target 1h 56m and 2h 20m overload on 285m demand.
- [x] 7. Plan | See exact gaps and unslotted work in Day
  **Pass** — Day listed four calls, three free gaps and No time slot for the acquisition and memo. Today still offered the unslotted acquisition as Up next.
- [x] 8. Plan | Move a task between dates and verify both budgets
  **Partial** — Dragging the 90m memo with both cards visible reduced Wednesday overload from 141m to 51m and Thursday headroom from 300m to 210m. At 1366×820 one attempt did nothing and another moved the funding task. Discard restored it. Could be automation scrolling. Recheck manually.
- [x] 9. Plan | Detect a newly overlapping commitment before saving
  **Pass** — Entering a 16:30 crisis call warned Overlaps Cedar operations before save. Cancelled.
- [x] 10. Plan | See a busy date in Month and open the correct Day
  **Pass** — December 30 showed 2h 20m over. Selecting it opened the correct Wednesday with the London board call.
- [x] 11. Plan | Run week Auto-plan and interpret leftovers
  **Partial** — Plan week staged 17 of 45 backlog items. Thursday rose to 4h 45m and Friday to 5h. Review offered Finalize plan while the urgent 15:15 request was inside collapsed 28 unscheduled. Opening it revealed No time before the deadline. The overloaded Wednesday was unchanged and absent from review.
- [x] 12. Plan | Leave an experimental change unfinalized and recover it after reload
  **Pass** — After reload Today still contained the memo and reopening Plan showed it moved to Thursday in the draft.
- [x] 13. Plan | Finalize and verify the queue in Today
  **Pass** — Review flagged overload. Explicit Finalize anyway removed the memo from Today. The acquisition task with no usable slot still appeared before the urgent cash request.
- [x] 14. Execution | Start focused work and see elapsed or remaining time
  **Pass** — Focus showed the task, time spent, about 15m left and the next meeting.
- [x] 15. Execution | Interrupt work and recover the task
  **Pass** — Pause required a note. Check CFO signature and Resume focus survived reload.
- [x] 16. Mobile | Find next action and meeting on a phone-sized screen
  **Pass** — 390×844 showed funding task, latest start and 13:30 board meeting without scrolling. Browser emulation only.
- [x] 17. Reliability | Subtract overlapping meetings exactly once
  **Pass** — 165 meeting minutes occupied 120 unique minutes, leaving 360.
- [x] 18. Reliability | Reject a long task across fragmented openings
  **Pass** — Four 90m openings could not absorb a 120m review. Auto-plan rejected it and manual placement warned.
- [x] 19. Reliability | Respect an intra-day deadline blocked by a meeting
  **Pass** — 09:30–11:30 meeting prevented a 60m task due at 10:30. Time remained reserved and flagged.
- [x] 20. Reliability | Preserve locked work while redistributing a crisis workload
  **Pass** — Rebalance preserved locked Legal and urgent Crisis and moved Memo. The remaining 180m used the full 144m target and 36m buffer.
- [x] 21. Reliability | Respect buffer and off days under overload
  **Pass** — 30 of 100 hour-long tasks placed, 70 held back, no weekend spill.
- [x] 22. Scale | Measure monthly distribution with 250 tasks and 60 meetings
  **Pass** — 250 tasks and 60 meetings. 156 placed and 94 explained exclusions. First run 143ms, median 99ms and p95 121ms over 21 warm runs.
- [x] 23. Scale | Measure monthly view calculations with 1000 tasks
  **Pass** — 1,000 allocations and 60 meetings. Detected all 20 overloaded weekdays. First run 10ms, median 7.2ms and p95 9.1ms over 51 warm runs.
- [x] 24. Reminders | Warn when a two-hour task has only five minutes of slack
  **Pass** — Simulated 120m task at 12:55 before a 15:00 meeting showed 5m to start, then Start now at 13:00 and 15m short at 13:15.
- [x] 25. Reminders | Surface a meeting as it starts and ends
  **Pass** — Rendered strip showed board at 14:59, Now until 16:00 at 15:00, then Treasury at 16:00 and cleared at 16:30. One event at a time.
- [x] 26. Reminders | Alert a user who has closed the app
  **Fail** — Source inspection found no closed-app push or scheduled notification delivery. No live device test.
- [x] 27. Global | Schedule a recurring cross-time-zone call through a DST change
  **Fail** — Storage discarded named zone and weekly recurrence. 15:00 UTC changed from 10 to 11 in New York across March 8–15, 2027.
- [x] 28. Close | Record partial work and carry only remaining effort
  **Partial** — After 45m of a 120m task the ordinary work path retained 120m. The explicit Castle accountability path carried 75m.
- [x] 29. Close | Reconcile unfinished commitments to work the next morning
  **Pass** — Session simulation surfaced unfinished work in Plan. Rescheduling one and returning one to backlog survived reload with deadlines preserved.
- [x] 30. Recovery | Recover from a stale second tab without losing work
  **Pass** — Simulated stale save rejected. Primary and backup intact, second draft recoverable by export. Reconciliation is manual.

## First implementation retest · 30 December 2026

The original score above is the baseline. These targeted checks used the same synthetic workspace, desktop and 390px layouts, plus deterministic schedule and storage tests. Results do not measure perceived stress.

| Check | Evidence after the changes |
|---|---|
| 1, 2, 13, 16, 25 | Today offered the feasible hiring decision at 15:30. The two-hour acquisition review stayed under No slot. Agenda exposed London board, Investor call, Cedar operations and New York CFO in chronological order. During the board meeting the next row showed the investor call. Open day went directly to Wednesday. |
| 3 | Quick Add saved an urgent 17:15 escalation. The same priority, estimate and day could be taken into the full editor. Both showed 105 minutes over for a 30-minute addition to a day already 75 minutes over. The second test entry was cancelled. |
| 4 | Searching for Beacon returned 17 of the original 49 tasks across all dates. On mobile, Today narrowed from four tasks to one, then zero for a made-up company. Clearing search restored all four. Company names are still free text. |
| 6, 7 | With calls in progress, Tasks and Today showed 3h of work, 1h 45m available and 1h 15m over. Filtering the task list left this budget intact. |
| 8 | With both cards visible after scrolling at 1366 × 820, dragging the memo from Thursday to Wednesday changed Wednesday's overload from 72m to 162m and Thursday's margin from 15m to 105m. Dragging back restored both numbers. The funding task stayed put. Offscreen drag initiation still needs physical-pointer verification. |
| 11, 12 | Review surfaced the urgent 15:15 cash approval with its 30m estimate and Choose day above routine items. An unslotted review offered Open day. Known risks changed the action to Finalize despite risks. A task change triggered a refresh warning on the saved draft. |
| 17–23 | Engine checks passed for meeting overlap, fragmentation, timed cutoffs, locks, buffers and off days. The follow-up warm runs measured 112ms median and 154ms p95 for distribution, 7.8ms median and 12.9ms p95 for month calculations. These timings exclude browser rendering. |
| 24, 26 | The five-minute margin and start boundary were checked with a simulated clock. The calendar download includes a ten-minute display alarm for upcoming fixed calls. Delivery after import depends on the calendar. No external calendar import or background notification delivery was tested. |
| 28–30 | Logged 45m of a 120m ordinary review through Task details. After reload, Today showed 75m remaining. Tests verified the same 75m for an accountability commitment, draft compatibility, partial-work history and rollover. |

Checks 5, 26 and 27 remain open for structured handoffs, verified closed-app delivery and recurring calls with named time zones. Retest those on supported devices and calendar clients before relying on Levier as the sole reminder system.
