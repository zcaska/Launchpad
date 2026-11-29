# Graph Report - LaunchPAD  (2026-11-29)

## Corpus Check
- 209 files · ~504,196 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 13 file(s) not represented in the graph (top: .css 6, (none) 3, .ttf 2)

## Summary
- 1568 nodes · 3435 edges · 90 communities (78 shown, 12 thin omitted)
- Extraction: 99% EXTRACTED · 1% INFERRED · 0% AMBIGUOUS · INFERRED: 28 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `088a841b`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- motion.ts
- App.tsx
- expressions
- GrowthMasteryScreen.tsx
- petState.ts
- package.json
- Mascot.tsx
- ConfettiOverlay.tsx
- taskUrgency.test.ts
- CommitmentRadarWidget.test.ts
- taskUrgency.ts
- compilerOptions
- taskPeriod.test.ts
- timeBudget.ts
- taskReflection.test.ts
- TaskManagementScreen.tsx
- Intelligent Focus Engine Plan
- usePetMotion.ts
- compilerOptions
- AGENTS Governance Instructions
- Progressive Disclosure Favicon Grid Plan
- Build Job
- Verified Dashboard Class Link UI
- Verified Dashboard Focus Workspace UI
- cloudWorkspace.test.ts
- generateMascotAssets.js
- cloudWorkspace.ts
- CloudWorkspaceSettings.tsx
- LaunchPad Web App Shell
- LaunchPad Rocket Favicon Icon
- QuickActionsCard.test.ts
- Project Brief — LaunchPad Experiment: Focus-First & Smart Suggest (No Bookmarks)
- backupReminder.test.ts
- pivots
- sizingGuidance
- PrimaryFocusCard.tsx
- dashboardTodayScope.test.ts
- palette
- specification
- manifest.json
- parts
- taskListProjection.test.ts
- ActualTimeDialog.test.tsx
- LaunchPAD cloud workspaces
- CastlePanel.tsx
- storage.ts
- taskListProjection.ts
- castleModel.ts
- taskPeriod.ts
- castleEconomy.test.ts
- castlePartPreviewRenderer.ts
- castleEconomy.ts
- castleBlueprint.ts
- ref_node_assert
- castleSceneRuntime.ts
- LaunchpadPet.tsx
- PrimaryFocusCard.test.ts
- box
- Sidebar.tsx
- castleJourney.test.ts
- castlePersistence.test.ts
- types/index.ts
- timeBudget.test.ts
- castleFixture.tsx
- castleModel.test.ts
- WorkspaceRecoveryNotice.tsx
- taskReflection.ts
- taskCompletion.ts
- react
- gamification.ts
- useCloudSync.ts
- petEvolution.test.ts
- QuickNote
- pwa.mjs
- devDependencies
- Castle accountability: working specification
- Year-long 3D castle correction
- dependencies
- playTaskCompletionBell
- pwa.test.mjs
- scripts
- ThoughtBubble.test.ts
- SettingsScreen.tsx
- featureGuides.ts

## God Nodes (most connected - your core abstractions)
1. `App()` - 67 edges
2. `react` - 55 edges
3. `QuickNote` - 49 edges
4. `@phosphor-icons/react` - 30 edges
5. `box()` - 25 edges
6. `formatDateKey()` - 25 edges
7. `CastlePanel()` - 24 edges
8. `useCloudSync()` - 18 edges
9. `AppData` - 17 edges
10. `PrimaryFocusCard` - 16 edges

## Surprising Connections (you probably didn't know these)
- `SmartSuggestionCard()` --references--> `Context-Scoped Overview Widgets`  [EXTRACTED]
  src/components/Dashboard/SmartSuggestionCard.tsx → .agents/rules/dashboard-ux.md
- `FocusHeroBanner()` --references--> `Context-Scoped Overview Widgets`  [EXTRACTED]
  src/components/Dashboard/FocusHeroBanner.tsx → .agents/rules/dashboard-ux.md
