# Graph Report - launchpad  (2026-12-25)

## Corpus Check
- 225 files · ~524,592 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 22 file(s) not represented in the graph (top: .css 13, (none) 3, .csv 2)

## Summary
- 2227 nodes · 5059 edges · 109 communities (96 shown, 13 thin omitted)
- Extraction: 99% EXTRACTED · 1% INFERRED · 0% AMBIGUOUS · INFERRED: 43 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `2dcf957e`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- ref_node_assert
- App.tsx
- expressions
- GrowthMasteryScreen.tsx
- petState.ts
- package.json
- Mascot.tsx
- SettingsScreen.tsx
- taskUrgency.test.ts
- QuickNote
- StorageRecovery.test.tsx
- compilerOptions
- taskPeriod.test.ts
- recommender.ts
- taskReflection.test.ts
- cylinder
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
- createCloudCacheWriter
- CloudWorkspaceSettings.tsx
- LaunchPad Web App Shell
- LaunchPad Rocket Favicon Icon
- QuickActionsCard.test.ts
- Project Brief — LaunchPad Experiment: Focus-First & Smart Suggest (No Bookmarks)
- backupReminder.test.ts
- pivots
- sizingGuidance
- @phosphor-icons/react
- dashboardTodayScope.test.ts
- palette
- specification
- manifest.json
- parts
- GuideTarget.tsx
- ActualTimeDialog.test.tsx
- LaunchPAD cloud workspaces
- CastlePanel.tsx
- storage.ts
- TaskManagementScreen.tsx
- castleModel.ts
- taskCompletion.ts
- castleEconomy.test.ts
- castlePartPreviewRenderer.ts
- castleEconomy.ts
- castleBlueprint.ts
- taskDialog.test.tsx
- castleSceneRuntime.ts
- LaunchpadPet.tsx
- PrimaryFocusCard.test.ts
- playTaskCompletionBell
- test-folder-actions.ts
- castleJourney.test.ts
- castlePersistence.test.ts
- types/index.ts
- timeBudget.test.ts
- castleFixture.tsx
- castleModel.test.ts
- legacyBackup.ts
- taskReflection.ts
- focusTimer.ts
- react
- gamification.ts
- cloudWorkspace.ts
- DatabaseError
- Sidebar.tsx
- runUiReviewTests.ts
- devDependencies
- Castle accountability: working specification
- Year-long 3D castle correction
- dependencies
- pwa.test.mjs
- scripts
- ThoughtBubble.test.ts
- FeatureGuideContext.tsx
- repository.ts
- importedTaskBehavior.test.ts
- converter.ts
- stagedCopy.ts
- taskLifecycle.ts
- LaunchpadDatabase
- MockIDBDatabase
- timeBudget.ts
- localReviewService.ts
- browserTestSuite.ts
- runBrowserTests.ts
- Today.tsx
- focusResume.test.ts
- LaunchPad design
- LaunchPAD · Today design experiment
- LaunchPad QA · 20 December 2026
- Curated catalog: proposed removals
- 20 proposed replacement sources
- revised-20-sources.md
- reflectWork

## God Nodes (most connected - your core abstractions)
1. `App()` - 79 edges
2. `react` - 67 edges
3. `QuickNote` - 48 edges
4. `@phosphor-icons/react` - 37 edges
5. `DatabaseError` - 30 edges
6. `box()` - 28 edges
7. `react-dom` - 28 edges
8. `formatDateKey()` - 25 edges
9. `LaunchpadDatabaseImpl` - 24 edges
10. `CastlePanel()` - 23 edges

## Surprising Connections (you probably didn't know these)
- `SmartSuggestionCard()` --references--> `Context-Scoped Overview Widgets`  [EXTRACTED]
  src/components/Dashboard/SmartSuggestionCard.tsx → .agents/rules/dashboard-ux.md
- `TimeRadarWidget` --references--> `Context-Scoped Overview Widgets`  [EXTRACTED]
  src/components/Dashboard/TimeRadarWidget.tsx → .agents/rules/dashboard-ux.md
- `openFixtureDb()` --calls--> `openLaunchpadDatabase()`  [EXTRACTED]
  tests/db/reviewBehaviorSuite.ts → src/services/db/repository.ts
