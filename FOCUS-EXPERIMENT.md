# LaunchPAD · Today design experiment

**Question** — When someone opens LaunchPAD halfway through a busy day, can they identify a manageable action, see how much time is left and return after a distraction?

The experiment keeps the existing task data, calendar rules, actual-time confirmation, Castle and Growth. It changes how Home introduces them. ADHD is a diverse audience. These choices need testing with people who use planners in different ways.

## Three directions considered

| Direction | Strength | Cost | Decision |
| --- | --- | --- | --- |
| Full-day timeline | Makes fixed appointments and gaps easy to compare | LaunchPAD knows deadlines and estimates. It rarely knows actual start times. A timeline implies a schedule that a person would have to maintain. | Revisit for explicitly scheduled blocks. |
| A single plain task | Very little to scan during work | Hides the rest of the day at the moment someone is deciding what to take on. | Use after Start focus. |
| Illustrated Today with a small queue | Gives the eye a stable starting point. Someone can change the suggestion and see capacity before committing. | Artwork and a second view can distract. | Default Plan. Keep the illustration still and remove it during focus. Radar stays one click away. |

## Research translated into design

- [W3C cognitive accessibility guidance on focus](https://www.w3.org/WAI/WCAG2/supplemental/objectives/o5-user-focus/) recommends limiting interruptions and unnecessary content. Today shows a single prominent action. The quiet view removes the queue, navigation, moving companion and scene. Capture and Back remain available.
- [W3C on reducing cognitive demands](https://www.w3.org/WAI/WCAG2/supplemental/patterns/o6p05-low-cognition/) informed the labelled navigation, the first unfinished step and the direct time difference. Someone should be able to learn how far over budget they are without subtracting two numbers.
- [Tran and colleagues, CHI 2024](https://cs.ou.edu/~jpark/papers/ADHD.pdf) studied visualization tasks with 70 participants with ADHD and 77 without. Preference and measured performance could diverge. Use one labelled bar for reading a quantity. Keep Radar for exploration and measure both preference and accuracy. The study did not test LaunchPAD.
- [Leroy and Glomb on interruptions](https://www.washington.edu/news/2018/01/16/task-interrupted-a-plan-for-returning-helps-you-move-on/) studied planning how to resume work. This prompted the optional question “Where will you pick up?” Their work was about interruptions in general. The benefit of this specific interaction is untested.
- [NICE NG87, environmental modifications](https://www.nice.org.uk/guidance/ng87/chapter/Recommendations) emphasizes individual needs. Our options for switching views and using written cues reflect that principle. The palette and illustration are design choices, with no claim of clinical benefit.

## Visual language and behavior

Keep the existing type family. The task title has first priority, then the action, then time and context. Deep blue-green frames the landscape. Pale mint marks the main action. Warm amber calls out time pressure, paired with words or numbers. Navigation uses words alongside icons. On a phone the picture moves above the title and capacity precedes the queue. The illustration is a local, decorative SVG.

Quick Add accepts undated thoughts. The separate first-task field specifies today and a 30-minute estimate. Unscheduled work stays out of today's budget. With no pending work today, offer the oldest missed deadline or latest undated item, leaving any change to the user.

An explicit selection wins, then a paused task due today, then the deadline and priority ordering. Show up to three alternatives initially. The return note is optional. One note per workspace in this browser tab survives reload when session storage is available. A new note replaces the old one. It never enters cloud sync. Completion, deletion or explicit clearing removes it. A task moved off today no longer appears as a focus choice.

## Before merging

Compare main and this branch with the same fictional tasks. Counterbalance which version participants see first. Ask consent and avoid collecting personal task content. Include users who prefer dense layouts and people who use keyboards, zoom or small screens.

| Scenario | Observe |
| --- | --- |
| Open a busy day with six tasks and begin the second task | Time to first intentional action, selection mistakes, ability to override the recommendation |
| Compare 90 minutes of work with 65 minutes available | Correct answer of 25 minutes over, time to answer, confidence and chart preference |
| Pause, handle an unrelated request, then reload | Correct task and next step, time to resume, whether the note feels worth entering |
| Capture an undated thought and later assign it to today | Findability, preserved text, budget changes once |
| Return after a missed day or finish a checklist | Ability to find overdue work, no unintended rescheduling, one actual-time confirmation |

Record preference separately from completion, errors and elapsed time. Treat loss of work or missed deadlines as blockers. Revisit the default if people enjoy the view but take longer to start or overlook commitments. Verify cloud switching and sync on disposable accounts before merging. Compare production timings on the same device before making a speed claim.

Run `npm test`, `npm run test:focus`, `npm run test:pwa` and `npm run build` for regression coverage.