- `TimeRadarWidget` --references--> `Context-Scoped Overview Widgets`  [EXTRACTED]
  src/components/Dashboard/TimeRadarWidget.tsx → .agents/rules/dashboard-ux.md
- `Fixture()` --calls--> `CastlePanel()`  [EXTRACTED]
  tests/castleFixture.tsx → src/components/Growth/CastlePanel.tsx
- `client` --indirect_call--> `row()`  [INFERRED]
  src/services/cloudWorkspace.test.ts → src/components/Growth/castleModel.ts

## Import Cycles
- None detected.

## Communities (90 total, 12 thin omitted)

### Community 0 - "motion.ts"
Cohesion: 0.08
Nodes (30): @fontsource/poppins, motion, FaviconImage(), FaviconImageProps, getSuggestionHabitIcon(), SmartSuggestionCard(), SmartSuggestionCardProps, SuggestionIcon() (+22 more)

### Community 1 - "App.tsx"
Cohesion: 0.11
Nodes (25): App(), castleGuidance, DashboardCastleBackdrop, GrowthMasteryScreen, SettingsScreen, StarredSitesModal, TaskManagementScreen, WorkspaceApp() (+17 more)

### Community 2 - "expressions"
Cohesion: 0.18
Nodes (11): calm, curious, determined, disappointed, excited, focused, happy, sleepy (+3 more)

### Community 3 - "GrowthMasteryScreen.tsx"
Cohesion: 0.15
Nodes (22): @phosphor-icons/react, CastleOperation, getBadgeSrc(), GrowthMasteryScreen(), GrowthMasteryScreenProps, HorizonTab, calculateHeatmapIntensity(), HeatmapDay (+14 more)

### Community 4 - "petState.ts"
Cohesion: 0.13
Nodes (23): LaunchpadPetProps, PetSpriteProps, Continuity, PetController, PetControllerOptions, readContinuity(), usePetController(), writeContinuity() (+15 more)

### Community 5 - "package.json"
Cohesion: 0.11
Nodes (17): name, private, type, version, autoprefixer, clsx, gh-pages, postcss (+9 more)

### Community 6 - "Mascot.tsx"
Cohesion: 0.11
Nodes (28): Eye(), Mascot, MascotComponent(), MascotProps, Mouth(), SparkleStar(), manifestObj, manifestRaw (+20 more)

### Community 8 - "taskUrgency.test.ts"
Cohesion: 0.05
Nodes (37): collapsedState, denseNodes, denseOverdueTasks, dueTodayInfo, dueTomorrowMorning, emptyDeadlineInfo, expandedState, highMomentumTask (+29 more)

### Community 9 - "CommitmentRadarWidget.test.ts"
Cohesion: 0.08
Nodes (27): CommitmentRadarWidget, CommitmentRadarWidgetProps, RadarPeriod, RadarViewMode, countdown2d12h, countdown4mo12d, countdownAi, countdownDsc (+19 more)

### Community 10 - "taskUrgency.ts"
Cohesion: 0.12
Nodes (18): Subtask, calculateSessionMomentumIndex(), DEFAULT_VISIBLE_SUBTASKS, getTopOpportunity(), OpportunityRankingOptions, OpportunityScoreBreakdown, OpportunityTag, PRIORITY_SCORES (+10 more)

### Community 11 - "compilerOptions"
Cohesion: 0.11
Nodes (17): compilerOptions, allowImportingTsExtensions, isolatedModules, jsx, lib, module, moduleResolution, noEmit (+9 more)

### Community 12 - "taskPeriod.test.ts"
Cohesion: 0.08
Nodes (23): customRange, dec31, feb29, futureRange, inverted, invertedResult, jan15End, jan31 (+15 more)

### Community 13 - "timeBudget.ts"
Cohesion: 0.08
Nodes (32): Focus Dashboard UX Heuristics, FocusHeroBanner(), FocusHeroBannerProps, mockBuffer, mockTaskLoad, mockTimeRemaining, testProps, TimeRadarWidget (+24 more)