- `runAllBrowserTests()` --calls--> `getDatabaseName()`  [EXTRACTED]
  tests/db/browserTestSuite.ts → src/services/db/schema.ts
- `Fixture()` --calls--> `CastlePanel()`  [EXTRACTED]
  tests/castleFixture.tsx → src/components/Growth/CastlePanel.tsx

## Import Cycles
- None detected.

## Communities (109 total, 13 thin omitted)

### Community 0 - "ref_node_assert"
Cohesion: 0.16
Nodes (9): @fontsource/poppins, react-dom, prompts, TaskClearReflection(), daily, markup, words(), context (+1 more)

### Community 1 - "App.tsx"
Cohesion: 0.10
Nodes (25): App(), castleGuidance, DashboardCastleBackdrop, GrowthMasteryScreen, preloadGrowth(), preloadSettings(), preloadStarredSites(), preloadTasks() (+17 more)

### Community 2 - "expressions"
Cohesion: 0.18
Nodes (11): calm, curious, determined, disappointed, excited, focused, happy, sleepy (+3 more)

### Community 3 - "GrowthMasteryScreen.tsx"
Cohesion: 0.17
Nodes (21): CastleOperation, getBadgeSrc(), GrowthMasteryScreen(), GrowthMasteryScreenProps, HorizonTab, calculateHeatmapIntensity(), HeatmapDay, IntensityLevel (+13 more)

### Community 4 - "petState.ts"
Cohesion: 0.13
Nodes (23): LaunchpadPetProps, PetSpriteProps, Continuity, PetController, PetControllerOptions, readContinuity(), usePetController(), writeContinuity() (+15 more)

### Community 5 - "package.json"
Cohesion: 0.11
Nodes (18): name, private, type, version, autoprefixer, clsx, gh-pages, postcss (+10 more)

### Community 6 - "Mascot.tsx"
Cohesion: 0.12
Nodes (27): Eye(), MascotComponent(), MascotProps, Mouth(), SparkleStar(), manifestObj, manifestRaw, publicAssetsDir (+19 more)

### Community 7 - "SettingsScreen.tsx"
Cohesion: 0.39
Nodes (6): burstTarget(), COLORS, ConfettiOverlay(), SettingsScreen(), Mascot, MascotShowcaseModal()

### Community 8 - "taskUrgency.test.ts"
Cohesion: 0.04
Nodes (59): Subtask, now, calculateSessionMomentumIndex(), calculateTaskOpportunityScore(), calculateTaskUrgency(), DEFAULT_VISIBLE_SUBTASKS, getTopOpportunity(), OpportunityRankingOptions (+51 more)

### Community 9 - "QuickNote"
Cohesion: 0.06
Nodes (36): PendingTaskCompletion, CommitmentRadarWidgetProps, getPriorityRingColor(), PRIORITY_RING_COLOR_MAP, RadarPeriod, RadarViewMode, countdown2d12h, countdown4mo12d (+28 more)

### Community 10 - "StorageRecovery.test.tsx"
Cohesion: 0.18
Nodes (4): markup, onlyBackup, withBackup, MockLocalStorage

### Community 11 - "compilerOptions"
Cohesion: 0.11
Nodes (17): compilerOptions, allowImportingTsExtensions, isolatedModules, jsx, lib, module, moduleResolution, noEmit (+9 more)

### Community 12 - "taskPeriod.test.ts"
Cohesion: 0.07
Nodes (44): CommitmentRadarWidget, screen(), useTaskView(), addDays(), DateRange, defaultPeriodRange(), getTaskPeriod(), localDate() (+36 more)

### Community 13 - "recommender.ts"
Cohesion: 0.08
Nodes (32): FaviconImage(), FaviconImageProps, blank, PersonalSourcesModal(), PersonalSourcesModalProps, CURATED_FOCUS_SUGGESTIONS, CALM_QUOTES, DEFAULT_INITIAL_PREFERENCES (+24 more)

### Community 14 - "taskReflection.test.ts"
Cohesion: 0.02
Nodes (116): abandoned, actions, actuallyLate, afterCancel, aheadOfClockData, alreadyCounted, alreadySettled, answers (+108 more)

