import { useState, useEffect, useMemo, useCallback, useRef, lazy, Suspense } from 'react';
import { motion, AnimatePresence, MotionConfig } from 'motion/react';
import {
  X as CloseIcon,
  Lightbulb,
  IconContext,
  House,
  CheckSquare,
  Trophy,
  GearSix,
  Wallet
} from '@phosphor-icons/react';
import { 
  AppData, 
  RecommendationCandidate,
  PersonalSource,
  StarredSuggestion,
  PetSettings,
  QuickNote,
} from './types';
import { loadAppData, saveAppDataWithLock, saveAppDataDebounced, flushAppDataSaveWithLock, preserveAppDataOnLeave, exportDataAsJson, importDataFromJson, clearAllLocalData, clearAllLocalDataWithLock, removeRetiredIntegrationCredentials, StorageRecoveryError, getBackupStatus, subscribeBackupStatus, getPrimarySaveStatus, subscribePrimarySaveStatus } from './utils/storage';
import { WorkspaceRecoveryNotice } from './components/Modals/WorkspaceRecoveryNotice';
import { CloudWorkspaceSettings } from './components/Modals/CloudWorkspaceSettings';
import { ACTIVE_CLOUD_KEY, openCloudWorkspace, readCloudProjects, type CloudWorkspace } from './services/cloudWorkspace';
import { useCloudSync } from './services/useCloudSync';
import { formatDateKey } from './utils/gamification';
import { balanceCents, commitOpenTask, hasLedgerEntry, offerMission, partialProgressLedgerId, previewOpenCommitment, pruneLedger, settlePastDays } from './utils/castleEconomy';
import { Header } from './components/Header/Header';
import { BackupReminderToast } from './components/Layout/BackupReminderToast';
import { dismissBackupReminder, getBackupReminderCycle, isBackupReminderDismissed } from './utils/backupReminder';
import { Sidebar } from './components/Sidebar/Sidebar';
import { PersonalSourcesModal } from './components/Modals/PersonalSourcesModal';
import { TaskClearReflection } from './components/Dashboard/TaskClearReflection';
import { ActualTimeDialog } from './components/Dashboard/ActualTimeDialog';
import { ConfettiOverlay } from './components/Dashboard/ConfettiOverlay';
import { PrimaryFocusCard } from './components/Dashboard/PrimaryFocusCard';
import { TaskPreviewPopUp } from './components/Tasks/TaskPreviewPopUp';
import { isTaskDialogOpen, type TaskDialogTrigger } from './components/Tasks/TaskDialog';
import { SmartSuggestionCard } from './components/Dashboard/SmartSuggestionCard';
import LaunchpadPet from './components/Pet/LaunchpadPet';
import { usePetController } from './components/Pet/usePetController';
import { petTierForStreak, petTaskChanges } from './utils/petState';
import { earnedPetLevel } from './utils/petEvolution';
import { CommitmentRadarWidget } from './components/Dashboard/CommitmentRadarWidget';
import TimeRadarWidget from './components/Dashboard/TimeRadarWidget';
import { transitionTask, type TaskAction } from './utils/taskCompletion';
import { prepareTaskCompletionSound, playTaskCompletionBell } from './utils/taskCompletionSound';
import {
  loadFocusTimer,
  saveFocusTimer,
} from './utils/focusTimer';
import { QuickNotesWidget } from './components/QuickNotes/QuickNotesWidget';
import { QuickAddTaskModal, type QuickTaskDraft } from './components/Modals/QuickAddTaskModal';
import { DayPlan, ViewPlaceholder } from './components/Dashboard/DayPlan';
import { collectLooseEnds } from './components/Dashboard/focusPlan';
import { orderFocusTasks } from './utils/taskUrgency';
import { parsePeriodDeadline } from './utils/taskPeriod';
import { StorageRecovery } from './components/Modals/StorageRecovery';
import { FeatureGuideProvider } from './components/Common/FeatureGuideContext';

const GrowthMasteryScreen = lazy(async () => {
  const [screen] = await Promise.all([
    import('./components/Growth/GrowthMasteryScreen'),
    import('./components/Growth/CastleScene.css'),
    import('./components/Growth/CastlePanel.css'),
  ]);
  return { default: screen.GrowthMasteryScreen };
});
const castleGuidance = [
  'One focused step. Then another.',
  'Choose the next piece. Build it.',
  'Steady work gives this fortress strength.',
  'Small steps move the build forward.',
  'Your effort becomes something lasting.',
];
const preloadTasks = () => import('./components/Tasks/TaskManagementScreen');
const preloadSettings = () => import('./components/Modals/SettingsScreen');
const preloadStarredSites = () => import('./components/Modals/StarredSitesModal');
const preloadGrowth = () => Promise.all([
  import('./components/Growth/GrowthMasteryScreen'),
  import('./components/Growth/CastleScene.css'),
  import('./components/Growth/CastlePanel.css'),
]);
const TaskManagementScreen = lazy(() => preloadTasks().then((m) => ({ default: m.TaskManagementScreen })));
const SettingsScreen = lazy(() => preloadSettings().then((m) => ({ default: m.SettingsScreen })));
const StarredSitesModal = lazy(() => preloadStarredSites().then((m) => ({ default: m.StarredSitesModal })));
const DashboardCastleBackdrop = lazy(() =>
  import('./components/Dashboard/DashboardCastleBackdrop').then((m) => ({ default: m.DashboardCastleBackdrop }))
);

import { 
  calculateTaskLoad, 
  getTimeOfDayBucket,
  calculateDayTimeRemaining,
  calculateBuffer
} from './utils/timeBudget';
import { tasksDueToday } from './utils/taskPeriod';
import { applyCompletedTaskReflection, getDailyReviewTasks, getReflectionTasks, resetReflectionTasks, registerCompletedTasks, registerPartialProgress, releasePendingProgress } from './utils/taskReflection';
import { useTaskView } from './components/Tasks/useTaskView';
import { 
  pageTransitionVariants, 
  drawerVariants 
} from './utils/motion';

interface PendingTaskCompletion {
  originalTask: QuickNote;
  previewTask: QuickNote;
  action: TaskAction;
  requestedAt: number;
  fromFocus: boolean;
}

const interruptedCompletionMessage = 'The task list changed while you were entering time. Your time was not saved. If the task is still open, mark it done again to enter its time.';