### Community 14 - "taskReflection.test.ts"
Cohesion: 0.02
Nodes (112): abandoned, actions, actuallyLate, afterCancel, aheadOfClockData, alreadyCounted, alreadySettled, answers (+104 more)

### Community 15 - "TaskManagementScreen.tsx"
Cohesion: 0.12
Nodes (15): PendingTaskCompletion, TaskEditorDialog(), TaskEditorDialogProps, FilterTab, TaskRow, taskTabCount(), TaskScreenFixture(), TaskManagementScreen() (+7 more)

### Community 16 - "Intelligent Focus Engine Plan"
Cohesion: 0.25
Nodes (8): Self-Learning Bandit Recommendation Engine, Contextual Intercept Focus System, Intelligent Focus Engine Plan, Time Capacity Engine, Daily Focus Intention, LaunchPad Focus Dashboard & Redirect Hub, Dual-Mode Quick Scratchpad, Time Snatch Extension Integration

### Community 17 - "usePetMotion.ts"
Cohesion: 0.21
Nodes (17): calculatePlacement(), calculateRoamTarget(), clampCoordinate(), DEFAULT_ROAM_RADIUS_PX, getDefaultPosition(), getScreenBounds(), loadSavedPosition(), MASCOT_BOUNDS (+9 more)

### Community 18 - "compilerOptions"
Cohesion: 0.25
Nodes (7): compilerOptions, allowSyntheticDefaultImports, composite, module, moduleResolution, skipLibCheck, include

### Community 20 - "AGENTS Governance Instructions"
Cohesion: 0.50
Nodes (4): AGENTS Governance Instructions, Subagent Execution Policy, CLAUDE Architectural Guidelines, Cline Rules Project Context

### Community 21 - "Progressive Disclosure Favicon Grid Plan"
Cohesion: 0.67
Nodes (3): Domain Nesting & Auto-Clustering, Floating Hover Preview Cards, Progressive Disclosure Favicon Grid Plan

### Community 22 - "Build Job"
Cohesion: 1.00
Nodes (3): Build Job, Deploy Job, Deploy to GitHub Pages Workflow

### Community 26 - "cloudWorkspace.test.ts"
Cohesion: 0.03
Nodes (56): anotherEdit, cache, cleanWorkspace, client, completed, delayed, desktop, deviceLocal (+48 more)

### Community 27 - "generateMascotAssets.js"
Cohesion: 0.17
Nodes (14): buildMascotSvg(), __dirname, expressions, __filename, getDefs(), manifestJson, neutralSvg, outDir (+6 more)

### Community 28 - "cloudWorkspace.ts"
Cohesion: 0.15
Nodes (20): ACTIVE_CLOUD_KEY, applyRemoteTasks, cacheKey(), clients, CloudAcknowledgement, CloudProject, CloudRevisionDecision, createCloudCacheWriter() (+12 more)

### Community 29 - "CloudWorkspaceSettings.tsx"
Cohesion: 0.36
Nodes (9): @supabase/supabase-js, restore(), CloudWorkspaceSettings(), CLOUD_PROJECTS_KEY, DEFAULT_CLOUD_PROJECT, getCloudClient(), openCloudWorkspace(), readCloudProjects() (+1 more)

### Community 33 - "QuickActionsCard.test.ts"
Cohesion: 0.32
Nodes (4): QuickActionsCard(), QuickActionsCardProps, expectedActions, propsTest

### Community 34 - "Project Brief — LaunchPad Experiment: Focus-First & Smart Suggest (No Bookmarks)"
Cohesion: 0.29
Nodes (6): 1. Executive Summary & Goals, 2. Stack & Architecture Rationale, 3. Resolved Decisions (from User Consultation), 4. Explicit Non-Goals, 5. Open Risks & Mitigation, Project Brief — LaunchPad Experiment: Focus-First & Smart Suggest (No Bookmarks)