### Community 15 - "cylinder"
Cohesion: 0.31
Nodes (19): basilica(), brazier(), calico(), cone(), crown(), cylinder(), falcon(), head() (+11 more)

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
Cohesion: 0.67
Nodes (3): AGENTS Governance Instructions, CLAUDE Architectural Guidelines, Cline Rules Project Context

### Community 21 - "Progressive Disclosure Favicon Grid Plan"
Cohesion: 0.67
Nodes (3): Domain Nesting & Auto-Clustering, Floating Hover Preview Cards, Progressive Disclosure Favicon Grid Plan

### Community 22 - "Build Job"
Cohesion: 1.00
Nodes (3): Build Job, Deploy Job, Deploy to GitHub Pages Workflow

### Community 26 - "cloudWorkspace.test.ts"
Cohesion: 0.03
Nodes (63): anotherEdit, cache, cleanWorkspace, client, compactedEconomy, compactedSnapshot, completed, converged (+55 more)

### Community 27 - "generateMascotAssets.js"
Cohesion: 0.17
Nodes (14): buildMascotSvg(), __dirname, expressions, __filename, getDefs(), manifestJson, neutralSvg, outDir (+6 more)

### Community 28 - "createCloudCacheWriter"
Cohesion: 0.21
Nodes (17): WorkspaceRecoveryNotice(), archiveCloudCopy(), cacheKey(), cloudDraftPrefix(), createCloudCacheWriter(), deviceFields(), readCloudConflictDrafts(), removeCloudConflictDraft() (+9 more)

### Community 29 - "CloudWorkspaceSettings.tsx"
Cohesion: 0.25
Nodes (15): WorkspaceApp(), restore(), CloudWorkspaceSettings(), CLOUD_PROJECTS_KEY, DEFAULT_CLOUD_PROJECT, getCloudClient(), initialCloudRecord(), openCloudWorkspace() (+7 more)

### Community 33 - "QuickActionsCard.test.ts"
Cohesion: 0.32
Nodes (4): QuickActionsCard(), QuickActionsCardProps, expectedActions, propsTest

### Community 34 - "Project Brief — LaunchPad Experiment: Focus-First & Smart Suggest (No Bookmarks)"
Cohesion: 0.29
Nodes (6): 1. Executive Summary & Goals, 2. Stack & Architecture Rationale, 3. Resolved Decisions (from User Consultation), 4. Explicit Non-Goals, 5. Open Risks & Mitigation, Project Brief — LaunchPad Experiment: Focus-First & Smart Suggest (No Bookmarks)

### Community 35 - "backupReminder.test.ts"
Cohesion: 0.22
Nodes (10): dismissalKey(), dismissBackupReminder(), getBackupReminderCycle(), inMemoryDismissals, isBackupReminderDismissed(), blockedCycle, firstReminderCycle, nextReminderCycle (+2 more)

### Community 36 - "pivots"
Cohesion: 0.11
Nodes (19): x, y, x, y, x, y, x, y (+11 more)

### Community 37 - "sizingGuidance"
Cohesion: 0.11
Nodes (19): size, usage, size, usage, size, usage, size, usage (+11 more)

### Community 38 - "@phosphor-icons/react"
Cohesion: 0.20
Nodes (23): @phosphor-icons/react, SafeDescription(), cleanTextPiece(), SafeDescriptionProps, Segment, deriveDeadlineMetrics(), formatDeadlineDateLabel(), parseSubtaskContent() (+15 more)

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

### Community 44 - "GuideTarget.tsx"
Cohesion: 0.31
Nodes (6): FeatureGuideProvider(), GuideTarget(), GuideTargetProps, html, Header, HeaderProps

### Community 45 - "ActualTimeDialog.test.tsx"
Cohesion: 0.05
Nodes (54): CombinedDurationDial(), CombinedDurationDialProps, DragState, hourMarks, minuteMarks, clockMarks, DurationDial(), DurationDialProps (+46 more)

### Community 46 - "LaunchPAD cloud workspaces"
Cohesion: 0.40
Nodes (4): Add another project, Enable public registration for the shared project, LaunchPAD cloud workspaces, Sync behavior

### Community 47 - "CastlePanel.tsx"
Cohesion: 0.09
Nodes (33): CASTLE_CATALOG, CASTLE_CATALOG_IDS, CastleDialog, CastlePanel(), CastleStore(), categories, Category, District (+25 more)