export function App({ workspace = null, initialLocalData, onSwitchWorkspace, onCloudPending }: {
  workspace?: CloudWorkspace | null;
  initialLocalData?: AppData;
  onSwitchWorkspace?: (workspace: CloudWorkspace | null) => void;
  onCloudPending?: (projectUrl: string) => void;
} = {}) {
  const [backupStatus, setBackupStatus] = useState(getBackupStatus);
  useEffect(() => subscribeBackupStatus(setBackupStatus), []);
  const [primarySaveStatus, setPrimarySaveStatus] = useState(getPrimarySaveStatus);
  useEffect(() => subscribePrimarySaveStatus(setPrimarySaveStatus), []);
  const workspaceScope = workspace ? `${workspace.project.url}:${workspace.userId}` : undefined;
  // Commit task completion and its timer and focus changes together.
  const [session, setSession] = useState(() => ({
    appData: workspace?.initial.data ?? initialLocalData ?? loadAppData(),
    focusTimer: loadFocusTimer(workspaceScope),
    selectedFocusTaskId: null as string | null,
    completedFocusTask: null as QuickNote | null,
    completionSoundTaskId: null as string | null,
    pendingTaskCompletion: null as PendingTaskCompletion | null,
    completionNotice: null as string | null,
  }));
  const { appData, focusTimer, selectedFocusTaskId, completedFocusTask, pendingTaskCompletion, completionNotice } = session;
  const setAppData = useCallback((update: React.SetStateAction<AppData>) => {
    setSession(prev => {
      const next = typeof update === 'function' ? update(prev.appData) : update;
      if (next === prev.appData) return prev;
      const pending = prev.pendingTaskCompletion;
      const interrupted = pending !== null && !next.quickNotes.includes(pending.originalTask);
      return {
        ...prev,
        appData: next,
        pendingTaskCompletion: interrupted ? null : pending,
        completionNotice: interrupted ? interruptedCompletionMessage : prev.completionNotice,
      };
    });
  }, []);
  const setSelectedFocusTaskId = useCallback((id: string) => {
    setSession(prev => ({ ...prev, selectedFocusTaskId: id }));
  }, []);
  const [activeView, setActiveView] = useState<'dashboard' | 'tasks' | 'growth' | 'settings'>('dashboard');
  const [treasuryRequest, setTreasuryRequest] = useState(0);
  const [castleSceneActive, setCastleSceneActive] = useState(false);
  const previousView = useRef<'dashboard' | 'tasks' | 'growth'>('dashboard');
  const openSettings = useCallback(() => {
    if (activeView !== 'settings') previousView.current = activeView;
    setActiveView('settings');
  }, [activeView]);
  const closeSettings = useCallback(() => setActiveView(previousView.current), []);
  const [createTaskRequested, setCreateTaskRequested] = useState(false);
  const [quickDraft, setQuickDraft] = useState<QuickTaskDraft>();
  const [savedTaskId, setSavedTaskId] = useState<string>();
  const [quietMode, setQuietMode] = useState(false);
  const savedTask = savedTaskId ? appData.quickNotes.find(task => task.id === savedTaskId) : undefined;
  const savedDue = savedTask && parsePeriodDeadline(savedTask.deadline, new Date());
  useEffect(() => {
    if (!savedTaskId) return;
    const timeout = window.setTimeout(() => setSavedTaskId(undefined), 6500);
    return () => window.clearTimeout(timeout);
  }, [savedTaskId]);
  const taskFormTrigger = useRef<TaskDialogTrigger | null>(null);
  const newTaskButton = useRef<HTMLButtonElement>(null);
  const openNewTask = useCallback((event: React.MouseEvent<HTMLButtonElement>) => {
    if (activeView === 'tasks') {
      taskFormTrigger.current = event.currentTarget;
      setCreateTaskRequested(true);
    } else {
      setIsQuickAddTaskOpen(true);
    }
  }, [activeView]);
  const [isQuickAddTaskOpen, setIsQuickAddTaskOpen] = useState(false);
  const [isQuickNotesOpen, setIsQuickNotesOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(true);
  const [isSparkIdeaModalOpen, setIsSparkIdeaModalOpen] = useState(false);
  const [isSourcesOpen, setIsSourcesOpen] = useState(false);
  const [isStarredSitesOpen, setIsStarredSitesOpen] = useState(false);
  const [now, setNow] = useState(() => new Date());
  const [backupReminderRefresh, setBackupReminderRefresh] = useState(0);
  const [editingTaskIdForScreen, setEditingTaskIdForScreen] = useState<string | null>(null);
  const [taskDetails, setTaskDetails] = useState<{ id: string; trigger: TaskDialogTrigger | null } | null>(null);
  const viewingTask = taskDetails && appData.quickNotes.find((task) => task.id === taskDetails.id);
  const openTaskDetails = useCallback((id: string, trigger: TaskDialogTrigger | null) => {
    setTaskDetails({ id, trigger });
  }, []);

  const openTaskEdit = (taskId: string, trigger: TaskDialogTrigger | null = null) => {
    setTaskDetails(null);
    taskFormTrigger.current = trigger;
    setEditingTaskIdForScreen(taskId);
    setActiveView("tasks");
  };


  // The dashboard shows whole minutes. Resync when a background tab becomes visible.
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const scheduleTick = () => {
      const delay = 60_000 - Date.now() % 60_000;
      timer = setTimeout(refresh, delay);
    };
    const refresh = () => {
      clearTimeout(timer);
      if (document.hidden) return;
      setNow(new Date());
      scheduleTick();
    };
    if (!document.hidden) scheduleTick();
    document.addEventListener('visibilitychange', refresh);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, []);

  // Sync state changes to localStorage debounced
  useEffect(() => {
    if (!workspace) saveAppDataDebounced(appData);
  }, [appData, workspace]);

  // --- Focus Timer State -----------------------------------------------

  // Save timer whenever state changes
  useEffect(() => {
    saveFocusTimer(focusTimer, workspaceScope);
  }, [focusTimer, workspaceScope]);

  const handleTaskAction = useCallback((id: string, action: TaskAction, fromFocus = false) => {
    const nowMs = Date.now();
    setSession(prev => {
      if (prev.pendingTaskCompletion || (fromFocus && prev.completedFocusTask)) return prev;
      const originalTask = prev.appData.quickNotes.find(task => task.id === id);
      if (!originalTask) return prev;
      const result = transitionTask(prev.appData.quickNotes, prev.focusTimer, id, action, nowMs);
      if (result.notes === prev.appData.quickNotes) return prev;
      if (result.completedTask) {
        return {
          ...prev,
          completionNotice: null,
          pendingTaskCompletion: {
            originalTask, previewTask: { ...result.completedTask, actualMinutes: undefined }, action, requestedAt: nowMs, fromFocus,
          },
        };
      }
      return {
        ...prev,
        appData: { ...prev.appData, quickNotes: result.notes },
        focusTimer: result.timer,
      };
    });
  }, []);

  const confirmTaskCompletion = (pending: PendingTaskCompletion, actualMinutes: number) => {
    prepareTaskCompletionSound();
    setSession(prev => {
      if (prev.pendingTaskCompletion !== pending) return prev;
      if (!prev.appData.quickNotes.includes(pending.originalTask)) {
        return { ...prev, pendingTaskCompletion: null, completionNotice: interruptedCompletionMessage };
      }
      const { id } = pending.originalTask;
      const result = transitionTask(prev.appData.quickNotes, prev.focusTimer, id, pending.action, pending.requestedAt, actualMinutes);
      if (!result.completedTask) {
        return { ...prev, pendingTaskCompletion: null, completionNotice: 'This time could not be saved. Mark the task done again to enter its time.' };
      }
      let nextData = { ...prev.appData, quickNotes: result.notes };
      try {
        if (prev.appData.settings.dailyReviewRequired === false) {
          const recorded = registerCompletedTasks(nextData, new Date(pending.requestedAt), new Date(), [result.completedTask]);
          if (recorded === nextData) throw new Error('Completion could not be recorded');
          nextData = recorded;
        }
      } catch {
        return { ...prev, pendingTaskCompletion: null, completionNotice: 'This completion could not be recorded. Please try again.' };
      }
      return {
        ...prev,
        appData: nextData,
        focusTimer: result.timer,
        selectedFocusTaskId: prev.selectedFocusTaskId === id ? null : prev.selectedFocusTaskId,
        completedFocusTask: pending.fromFocus ? result.completedTask : prev.completedFocusTask,
        completionSoundTaskId: id,
        pendingTaskCompletion: null,
      };
    });
  };

  const cancelTaskCompletion = (pending: PendingTaskCompletion) => {
    setSession(prev => prev.pendingTaskCompletion === pending ? { ...prev, pendingTaskCompletion: null } : prev);
  };

  // --- Launchpad Pet Controller ----------------------------------------
  const petEnabled = appData.settings.pet?.enabled ?? true;
  const petPaused = appData.settings.pet?.paused ?? false;
  const streakCount = appData.gamification?.currentStreak ?? 0;
  const petTier = useMemo(() => petTierForStreak(streakCount), [streakCount]);
  const petLevel = useMemo(() => earnedPetLevel(appData.gamification), [appData.gamification]);

  const handleTogglePetPaused = useCallback(() => {
    setAppData((prev) => {
      const current = prev.settings.pet ?? {};
      const nextPet: PetSettings = { ...current, paused: !current.paused };
      return {
        ...prev,
        settings: { ...prev.settings, pet: nextPet },
      };
    });
  }, []);

  const pendingTaskCount = useMemo(
    () => appData.quickNotes.filter((t) => !t.isDone).length,
    [appData.quickNotes]
  );

  const previousPetTasks = useRef(appData.quickNotes);
  const pet = usePetController({
    enabled: petEnabled,
    paused: petPaused || quietMode,
    pendingCount: pendingTaskCount,
    uiActive: activeView === 'settings' || isSparkIdeaModalOpen || isQuickNotesOpen || isQuickAddTaskOpen,
  });

  // Pet Event triggers
  const previousPetLevel = useRef(petLevel);
  useEffect(() => {
    if (petLevel > previousPetLevel.current) pet.cue('feed-streak-milestone');
    previousPetLevel.current = petLevel;
  }, [petLevel, pet.cue]);
  useEffect(() => {
    const changes = petTaskChanges(previousPetTasks.current, appData.quickNotes);
    previousPetTasks.current = appData.quickNotes;
    for (let index = 0; index < changes.completed; index++) pet.cue('feed-task-done');
    if (changes.added) pet.cue('feed-task-added');
  }, [appData.quickNotes, pet.cue, petEnabled, petPaused]);

  // Time & Workload computations
  const timeOfDay = useMemo(() => getTimeOfDayBucket(now), [now]);
  const timeRemaining = useMemo(() => {
    return calculateDayTimeRemaining(
      now,
      appData.settings.daySchedule.startHour,
      appData.settings.daySchedule.endHour
    );
  }, [now, appData.settings.daySchedule.startHour, appData.settings.daySchedule.endHour]);

  const taskView = useTaskView(appData.quickNotes, now, appData.settings.daySchedule);

  // Dashboard today-only scope: tasks due today (local date), includes done tasks.
  // Derived from actual local `now` so midnight rollover updates via the existing App clock.
  const localMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const dashboardTodayTasks = useMemo(() => tasksDueToday(appData.quickNotes, new Date(localMidnight)),
    [appData.quickNotes, localMidnight]);
  const plan = useMemo(() => collectLooseEnds(appData.quickNotes, new Date(localMidnight)),
    [appData.quickNotes, localMidnight]);

  // Dashboard workload and time buffer calculated strictly from today-scoped tasks.
  const todayTaskLoad = useMemo(
    () => calculateTaskLoad(dashboardTodayTasks),
    [dashboardTodayTasks]
  );
  const todayBuffer = useMemo(
    () => calculateBuffer(timeRemaining.totalMinutes, todayTaskLoad.pendingMinutes),
    [timeRemaining, todayTaskLoad]
  );
  const todayPendingCount = useMemo(
    () => dashboardTodayTasks.filter((t) => !t.isDone).length,
    [dashboardTodayTasks]
  );
  const quiet = quietMode && activeView === 'dashboard' && todayPendingCount > 0;
  useEffect(() => {
    if (!todayPendingCount || activeView !== 'dashboard') setQuietMode(false);
  }, [todayPendingCount, activeView]);
  // Recommender Engine: Candidates & Scored Suggestions
  const [recommender, setRecommender] = useState<typeof import('./utils/recommender')>();
  useEffect(() => {
    let cancelled = false;
    void import('./utils/recommender').then(engine => {
      if (!cancelled) setRecommender(engine);
    }).catch(error => {
      if (!cancelled) console.error('Focus suggestions could not be loaded.', error);
    });
    return () => { cancelled = true; };
  }, []);
  const candidatePool = useMemo(() => recommender?.generateCandidatePool(undefined, undefined, appData.personalSources), [recommender, appData.personalSources]);

  const [selectedSuggestionId, setSelectedSuggestionId] = useState<string | null>(null);

  const rankedSuggestions = useMemo(() => {
    if (!recommender || !candidatePool) return [];
    return recommender.getRankedRecommendations(candidatePool, appData.learnedPreferences, timeOfDay, candidatePool.length || 50, appData.completedSuggestions);
  }, [recommender, candidatePool, appData.learnedPreferences, appData.completedSuggestions, timeOfDay]);

  const currentSuggestion = useMemo(() => {
    if (rankedSuggestions.length === 0) return null;
    return rankedSuggestions.find(item => item.id === selectedSuggestionId) || rankedSuggestions[0];
  }, [rankedSuggestions, selectedSuggestionId]);

  useEffect(() => {
    if (currentSuggestion && currentSuggestion.id !== selectedSuggestionId) setSelectedSuggestionId(currentSuggestion.id);
  }, [currentSuggestion, selectedSuggestionId]);
  const lastRecordedSuggestion = useRef<string | null>(null);
  const [suggestionViewport, setSuggestionViewport] = useState(() => ({
    desktop: window.innerWidth >= 768,
    visible: document.visibilityState !== 'hidden',
  }));
  useEffect(() => {
    const update = () => setSuggestionViewport({ desktop: window.innerWidth >= 768, visible: document.visibilityState !== 'hidden' });
    window.addEventListener('resize', update);
    document.addEventListener('visibilitychange', update);
    return () => {
      window.removeEventListener('resize', update);
      document.removeEventListener('visibilitychange', update);
    };
  }, []);
  const suggestionVisible = isSparkIdeaModalOpen || (!quiet && !sidebarCollapsed && suggestionViewport.desktop);
  useEffect(() => {
    if (!recommender || !currentSuggestion || !suggestionVisible || !suggestionViewport.visible) return;
    if (lastRecordedSuggestion.current === currentSuggestion.id) return;
    lastRecordedSuggestion.current = currentSuggestion.id;
    const id = currentSuggestion.id;
    setAppData(prev => ({ ...prev, learnedPreferences: recommender.recordSuggestionShown(prev.learnedPreferences, id) }));
  }, [recommender, currentSuggestion, suggestionVisible, suggestionViewport.visible]);

  const handleNextSuggestion = useCallback(() => {
    const next = rankedSuggestions.find(item => item.id !== currentSuggestion?.id);
    if (next) setSelectedSuggestionId(next.id);
  }, [rankedSuggestions, currentSuggestion]);

  const handleRejectSuggestion = useCallback((candidate: RecommendationCandidate) => {
    if (!recommender) return;
    setAppData((prev) => ({
      ...prev,
      learnedPreferences: recommender.recordRejection(prev.learnedPreferences, candidate, timeOfDay),
    }));
    handleNextSuggestion();
  }, [recommender, timeOfDay, handleNextSuggestion]);

  const handleApproveSuggestion = useCallback((candidate: RecommendationCandidate) => {
    if (!recommender) return;
    setAppData((prev) => ({
      ...prev,
      learnedPreferences: recommender.recordApproval(prev.learnedPreferences, candidate, timeOfDay),
    }));
    if (candidate.url) {
      window.open(candidate.url, '_blank', 'noopener,noreferrer');
    }
    handleNextSuggestion();
  }, [recommender, timeOfDay, handleNextSuggestion]);

  const handleCompleteSuggestion = useCallback((candidate: RecommendationCandidate) => {
    if (candidate.recurrence !== 'one-time') return;
    setAppData(prev => ({ ...prev, completedSuggestions: { ...prev.completedSuggestions, [candidate.id]: Date.now() } }));
  }, []);
  const completedExperiences = (candidatePool ?? []).filter(item => item.recurrence === 'one-time' && appData.completedSuggestions?.[item.id]);

  const starredSuggestions = appData.starredSuggestions ?? [];
  const starredSuggestionIds = useMemo(
    () => new Set(starredSuggestions.map((item) => item.id)),
    [starredSuggestions],
  );

  const handleToggleStarSuggestion = useCallback((candidate: RecommendationCandidate) => {
    setAppData((prev) => {
      const current = prev.starredSuggestions ?? [];
      const exists = current.some((item) => item.id === candidate.id);
      const next: StarredSuggestion[] = exists
        ? current.filter((item) => item.id !== candidate.id)
        : [
            {
              id: candidate.id,
              title: candidate.title,
              url: candidate.url,
              kind: candidate.kind,
              description: candidate.description,
              category: candidate.category || candidate.folderName || 'General',
              tags: candidate.tags ?? [],
              durationEstimateMinutes: candidate.durationEstimateMinutes,
              starredAt: Date.now(),
            },
            ...current,
          ];
      return { ...prev, starredSuggestions: next };
    });
  }, []);

  const handleUnstarSuggestion = useCallback((id: string) => {
    setAppData((prev) => ({
      ...prev,
      starredSuggestions: (prev.starredSuggestions ?? []).filter((item) => item.id !== id),
    }));
  }, []);
  const handleSavePersonalSource = useCallback((source: PersonalSource) => {
    setAppData(prev => ({
      ...prev,
      personalSources: [...(prev.personalSources ?? []).filter(item => item.id !== source.id), source],
    }));
  }, []);
  const handleDeletePersonalSource = useCallback((id: string) => {
    setAppData(prev => ({
      ...prev,
      personalSources: (prev.personalSources ?? []).filter(item => item.id !== id),
    }));
  }, []);

  const handleFollowUpStarredSite = useCallback((item: StarredSuggestion) => {
    const newTask: QuickNote = {
      id: `note-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      text: item.title,
      description: item.description,
      isDone: false,
      createdAt: Date.now(),
      durationMinutes: item.durationEstimateMinutes,
      deadline: formatDateKey(new Date()),
      priority: 'medium',
      attachedUrls: item.url
        ? [{ id: `url-${Date.now()}`, title: item.title, url: item.url }]
        : undefined,
    };
    setAppData((prev) => ({
      ...prev,
      quickNotes: [newTask, ...prev.quickNotes],
    }));
    setIsStarredSitesOpen(false);
    setActiveView('dashboard');
    setSelectedFocusTaskId(newTask.id);
  }, [setSelectedFocusTaskId]);

  const [showReflection, setShowReflection] = useState(false);
  const [showDailyReflection, setShowDailyReflection] = useState(false);
  const [reflectionStartedAt, setReflectionStartedAt] = useState<Date | null>(null);
  const [partialEntry, setPartialEntry] = useState<{ taskId: string; date: string; id: string; minutes?: number } | null>(null);
  const [partialSubmission, setPartialSubmission] = useState<string | null>(null);
  const [partialError, setPartialError] = useState<string>();
  useEffect(() => {
    if (!partialSubmission) return;
    const recorded = (appData.castleEconomy && hasLedgerEntry(appData.castleEconomy, partialSubmission))
      || appData.quickNotes.some(task => task.pendingProgress?.some(entry => partialProgressLedgerId(task.id, entry.date, entry.id) === partialSubmission));
    setPartialSubmission(null);
    if (recorded) {
      setPartialError(undefined);
      setPartialEntry(null);
    } else {
      setPartialError('This progress could not be recorded. Check that the task is open and that an open date is available.');
    }
  }, [partialSubmission, appData.castleEconomy, appData.quickNotes]);
  const [manualReflectionIds, setManualReflectionIds] = useState<string[] | null>(null);
  const [showReflectionCelebration, setShowReflectionCelebration] = useState(false);
  const [reflectionSubmission, setReflectionSubmission] = useState<string[] | null>(null);
  const [reflectionError, setReflectionError] = useState<string>();
  useEffect(() => {
    if (!reflectionSubmission) return;
    const stillPending = appData.quickNotes.some(task => reflectionSubmission.includes(task.id)
      && ((task.isDone && task.pendingReflection) || task.pendingProgress?.some(entry => entry.date < formatDateKey(reflectionStartedAt ?? new Date()))));
    setReflectionSubmission(null);
    if (stillPending) {
      setReflectionError('This reflection could not be recorded. Your work and answers are still here. Confirm the reported time and check that an open date is available.');
      return;
    }
    setReflectionError(undefined);
    setShowReflection(false);
    setReflectionStartedAt(null);
    setManualReflectionIds(null);
    setShowReflectionCelebration(true);
  }, [reflectionSubmission, appData.quickNotes]);
  useEffect(() => {
    if (!showReflectionCelebration) return;
    const timeout = window.setTimeout(() => setShowReflectionCelebration(false), 3600);
    return () => window.clearTimeout(timeout);
  }, [showReflectionCelebration]);
  const reflectionTasks = useMemo(() => manualReflectionIds
    ? (appData.settings.dailyReviewRequired === false ? getDailyReviewTasks(appData.quickNotes)
      : getReflectionTasks(appData.quickNotes, reflectionStartedAt ?? now, appData.castleEconomy)).filter(task => manualReflectionIds.includes(task.id))
    : appData.settings.dailyReviewRequired === false ? getDailyReviewTasks(appData.quickNotes)
    : getReflectionTasks(appData.quickNotes, reflectionStartedAt ?? now, appData.castleEconomy),
  [appData.quickNotes, appData.castleEconomy, appData.settings.dailyReviewRequired, reflectionStartedAt, manualReflectionIds, now]);
  const reflectionKey = JSON.stringify(reflectionTasks.map(task => task.id).sort());
  const reflectionReady = reflectionTasks.length > 0;
  const dayKey = formatDateKey(now);
  useEffect(() => {
    if (!appData.castleEconomy) return;
    setAppData(previous => {
      if (!previous.castleEconomy) return previous;
      const castleEconomy = pruneLedger(previous.castleEconomy, dayKey);
      return castleEconomy === previous.castleEconomy ? previous : { ...previous, castleEconomy };
    });
  }, [appData.castleEconomy, dayKey]);
  const reflectionEconomy = appData.castleEconomy;
  const timedReflectionTasks = reflectionEconomy
    ? reflectionTasks.filter(task => task.isDone && (!Number.isSafeInteger(task.actualMinutes) || (task.actualMinutes ?? 0) < Math.max(1, (task.partialMinutes ?? 0) + (task.pendingProgress ?? []).reduce((sum, entry) => sum + entry.minutes, 0)))) : [];
  const needsActualTime = timedReflectionTasks.length > 0;
  const openCompletedTaskReflection = (taskIds: string[]) => {
    setManualReflectionIds(taskIds);
    setReflectionStartedAt(new Date());
    setShowReflection(true);
  };
  const openDailyReflection = () => {
    const taskIds = (appData.settings.dailyReviewRequired === false ? getDailyReviewTasks(appData.quickNotes)
      : getReflectionTasks(appData.quickNotes, new Date(), appData.castleEconomy)).map(task => task.id);
    if (taskIds.length) {
      openCompletedTaskReflection(taskIds);
    } else {
      setShowDailyReflection(true);
    }
  };
  useEffect(() => {
    if (!appData.castleEconomy || showReflection || reflectionReady || partialEntry || pendingTaskCompletion || dayKey < appData.castleEconomy.activatedOn) return;
    const draw = Math.random();
    setAppData(previous => {
      if (!previous.castleEconomy) return previous;
      const settled = settlePastDays(previous.castleEconomy, dayKey);
      const castleEconomy = offerMission(settled, dayKey, draw);
      return castleEconomy === previous.castleEconomy ? previous : { ...previous, castleEconomy };
    });
  }, [dayKey, appData.castleEconomy, showReflection, reflectionReady, !!partialEntry, pendingTaskCompletion]);
  const applyCloudDownload = useCallback((next: AppData, tasksChanged: boolean) => {
    if (tasksChanged) {
      setShowReflection(false);
      setShowDailyReflection(false);
      setReflectionStartedAt(null);
      setPartialEntry(null);
      setManualReflectionIds(null);
    }
    setSession(prev => ({
      ...prev,
      appData: next,
      focusTimer: next.quickNotes.some(task => task.id === prev.focusTimer?.taskId && !task.isDone) ? prev.focusTimer : null,
      pendingTaskCompletion: tasksChanged ? null : prev.pendingTaskCompletion,
      completionNotice: tasksChanged && prev.pendingTaskCompletion ? interruptedCompletionMessage : prev.completionNotice,
    }));
  }, []);
  const cloudSync = useCloudSync(workspace, appData, applyCloudDownload);
  const leavingRef = useRef({ appData, workspace, reflectionStartedAt, manualReflectionIds, saveOnLeave: cloudSync.saveOnLeave, resume: cloudSync.resumeAfterLeave });
  leavingRef.current = { appData, workspace, reflectionStartedAt, manualReflectionIds, saveOnLeave: cloudSync.saveOnLeave, resume: cloudSync.resumeAfterLeave };

  useEffect(() => {
    let resetAfterLeave: AppData | null = null;
    const onLeave = () => {
      const { appData: current, workspace: activeWorkspace, reflectionStartedAt: anchor, manualReflectionIds: selectedIds, saveOnLeave } = leavingRef.current;
      if (current.settings.dailyReviewRequired === false) return;
      const reset = resetReflectionTasks(current.quickNotes, anchor ?? new Date(), current.castleEconomy, selectedIds ?? undefined);
      if (reset === current.quickNotes) return;
      resetAfterLeave = { ...current, quickNotes: reset };
      if (activeWorkspace) saveOnLeave(resetAfterLeave);
      else preserveAppDataOnLeave(resetAfterLeave);
    };
    const onReturn = (event: PageTransitionEvent) => {
      if (event.persisted && resetAfterLeave) {
        setShowReflection(false);
        setReflectionStartedAt(null);
        setManualReflectionIds(null);
        setAppData(resetAfterLeave);
        if (leavingRef.current.workspace) leavingRef.current.resume();
      }
    };
    window.addEventListener('pagehide', onLeave);
    window.addEventListener('pageshow', onReturn);
    return () => {
      window.removeEventListener('pagehide', onLeave);
      window.removeEventListener('pageshow', onReturn);
    };
  }, []);

  useEffect(() => {
    if (manualReflectionIds) return;
    setShowReflection(false);
    if (!reflectionReady) return;
    // A short celebration grace period, never gated by an optional pet or animation promise.
    setReflectionStartedAt(new Date());
    const timer = window.setTimeout(() => setShowReflection(true), 1500);
    return () => window.clearTimeout(timer);
  }, [reflectionKey, reflectionReady, manualReflectionIds]);

  useEffect(() => {
    if (appData.settings.dailyReviewRequired !== false || !appData.quickNotes.some(task => !task.isDone && task.pendingProgress?.length)) return;
    setAppData(prev => {
      try { return releasePendingProgress(prev, new Date()); }
      catch { return prev; }
    });
  }, [appData.settings.dailyReviewRequired, appData.quickNotes]);

  useEffect(() => {
    if (appData.settings.dailyReviewRequired !== false || !showReflection || !reflectionReady || needsActualTime || partialEntry || pendingTaskCompletion) return;
    setAppData(prev => {
      try { return registerCompletedTasks(prev, reflectionStartedAt ?? new Date(), new Date(), reflectionTasks); }
      catch { return prev; }
    });
    setShowReflection(false);
  }, [appData.settings.dailyReviewRequired, showReflection, reflectionReady, needsActualTime, partialEntry, pendingTaskCompletion, reflectionStartedAt, reflectionTasks]);

  useEffect(() => {
    if (!completedFocusTask) return;
    const timeout = window.setTimeout(() => setSession(prev => ({ ...prev, completedFocusTask: null })), 420);
    return () => window.clearTimeout(timeout);
  }, [completedFocusTask]);

  useEffect(() => {
    const taskId = session.completionSoundTaskId;
    if (!taskId) return;
    void playTaskCompletionBell();
    setSession(prev => prev.completionSoundTaskId === taskId ? { ...prev, completionSoundTaskId: null } : prev);
  }, [session.completionSoundTaskId]);

  const completeFocusTask = useCallback((task: QuickNote) => {
    handleTaskAction(task.id, { kind: 'toggleTask' }, true);
  }, [handleTaskAction]);

  const toggleFocusSubtask = useCallback((taskId: string, subtaskId: string) => {
    handleTaskAction(taskId, { kind: 'toggleSubtask', subtaskId }, true);
  }, [handleTaskAction]);

  const handleOpenTaskEditFromFocus = useCallback((task: QuickNote) => {
    setTaskDetails(null);
    taskFormTrigger.current = null;
    setEditingTaskIdForScreen(task.id);
    setActiveView('tasks');
  }, []);
  const handleToggleSidebar = useCallback(() => setSidebarCollapsed(value => !value), []);
  const handleOpenTreasury = useCallback(() => {
    setTreasuryRequest(value => value + 1);
    setActiveView('growth');
  }, []);
  const handleOpenStarredSites = useCallback(() => setIsStarredSitesOpen(true), []);
  const handleOpenSparkIdea = useCallback(() => setIsSparkIdeaModalOpen(true), []);
  const handleOpenSources = useCallback(() => setIsSourcesOpen(true), []);
  const handleToggleScratchpad = useCallback(() => setIsQuickNotesOpen(open => !open), []);
  const handleCloseQuickAdd = useCallback(() => setIsQuickAddTaskOpen(false), []);
  const handleCloseStarredSites = useCallback(() => setIsStarredSitesOpen(false), []);
  const handleCloseSparkIdea = useCallback(() => setIsSparkIdeaModalOpen(false), []);
  const handleCloseSources = useCallback(() => setIsSourcesOpen(false), []);
  const handleOpenFullTasksFromQuickAdd = useCallback((draft: QuickTaskDraft) => {
    setQuickDraft(draft);
    taskFormTrigger.current = null;
    setCreateTaskRequested(true);
    setActiveView('tasks');
  }, []);

  // Keyboard shortcuts
  useEffect(() => {
    if (showReflection) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (isTaskDialogOpen()) return;
      const target = e.target as HTMLElement;
      const isInput = target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT' || target.isContentEditable;

      // N -> Quick Add Task (when not typing in an input)
      if (!isInput && !e.ctrlKey && !e.metaKey && !e.altKey && (e.key === 'n' || e.key === 'N')) {
        e.preventDefault();
        setIsQuickAddTaskOpen(true);
        return;
      }

      // Escape -> close open modals or drawers
      if (e.key === 'Escape') {
        if (isQuickAddTaskOpen) setIsQuickAddTaskOpen(false);
        else if (isSparkIdeaModalOpen) setIsSparkIdeaModalOpen(false);
        else if (isQuickNotesOpen) setIsQuickNotesOpen(false);
        else if (activeView === 'settings') closeSettings();
        else if (!taskDetails && !pendingTaskCompletion) setQuietMode(false);
        return;
      }

      // Quick keybinds
      if (!isInput && (e.ctrlKey || e.metaKey)) {
        if (e.key.toLowerCase() === 'q') {
          e.preventDefault();
          setIsQuickNotesOpen((prev) => !prev);
        } else if (e.key.toLowerCase() === 'r') {
          e.preventDefault();
          handleNextSuggestion();
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [showReflection, isQuickAddTaskOpen, isSparkIdeaModalOpen, activeView, isQuickNotesOpen, handleNextSuggestion, taskDetails, pendingTaskCompletion, closeSettings]);

  const handleAddQuickTask = useCallback((taskData: QuickTaskDraft) => {
    const newNote: QuickNote = {
      id: `task-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      text: taskData.text.trim(),
      isDone: false,
      createdAt: Date.now(),
      durationMinutes: taskData.durationMinutes || 30,
      priority: taskData.priority || 'medium',
      deadline: taskData.deadline || undefined,
    };
    setAppData((prev) => {
      return { ...prev, quickNotes: [newNote, ...prev.quickNotes] };
    });
    setSavedTaskId(newNote.id);
  }, []);

  const handleUpdateNotes = useCallback((update: QuickNote[] | ((notes: QuickNote[]) => QuickNote[])) => {
    setAppData(prev => ({ ...prev, quickNotes: typeof update === 'function' ? update(prev.quickNotes) : update }));
  }, []);

  const handleUpdateScratchpad = (text: string) => {
    setAppData((prev) => ({ ...prev, scratchpadText: text }));
  };

  const handleClearAllData = useCallback(async () => {
    const baseCleared = clearAllLocalData(false);
    const preservedSettings = {
      ...baseCleared.settings,
      theme: 'dark' as const,
      clockFormat: appData.settings.clockFormat,
      showQuotes: appData.settings.showQuotes,
      openInNewTab: appData.settings.openInNewTab,
      compactView: appData.settings.compactView,
      daySchedule: appData.settings.daySchedule,
      activeMode: appData.settings.activeMode,
      confettiStyle: appData.settings.confettiStyle,
      pet: appData.settings.pet,
      openRouter: appData.settings.openRouter,
    };

    const nextAppData: AppData = {
      ...baseCleared,
      settings: preservedSettings,
    };

    if (workspace) await cloudSync.clearCloud(nextAppData);
    else await clearAllLocalDataWithLock(nextAppData);
    setSession({ appData: nextAppData, focusTimer: null, selectedFocusTaskId: null, completedFocusTask: null, completionSoundTaskId: null, pendingTaskCompletion: null, completionNotice: null });
  }, [appData.settings, cloudSync, workspace]);

  const handleImportBackup = async (text: string) => {
    const imported = importDataFromJson(text, false);
    if (workspace) {
      setAppData(previous => ({
        ...imported,
        settings: { ...imported.settings, openRouter: previous.settings.openRouter },
      }));
      return;
    }
    if (!await flushAppDataSaveWithLock() || !await saveAppDataWithLock(imported)) {
      throw new Error('The workspace could not be replaced safely. Keep your backup file and reload LaunchPAD before trying again.');
    }
    setAppData(imported);
  };

  const handleQuickBackup = () => {
    const updated = {
      ...appData,
      gamification: {
        ...appData.gamification,
        lastBackupTimestamp: Date.now(),
      },
    };
    exportDataAsJson(updated);
    setAppData(updated);
  };

  const backupReminderScope = workspaceScope ?? 'local';
  const backupReminderCycle = getBackupReminderCycle(appData.gamification?.lastBackupTimestamp || 0, now.getTime());
  const daysSinceBackup = Math.floor(
    (now.getTime() - (appData.gamification?.lastBackupTimestamp || 0)) / (1000 * 60 * 60 * 24)
  );
  const backupDismissalIsCurrent = isBackupReminderDismissed(backupReminderScope, backupReminderCycle);
  void backupReminderRefresh;

  const canReflectOnViewedTask = viewingTask && !viewingTask.isDone && !viewingTask.pendingReflection
    && reflectionEconomy && dayKey >= reflectionEconomy.activatedOn
    && !hasLedgerEntry(reflectionEconomy, `shortfall:${dayKey}`)
    && reflectionEconomy.commitments.some(commitment => commitment.date === dayKey && commitment.id === viewingTask.id
      && !commitment.completed && !commitment.replacementIds);
  const viewedTaskCommitment = viewingTask && reflectionEconomy
    ? previewOpenCommitment(reflectionEconomy, viewingTask, dayKey).commitment
    : undefined;

  const commitViewedTask = () => {
    if (!viewedTaskCommitment) return;
    const { id, date, estimatedValueCents, title } = viewedTaskCommitment;
    const cost = `$${(estimatedValueCents / 100).toFixed(2)}`;
    if (!window.confirm(`Commit to “${title}” today? A missed commitment costs ${cost} in virtual cash unless today is exempt.`)) return;
    setSession(previous => {
      const task = previous.appData.quickNotes.find(item => item.id === id);
      const economy = previous.appData.castleEconomy;
      if (!task || !economy || date !== formatDateKey(new Date())) {
        return { ...previous, completionNotice: 'This task is no longer available to commit today.' };
      }
      try {
        const castleEconomy = commitOpenTask(economy, task, date, estimatedValueCents);
        return { ...previous, appData: { ...previous.appData, castleEconomy } };
      } catch (error) {
        return { ...previous, completionNotice: error instanceof Error ? error.message : 'This commitment could not be saved.' };
      }
    });
    setTaskDetails(null);
  };

  return (
    <FeatureGuideProvider>
      <MotionConfig reducedMotion="user">
      <IconContext.Provider value={{ size: 20, weight: 'regular', mirrored: false }}>
        <div className="launchpad-shell relative h-dvh flex flex-col overflow-hidden bg-serene-bg-light dark:bg-serene-bg-dark text-serene-text-primary dark:text-serene-text-darkPrimary">
      {appData.castleEconomy && (
        <Suspense fallback={null}>
          <DashboardCastleBackdrop active={activeView === 'dashboard' && !quiet} />
        </Suspense>
      )}
      {/* Streamlined Header */}
      {!quiet && <Header
        cashBalanceCents={appData.castleEconomy ? balanceCents(appData.castleEconomy) : undefined}
        showMobileCash={activeView !== 'dashboard'}
        onOpenTreasury={handleOpenTreasury}
        starredCount={starredSuggestions.length}
        onOpenStarredSites={handleOpenStarredSites}
        onPrefetchStarredSites={preloadStarredSites}
        onOpenSparkIdea={handleOpenSparkIdea}
        onOpenSettings={openSettings}
        onPrefetchSettings={preloadSettings}
        onNewTask={openNewTask}
        newTaskButtonRef={newTaskButton}
        onOpenScratchpad={handleToggleScratchpad}
      />}

      {completionNotice && (
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-amber-400/40 bg-amber-500/10 px-4 py-2 text-sm">
          <p role="alert">{completionNotice}</p>
          <button type="button" className="min-h-10 shrink-0 rounded px-2 font-semibold underline underline-offset-2" onClick={() => setSession(prev => ({ ...prev, completionNotice: null }))}>
            Dismiss
          </button>
        </div>
      )}

      {workspace && cloudSync.cacheError && (
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-x-3 border-b border-amber-400/40 bg-amber-500/10 px-4 py-1.5 text-sm">
          <p role="alert">Browser storage is unavailable for sync recovery. Export any unsynced changes before leaving.</p>
          <button type="button" onClick={handleQuickBackup}
            className="min-h-10 rounded px-1 font-semibold underline underline-offset-2">
            Export backup
          </button>
        </div>
      )}
      {workspace && cloudSync.attention && (
        <p role="status" className="shrink-0 border-b border-amber-400/40 bg-amber-500/10 px-4 py-2 text-sm">{cloudSync.attention}</p>
      )}
      {!workspace && primarySaveStatus === 'failed' && (
        <p role="alert" className="shrink-0 border-b border-rose-300 bg-rose-50 px-4 py-2 text-sm text-rose-950">
          Your latest changes could not be saved on this device. Export a backup from Settings before closing LaunchPAD.
        </p>
      )}
      {!workspace && primarySaveStatus === 'saved' && backupStatus === 'stale' && (
        <p role="alert" className="shrink-0 border-b border-amber-300 bg-amber-50 px-4 py-2 text-sm text-amber-950">
          Your latest changes were saved, but the recovery copy could not be updated. Export a backup from Settings to protect recent work.
        </p>
      )}

      <div className={`fixed left-4 z-[80] flex flex-col items-start gap-4 md:bottom-4 ${activeView === 'settings'
        ? 'bottom-[calc(8rem+env(safe-area-inset-bottom))]'
        : 'bottom-[calc(4rem+env(safe-area-inset-bottom))]'}`}>
        {savedTask && !isQuickAddTaskOpen && !taskDetails && !pendingTaskCompletion && (
          <div className="flex max-w-[calc(100vw-2rem)] items-center gap-2 rounded-2xl border border-serene-border-light bg-white py-1 pl-4 pr-1 text-sm shadow-lg dark:border-serene-border-dark dark:bg-serene-surface-dark">
            <span role="status">{savedDue
              ? `Task saved · Due ${savedDue.toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}`
              : 'Saved to Undated'}</span>
            <button className="min-h-11 px-2 font-semibold text-serene-primary dark:text-serene-primary-dark" onClick={() => {
              setSavedTaskId(undefined);
              openTaskDetails(savedTask.id, null);
            }}>View</button>
            <button className="grid size-11 place-items-center" aria-label="Dismiss task confirmation" onClick={() => setSavedTaskId(undefined)}><CloseIcon size={16} /></button>
          </div>
        )}
        <WorkspaceRecoveryNotice
          workspace={workspace}
          conflict={workspace ? cloudSync.cacheConflict : primarySaveStatus === 'conflict'}
          data={appData}
          recoveryVersion={cloudSync.recoveryVersion}
        />
        {daysSinceBackup >= 5 && !backupDismissalIsCurrent && (
          <BackupReminderToast
            onQuickBackup={handleQuickBackup}
            onDismiss={() => {
              dismissBackupReminder(backupReminderScope, backupReminderCycle);
              setBackupReminderRefresh(value => value + 1);
            }}
          />
        )}
      </div>

      {/* Main Workspace Layout */}
      <div className="flex-1 flex w-full overflow-hidden relative z-10">
        {/* Sidebar */}
        {!quiet && <Sidebar
          isCollapsed={sidebarCollapsed}
          onToggleCollapse={handleToggleSidebar}
          currentView={activeView}
          onSelectView={setActiveView}
          pendingTasksCount={taskView.periodLoad.pendingCount}
          gamification={appData.gamification}
          castleActive={!!appData.castleEconomy}
          suggestionCandidate={currentSuggestion}
          onApproveSuggestion={handleApproveSuggestion}
          onRejectSuggestion={handleRejectSuggestion}
          onNextSuggestion={handleNextSuggestion}
          onManageSources={handleOpenSources}
          onPrefetchTasks={preloadTasks}
          onPrefetchGrowth={preloadGrowth}
        />}

        {/* Launchpad Pet */}
        {petEnabled && !quiet && (
          <div className="hidden md:contents"><LaunchpadPet controller={pet} paused={petPaused} onTogglePaused={handleTogglePetPaused} tier={petTier} evolutionLevel={petLevel} castleMessage={castleSceneActive ? castleGuidance[(Number(dayKey.slice(-2)) - 1) % castleGuidance.length] : undefined} /></div>
        )}

        {/* Content Area */}
          {activeView === 'settings' ? (
            <main key="settings-view" className="min-w-0 flex-1 overflow-y-auto">
              <Suspense fallback={<ViewPlaceholder label="settings" />}>
                <SettingsScreen
                  onClose={closeSettings}
                  appData={appData}
                  onUpdateAppData={setAppData}
                  onSaveSettings={setAppData}
                  onExportBackup={handleQuickBackup}
                  onImportBackup={handleImportBackup}
                  onClearAllData={handleClearAllData}
                  workspace={workspace}
                  onSwitchWorkspace={onSwitchWorkspace}
                  cloudSync={cloudSync}
                  onCloudPending={onCloudPending}
                />
              </Suspense>
            </main>
          ) : activeView === 'growth' ? (
            <motion.main
              key="growth-view"
              variants={pageTransitionVariants}
              initial="initial"
              animate="animate"
              exit="exit"
              className="launchpad-print-view flex-1 h-full min-w-0 p-0 overflow-hidden @container"
            >
              <Suspense fallback={<ViewPlaceholder label="Growth" />}>
                <GrowthMasteryScreen
                  treasuryRequest={treasuryRequest}
                  onTreasuryOpened={() => setTreasuryRequest(0)}
                  onCastleSceneChange={setCastleSceneActive}
                  castleEconomy={appData.castleEconomy}
                  tasks={appData.quickNotes}
                  onDailyReview={openDailyReflection}
                  today={dayKey}
                  onCastleChange={(operation, onFailure) => setAppData(prev => {
                    try {
                      if (!prev.castleEconomy) throw new Error('Accountability is no longer active.');
                      const castleEconomy = operation(prev.castleEconomy);
                      return castleEconomy === prev.castleEconomy ? prev : { ...prev, castleEconomy };
                    } catch (error) {
                      const message = error instanceof Error ? error.message : 'Could not complete this action.';
                      queueMicrotask(() => onFailure(message));
                      return prev;
                    }
                  })}
                  gamification={appData.gamification}
                  growthHistory={appData.growthHistory}
                  onSelectHero={(id) => {
                    setAppData((prev) => {
                      const updated = { ...prev, gamification: { ...prev.gamification, activeHeroId: id } };
                      return updated;
                    });
                  }}
                  onExportBackup={handleQuickBackup}
                  onImportBackup={handleImportBackup}
                  onBackToDashboard={() => setActiveView("dashboard")}
                />
              </Suspense>
            </motion.main>
          ) : activeView === 'tasks' ? (
            <motion.main
              key="tasks-view"
              variants={pageTransitionVariants}
              initial="initial"
              animate="animate"
              exit="exit"
              className="launchpad-print-view flex-1 h-full min-w-0 p-0 overflow-hidden @container"
            >
              <Suspense fallback={<ViewPlaceholder label="Tasks" />}>
                <TaskManagementScreen
                  castleActive={!!appData.castleEconomy}
                  createTaskRequested={createTaskRequested}
                  requestedFormTrigger={taskFormTrigger.current}
                  initialDraft={quickDraft}
                  onTaskSaved={setSavedTaskId}
                  onCreateTaskOpened={() => { setCreateTaskRequested(false); setQuickDraft(undefined); }}
                  notes={appData.quickNotes}
                  view={taskView}
                  now={now}
                  onUpdateNotes={handleUpdateNotes}
                  onViewTask={openTaskDetails}
                  onBackToDashboard={() => {
                    setEditingTaskIdForScreen(null);
                    setActiveView('dashboard');
                  }}
                  initialTaskId={editingTaskIdForScreen}
                  onInitialTaskOpened={() => setEditingTaskIdForScreen(null)}
                  onTaskAction={handleTaskAction}
                />
              </Suspense>
            </motion.main>
          ) : (
            <motion.main
              key="dashboard-view"
              variants={pageTransitionVariants}
              initial="initial"
              animate="animate"
              exit="exit"
              className={`launchpad-print-view relative flex-1 h-full min-w-0 overflow-hidden @container ${appData.castleEconomy ? 'dashboard-with-castle' : ''}`}
            >
              <div className="mobile-home relative z-10 h-full overflow-y-auto px-2 py-3 sm:p-5 lg:p-6">
              <div className={`home-greeting items-center justify-between gap-3 ${quiet ? 'hidden' : 'flex md:hidden'}`}>
                <div className="min-w-0">
                  <h1>Good {now.getHours() < 12 ? 'morning' : now.getHours() < 18 ? 'afternoon' : 'evening'} <span aria-hidden="true">👋</span></h1>
                  <p>{now.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })}</p>
                </div>
                {appData.castleEconomy && (() => {
                  const cents = balanceCents(appData.castleEconomy);
                  const formatted = new Intl.NumberFormat('en-US', {
                    style: 'currency',
                    currency: 'USD',
                    minimumFractionDigits: 0,
                    maximumFractionDigits: 0,
                  }).format(Math.abs(cents) / 100);
                  const isDebt = cents < 0;
                  return (
                    <button
                      type="button"
                      onClick={() => { setTreasuryRequest(value => value + 1); setActiveView('growth'); }}
                      title="Open treasury · Virtual dollars"
                      aria-label={`Open treasury, ${isDebt ? 'debt' : 'cash'} ${formatted} virtual dollars`}
                      className="inline-flex shrink-0 items-center gap-2 px-1 py-1 text-sm font-semibold tabular-nums transition-transform active:scale-95"
                    >
                      <Wallet size={17} className="text-serene-text-secondary dark:text-serene-text-darkSecondary shrink-0" aria-hidden="true" />
                      <span className={isDebt ? 'text-rose-500 dark:text-rose-400 font-bold' : 'text-serene-text-primary dark:text-serene-text-darkPrimary'}>
                        {formatted}
                      </span>
                    </button>
                  );
                })()}
              </div>
              {todayPendingCount > 0 && (
                <div className={`mb-3 flex flex-wrap items-center justify-between gap-x-3 text-sm ${quiet ? 'mx-auto max-w-3xl md:pt-[12vh]' : ''}`}>
                  <span className="text-serene-text-secondary dark:text-serene-text-darkSecondary">{quiet ? 'LaunchPad' : `${todayPendingCount} left today`}</span>
                  <button type="button" className="min-h-11 rounded-xl px-3 font-semibold text-serene-primary hover:bg-serene-primary/10 dark:text-serene-primary-dark" aria-pressed={quiet} onClick={() => {
                    if (!quiet) {
                      const ranked = orderFocusTasks(dashboardTodayTasks, now);
                      const current = ranked.find(task => task.id === selectedFocusTaskId) ?? ranked[0];
                      if (current) setSelectedFocusTaskId(current.id);
                      setSavedTaskId(undefined);
                    }
                    setQuietMode(value => !value);
                  }}>
                    {quiet ? 'Show dashboard' : 'Just this task'}
                  </button>
                </div>
              )}
              <div className={`home-widgets grid grid-cols-1 gap-4 sm:gap-5 ${quiet ? 'mx-auto max-w-3xl' : '@6xl:grid-cols-12'}`}>
                {/* Focus and available time share a row when the workspace is wide. */}
                <div className={quiet ? 'min-w-0' : 'min-w-0 @6xl:col-span-7'}>
                  {!todayPendingCount && !completedFocusTask ? (
                    <DayPlan plan={plan} done={dashboardTodayTasks.length} onOpen={openTaskDetails}
                      onAdd={() => setIsQuickAddTaskOpen(true)}
                      onUndated={() => { taskView.setPeriod('Undated'); setActiveView('tasks'); }}
                      onSchedule={id => {
                        if (plan.candidate?.deadline) { openTaskEdit(id); return; }
                        const today = formatDateKey(new Date());
                        handleUpdateNotes(notes => notes.map(note => note.id === id && !note.isDone && !note.deadline
                          ? { ...note, deadline: today } : note));
                        setSavedTaskId(id);
                      }} />
                  ) : <PrimaryFocusCard
                    quiet={quiet}
                    castleActive={!!appData.castleEconomy}
                    tasks={dashboardTodayTasks}
                    now={now}
                    selectedTaskId={selectedFocusTaskId}
                    onSelectTask={setSelectedFocusTaskId}
                    onPreviewTask={openTaskDetails}
                    completedTask={dashboardTodayTasks.find((t) => t.id === completedFocusTask?.id) ?? null}
                    onCompleteTask={completeFocusTask}
                    onToggleSubtask={toggleFocusSubtask}
                    onOpenTaskEdit={handleOpenTaskEditFromFocus}
                    clockFormat={appData.settings.clockFormat}
                  />}
                </div>

                {!quiet && <>
                <div className="min-w-0 @6xl:col-span-5">
                  <TimeRadarWidget
                    timeRemaining={timeRemaining}
                    taskLoad={todayTaskLoad}
                    buffer={todayBuffer}
                    scheduleMinutes={appData.settings.daySchedule.endHour * 60}
                    onOpenTasks={() => { taskView.setPeriod('Today'); setActiveView('tasks'); }}
                  />
                  {!!todayPendingCount && !!plan.undated &&
                    <button className="min-h-11 px-2 text-sm font-medium text-serene-primary hover:underline dark:text-serene-primary-dark"
                      onClick={() => { taskView.setPeriod('Undated'); setActiveView('tasks'); }}>View undated ({plan.undated})</button>}
                </div>
                <div className="min-w-0 @6xl:col-span-12">
                  <CommitmentRadarWidget
                    tasks={appData.quickNotes}
                    onSelectTask={setSelectedFocusTaskId}
                    onPreviewTask={openTaskDetails}
                    onOpenTasks={() => { taskView.setPeriod('All time'); setActiveView('tasks'); }}
                  />
                </div>
                {todayPendingCount === 0 && (
                  <button onClick={handleOpenSparkIdea} className="inline-flex min-h-11 items-center justify-self-center gap-2 px-3 text-sm font-medium text-serene-text-secondary hover:underline dark:text-serene-text-darkSecondary @6xl:col-span-12">
                    <Lightbulb size={19} className="text-amber-600 dark:text-amber-400" /> Explore a focus idea
                  </button>
                )}
                </>}
              </div>
              </div>
            </motion.main>
          )}
      </div>

        {/* Slide-out Quick Scratchpad Drawer */}
        <AnimatePresence>
          {isQuickNotesOpen && (
            <>
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                onClick={() => setIsQuickNotesOpen(false)}
                className="fixed inset-0 bg-black/20 z-40 lg:hidden"
              />
              <motion.aside
                variants={drawerVariants}
                initial="initial"
                animate="animate"
                exit="exit"
                className="fixed top-0 bottom-0 right-0 z-50 w-full sm:w-96 shadow-2xl overflow-hidden flex flex-col"
              >
                <QuickNotesWidget
                  scratchpadText={appData.scratchpadText}
                  onUpdateScratchpad={handleUpdateScratchpad}
                  onClose={() => setIsQuickNotesOpen(false)}
                />
              </motion.aside>
            </>
          )}
        </AnimatePresence>
      <nav aria-label="Main navigation" className="mobile-navigation relative z-20 grid shrink-0 grid-cols-4 border-t border-serene-border-light bg-transparent px-2 pb-[env(safe-area-inset-bottom)] dark:border-serene-border-dark md:hidden">
        {([
          ['dashboard', 'Home', House],
          ['tasks', 'Tasks', CheckSquare],
          ['growth', 'Growth', Trophy],
          ['settings', 'Settings', GearSix],
        ] as const).map(([view, label, Icon]) => (
          <button
            key={view}
            type="button"
            aria-current={activeView === view ? 'page' : undefined}
            onPointerDown={() => {
              if (view === 'tasks') void preloadTasks().catch(() => {});
              if (view === 'settings') void preloadSettings().catch(() => {});
              if (view === 'growth') void preloadGrowth().catch(() => {});
            }}
            onClick={() => {
              if (view === 'settings') openSettings();
              else setActiveView(view);
            }}
            className="my-1 flex min-h-[48px] flex-col items-center justify-center gap-0.5 rounded-xl text-xs font-semibold aria-[current=page]:bg-serene-primary/10 aria-[current=page]:text-serene-primary dark:aria-[current=page]:text-serene-primary-dark"
          >
            <Icon size={22} aria-hidden="true" />
            {label}
          </button>
        ))}
      </nav>

      {taskDetails && viewingTask && (
        <TaskPreviewPopUp
          castleActive={!!appData.castleEconomy}
          key={viewingTask.id}
          task={viewingTask}
          now={now}
          clockFormat={appData.settings.clockFormat}
          returnFocus={taskDetails.trigger}
          fallbackFocus={newTaskButton}
          onClose={() => setTaskDetails(null)}
          onEdit={() => openTaskEdit(viewingTask.id, taskDetails.trigger)}
          onCommitToday={viewedTaskCommitment ? commitViewedTask : undefined}
          onReflectProgress={canReflectOnViewedTask
            ? () => {
              setTaskDetails(null);
              setPartialEntry({ taskId: viewingTask.id, date: formatDateKey(new Date()), id: crypto.randomUUID() });
            } : undefined}
        />
      )}

      {/* On-Demand Spark Focus Idea Modal */}
      {isSourcesOpen && <PersonalSourcesModal
        sources={appData.personalSources ?? []}
        onClose={handleCloseSources}
        onSave={handleSavePersonalSource}
        onDelete={handleDeletePersonalSource}
      />}
      <AnimatePresence>
        {isSparkIdeaModalOpen && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
            <motion.div
              className="fixed inset-0 bg-black/50"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={handleCloseSparkIdea}
            />
            <motion.div
              role="dialog"
              aria-modal="true"
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="relative w-full max-w-lg bg-white dark:bg-serene-surface-dark border border-serene-border-light dark:border-serene-border-dark rounded-2xl shadow-modal overflow-hidden z-[101] p-5"
            >
              <div className="flex items-center justify-between mb-3 pb-2 border-b border-serene-border-light/60 dark:border-serene-border-dark/60">
                <div className="flex items-center gap-2">
                  <div className="p-1.5 rounded-lg bg-amber-500/10 text-amber-500">
                    <Lightbulb className="w-4 h-4" />
                  </div>
                  <h3 className="text-sm font-bold text-serene-text-primary dark:text-serene-text-darkPrimary">
                    Focus Inspiration & Ideas
                  </h3>
                </div>
                <button
                  onClick={handleCloseSparkIdea}
                  className="p-1.5 rounded-lg text-serene-text-muted hover:text-serene-text-primary hover:bg-black/5 dark:hover:bg-white/10"
                >
                  <CloseIcon className="w-4 h-4" />
                </button>
              </div>

              <SmartSuggestionCard
                candidate={currentSuggestion}
                onApprove={(c) => {
                  handleApproveSuggestion(c);
                  handleCloseSparkIdea();
                }}
                onReject={handleRejectSuggestion}
                onNext={handleNextSuggestion}
                onComplete={handleCompleteSuggestion}
                isStarred={Boolean(currentSuggestion && starredSuggestionIds.has(currentSuggestion.id))}
                onToggleStar={handleToggleStarSuggestion}
                approvalsCount={appData.learnedPreferences.approvalsCount}
                rejectionsCount={appData.learnedPreferences.rejectionsCount}
              />
              {completedExperiences.length > 0 && (
                <details className="mt-4 border-t border-serene-border-light dark:border-serene-border-dark pt-3 text-sm">
                  <summary className="cursor-pointer font-semibold">Completed experiences ({completedExperiences.length})</summary>
                  <ul className="mt-2 space-y-3">
                    {completedExperiences.map(item => <li key={item.id} className="flex flex-wrap items-center justify-between gap-2">
                      <a href={item.url} target="_blank" rel="noopener noreferrer" className="text-serene-primary dark:text-serene-primary-dark underline">Revisit {item.title}</a>
                      <button type="button" className="min-h-11 px-2 text-xs" onClick={() => setAppData(prev => {
                        const completedSuggestions = { ...prev.completedSuggestions };
                        delete completedSuggestions[item.id];
                        return { ...prev, completedSuggestions };
                      })}>Mark unfinished</button>
                    </li>)}
                  </ul>
                </details>
              )}
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Starred Sites Collection Modal (Desktop) */}
      <Suspense fallback={null}>
        <StarredSitesModal
          isOpen={isStarredSitesOpen}
          items={starredSuggestions}
          onClose={handleCloseStarredSites}
          onUnstar={handleUnstarSuggestion}
          onFollowUp={handleFollowUpStarredSite}
        />
      </Suspense>

      {/* Quick Add Task Modal */}
      <QuickAddTaskModal
        isOpen={isQuickAddTaskOpen}
        onClose={handleCloseQuickAdd}
        onAddTask={handleAddQuickTask}
        onOpenFullTasksView={handleOpenFullTasksFromQuickAdd}
      />

      {pendingTaskCompletion && (
        <ActualTimeDialog
          tasks={[pendingTaskCompletion.previewTask]}
          description="Enter the total time spent on this task, including any previously recorded work."
          submitLabel="Mark complete"
          onCancel={() => cancelTaskCompletion(pendingTaskCompletion)}
          onSave={minutes => confirmTaskCompletion(pendingTaskCompletion, minutes[pendingTaskCompletion.originalTask.id])}
        />
      )}
      {partialEntry && partialEntry.minutes === undefined && appData.quickNotes.some(task => task.id === partialEntry.taskId) && (
        <ActualTimeDialog tasks={appData.quickNotes.filter(task => task.id === partialEntry.taskId).map(task => ({ ...task, actualMinutes: undefined, partialMinutes: undefined, pendingProgress: undefined }))} maxMinutes={525600 - (appData.quickNotes.find(task => task.id === partialEntry.taskId)?.partialMinutes || 0) - (appData.quickNotes.find(task => task.id === partialEntry.taskId)?.pendingProgress ?? []).reduce((sum, entry) => sum + entry.minutes, 0)} description={partialError || (appData.settings.dailyReviewRequired === false ? 'Enter only the additional minutes worked since your last progress entry.' : 'Enter only the additional minutes worked since your last progress entry. Earnings wait for your daily review after today’s tasks are complete.')} onCancel={() => { setPartialEntry(null); setPartialError(undefined); }} onSave={values => {
          const entry = { ...partialEntry, minutes: values[partialEntry.taskId] };
          setPartialError(undefined);
          setPartialSubmission(partialProgressLedgerId(entry.taskId, entry.date, entry.id));
          setAppData(prev => { try { return registerPartialProgress(prev, entry, new Date()); } catch { return prev; } });
        }} />
      )}
      {showDailyReflection && (
        <TaskClearReflection
          mode="daily"
          onClose={() => setShowDailyReflection(false)}
          onSubmit={(questions, answers) => {
            const date = new Date().toISOString();
            setAppData(prev => ({
              ...prev,
              reflections: [...(prev.reflections || []), { date, questions, answers, taskTitles: [] }],
            }));
            setShowDailyReflection(false);
          }}
        />
      )}
      {showReflection && reflectionReady && !showDailyReflection && !partialEntry && !pendingTaskCompletion && needsActualTime && (
        <ActualTimeDialog tasks={timedReflectionTasks} description={appData.settings.dailyReviewRequired === false ? 'Enter the total time spent on each task, including any previously recorded partial work.' : 'Enter the total time spent on each task, including any previously recorded partial work. Your reflection comes next.'} onSave={minutes => setAppData(prev => ({ ...prev, quickNotes: prev.quickNotes.map(task => typeof minutes[task.id] === 'number' ? { ...task, actualMinutes: minutes[task.id] } : task) }))} onCancel={() => {
          setShowReflection(false);
          if (appData.settings.dailyReviewRequired !== false) setAppData(prev => ({ ...prev, quickNotes: resetReflectionTasks(prev.quickNotes, reflectionStartedAt ?? new Date(), prev.castleEconomy, manualReflectionIds ?? undefined) }));
          setReflectionStartedAt(null);
          setManualReflectionIds(null);
        }} />
      )}
      {showReflection && reflectionReady && !showDailyReflection && !partialEntry && !pendingTaskCompletion && !needsActualTime && appData.settings.dailyReviewRequired !== false && (
        <TaskClearReflection
          style={appData.settings.confettiStyle}
          error={reflectionError}
          onClose={() => {
            setShowReflection(false);
            setAppData((prev) => ({ ...prev, quickNotes: resetReflectionTasks(prev.quickNotes, reflectionStartedAt ?? new Date(), prev.castleEconomy, manualReflectionIds ?? undefined) }));
            setReflectionStartedAt(null);
            setManualReflectionIds(null);
          }}
          onSubmit={(questions, answers) => {
            if (questions.length !== 5 || answers.length !== 5
              || answers.some((answer) => answer.trim().split(/\s+/u).filter(Boolean).length < 150)) return;
            const reflectionDate = reflectionStartedAt ?? new Date();
            const submittedAt = new Date();
            const completedTasks = reflectionTasks;
            if (!completedTasks.length) return;
            const completedIds = new Set(completedTasks.map(task => task.id));
            setReflectionError(undefined);
            setReflectionSubmission([...completedIds]);
            setAppData((prev) => {
              const completed = prev.quickNotes.filter(task => completedIds.has(task.id)
                && ((task.isDone && task.pendingReflection) || (!task.isDone && !!task.pendingProgress?.length)));
              if (!completed.length) return prev;
              try {
                return applyCompletedTaskReflection(prev, reflectionDate, submittedAt, questions, answers, completed);
              } catch {
                return prev;
              }
            });
          }}
        />
      )}
      {showReflectionCelebration && <ConfettiOverlay style={appData.settings.confettiStyle} />}
    </div>
    </IconContext.Provider>
    </MotionConfig>
    </FeatureGuideProvider>
  );
}