### Community 35 - "backupReminder.test.ts"
Cohesion: 0.13
Nodes (10): dismissalKey(), dismissBackupReminder(), inMemoryDismissals, isBackupReminderDismissed(), blockedCycle, firstReminderCycle, nextReminderCycle, originalWindow (+2 more)

### Community 36 - "pivots"
Cohesion: 0.11
Nodes (19): x, y, x, y, x, y, x, y (+11 more)

### Community 37 - "sizingGuidance"
Cohesion: 0.11
Nodes (19): size, usage, size, usage, size, usage, size, usage (+11 more)

### Community 38 - "PrimaryFocusCard.tsx"
Cohesion: 0.18
Nodes (26): SafeDescription(), cleanTextPiece(), SafeDescriptionProps, Segment, deriveDeadlineMetrics(), formatDeadlineDateLabel(), parseSubtaskContent(), PrimaryFocusCard (+18 more)

### Community 39 - "dashboardTodayScope.test.ts"
Cohesion: 0.10
Nodes (18): allNotes, dueToday, dueTodayIds, emptyActive, emptyNotes, emptyToday, futureTask, futureUrgency (+10 more)

### Community 40 - "palette"
Cohesion: 0.22
Nodes (9): palette, ambientGlow, baseOrange, eyeDark, eyeHighlight, finOrange, highlight, shadow (+1 more)

### Community 41 - "specification"
Cohesion: 0.29
Nodes (7): specification, body, character, face, fins, limbs, purity

### Community 42 - "manifest.json"
Cohesion: 0.33
Nodes (5): aspectRatio, description, name, version, viewBox

### Community 43 - "parts"
Cohesion: 0.15
Nodes (13): files, canonicalNeutral, parts, poses, body, eyesNeutral, leftFin, mouthSmile (+5 more)

### Community 44 - "taskListProjection.test.ts"
Cohesion: 0.09
Nodes (23): after, afterMidnight, before, beforeMidnight, clocks, customRange, exclusiveBoundary, importedClocks (+15 more)

### Community 45 - "ActualTimeDialog.test.tsx"
Cohesion: 0.11
Nodes (29): clockMarks, DurationDial(), DurationDialProps, DurationUnit, EstimatedDurationPicker(), EstimatedDurationPickerProps, ActualTimeDialog(), ActualTimeDialogProps (+21 more)

### Community 46 - "LaunchPAD cloud workspaces"
Cohesion: 0.40
Nodes (4): Add another project, Enable public registration for the shared project, LaunchPAD cloud workspaces, Sync behavior

### Community 47 - "CastlePanel.tsx"
Cohesion: 0.09
Nodes (29): CASTLE_CATALOG, CASTLE_CATALOG_IDS, CastleDialog, CastlePanel(), CastleStore(), categories, Category, District (+21 more)

### Community 48 - "storage.ts"
Cohesion: 0.10
Nodes (40): findDamagedData(), StorageRecovery(), DEFAULT_SEED_DATA, applyLocalClear(), backupListeners, BackupStatus, cancelPendingAppDataSave(), clearAllLocalData() (+32 more)

### Community 49 - "taskListProjection.ts"
Cohesion: 0.13
Nodes (19): classifyDeadline(), DeadlineClock, deadlineLabel(), DeadlineStatus, isDueSoon(), matchesQuery(), priorityFilters, priorityRank() (+11 more)

### Community 50 - "castleModel.ts"
Cohesion: 0.11
Nodes (19): arch(), CASTLE_ELEMENTS, elementsById, elevatedSites, elevateSite(), faceSide, faceUp, fencing() (+11 more)

### Community 51 - "taskPeriod.ts"
Cohesion: 0.24
Nodes (16): useTaskView(), addDays(), DateRange, deadlineDate(), defaultPeriodRange(), getTaskPeriod(), isValidLocalDate(), localDate() (+8 more)