### Community 48 - "storage.ts"
Cohesion: 0.10
Nodes (38): findDamagedData(), StorageRecovery(), DEFAULT_SEED_DATA, applyLocalClear(), backupListeners, BackupStatus, cancelPendingAppDataSave(), clearAllLocalData() (+30 more)

### Community 49 - "TaskManagementScreen.tsx"
Cohesion: 0.05
Nodes (58): DayPlan(), QuickTaskDraft, formatLocalYMD(), projectDeadlineEditor(), timeZones, classifyDeadline(), DeadlineClock, deadlineLabel() (+50 more)

### Community 50 - "castleModel.ts"
Cohesion: 0.14
Nodes (33): arch(), armillary(), bell(), box(), buttress(), elementsById, elevatedSites, faceSide (+25 more)

### Community 51 - "taskCompletion.ts"
Cohesion: 0.53
Nodes (5): elapsedSeconds(), EditorFields, transitionTask(), toggleSubtaskInList(), toggleTaskInList()

### Community 52 - "castleEconomy.test.ts"
Cohesion: 0.06
Nodes (32): afterClaim, aged, agedBalance, agedWorth, ambiguousTaskIds, castle, closedExempt, colonProgress (+24 more)

### Community 54 - "castlePartPreviewRenderer.ts"
Cohesion: 0.11
Nodes (24): CastleShape, CastleVector, ModelPrimitive, drawCastlePartPreview(), getCastlePreview(), getPattern(), meshTriangles(), patternKeys (+16 more)

### Community 55 - "castleEconomy.ts"
Cohesion: 0.15
Nodes (33): addSafe(), appendCommitment(), appendEarning(), CastleMission, changeDailyGoal(), Commitment, commitOpenTask(), commitTask() (+25 more)

### Community 56 - "castleBlueprint.ts"
Cohesion: 0.19
Nodes (16): canonicalPart(), checkDate(), getBlueprintLockReason(), getBlueprintPrice(), getBlueprintProgress(), getDisciplineDays(), getOwnedBlueprintIds(), legacyBlueprintIds (+8 more)

### Community 57 - "taskDialog.test.tsx"
Cohesion: 0.13
Nodes (17): restoreTaskDialogFocus(), TaskDialog(), TaskDialogProps, TaskDialogTrigger, activeEstimate, create, details, documentStub (+9 more)

### Community 58 - "castleSceneRuntime.ts"
Cohesion: 0.14
Nodes (25): three, createCastleGeometry(), getCastleElementBounds(), getUnitBounds(), CASTLE_PARTS, all, boundedPan, empty (+17 more)

### Community 59 - "LaunchpadPet.tsx"
Cohesion: 0.16
Nodes (14): LaunchpadPetComponent(), STATE_QUOTE_CATEGORY_MAP, getPetQuote(), QUOTE_LIBRARY, QuoteCategory, recentHistory, resetQuoteHistory(), categories (+6 more)

### Community 60 - "PrimaryFocusCard.test.ts"
Cohesion: 0.07
Nodes (24): notes, now, today, activeSelectors, afterACompleted, afterAllCompleted, allCompletedQueue, collapsedState (+16 more)

### Community 61 - "playTaskCompletionBell"
Cohesion: 0.48
Nodes (4): playTaskCompletionBell(), prepareTaskCompletionSound(), main(), context

### Community 62 - "test-folder-actions.ts"
Cohesion: 0.17
Nodes (9): delWith, delWithout, hiddenWith, hiddenWithout, initialFolders, initialLinks, treeVisible, treeWith (+1 more)

### Community 63 - "castleJourney.test.ts"
Cohesion: 0.17
Nodes (11): answers, completed, data, earlyReview, economy, excused, missed, nextDay (+3 more)

### Community 64 - "castlePersistence.test.ts"
Cohesion: 0.10
Nodes (19): CloudRecord, AppData, archivedApp, archivedEconomy, cloud, economy, fakeStorage, latest (+11 more)

### Community 65 - "types/index.ts"
Cohesion: 0.11
Nodes (23): motion, PrimaryFocusCardProps, getSuggestionHabitIcon(), SmartSuggestionCard(), SmartSuggestionCardProps, SuggestionIcon(), StarredSitesModal, StarredSitesModalProps (+15 more)

