# LaunchPad design

LaunchPad helps people decide what to work on and whether it fits. Each view should answer one question at a glance. Keep the navigation, type, spacing and control behavior familiar. Give each surface its own composition based on what the person is doing.

## Foundations

Use the theme variables in `src/index.css` and the existing Tailwind serene utilities. Portals inherit the same tokens from the document. Use Poppins with LaunchPad Numerals and system fallbacks. Use Phosphor icons, typically 18–20px, alongside text for unfamiliar actions.

| Role | Dark | Light |
| --- | --- | --- |
| Canvas | #0c151a | #f4f7f6 |
| Panel | #132126 | #ffffff |
| Raised control | #203238 | #eaf1f0 |
| Divider | #2b3e44 | #d8e1e0 |
| Text | #eff6f5 | #162b32 |
| Secondary text | #aababe | #51646c |
| Interactive text | #87e0c6 | #126554 |

Use mint for selection, focus and progress. Pair filled teal actions with legible high-contrast text. Reserve amber for deadlines or caution and coral for risk or destructive actions. Always include the meaning in text or an accessible name. Keep original illustrations, data graphics, character art and priority colors legible against these surfaces.

## Layout and type

- Start with a 4px spacing unit. Use 8px within controls, 12–16px between related fields, 20–24px inside panels and 24–32px between sections.
- Center planning screens within 1180px including gutters. Use 12–16px mobile gutters. Align heading, summary, filters and content. Dense tables and immersive scenes can use more space.
- Titles use 25–34px on desktop and 18–24px on phones. Dialog headings use 18–22px. Use 15–17px for row titles, 14–16px for body copy and 12–14px for secondary details. Use medium or semibold weight and sentence case. Let task names wrap.
- Use 10–12px radii for controls, 16–20px for panels and up to 24px for a focal illustration. Separate adjacent rows with a fine rule. Avoid stacking decorated boxes around individual fields.

## Screen identities

| Surface | Primary question | Distinctive treatment |
| --- | --- | --- |
| Today | What comes next? | The launch over the mountains belongs exclusively to Today. Give the current task and Start focus first priority. |
| Tasks | What fits? | Show planned and available time beside an orbital illustration. Use aligned list rows, quiet priority dots and direct filters. On phones condense the summary and omit scenery. |
| Radar | What is approaching? | Keep the radar plot, time rings and urgency legend. Provide a readable list alternative. |
| Growth and Castle | What changed? | Let milestones, progress and the castle scene supply the color. Keep surrounding controls quiet. |
| Settings and recovery | What will change? | Group related preferences, show consequences near controls and separate destructive operations. |
| Sources and starred sites | Where can I go? | Use a directory of identifiable links with compact actions. |

## Castle

Give the castle the full canvas. An aspirational blue-hour alpine fortress rises from a sculpted cliff headland above a reflective mountain lake and misty ridges. Weathered limestone, dark charcoal-slate shingles, burnished brass gilt (via procedural twilight IBL), mullioned candlelit windows and dark spruce groves belong to this scene. Unbuilt sections appear strictly as a unified dark shadow silhouette with a subtle contour rim — keeping the castle's beauty a mystery until unlocked, with no full-castle preview toggle. Keep colored previews in the builder's catalog so users know what they are buying. Pair every visual state with text.

- The store is a builder’s catalog. Use numbered districts, a count for each, a model preview, a location control and a single build or select action. Keep cost, lock conditions and available cash visible. Use compact pickers on phones and reserve scrolling for the inventory.
- Accountability is a progress report. Separate cash, construction value and net worth from daily activity. Gold marks construction progress and mint marks earnings.
- The ledger is a statement. Lead with the balance, name the item purchased, align signed amounts and keep the date visible at phone widths.

## Windows

- Quick add is a short capture surface. Create and Edit are focused writing forms with a prominent title, schedule and priority, followed by supporting material. Keep cancel and save reachable while scrolling.
- View task is a reading surface. Lead with the task name, then timing, description, checklist and references. Use a different visual hierarchy from the editor.
- Actual time emphasizes the chosen duration. Reflections use a quiet writing area and progress. Scratchpad should feel like a notebook. Confirmation windows state the action and consequence plainly.
- Use one main action per decision. Keep close controls discoverable, preserve Escape and focus restoration, and avoid decorative banners in small dialogs. Respect safe areas, dynamic viewport height, keyboard access and reduced motion. Aim for 44px touch targets.

## Review before shipping

Check 320px and 390px phones, tablet widths and a wide desktop. Exercise empty and populated views, long titles, keyboard focus, menu contrast, overflow, dialog scrolling and returning to the previous view. Check that the pet cannot cover essential controls. Verify changes against real interactions and tests. Add a new illustration only when it gives the screen its own purpose or character.