### Community 52 - "castleEconomy.test.ts"
Cohesion: 0.07
Nodes (29): commitTask(), substituteCommitment(), substituteWithOpenTasks(), afterClaim, castle, closedExempt, commitments, completed (+21 more)

### Community 54 - "castlePartPreviewRenderer.ts"
Cohesion: 0.11
Nodes (23): CastleShape, CastleVector, ModelPrimitive, drawCastlePartPreview(), getCastlePreview(), getPattern(), meshTriangles(), patternKeys (+15 more)

### Community 55 - "castleEconomy.ts"
Cohesion: 0.18
Nodes (25): SettingsScreen(), day(), funded(), activateEconomy(), appendEarning(), CastleMission, changeDailyGoal(), Commitment (+17 more)

### Community 56 - "castleBlueprint.ts"
Cohesion: 0.19
Nodes (19): canonicalPart(), checkDate(), getBlueprintLockReason(), getBlueprintPrice(), getBlueprintProgress(), getDisciplineDays(), getOwnedBlueprintIds(), legacyBlueprintIds (+11 more)

### Community 57 - "ref_node_assert"
Cohesion: 0.10
Nodes (16): react-dom, prompts, TaskClearReflection(), daily, markup, words(), activeEstimate, create (+8 more)

### Community 58 - "castleSceneRuntime.ts"
Cohesion: 0.18
Nodes (16): three, createCastleGeometry(), getCastleElementBounds(), getUnitBounds(), all, boundedPan, empty, frame (+8 more)

### Community 59 - "LaunchpadPet.tsx"
Cohesion: 0.16
Nodes (14): LaunchpadPet, LaunchpadPetComponent(), STATE_QUOTE_CATEGORY_MAP, getPetQuote(), QUOTE_LIBRARY, QuoteCategory, recentHistory, resetQuoteHistory() (+6 more)

### Community 60 - "PrimaryFocusCard.test.ts"
Cohesion: 0.11
Nodes (16): afterACompleted, afterAllCompleted, allCompletedQueue, collapsedState, defaultPick, expandedState, explicitPick, mockSubtasks (+8 more)

### Community 61 - "box"
Cohesion: 0.23
Nodes (28): armillary(), bell(), box(), brazier(), buttress(), calico(), cone(), crown() (+20 more)

### Community 62 - "Sidebar.tsx"
Cohesion: 0.12
Nodes (17): delWith, delWithout, hiddenWith, hiddenWithout, initialFolders, initialLinks, treeVisible, treeWith (+9 more)

### Community 63 - "castleJourney.test.ts"
Cohesion: 0.15
Nodes (12): settlePastDays(), answers, completed, data, earlyReview, economy, excused, missed (+4 more)

### Community 64 - "castlePersistence.test.ts"
Cohesion: 0.13
Nodes (14): cloud, economy, fakeStorage, latest, memory, mixed, mixedApp, original (+6 more)

### Community 65 - "types/index.ts"
Cohesion: 0.13
Nodes (13): HeaderProps, BookmarkClassificationConfidence, BookmarkClassificationResult, BookmarkClassificationRule, DaySchedule, FolderColor, FolderTreeNode, ImportBookmarkResult (+5 more)

### Community 66 - "timeBudget.test.ts"
Cohesion: 0.13
Nodes (13): refDate, taskDue1w, taskDue24h, taskDue26h, taskDue2d12h36m, taskDue30m, taskDue4mo12d, taskDue5h (+5 more)

### Community 67 - "castleFixture.tsx"
Cohesion: 0.25
Nodes (10): appendCommitment(), commitOpenTask(), offerMission(), completedMissionTasks, Fixture(), fixtureEconomy(), fixtureTask(), replaceableTask (+2 more)

### Community 68 - "castleModel.test.ts"
Cohesion: 0.15
Nodes (13): castleElements(), getCastleElement(), allPrimitives, archFaces, cat, catFaces, estate, estateSize (+5 more)