### Community 66 - "timeBudget.test.ts"
Cohesion: 0.13
Nodes (13): refDate, taskDue1w, taskDue24h, taskDue26h, taskDue2d12h36m, taskDue30m, taskDue4mo12d, taskDue5h (+5 more)

### Community 67 - "castleFixture.tsx"
Cohesion: 0.23
Nodes (13): day(), funded(), activateEconomy(), completeCommitment(), offerMission(), recordEarning(), completedMissionTasks, Fixture() (+5 more)

### Community 68 - "castleModel.test.ts"
Cohesion: 0.12
Nodes (16): CASTLE_ELEMENTS, castleElements(), elevateSite(), getCastleElement(), allPrimitives, archFaces, cat, catFaces (+8 more)

### Community 69 - "legacyBackup.ts"
Cohesion: 0.08
Nodes (38): ALLOWED_SET, ALLOWED_STORAGE_KEYS, AllowedStorageKey, computeManifestDigest(), computeSha256(), computeUtf8ByteLength(), createRecoverySnapshot(), DEFAULT_MAX_ENTRY_BYTES (+30 more)

### Community 70 - "taskReflection.ts"
Cohesion: 0.26
Nodes (19): findReflectionCommitment(), partialProgressLedgerId(), tasksDueToday(), applyCompletedTaskReflection(), applyPartialTaskReflection(), canRegisterReflectionTasks(), currentDayWorkIsComplete(), getCommittedReflectionTasks() (+11 more)

### Community 71 - "focusTimer.ts"
Cohesion: 0.36
Nodes (6): FOCUS_TIMER_STORAGE_KEY, FocusTimerState, formatElapsed(), loadFocusTimer(), saveFocusTimer(), storageMap

### Community 72 - "react"
Cohesion: 0.21
Nodes (12): react, getPetMotionClass(), PetSpriteComponent(), resolveMascotVisual(), coffee, excited, idle, props (+4 more)

### Community 73 - "gamification.ts"
Cohesion: 0.27
Nodes (12): getHeroById(), HERO_ROSTER, HeroLevelDef, calculateTaskXp(), computeNextStreak(), evaluateUnlockedHeroes(), formatDateKey(), getStreakMultiplier() (+4 more)

### Community 74 - "cloudWorkspace.ts"
Cohesion: 0.15
Nodes (33): SettingsScreenProps, acceptCloudVersion(), ACTIVE_CLOUD_KEY, applyRemoteData(), applyRemoteTasks, clearCloudWorkspaceData(), clients, CloudAcknowledgement (+25 more)

### Community 75 - "DatabaseError"
Cohesion: 0.14
Nodes (14): deepCloneAndFreeze(), validateEntityId(), DatabaseBlockedError, DatabaseClosedError, DatabaseError, EntityNotFoundError, MutationConflictError, OwnerMismatchError (+6 more)

### Community 76 - "Sidebar.tsx"
Cohesion: 0.16
Nodes (14): getLocalDateString(), MomentumCard(), MomentumCardProps, MomentumTimeframe, mockGamification, mockGrowthHistory, mockTasks, propsTest (+6 more)

### Community 77 - "runUiReviewTests.ts"
Cohesion: 0.21
Nodes (8): vite, @vitejs/plugin-react, pwaPlugin(), execFileAsync, resolveOrcaExecutable(), runUiVerification(), UiAssertion, UiReport

### Community 78 - "devDependencies"
Cohesion: 0.14
Nodes (14): devDependencies, autoprefixer, gh-pages, postcss, tailwindcss, @tailwindcss/container-queries, tsx, @types/node (+6 more)

### Community 79 - "Castle accountability: working specification"
Cohesion: 0.22
Nodes (8): Castle accountability: working specification, Castle screen direction, Celestial Heights expansion, December 2026, Decisions, Engineering constraints, Further provisional defaults, Provisional economy defaults (builder choices, not user-approved constants), Visual realism & shadow mystery direction, December 2026

### Community 80 - "Year-long 3D castle correction"
Cohesion: 0.50
Nodes (3): Implementation decisions (builder defaults), Work packages, Year-long 3D castle correction

