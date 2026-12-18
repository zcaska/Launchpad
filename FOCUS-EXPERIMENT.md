# LaunchPAD focus experiment

This branch tests whether people can capture an intention, return after an interruption and take one useful action without navigating several screens. ADHD is part of the audience brief. These are design hypotheses to test with people who have different preferences.

## Product decisions

- Quick Add starts undated. Unscheduled work stays outside daily budgets. The Home card can explicitly assign today's deadline to an undated task. Imported invalid dates go through the editor.
- When today is empty, surface the oldest missed deadline or the latest undated task. Keep focus ideas available by request. No automatic penalties, rescheduling or commitments.
- With work due today, order by earliest deadline minute, higher priority, shorter estimate, then creation time and ID. Manual selection takes precedence. The first card uses the warning palette when time left is at or below the estimate.
- Just this task keeps the selected task, exposes the next unfinished checklist step and offers a way back. The last step uses normal time confirmation. The mode is temporary. No timer, new persistent fields, analytics or sync schema changes.

## Before merging

Compare this branch and main with equivalent local sample tasks. Alternate which version each tester sees first. Ask permission before collecting feedback. Record only task success, actions, time to first useful action, wrong turns and optional comments without personal task content.

| Scenario | Check |
| --- | --- |
| Save a thought without a date, then find it | Visible from Home or Tasks without guessing a filter. Today’s workload remains unchanged. |
| Assign it to today | One action from its Home card. Budget changes once. |
| Enter a title, date and priority, then switch editors | All fields survive. Cancelling creates nothing. |
| Return after an interruption | Find the selected task and next step. Leave the single-task view easily. |
| Record actual time | Accept or edit an estimate, cancel or confirm. Verify review and rewards once. |
| Miss a day | Past-due work remains discoverable and existing deadlines stay intact. |

Run `npm test`, `npm run test:focus`, `npm run test:pwa` and `npm run build`. Check keyboard navigation, light and dark themes, narrow displays, reduced motion and long lists. Compare production-build timings on the same device before claiming any performance gain. Verify workspace switching and sync separately with disposable workspaces. Keep the experiment isolated until the flows are reliable and testers find them useful.