### Community 69 - "WorkspaceRecoveryNotice.tsx"
Cohesion: 0.29
Nodes (11): WorkspaceRecoveryNotice(), archiveCloudCopy(), cloudDraftPrefix(), readCloudConflictDrafts(), removeCloudConflictDraft(), readLocalConflictDrafts(), removeLocalConflictDraft(), createStorageDraftKey() (+3 more)

### Community 70 - "taskReflection.ts"
Cohesion: 0.28
Nodes (18): findReflectionCommitment(), partialProgressLedgerId(), tasksDueToday(), applyCompletedTaskReflection(), applyPartialTaskReflection(), canRegisterReflectionTasks(), currentDayWorkIsComplete(), getCommittedReflectionTasks() (+10 more)

### Community 71 - "taskCompletion.ts"
Cohesion: 0.24
Nodes (11): elapsedSeconds(), FOCUS_TIMER_STORAGE_KEY, FocusTimerState, formatElapsed(), loadFocusTimer(), saveFocusTimer(), storageMap, EditorFields (+3 more)

### Community 72 - "react"
Cohesion: 0.23
Nodes (11): react, MASCOT_STATE_POSES, getPetMotionClass(), PetSpriteComponent(), resolveMascotVisual(), coffee, excited, idle (+3 more)

### Community 73 - "gamification.ts"
Cohesion: 0.30
Nodes (10): getHeroById(), calculateTaskXp(), computeNextStreak(), evaluateUnlockedHeroes(), formatDateKey(), getHeroVisibilityState(), getStreakMultiplier(), PRIORITY_MULTIPLIERS (+2 more)

### Community 74 - "useCloudSync.ts"
Cohesion: 0.36
Nodes (13): applyRemoteData(), clearCloudWorkspaceData(), cloudData(), editCloudRecord(), migrateCloudScope(), prepareCloudWrite(), readCloudRecord(), reconcileCloudRevision() (+5 more)

### Community 75 - "petEvolution.test.ts"
Cohesion: 0.33
Nodes (7): HERO_ROSTER, HeroLevelDef, earnedPetLevel(), petAccessories(), petEvolutionMessage(), excited, progress

### Community 76 - "QuickNote"
Cohesion: 0.22
Nodes (10): getLocalDateString(), MomentumCard(), MomentumCardProps, MomentumTimeframe, mockGamification, mockGrowthHistory, mockTasks, propsTest (+2 more)

### Community 77 - "pwa.mjs"
Cohesion: 0.25
Nodes (4): vite, @vitejs/plugin-react, createServiceWorker(), pwaPlugin()

### Community 78 - "devDependencies"
Cohesion: 0.14
Nodes (14): devDependencies, autoprefixer, gh-pages, postcss, tailwindcss, @tailwindcss/container-queries, tsx, @types/node (+6 more)

### Community 79 - "Castle accountability: working specification"
Cohesion: 0.29
Nodes (6): Castle accountability: working specification, Castle screen direction, Decisions, Engineering constraints, Further provisional defaults, Provisional economy defaults (builder choices, not user-approved constants)

### Community 80 - "Year-long 3D castle correction"
Cohesion: 0.50
Nodes (3): Implementation decisions (builder defaults), Work packages, Year-long 3D castle correction

### Community 83 - "dependencies"
Cohesion: 0.20
Nodes (10): dependencies, clsx, @fontsource/poppins, motion, @phosphor-icons/react, react, react-dom, @supabase/supabase-js (+2 more)

### Community 84 - "playTaskCompletionBell"
Cohesion: 0.48
Nodes (4): playTaskCompletionBell(), prepareTaskCompletionSound(), main(), context

### Community 85 - "pwa.test.mjs"
Cohesion: 0.25
Nodes (5): caches, deleted, handlers, source, stores