### Community 83 - "dependencies"
Cohesion: 0.20
Nodes (10): dependencies, clsx, @fontsource/poppins, motion, @phosphor-icons/react, react, react-dom, @supabase/supabase-js (+2 more)

### Community 85 - "pwa.test.mjs"
Cohesion: 0.12
Nodes (10): createServiceWorker(), caches, deleted, handlers, source, stores, covered, failed (+2 more)

### Community 86 - "scripts"
Cohesion: 0.20
Nodes (10): scripts, build, deploy, dev, predeploy, preview, test, test:extra (+2 more)

### Community 87 - "ThoughtBubble.test.ts"
Cohesion: 0.33
Nodes (3): __dirname, __filename, source

### Community 89 - "FeatureGuideContext.tsx"
Cohesion: 0.11
Nodes (22): defaultContextValue, FeatureGuideContext, FeatureGuideContextType, FeatureGuidePopup(), FeatureGuidePopupProps, getCategoryIcon(), ConsumerOutside(), html (+14 more)

### Community 90 - "repository.ts"
Cohesion: 0.11
Nodes (34): AttachedUrl, ConflictRecord, DeletionFence, EntityType, EvidenceKind, MutationOperation, MutationReceipt, OutboxRecord (+26 more)

### Community 91 - "importedTaskBehavior.test.ts"
Cohesion: 0.05
Nodes (34): bankedGCal, bankedLocal, bankedTT, bufferGCal, bufferLocal, bufferTT, combinedLoad, completedLoad (+26 more)

### Community 92 - "converter.ts"
Cohesion: 0.10
Nodes (22): canonicalJson(), computeSha256Digest(), convertLegacyPayload(), ConvertOptions, REPRESENTATION_EXPLANATION_DONE_TASKS, REPRESENTATION_EXPLANATION_GROWTH_ARCHIVE, REPRESENTATION_EXPLANATION_SIDECAR, formatPreviewReport() (+14 more)

### Community 94 - "stagedCopy.ts"
Cohesion: 0.15
Nodes (20): MigrationManifestRecord, ALL_STORE_NAMES, DEFAULT_DB_PREFIX, getDatabaseName(), LAUNCHPAD_DB_VERSION, StoreName, STORES, upgradeDatabaseSchema() (+12 more)

### Community 96 - "taskLifecycle.ts"
Cohesion: 0.17
Nodes (21): completeTask(), completionState(), conflict(), expectedRevisionMatches(), FinalizedReviewProof, hasValidLocalDay(), immutableSnapshot(), isCompletionId() (+13 more)

### Community 99 - "LaunchpadDatabase"
Cohesion: 0.11
Nodes (10): CompletionTaskSnapshot, EvidenceRecord, ReflectionRecord, ReviewDraftRecord, TaskRecord, EvidenceFilter, LaunchpadDatabase, TaskFilter (+2 more)

### Community 100 - "MockIDBDatabase"
Cohesion: 0.14
Nodes (5): MockIDBDatabase, MockIDBFactory, MockIDBTransaction, MockIndex, MockObjectStore

### Community 101 - "timeBudget.ts"
Cohesion: 0.13
Nodes (15): Focus Dashboard UX Heuristics, markup, mockBuffer, mockTaskLoad, mockTimeRemaining, styles, testProps, TimeRadarWidget (+7 more)

### Community 102 - "localReviewService.ts"
Cohesion: 0.05
Nodes (66): DailyGrowthReview(), DailyGrowthReviewProps, SaveStatus, DailyReviewPanel(), DailyReviewPanelProps, mapCommitted(), PanelPhase, ReviewSubmitConfirmedOutcome (+58 more)

### Community 103 - "browserTestSuite.ts"
Cohesion: 0.10
Nodes (8): openLaunchpadDatabase(), activeAssertions, assert(), assertEqual(), BrowserTestReport, runAllBrowserTests(), TestAssertionResult, TestSuiteResult

### Community 106 - "runBrowserTests.ts"
Cohesion: 0.17
Nodes (11): execAsync, runBrowserTests(), TestAssertion, TestReport, TestSuite, execAsync, runReviewBehaviorTests(), TestReport (+3 more)

### Community 107 - "Today.tsx"
Cohesion: 0.10
Nodes (23): DayPlanProps, ViewPlaceholder(), Capacity(), Capture(), PRIORITY_PALETTES, Radar, Resume, ReturnNote() (+15 more)

