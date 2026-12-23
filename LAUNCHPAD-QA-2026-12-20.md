# LaunchPad QA · 20 December 2026

Tested the focus worktree locally in Orca using disposable origins for sample tasks and database fixtures. The main workspace stayed separate. The existing mobile Tasks changes were included in the checks.

## Fixes and evidence

| Area | Finding and change | Verification |
| --- | --- | --- |
| Today and Tasks | On Sunday, Today offered 11h 6m while Tasks offered zero. Both now use the same local workdays, hours and whole-minute calculation. | On a day off both showed zero. After enabling Sunday, saving and reloading, both had 10h 58m available and 10h 28m spare for 30m planned. Added fixed-clock coverage for both cases. |
| Settings | Workdays affected the budget but had no controls. Added seven toggles, a day-off explanation on Today, associated hour labels and corrected noon to 12 PM. | Checked the seven controls at 320px, toggled Sunday both ways and confirmed persistence on reload. The weekday default is unchanged. |
| Radar | A single task could trigger “On track” even with no scheduled time. Today's status now uses the plan's time balance. Warnings use a clock and amber styling. | A 30m task on a day off showed “30m over budget”. Weekly, Monthly and All time did not inherit the daily warning. Added render tests at −30m and 0m. |
| Radar rendering | An unused next-deadline lookup ran on populated views. It now runs only for empty views. | 12-task render went from 36 deadline parses to 24. This measures operations, not elapsed time. |
| Shortcuts | Removed stale search and quick-link guidance. Ctrl+R only cycles visible suggestions when there is another choice. | Synthetic keyboard events opened quick add with N and Scratchpad with Ctrl+Q. Escape returned from Settings. Ctrl+R was unhandled without suggestions. OS shortcuts can take priority. |
| Test coverage | A review fixture searched outside the portaled dialog. A legacy radar test failed on a stylesheet import. Fixed both and added a command to discover additional source tests. | Review fixture passed all scenarios and the additional suite passed 24 files. |

## User journeys

- Created a 30m task due today, started focus, paused with a chapter reminder and verified it survived reload. Edited the title and changed priority to High.
- At 320 × 568, All, High Priority and Due Soon showed the sample task. Urgent, Medium, Low and Completed excluded it. The dark menu showed all seven labels and counts. The document stayed 320px wide in all five periods. Header heights were 64px for All time, 123px for Today, 167px for Weekly and Monthly, and 112px for Undated.
- Completed the task using its estimate. Completed today increased to one and pending time fell to zero. Explicitly leaving reflection after the reset warning put the task back in the queue.
- At 1280 × 800, navigated through Today, Growth, Settings and Tasks. Checked page width on Growth, Settings and Tasks. This was a navigation check, not a full Growth feature review.

## Repeatable checks

- Passed `npm test`, `npm run test:focus`, `npm run test:pwa`, `npm run test:extra` and `npm run build`. After the last Radar change, reran the Radar test, focus suite and production build.
- On a fresh disposable origin only, open `tests/db/test-runner.html` (72/72), `tests/db/review-runner.html` (43/43), `tests/migration/migration-runner.html` (passed including rollback and retry) and `tests/reviews/ui-review-fixture.html` (24/24). Review checks included concurrent drafts, closing before autosave, reopening a submitted review and retrying failed saves. Use fresh data when repeating immutable review cases.

## Remaining work in priority order

1. **Make completion expectations clear.** The required reflection asks for five answers of at least 150 words each. Users see a completed task before learning that leaving reflection can reset it. Explain the requirement before completion and show a pending-review state. Preserve the existing accountability rules until a product decision is made.
2. **Clarify longer Radar periods.** Weekly and Monthly still judge urgency by deadline counts. A single large task can exceed the remaining period budget. Compare against the matching period budget and test a short workweek before claiming the user is on track.
3. **Improve small-screen time entry.** At 320 × 568 the minute controls required scrolling. Keep the selected duration in view and test with the phone keyboard open.
4. **Measure loading cost.** The Castle texture chunk was about 603 kB before compression and 157 kB gzip. Check actual network timing on a slower device before deciding whether to split it.

Live multi-device sync, external providers, installed offline behavior, physical touch devices and screen readers remain unverified. The browser checks used resized desktop viewports and local data.