### Community 86 - "scripts"
Cohesion: 0.25
Nodes (8): scripts, build, deploy, dev, predeploy, preview, test, test:pwa

### Community 87 - "ThoughtBubble.test.ts"
Cohesion: 0.29
Nodes (3): __dirname, __filename, source

### Community 88 - "SettingsScreen.tsx"
Cohesion: 0.47
Nodes (4): SettingsScreenProps, CloudRecord, CloudWorkspace, AppData

## Knowledge Gaps
- **26 isolated node(s):** `autoprefixer`, `clsx`, `gh-pages`, `postcss`, `tailwind-merge` (+21 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 840 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **12 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `react` connect `react` to `motion.ts`, `App.tsx`, `GrowthMasteryScreen.tsx`, `petState.ts`, `package.json`, `Mascot.tsx`, `ConfettiOverlay.tsx`, `CommitmentRadarWidget.test.ts`, `timeBudget.ts`, `TaskManagementScreen.tsx`, `usePetMotion.ts`, `CloudWorkspaceSettings.tsx`, `QuickActionsCard.test.ts`, `PrimaryFocusCard.tsx`, `taskListProjection.test.ts`, `ActualTimeDialog.test.tsx`, `CastlePanel.tsx`, `storage.ts`, `taskPeriod.ts`, `ref_node_assert`, `LaunchpadPet.tsx`, `Sidebar.tsx`, `types/index.ts`, `castleFixture.tsx`, `castleModel.test.ts`, `WorkspaceRecoveryNotice.tsx`, `useCloudSync.ts`, `petEvolution.test.ts`, `QuickNote`, `SettingsScreen.tsx`?**
  _High betweenness centrality (0.109) - this node is a cross-community bridge._
- **Are the 2 inferred relationships involving `App()` (e.g. with `getBackupStatus()` and `getPrimarySaveStatus()`) actually correct?**
  _`App()` has 2 INFERRED edges - model-reasoned connections that need verification._
- **What connects `autoprefixer`, `clsx`, `gh-pages` to the rest of the system?**
  _26 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `motion.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.08205128205128205 - nodes in this community are weakly interconnected._
- **Why does `QuickNote` connect `QuickNote` to `App.tsx`, `GrowthMasteryScreen.tsx`, `taskUrgency.test.ts`, `CommitmentRadarWidget.test.ts`, `taskUrgency.ts`, `taskPeriod.test.ts`, `timeBudget.ts`, `taskReflection.test.ts`, `TaskManagementScreen.tsx`, `PrimaryFocusCard.tsx`, `dashboardTodayScope.test.ts`, `taskListProjection.test.ts`, `ActualTimeDialog.test.tsx`, `CastlePanel.tsx`, `storage.ts`, `taskListProjection.ts`, `taskPeriod.ts`, `castleEconomy.ts`, `PrimaryFocusCard.test.ts`, `Sidebar.tsx`, `castleJourney.test.ts`, `types/index.ts`, `timeBudget.test.ts`, `castleFixture.tsx`, `taskReflection.ts`, `taskCompletion.ts`, `gamification.ts`?**
  _High betweenness centrality (0.077) - this node is a cross-community bridge._
- **Should `App.tsx` be split into smaller, more focused modules?**
  _Cohesion score 0.11088709677419355 - nodes in this community are weakly interconnected._
- **Why does `@phosphor-icons/react` connect `GrowthMasteryScreen.tsx` to `motion.ts`, `App.tsx`, `QuickActionsCard.test.ts`, `types/index.ts`, `package.json`, `PrimaryFocusCard.tsx`, `Mascot.tsx`, `CommitmentRadarWidget.test.ts`, `QuickNote`, `timeBudget.ts`, `CastlePanel.tsx`, `TaskManagementScreen.tsx`, `SettingsScreen.tsx`, `ref_node_assert`, `Sidebar.tsx`?**
  _High betweenness centrality (0.021) - this node is a cross-community bridge._