### Community 110 - "focusResume.test.ts"
Cohesion: 0.33
Nodes (7): parseResume(), readResume(), storageKey(), data, globals, storage, writeResume()

### Community 111 - "LaunchPad design"
Cohesion: 0.25
Nodes (7): Castle, Foundations, LaunchPad design, Layout and type, Review before shipping, Screen identities, Windows

### Community 115 - "LaunchPAD · Today design experiment"
Cohesion: 0.33
Nodes (5): Before merging, LaunchPAD · Today design experiment, Research translated into design, Three directions considered, Visual language and behavior

### Community 116 - "LaunchPad QA · 20 December 2026"
Cohesion: 0.33
Nodes (5): Fixes and evidence, LaunchPad QA · 20 December 2026, Remaining work in priority order, Repeatable checks, User journeys

### Community 118 - "Curated catalog: proposed removals"
Cohesion: 0.40
Nodes (4): Concrete proposed removal list, Curated catalog: proposed removals, Keep, but repair or verify before treating as high confidence, Whole-catalog finding

### Community 119 - "20 proposed replacement sources"
Cohesion: 0.50
Nodes (3): 20 proposed replacement sources, Candidates excluded after checking, Suggested balance

## Knowledge Gaps
- **25 isolated node(s):** `autoprefixer`, `clsx`, `gh-pages`, `postcss`, `tailwind-merge` (+20 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 1121 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **13 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `react` connect `react` to `ref_node_assert`, `App.tsx`, `GrowthMasteryScreen.tsx`, `petState.ts`, `package.json`, `Mascot.tsx`, `SettingsScreen.tsx`, `QuickNote`, `taskPeriod.test.ts`, `recommender.ts`, `usePetMotion.ts`, `createCloudCacheWriter`, `CloudWorkspaceSettings.tsx`, `QuickActionsCard.test.ts`, `@phosphor-icons/react`, `GuideTarget.tsx`, `ActualTimeDialog.test.tsx`, `CastlePanel.tsx`, `storage.ts`, `TaskManagementScreen.tsx`, `taskDialog.test.tsx`, `LaunchpadPet.tsx`, `PrimaryFocusCard.test.ts`, `types/index.ts`, `castleFixture.tsx`, `castleModel.test.ts`, `cloudWorkspace.ts`, `Sidebar.tsx`, `FeatureGuideContext.tsx`, `timeBudget.ts`, `localReviewService.ts`, `Today.tsx`?**
  _High betweenness centrality (0.162) - this node is a cross-community bridge._
- **Are the 2 inferred relationships involving `App()` (e.g. with `getBackupStatus()` and `getPrimarySaveStatus()`) actually correct?**
  _`App()` has 2 INFERRED edges - model-reasoned connections that need verification._
- **What connects `autoprefixer`, `clsx`, `gh-pages` to the rest of the system?**
  _25 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `App.tsx` be split into smaller, more focused modules?**
  _Cohesion score 0.1 - nodes in this community are weakly interconnected._
- **Why does `react-dom` connect `ref_node_assert` to `package.json`, `Mascot.tsx`, `SettingsScreen.tsx`, `QuickNote`, `StorageRecovery.test.tsx`, `recommender.ts`, `GuideTarget.tsx`, `ActualTimeDialog.test.tsx`, `CastlePanel.tsx`, `TaskManagementScreen.tsx`, `taskDialog.test.tsx`, `castleSceneRuntime.ts`, `PrimaryFocusCard.test.ts`, `castleFixture.tsx`, `castleModel.test.ts`, `react`, `FeatureGuideContext.tsx`, `timeBudget.ts`, `localReviewService.ts`, `Today.tsx`?**
  _High betweenness centrality (0.052) - this node is a cross-community bridge._
- **Should `petState.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.12923076923076923 - nodes in this community are weakly interconnected._
- **Why does `TaskRecord` connect `LaunchpadDatabase` to `taskLifecycle.ts`, `browserTestSuite.ts`, `DatabaseError`, `repository.ts`, `converter.ts`, `stagedCopy.ts`?**
  _High betweenness centrality (0.052) - this node is a cross-community bridge._