export default function WorkspaceApp() {
  const [workspace, setWorkspace] = useState<CloudWorkspace | null>(null);
  const [restoring, setRestoring] = useState(true);
  const [recoveryAttempt, setRecoveryAttempt] = useState(0);
  const [pinnedCloudUrl, setPinnedCloudUrl] = useState<string | null>(() => {
    try { return localStorage.getItem(ACTIVE_CLOUD_KEY); } catch { return null; }
  });
  const [restoreError, setRestoreError] = useState('');
  const switchWorkspace = useCallback(async (next: CloudWorkspace | null) => {
    await flushAppDataSaveWithLock();
    try {
      if (next) localStorage.setItem(ACTIVE_CLOUD_KEY, next.project.url);
      else localStorage.removeItem(ACTIVE_CLOUD_KEY);
    } catch {
      // The active workspace can still be used when device storage is unavailable.
    }
    setPinnedCloudUrl(next?.project.url ?? null);
    setWorkspace(next);
  }, []);
  const markCloudPending = useCallback((projectUrl: string) => {
    try { localStorage.setItem(ACTIVE_CLOUD_KEY, projectUrl); } catch { /* Keep the selection for this session. */ }
    setPinnedCloudUrl(projectUrl);
    setWorkspace(null);
  }, []);

  useEffect(() => {
    removeRetiredIntegrationCredentials();
  }, []);

  useEffect(() => {
    if (workspace) return;
    const controller = new AbortController();
    const { signal } = controller;
    let restoringProject = false;
    let retryTimer: number | undefined;
    async function restore() {
      if (signal.aborted || restoringProject) return;
      window.clearTimeout(retryTimer);
      restoringProject = true;
      try {
        if (!pinnedCloudUrl) return;
        const project = readCloudProjects().find((item) => item.url === pinnedCloudUrl);
        if (!project) throw new Error('The saved cloud project is unavailable. Select or add the project below.');
        const next = await openCloudWorkspace(project, { signal });
        if (signal.aborted) return;
        if (next) setWorkspace(next);
        setRestoreError(next ? '' : 'Sign in to reopen your cloud workspace.');
      } catch (error) {
        if (!signal.aborted) {
          const transient = !navigator.onLine || /failed to fetch|network request failed|timeout|timed out/i.test(String(error));
          setRestoreError(transient
            ? 'Cloud connection unavailable. LaunchPAD will retry when this device reconnects.'
            : error instanceof Error ? error.message : 'Could not open the cloud workspace. Try resuming your session.');
          if (transient && navigator.onLine) retryTimer = window.setTimeout(restore, 12000);
        }
      } finally {
        restoringProject = false;
        if (!signal.aborted) setRestoring(false);
      }
    }
    void restore();
    window.addEventListener('online', restore);
    return () => {
      controller.abort();
      window.clearTimeout(retryTimer);
      window.removeEventListener('online', restore);
    };
  }, [pinnedCloudUrl, workspace]);

  useEffect(() => {
    if (!workspace) return;
    const { data: { subscription } } = workspace.client.auth.onAuthStateChange((event, session) => {
      if (event === 'SIGNED_OUT' || (session && session.user.id !== workspace.userId)) {
        setWorkspace(null);
        setPinnedCloudUrl(workspace.project.url);
      }
    });
    return () => subscription.unsubscribe();
  }, [workspace]);

  const localLoad = useMemo(() => {
    if (restoring || workspace || pinnedCloudUrl) return null;
    try { return { data: loadAppData() }; } catch (error) { return { error }; }
  }, [restoring, workspace, pinnedCloudUrl, recoveryAttempt]);

  if (restoring) return <main className="p-6" role="status">Opening LaunchPAD…</main>;
  if (pinnedCloudUrl && !workspace) return <main className="min-h-screen overflow-y-auto bg-stone-50 p-4 text-stone-900 dark:bg-stone-950 dark:text-stone-100 sm:p-8">
    <div className="mx-auto max-w-3xl rounded-2xl border border-stone-200 bg-white p-5 shadow-sm dark:border-stone-800 dark:bg-stone-900">
      <h1 className="mb-4 text-xl font-semibold">Reconnect your cloud workspace</h1>
      {restoreError && <p role="status" className="mb-4 text-sm">{restoreError}</p>}
      <CloudWorkspaceSettings key={pinnedCloudUrl} workspace={null} onSwitch={switchWorkspace} initialProjectUrl={pinnedCloudUrl} onCloudPending={markCloudPending} />
    </div>
  </main>;
  if (localLoad && 'error' in localLoad) return <StorageRecovery hasRollingBackup={localLoad.error instanceof StorageRecoveryError && !!localLoad.error.backup} onRecovered={() => setRecoveryAttempt(value => value + 1)} />;
  const key = workspace ? `${workspace.project.url}:${workspace.userId}` : 'local';
  return <App key={key} workspace={workspace} initialLocalData={localLoad?.data} onSwitchWorkspace={switchWorkspace} onCloudPending={markCloudPending} />;
}
