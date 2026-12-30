import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  DownloadSimple as Download,
  UploadSimple as Upload,
  ShieldCheck,
  Command,
  Clock,
  Lightning as Zap,
  Key,
  ChartBar as BarChart2,
  Trash,
  SlidersHorizontal,
  CalendarCheck,
  CastleTurret,
  Confetti,
  Lightbulb,
  Database,
} from '@phosphor-icons/react';
import { AppData, type ConfettiStyle } from '../../types';
import { ConfettiOverlay } from '../Dashboard/ConfettiOverlay';
import { getStorageMetrics } from '../../utils/storage';
import { phaseWindows, phaseTitle } from '../../utils/planning/phaseClock';
import { DEFAULT_INITIAL_PREFERENCES } from '../../data/seedData';
import { Mascot } from '../Pet/Mascot';
import { MascotShowcaseModal } from '../Pet/MascotShowcaseModal';
import { CloudWorkspaceSettings } from './CloudWorkspaceSettings';
import type { CloudWorkspace } from '../../services/cloudWorkspace';
import type { useCloudSync } from '../../services/useCloudSync';
import { activateEconomy, changeDailyGoal } from '../../utils/castleEconomy';
import { formatDateKey } from '../../utils/gamification';
import {
  FONT_SCALE_DEFAULT,
  FONT_SCALE_MAX,
  FONT_SCALE_MIN,
  FONT_SCALE_STEP,
  applyFontScale,
  loadFontScale,
  saveFontScale,
} from '../../utils/fontScale';
import {
  formatDeviceSummary,
  readDeviceContext,
  subscribeDeviceContext,
} from '../../utils/deviceContext';

const settingsGroups = [
  { id: 'general', label: 'General', hint: 'Text, clock and shortcuts', icon: SlidersHorizontal },
  { id: 'routine', label: 'Daily routine', hint: 'Work schedule and reviews', icon: CalendarCheck },
  { id: 'castle', label: 'Castle & goals', hint: 'Accountability and earnings', icon: CastleTurret },
  { id: 'effects', label: 'Pet & effects', hint: 'Mascot, confetti and streaks', icon: Confetti },
  { id: 'suggestions', label: 'Suggestions', hint: 'Learning and OpenRouter', icon: Lightbulb },
  { id: 'data', label: 'Data & sync', hint: 'Cloud, backups and storage', icon: Database },
] as const;

type SettingsGroup = typeof settingsGroups[number]['id'];

interface SettingsScreenProps {
  onClose: () => void;
  leaveGuardRef: React.MutableRefObject<((leave: () => void) => void) | null>;
  appData: AppData;
  onUpdateAppData: React.Dispatch<React.SetStateAction<AppData>>;
  onSaveSettings: (update: (current: AppData) => AppData) => Promise<'saved' | 'failed' | 'conflict'>;
  onImportBackup: (text: string) => Promise<void>;
  onExportBackup: () => void;
  onClearAllData: () => Promise<void> | void;
  workspace?: CloudWorkspace | null;
  onSwitchWorkspace?: (workspace: CloudWorkspace | null) => void;
  onCloudPending?: (projectUrl: string) => void;
  cloudSync?: ReturnType<typeof useCloudSync>;
}

export const SettingsScreen: React.FC<SettingsScreenProps> = ({
  onClose,
  leaveGuardRef,
  appData,
  onUpdateAppData,
  onSaveSettings,
  onImportBackup,
  onExportBackup,
  onClearAllData,
  workspace = null,
  onSwitchWorkspace,
  onCloudPending,
  cloudSync,
}) => {
  const [activeGroup, setActiveGroup] = useState<SettingsGroup>('general');
  const screen = useRef<HTMLFieldSetElement>(null);
  const goalInput = useRef<HTMLInputElement>(null);
  const [isMascotShowcaseOpen, setIsMascotShowcaseOpen] = useState(false);
  const [confettiPreview, setConfettiPreview] = useState<{ style: ConfettiStyle; key: number } | null>(null);
  const [fontScale, setFontScale] = useState<number>(() => loadFontScale());
  const [deviceInfo, setDeviceInfo] = useState(() => readDeviceContext());
  useEffect(() => subscribeDeviceContext(setDeviceInfo), []);
  const handleFontScaleChange = (nextScale: number) => {
    const applied = applyFontScale(saveFontScale(nextScale));
    setFontScale(applied);
  };
  const [isClearingData, setIsClearingData] = useState(false);
  const currentGoal = (appData.castleEconomy?.goalChanges.at(-1)?.amountCents ?? appData.settings.plannedDailyGoalCents ?? 5000) / 100;
  const [dailyGoal, setDailyGoal] = useState(() => String(currentGoal));
  const [goalError, setGoalError] = useState('');
  const [saveStatus, setSaveStatus] = useState('');
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);
  const leaveActionRef = useRef<(() => void) | null>(null);
  const leaveAfterSaveRef = useRef(false);
  const [showLeaveDialog, setShowLeaveDialog] = useState(false);
  const leaveDialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (!showLeaveDialog) return;
    const element = leaveDialog.current;
    element?.showModal();
    return () => element?.close();
  }, [showLeaveDialog]);
  const [waitingForSave, setWaitingForSave] = useState(false);
  const [saveFailed, setSaveFailed] = useState(false);
  const [draftSettings, setDraftSettings] = useState(appData.settings);
  const [dirtySettings, setDirtySettings] = useState<Set<string>>(() => new Set());
  const [goalDirty, setGoalDirty] = useState(false);
  const [activationRequested, setActivationRequested] = useState(false);
  const dirtySettingsRef = useRef(dirtySettings);
  dirtySettingsRef.current = dirtySettings;
  const goalDirtyRef = useRef(goalDirty);
  goalDirtyRef.current = goalDirty;
  useEffect(() => {
    const edited = dirtySettingsRef.current;
    setDraftSettings(previous => {
      if (edited.size === 0) return appData.settings;
      const next = { ...appData.settings };
      for (const key of ['dailyReviewRequired', 'clockFormat', 'openInNewTab', 'confettiStyle'] as const) {
        if (edited.has(key)) Object.assign(next, { [key]: previous[key] });
      }
      for (const key of ['startHour', 'endHour', 'workDays', 'phaseStarts'] as const) {
        if (edited.has(`daySchedule.${key}`)) {
          next.daySchedule = { ...next.daySchedule, [key]: previous.daySchedule[key] };
        }
      }
      for (const key of ['enabled', 'apiKey', 'model', 'dailyLimit'] as const) {
        if (edited.has(`openRouter.${key}`)) {
          next.openRouter = { ...next.openRouter, [key]: previous.openRouter[key] };
        }
      }
      for (const key of ['enabled', 'paused', 'streakCelebrationsEnabled'] as const) {
        if (edited.has(`pet.${key}`)) {
          next.pet = { ...(next.pet || {}), [key]: previous.pet?.[key] };
        }
      }
      return next;
    });
  }, [appData.settings]);
  useEffect(() => {
    if (!goalDirtyRef.current) setDailyGoal(String(currentGoal));
  }, [currentGoal]);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const settingPathChanged = (path: string) => {
    const [group, key] = path.split('.');
    const draftValue = key
      ? (draftSettings as any)[group]?.[key]
      : (draftSettings as any)[group];
    const currentValue = key
      ? (appData.settings as any)[group]?.[key]
      : (appData.settings as any)[group];
    if (path === 'daySchedule.phaseStarts') return JSON.stringify(draftValue) !== JSON.stringify(currentValue);
    if (path === 'daySchedule.workDays') {
      return [...draftSettings.daySchedule.workDays].sort().join() !== [...appData.settings.daySchedule.workDays].sort().join();
    }
    return draftValue !== currentValue;
  };
  const hasSettingsEdits = [...dirtySettings].some(settingPathChanged);
  const hasGoalEdits = (goalDirty && (!Number.isFinite(Number(dailyGoal)) || Number(dailyGoal) !== currentGoal))
    || (activationRequested && !appData.castleEconomy);
  const hasUnsavedChanges = hasSettingsEdits || hasGoalEdits || saveFailed;
  const scheduledDays = draftSettings.daySchedule.workDays ?? [0, 1, 2, 3, 4, 5, 6];

  const requestLeave = useCallback((leave: () => void) => {
    if (savingRef.current) {
      leaveActionRef.current = leave;
      leaveAfterSaveRef.current = true;
      setWaitingForSave(true);
      setShowLeaveDialog(true);
      return;
    }
    if (!hasUnsavedChanges) {
      leave();
      return;
    }
    leaveActionRef.current = leave;
    setWaitingForSave(false);
    setShowLeaveDialog(true);
  }, [hasUnsavedChanges]);

  useEffect(() => {
    leaveGuardRef.current = requestLeave;
    return () => {
      if (leaveGuardRef.current === requestLeave) leaveGuardRef.current = null;
    };
  }, [leaveGuardRef, requestLeave]);

  useEffect(() => {
    if (!hasUnsavedChanges) return;
    const warnBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', warnBeforeUnload);
    return () => window.removeEventListener('beforeunload', warnBeforeUnload);
  }, [hasUnsavedChanges]);

  const handleExport = () => {
    onExportBackup();
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const input = e.currentTarget;

    const reader = new FileReader();
    reader.onload = (event) => {
        const text = event.target?.result as string;
        const message = workspace
          ? 'Restore this backup to your cloud workspace? Changes will sync across devices. Export the current workspace first to keep a copy. OpenRouter credentials stay on this device.'
          : 'Replace the open workspace with this backup? Export the current workspace first if you want to keep a copy.';
        if (!window.confirm(message)) { input.value = ''; return; }
        requestLeave(() => {
          void onImportBackup(text).then(() => {
            alert('Data successfully imported and restored!');
            onClose();
          }).catch(err => {
            alert('Failed to import backup file: ' + (err instanceof Error ? err.message : 'Unknown error'));
          }).finally(() => {
            input.value = '';
          });
        });
    };
    reader.readAsText(file);
  };

  const handleClearAllDataConfirm = async () => {
    const scope = workspace ? 'this cloud workspace' : 'this browser’s local workspace';
    const confirmed = window.confirm(workspace
      ? 'Permanently clear tasks, castle progress, growth records, source feedback, and saved sources across synced devices, plus this browser’s notes. This browser’s preferences and sign-in stay.'
      : `Permanently clear tasks, notes, reflections, progress, source feedback, and saved sources from ${scope}? Your preferences stay.`);
    if (!confirmed) return;

    requestLeave(() => {
      void (async () => {
        try {
          setIsClearingData(true);
          await onClearAllData();
          alert(`Data cleared from ${scope}.`);
          onClose();
        } catch (err: any) {
          alert('Failed to clear data: ' + (err?.message || 'Unknown error'));
        } finally {
          setIsClearingData(false);
        }
      })();
    });
  };

  const handleResetLearningWeights = () => {
    if (confirm('Reset recommendation learning algorithm weights back to initial defaults?')) {
      onUpdateAppData(current => ({ ...current, learnedPreferences: DEFAULT_INITIAL_PREFERENCES }));
      alert('Algorithm weights reset successfully.');
    }
  };

  const markSettingsDirty = (path: string) => {
    setDirtySettings(previous => new Set(previous).add(path));
    setSaveStatus('');
  };

  const updateSetting = <Key extends keyof AppData['settings']>(key: Key, value: AppData['settings'][Key]) => {
    setDraftSettings(previous => ({ ...previous, [key]: value }));
    markSettingsDirty(key);
  };

  const updateDaySchedule = <Key extends keyof AppData['settings']['daySchedule']>(key: Key, value: AppData['settings']['daySchedule'][Key]) => {
    setDraftSettings(previous => ({ ...previous, daySchedule: { ...previous.daySchedule, [key]: value } }));
    markSettingsDirty(`daySchedule.${key}`);
  };

  const updateOpenRouter = <Key extends keyof AppData['settings']['openRouter']>(key: Key, value: AppData['settings']['openRouter'][Key]) => {
    setDraftSettings(previous => ({ ...previous, openRouter: { ...previous.openRouter, [key]: value } }));
    markSettingsDirty(`openRouter.${key}`);
  };

  const updatePetSetting = <Key extends keyof NonNullable<AppData['settings']['pet']>>(key: Key, value: NonNullable<AppData['settings']['pet']>[Key]) => {
    setDraftSettings(previous => ({ ...previous, pet: { ...(previous.pet || {}), [key]: value } }));
    markSettingsDirty(`pet.${key}`);
  };

  const showGoalError = (message: string) => {
    setActiveGroup('castle');
    setGoalError(message);
  };

  useEffect(() => {
    if (goalError && activeGroup === 'castle' && !showLeaveDialog && !saving) {
      goalInput.current?.focus({ preventScroll: true });
      goalInput.current?.scrollIntoView({ block: 'center' });
    }
  }, [activeGroup, goalError, showLeaveDialog, saving]);

  const handleSaveSettings = async (): Promise<boolean> => {
    let goalCents: number | undefined;
    if (hasGoalEdits) {
      goalCents = Math.round(Number(dailyGoal) * 100);
      if (!Number.isFinite(goalCents) || goalCents < 100 || goalCents > 10000000) {
        showGoalError('Enter a goal from $1 to $100,000.');
        return false;
      }
      if (appData.castleEconomy) {
        try {
          changeDailyGoal(appData.castleEconomy, goalCents, formatDateKey(new Date()));
        } catch (error) {
          showGoalError(error instanceof Error ? error.message : 'Could not save the goal.');
          return false;
        }
      }
    }
    const settingsDraft = draftSettings;
    const editedPaths = dirtySettings;
    savingRef.current = true;
    setSaving(true);
    setSaveStatus('');
    setGoalError('');
    let applyError = '';
    const result = await onSaveSettings(current => {
      try {
        const settings = { ...current.settings };
        for (const key of ['dailyReviewRequired', 'clockFormat', 'openInNewTab', 'confettiStyle'] as const) {
          if (editedPaths.has(key)) Object.assign(settings, { [key]: settingsDraft[key] });
        }
        for (const key of ['startHour', 'endHour', 'workDays', 'phaseStarts'] as const) {
          if (editedPaths.has(`daySchedule.${key}`)) settings.daySchedule = { ...settings.daySchedule, [key]: settingsDraft.daySchedule[key] };
        }
        for (const key of ['enabled', 'apiKey', 'model', 'dailyLimit'] as const) {
          if (editedPaths.has(`openRouter.${key}`)) settings.openRouter = { ...settings.openRouter, [key]: settingsDraft.openRouter[key] };
        }
        for (const key of ['enabled', 'paused', 'streakCelebrationsEnabled'] as const) {
          if (editedPaths.has(`pet.${key}`)) settings.pet = { ...(settings.pet || {}), [key]: settingsDraft.pet?.[key] };
        }
        let next: AppData = { ...current, settings };
        if (goalCents !== undefined && !current.castleEconomy && !activationRequested) {
          settings.plannedDailyGoalCents = goalCents;
        } else if (goalCents !== undefined) {
          delete settings.plannedDailyGoalCents;
          const day = formatDateKey(new Date());
          const castleEconomy = current.castleEconomy
            ? changeDailyGoal(current.castleEconomy, goalCents, day)
            : activateEconomy(goalCents, day);
          next = { ...next, castleEconomy };
        }
        return next;
      } catch (error) {
        applyError = error instanceof Error ? error.message : 'Could not save settings.';
        return current;
      }
    }).catch(() => 'failed' as const);
    savingRef.current = false;
    setSaving(false);
    if (applyError) {
      showGoalError(applyError);
      leaveAfterSaveRef.current = false;
      setWaitingForSave(false);
      return false;
    }
    // The goal was already applied in memory. A storage retry must not
    // activate the economy or schedule the goal a second time.
    setGoalDirty(false);
    setActivationRequested(false);
    if (result !== 'saved') {
      setSaveFailed(true);
      leaveAfterSaveRef.current = false;
      setWaitingForSave(false);
      setSaveStatus(result === 'conflict'
        ? 'Another tab changed this workspace. Your changes are in a recovery draft.'
        : 'Could not save on this device. Check browser storage and retry.');
      return false;
    }
    setSaveFailed(false);
    setDirtySettings(new Set());
    setSaveStatus(workspace ? 'Saved and syncing to your account' : 'Saved on this device');
    setWaitingForSave(false);
    if (leaveAfterSaveRef.current) {
      const leave = leaveActionRef.current;
      leaveActionRef.current = null;
      leaveAfterSaveRef.current = false;
      setShowLeaveDialog(false);
      leave?.();
    }
    return true;
  };

  const discardAndLeave = () => {
    if (saveFailed) return;
    setGoalError('');
    setDraftSettings(appData.settings);
    setDailyGoal(String(currentGoal));
    setDirtySettings(new Set());
    setGoalDirty(false);
    setActivationRequested(false);
    const leave = leaveActionRef.current;
    leaveActionRef.current = null;
    leaveAfterSaveRef.current = false;
    setWaitingForSave(false);
    setShowLeaveDialog(false);
    leave?.();
  };

  const stayInSettings = () => {
    leaveActionRef.current = null;
    leaveAfterSaveRef.current = false;
    setWaitingForSave(false);
    setShowLeaveDialog(false);
  };

  const leaveAnyway = () => {
    const leave = leaveActionRef.current;
    leaveActionRef.current = null;
    leaveAfterSaveRef.current = false;
    setWaitingForSave(false);
    setShowLeaveDialog(false);
    leave?.();
  };

  const saveAndLeave = async () => {
    leaveAfterSaveRef.current = true;
    if (!await handleSaveSettings()) leaveAfterSaveRef.current = false;
  };

  return (
    <>
      <fieldset ref={screen} className="preferences-settings mobile-settings mx-auto min-w-0 w-full px-2 py-4 sm:px-6" disabled={saving || isClearingData} aria-busy={saving || isClearingData}>
        <div className="settings-heading mb-4 flex items-center justify-between gap-3">
          <h1 className="text-xl font-bold">Settings</h1>
          <button type="button" onClick={onClose} className="min-h-11 rounded-lg px-3 text-sm font-semibold text-serene-primary dark:text-serene-primary-dark">
            Back
          </button>
        </div>
        <div className="settings-layout">
          <nav className="settings-groups" aria-label="Settings categories">
            {settingsGroups.map(({ id, label, hint, icon: Icon }) => (
              <button
                key={id}
                type="button"
                id={`settings-link-${id}`}
                aria-current={activeGroup === id ? 'true' : undefined}
                aria-controls={`settings-${id}`}
                onClick={() => {
                  setActiveGroup(id);
                  screen.current?.scrollIntoView({ block: 'start' });
                }}
              >
                <Icon size={19} aria-hidden="true" />
                <span>
                  {id === 'effects' ? <><span className="md:hidden">Effects</span><span className="hidden md:inline">{label}</span></> : label}
                  <small>{hint}</small>
                </span>
              </button>
            ))}
          </nav>

          {/* Keep each panel mounted so switching categories preserves forms and open journal entries. */}
          <div className="min-w-0 text-sm">
            <section id="settings-general" aria-labelledby="settings-link-general" hidden={activeGroup !== 'general'} className="mobile-settings-content space-y-5">
              <div className="space-y-3">
                <h3 className="font-bold text-serene-text-primary dark:text-serene-text-darkPrimary">
                  Display & links
                </h3>

                <div className="space-y-2.5">
                  {/* Device-local text size slider (never synced across devices) */}
                  <div className="space-y-2.5 p-2.5 bg-serene-surfaceAlt-light/50 dark:bg-serene-surfaceAlt-dark/50 rounded-lg border border-serene-border-light dark:border-serene-border-dark">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <label htmlFor="launchpad-font-scale" className="block font-semibold text-serene-text-primary dark:text-serene-text-darkPrimary">
                          Text Size
                        </label>
                        <div className="text-[0.6875rem] text-serene-text-muted">
                          Saved only on this device (not synced to your account).
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="min-w-[3.25rem] rounded-md border border-serene-border-light bg-white px-2 py-1 text-center font-mono text-xs font-semibold text-serene-text-primary dark:border-serene-border-dark dark:bg-serene-surface-dark dark:text-serene-text-darkPrimary">
                          {fontScale}%
                        </span>
                        <button
                          type="button"
                          disabled={fontScale === FONT_SCALE_DEFAULT}
                          onClick={() => handleFontScaleChange(FONT_SCALE_DEFAULT)}
                          className="rounded-md border border-serene-border-light px-2.5 py-1 text-xs font-semibold text-serene-text-secondary hover:bg-white disabled:opacity-40 dark:border-serene-border-dark dark:text-serene-text-darkSecondary dark:hover:bg-serene-surface-dark cursor-pointer"
                        >
                          Reset
                        </button>
                      </div>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="text-xs font-medium text-serene-text-muted" aria-hidden="true">A</span>
                      <input
                        id="launchpad-font-scale"
                        type="range"
                        min={FONT_SCALE_MIN}
                        max={FONT_SCALE_MAX}
                        step={FONT_SCALE_STEP}
                        value={fontScale}
                        onChange={(event) => handleFontScaleChange(Number(event.target.value))}
                        aria-valuetext={`${fontScale}% text size`}
                        className="lp-font-slider w-full cursor-pointer"
                      />
                      <span className="text-lg font-medium text-serene-text-muted" aria-hidden="true">A</span>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-serene-border-light/70 bg-white/70 px-3 py-2 dark:border-serene-border-dark/70 dark:bg-serene-surface-dark/70">
                      <span className="text-sm text-serene-text-primary dark:text-serene-text-darkPrimary">
                        Preview: Complete daily review · 25 min
                      </span>
                      <span className="text-[0.6875rem] font-mono text-serene-text-muted">
                        {formatDeviceSummary(deviceInfo)}
                      </span>
                    </div>
                  </div>

                  {/* Clock format */}
                  <div className="flex items-center justify-between p-2.5 bg-serene-surfaceAlt-light/50 dark:bg-serene-surfaceAlt-dark/50 rounded-lg border border-serene-border-light dark:border-serene-border-dark">
                    <div>
                      <div className="font-semibold text-serene-text-primary dark:text-serene-text-darkPrimary">
                        Clock Format
                      </div>
                      <div className="text-xs text-serene-text-muted">Switch between 12-hour and 24-hour clock</div>
                    </div>
                    <button
                      aria-label={`Clock format: ${draftSettings.clockFormat}`}
                      onClick={() => updateSetting('clockFormat', draftSettings.clockFormat === '12h' ? '24h' : '12h')}
                      className="px-3 py-1 bg-white dark:bg-serene-surface-dark rounded-md border border-serene-border-light dark:border-serene-border-dark font-mono font-semibold text-serene-text-primary dark:text-serene-text-darkPrimary"
                    >
                      {draftSettings.clockFormat.toUpperCase()}
                    </button>
                  </div>

                  {/* Open in new tab */}
                  <div className="flex items-center justify-between p-2.5 bg-serene-surfaceAlt-light/50 dark:bg-serene-surfaceAlt-dark/50 rounded-lg border border-serene-border-light dark:border-serene-border-dark">
                    <div>
                      <div className="font-semibold text-serene-text-primary dark:text-serene-text-darkPrimary">
                        Open Links in New Tab
                      </div>
                      <div className="text-xs text-serene-text-muted">Keep Levier open in background</div>
                    </div>
                    <button
                      type="button"
                      className="settings-switch"
                      role="switch"
                      aria-checked={draftSettings.openInNewTab}
                      aria-label="Open links in new tab"
                      onClick={() => updateSetting('openInNewTab', !draftSettings.openInNewTab)}
                    />
                  </div>
                </div>
              </div>

              {/* Keyboard Shortcuts */}
              <div className="space-y-2 pt-2 border-t border-serene-border-light dark:border-serene-border-dark">
                <h3 className="font-bold text-serene-text-primary dark:text-serene-text-darkPrimary flex items-center gap-1.5">
                  <Command className="w-3.5 h-3.5 text-serene-primary dark:text-serene-primary-dark" />
                  <span>Keyboard Shortcuts</span>
                </h3>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[0.6875rem]">
                  <div className="flex items-center justify-between p-2 bg-serene-surfaceAlt-light/40 dark:bg-serene-surfaceAlt-dark/40 rounded-lg">
                    <span className="text-serene-text-secondary dark:text-serene-text-darkSecondary">New task</span>
                    <kbd className="px-1.5 py-0.5 bg-white dark:bg-serene-surface-dark border border-serene-border-light dark:border-serene-border-dark rounded font-mono text-[0.625rem]">N</kbd>
                  </div>
                  <div className="flex items-center justify-between p-2 bg-serene-surfaceAlt-light/40 dark:bg-serene-surfaceAlt-dark/40 rounded-lg">
                    <span className="text-serene-text-secondary dark:text-serene-text-darkSecondary">Close dialog or settings</span>
                    <kbd className="px-1.5 py-0.5 bg-white dark:bg-serene-surface-dark border border-serene-border-light dark:border-serene-border-dark rounded font-mono text-[0.625rem]">Esc</kbd>
                  </div>
                  <div className="flex items-center justify-between p-2 bg-serene-surfaceAlt-light/40 dark:bg-serene-surfaceAlt-dark/40 rounded-lg">
                    <span className="text-serene-text-secondary dark:text-serene-text-darkSecondary">Next visible suggestion</span>
                    <kbd className="px-1.5 py-0.5 bg-white dark:bg-serene-surface-dark border border-serene-border-light dark:border-serene-border-dark rounded font-mono text-[0.625rem]">Ctrl+R</kbd>
                  </div>
                  <div className="flex items-center justify-between p-2 bg-serene-surfaceAlt-light/40 dark:bg-serene-surfaceAlt-dark/40 rounded-lg">
                    <span className="text-serene-text-secondary dark:text-serene-text-darkSecondary">Toggle Scratchpad</span>
                    <kbd className="px-1.5 py-0.5 bg-white dark:bg-serene-surface-dark border border-serene-border-light dark:border-serene-border-dark rounded font-mono text-[0.625rem]">Ctrl+Q</kbd>
                  </div>
                </div>
              </div>
            </section>

            <section id="settings-routine" aria-labelledby="settings-link-routine" hidden={activeGroup !== 'routine'} className="mobile-settings-content space-y-5">
              {/* Active Day Schedule (for Time Radar) */}
              <div className="space-y-3">
                <h3 className="font-bold text-serene-text-primary dark:text-serene-text-darkPrimary flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5 text-serene-primary dark:text-serene-primary-dark" />
                  <span>Work schedule</span>
                </h3>
                <fieldset className="space-y-2">
                  <legend className="text-sm font-semibold">Workdays</legend>
                  <div className="grid grid-cols-7 gap-1">
                    {['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'].map((name, index) => {
                      const day = (index + 1) % 7;
                      const selected = scheduledDays.includes(day);
                      return (
                        <button key={name} type="button" aria-label={name} aria-pressed={selected}
                          onClick={() => updateDaySchedule('workDays', selected ? scheduledDays.filter(d => d !== day) : [...scheduledDays, day])}
                          className={`min-h-11 rounded-lg border text-xs font-semibold ${selected
                            ? 'border-teal-500 bg-teal-500/15 text-teal-800 dark:text-teal-200'
                            : 'border-serene-border-light dark:border-serene-border-dark'}`}>
                          {name.slice(0, 2)}
                        </button>
                      );
                    })}
                  </div>
                  <p className="text-xs text-serene-text-secondary dark:text-serene-text-darkSecondary">
                    Only selected days add time to your budget. Tasks still appear on their due dates.
                  </p>
                  {scheduledDays.length === 0 && <p role="status" className="rounded-lg border border-amber-400/50 bg-amber-500/10 p-2 text-xs font-medium text-amber-900 dark:text-amber-200">
                    No workdays are selected. Time Radar will show no available work time every day until you select at least one day.
                  </p>}
                </fieldset>
                <fieldset className="routine-phases">
                  <legend className="text-sm font-semibold">Day phases</legend>
                  <p className="text-xs text-serene-text-secondary dark:text-serene-text-darkSecondary">Choose when each phase starts. Each runs until the next, with no gaps.</p>
                  <div className="routine-phase-fields">
                    {(() => {
                      const windows = phaseWindows(draftSettings.daySchedule);
                      const boundaries = [windows[0].start, ...windows.map(window => window.end)];
                      return boundaries.map((minute, index) => {
                        const lower = index === 0 ? Math.max(0, boundaries[4] - 1440) : Math.floor(boundaries[index - 1]) + 1;
                        const upper = index === 4 ? Math.min(1800, boundaries[0] + 1440) : Math.min(index === 0 ? 1439 : 1800, Math.ceil(boundaries[index + 1]) - 1);
                        const options = [...new Set([Math.round(minute), ...Array.from({ length: 121 }, (_, step) => step * 15).filter(value => value >= lower && value <= upper)])].sort((a, b) => a - b);
                        return <label key={index} htmlFor={`phase-boundary-${index}`}>
                          <span>{index === 4 ? 'Day ends' : phaseTitle(windows[index].id)}</span>
                          <select id={`phase-boundary-${index}`} value={Math.round(minute)} onChange={event => {
                            const next = [...boundaries];
                            next[index] = Number(event.target.value);
                            updateDaySchedule('startHour', next[0] / 60);
                            updateDaySchedule('endHour', next[4] / 60);
                            updateDaySchedule('phaseStarts', next.slice(1, 4).map(Math.round) as [number, number, number]);
                          }}>
                            {options.map(value => <option key={value} value={value}>
                              {`${Math.floor(value / 60) % 12 || 12}:${String(value % 60).padStart(2, '0')} ${value % 1440 < 720 ? 'AM' : 'PM'}${value >= 1440 ? ' (+1 day)' : ''}`}
                            </option>)}
                          </select>
                        </label>;
                      });
                    })()}
                  </div>
                  <p className="text-xs text-serene-text-secondary dark:text-serene-text-darkSecondary">After-midnight hours stay with the previous planning day until your day ends.</p>
                </fieldset>
              </div>

              <section aria-labelledby="daily-review-settings-heading" className="space-y-3 rounded-xl border border-serene-border-light p-3 sm:p-4 dark:border-serene-border-dark">
                <h2 id="daily-review-settings-heading" className="font-bold">Daily review</h2>
                <label className="flex min-h-11 cursor-pointer items-center justify-between gap-3">
                  <span>
                    <span id="daily-review-setting-label" className="block font-semibold">Require daily review</span>
                    <span id="daily-review-setting-description" className="block text-serene-text-secondary dark:text-serene-text-darkSecondary">
                      When off, completed work and partial progress are recorded without a required reflection.
                    </span>
                  </span>
                  <input
                    type="checkbox"
                    role="switch"
                    aria-labelledby="daily-review-setting-label"
                    aria-describedby="daily-review-setting-description"
                    checked={draftSettings.dailyReviewRequired}
                    onChange={event => updateSetting('dailyReviewRequired', event.target.checked)}
                    className="h-5 w-5 shrink-0 accent-serene-primary"
                  />
                </label>
              </section>
              {Boolean(appData.reflections?.length) && (
                <section className="rounded-xl border border-serene-border-light dark:border-serene-border-dark p-4 space-y-3 text-serene-text-primary dark:text-serene-text-darkPrimary">
                  <h3 className="font-bold text-sm">Reflection journal</h3>
                  {[...(appData.reflections || [])].reverse().map((entry, index) => (
                    <details key={`${entry.date}-${index}`} className="rounded-lg border border-serene-border-light dark:border-serene-border-dark p-3">
                      <summary className="cursor-pointer font-semibold">{new Date(entry.date).toLocaleString()} · {entry.taskTitles.length ? entry.taskTitles.join(', ') : 'Daily reflection'}</summary>
                      {entry.questions.map((question, i) => (
                        <div key={i} className="mt-3 space-y-1">
                          <p className="font-semibold">{question}</p>
                          <p className="whitespace-pre-wrap leading-relaxed text-serene-text-secondary dark:text-serene-text-darkSecondary">{entry.answers[i]}</p>
                        </div>
                      ))}
                    </details>
                  ))}
                </section>
              )}
            </section>

            <section id="settings-castle" aria-labelledby="settings-link-castle" hidden={activeGroup !== 'castle'} className="mobile-settings-content space-y-5">
              <section aria-labelledby="castle-settings-heading" className="space-y-3 rounded-xl border border-serene-border-light p-4 dark:border-serene-border-dark">
                <h2 id="castle-settings-heading" className="font-bold">Castle and daily goal</h2>
                <p className="text-serene-text-secondary dark:text-serene-text-darkSecondary">All dollars are virtual. Missed commitments and the daily earnings shortfall reduce your balance, which can become negative. You may exempt today up to three times per calendar month.</p>
                <p className="text-serene-text-secondary dark:text-serene-text-darkSecondary">Initial rates: $10 per hour at low priority; medium, high and urgent multiply that by 1.5, 2 and 3. Work due today has a 25% premium, which falls 20% for each day late. A missed task costs its estimated value; the daily shortfall is deducted dollar for dollar.</p>
                <label className="block font-semibold" htmlFor="castle-daily-goal">Daily earnings goal (virtual dollars)</label>
                <div className="flex flex-wrap items-center gap-3"><input ref={goalInput} id="castle-daily-goal" aria-invalid={Boolean(goalError)} aria-describedby={goalError ? 'castle-goal-error' : undefined} type="number" min="1" max="100000" step="0.01" value={dailyGoal} onChange={event => { setDailyGoal(event.target.value); setGoalDirty(true); setGoalError(''); setSaveStatus(''); }} className="w-36 rounded-lg border border-serene-border-light bg-transparent px-3 py-2 dark:border-serene-border-dark" />
                  {!appData.castleEconomy
                    ? <button type="button" aria-pressed={activationRequested} onClick={() => { setActivationRequested(value => !value); setGoalError(''); setSaveStatus(''); }} className={`rounded-lg px-4 py-2 font-semibold ${activationRequested ? 'bg-emerald-700 text-white' : 'border border-serene-border-light dark:border-serene-border-dark'}`}>{activationRequested ? 'Accountability will start on Save' : 'Activate accountability'}</button>
                    : <span className="text-xs text-serene-text-muted">Changes take effect tomorrow when saved.</span>}
                </div>
                {appData.castleEconomy && <p className="text-xs text-serene-text-muted">Goal changes take effect tomorrow. Accountability began {appData.castleEconomy.activatedOn}.</p>}
                {goalError && <p id="castle-goal-error" role="alert" className="text-rose-600">{goalError}</p>}
              </section>
            </section>

            <section id="settings-effects" aria-labelledby="settings-link-effects" hidden={activeGroup !== 'effects'} className="mobile-settings-content space-y-5">
              <h2>Celebrations<span className="hidden md:inline"> &amp; mascot</span></h2>
              <div className="space-y-2.5">
                {/* Confetti celebration style */}
                <div className="flex flex-wrap items-center justify-between gap-2 p-2.5 bg-serene-surfaceAlt-light/50 dark:bg-serene-surfaceAlt-dark/50 rounded-lg border border-serene-border-light dark:border-serene-border-dark">
                  <div className="min-w-0">
                    <div className="font-semibold text-serene-text-primary dark:text-serene-text-darkPrimary">
                      Confetti Celebration
                    </div>
                    <div className="text-xs text-serene-text-muted">Choose a style to preview its celebration animation</div>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {([
                      { id: 'cascade', label: 'Cascade' },
                      { id: 'burst', label: 'Burst' },
                      { id: 'sparkle', label: 'Sparkle' },
                    ] as const).map(({ id, label }) => (
                      <button
                        key={id}
                        onClick={() => {
                          updateSetting('confettiStyle', id);
                          setConfettiPreview({ style: id, key: Date.now() });
                        }}
                        className={`px-2.5 py-1.5 text-[0.6875rem] font-semibold rounded-md border transition-all ${
                          (draftSettings.confettiStyle || 'cascade') === id
                            ? 'bg-serene-primary text-white border-serene-primary shadow-2xs'
                            : 'bg-white dark:bg-serene-surface-dark text-serene-text-secondary dark:text-serene-text-darkSecondary border-serene-border-light dark:border-serene-border-dark hover:border-serene-primary/40'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Mascot visibility */}
                <div className="hidden md:flex items-center justify-between p-2.5 bg-serene-surfaceAlt-light/50 dark:bg-serene-surfaceAlt-dark/50 rounded-lg border border-serene-border-light dark:border-serene-border-dark">
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-lg bg-orange-500/10 dark:bg-orange-500/20 border border-orange-500/20 flex items-center justify-center shrink-0">
                      <Mascot size={26} expression="welcoming" />
                    </div>
                    <div>
                      <div className="font-semibold text-serene-text-primary dark:text-serene-text-darkPrimary flex items-center gap-1.5">
                        <span>Levier Mascot Pet</span>
                        <button
                          type="button"
                          onClick={() => setIsMascotShowcaseOpen(true)}
                          className="text-[0.625rem] px-1.5 py-0.5 rounded bg-orange-500/15 text-orange-600 dark:text-orange-400 border border-orange-500/30 hover:bg-orange-500/25 transition-colors font-medium"
                        >
                          Model Sheet & Assets →
                        </button>
                      </div>
                      <div className="text-xs text-serene-text-muted">Floating-pebble companion that reacts to tasks & focus</div>
                    </div>
                  </div>
                  <button
                    type="button"
                    className="settings-switch"
                    role="switch"
                    aria-checked={draftSettings.pet?.enabled !== false}
                    onClick={() => updatePetSetting('enabled', !(draftSettings.pet?.enabled !== false))}
                    aria-label="Toggle Levier pet"
                  />
                </div>

                {/* Pet movement pause */}
                <div className="hidden md:flex items-center justify-between p-2.5 bg-serene-surfaceAlt-light/50 dark:bg-serene-surfaceAlt-dark/50 rounded-lg border border-serene-border-light dark:border-serene-border-dark">
                  <div>
                    <div className="font-semibold text-serene-text-primary dark:text-serene-text-darkPrimary">
                      Pet Movement
                    </div>
                    <div className="text-xs text-serene-text-muted">Let it wander, or keep it sitting still</div>
                  </div>
                  <button
                    type="button"
                    className="settings-switch"
                    role="switch"
                    aria-checked={!draftSettings.pet?.paused}
                    onClick={() => updatePetSetting('paused', !draftSettings.pet?.paused)}
                    aria-label="Toggle pet movement"
                    title="Movement pauses automatically during focus sessions"
                  />
                </div>

                {/* Streak celebrations */}
                <div className="flex items-center justify-between p-2.5 bg-serene-surfaceAlt-light/50 dark:bg-serene-surfaceAlt-dark/50 rounded-lg border border-serene-border-light dark:border-serene-border-dark">
                  <div>
                    <div className="font-semibold text-serene-text-primary dark:text-serene-text-darkPrimary">
                      Streak Celebrations
                    </div>
                    <div className="text-xs text-serene-text-muted">Crown animation at 3, 7, 14-day milestones</div>
                  </div>
                  <button
                    type="button"
                    className="settings-switch"
                    role="switch"
                    aria-checked={draftSettings.pet?.streakCelebrationsEnabled !== false}
                    onClick={() => updatePetSetting('streakCelebrationsEnabled', !(draftSettings.pet?.streakCelebrationsEnabled !== false))}
                    aria-label="Toggle streak celebrations"
                  />
                </div>
              </div>
            </section>

            <section id="settings-suggestions" aria-labelledby="settings-link-suggestions" hidden={activeGroup !== 'suggestions'} className="mobile-settings-content space-y-5">
              {/* Algorithm Learning Insights Panel */}
              <div className="p-4 bg-serene-surfaceAlt-light/50 dark:bg-serene-surfaceAlt-dark/50 rounded-xl border border-serene-border-light dark:border-serene-border-dark space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5 font-bold text-serene-text-primary dark:text-serene-text-darkPrimary">
                    <BarChart2 className="w-3.5 h-3.5 text-serene-primary dark:text-serene-primary-dark" />
                    <span>Recommendation feedback</span>
                  </div>
                  <button
                    type="button"
                    onClick={handleResetLearningWeights}
                    className="text-[0.625rem] text-rose-600 dark:text-rose-400 hover:underline font-semibold"
                  >
                    Reset Learning
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-2 text-[0.6875rem]">
                  <div className="p-2.5 bg-white dark:bg-serene-surface-dark rounded-lg border border-serene-border-light dark:border-serene-border-dark">
                    <span className="text-serene-text-muted">Total Approvals:</span>
                    <div className="font-bold text-emerald-600 dark:text-emerald-400 font-mono text-sm">
                      {appData.learnedPreferences.approvalsCount}
                    </div>
                  </div>
                  <div className="p-2.5 bg-white dark:bg-serene-surface-dark rounded-lg border border-serene-border-light dark:border-serene-border-dark">
                    <span className="text-serene-text-muted">Total Rejections:</span>
                    <div className="font-bold text-amber-600 dark:text-amber-400 font-mono text-sm">
                      {appData.learnedPreferences.rejectionsCount}
                    </div>
                  </div>
                </div>
              </div>

              {workspace && <p className="text-sm">OpenRouter is available in the local workspace.</p>}
              {!workspace && <>
              {/* Optional OpenRouter API Web Discovery */}
              <div className="p-4 rounded-xl border border-serene-border-light dark:border-serene-border-dark space-y-3 bg-white dark:bg-serene-surface-dark">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <div className="p-1 rounded-lg bg-amber-50 dark:bg-amber-950/40 text-amber-600 dark:text-amber-400">
                      <Zap className="w-4 h-4" />
                    </div>
                    <div>
                      <h4 className="font-bold text-serene-text-primary dark:text-serene-text-darkPrimary">
                        OpenRouter API Fallback (Optional)
                      </h4>
                      <p className="text-xs text-serene-text-muted">
                        Fetch AI web ideas for fresh focus inspirations.
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    className="settings-switch"
                    role="switch"
                    aria-checked={draftSettings.openRouter.enabled}
                    aria-label="Enable OpenRouter"
                    onClick={() => updateOpenRouter('enabled', !draftSettings.openRouter.enabled)}
                  />
                </div>

                {draftSettings.openRouter.enabled && (
                  <div className="space-y-3 pt-2 animate-fadeIn">
                    <div>
                      <label className="block text-[0.6875rem] font-semibold text-serene-text-secondary dark:text-serene-text-darkSecondary mb-1 flex items-center gap-1">
                        <Key className="w-3 h-3" /> OpenRouter API Key
                      </label>
                      <input
                        type="password"
                        value={draftSettings.openRouter.apiKey || ''}
                        onChange={(e) => updateOpenRouter('apiKey', e.target.value)}
                        placeholder="sk-or-v1-..."
                        className="w-full px-3 py-1.5 text-xs bg-serene-surfaceAlt-light dark:bg-serene-surfaceAlt-dark rounded-lg border border-serene-border-light dark:border-serene-border-dark font-mono"
                      />
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[0.6875rem] font-semibold text-serene-text-secondary dark:text-serene-text-darkSecondary mb-1">
                          Model
                        </label>
                        <select
                          value={draftSettings.openRouter.model}
                          onChange={(e) => updateOpenRouter('model', e.target.value)}
                          className="w-full px-2.5 py-1.5 text-xs bg-serene-surfaceAlt-light dark:bg-serene-surfaceAlt-dark rounded-lg border border-serene-border-light dark:border-serene-border-dark"
                        >
                          <option value="google/gemini-2.0-flash-001">Google Gemini 2.0 Flash (Fast & Cheap)</option>
                          <option value="meta-llama/llama-3.3-70b-instruct">Llama 3.3 70B Instruct</option>
                          <option value="anthropic/claude-3.5-haiku">Claude 3.5 Haiku</option>
                          <option value="deepseek/deepseek-chat">DeepSeek Chat</option>
                        </select>
                      </div>

                      <div>
                        <label className="block text-[0.6875rem] font-semibold text-serene-text-secondary dark:text-serene-text-darkSecondary mb-1">
                          Daily Limit (Rate Guard)
                        </label>
                        <input
                          type="number"
                          min={1}
                          max={100}
                          value={draftSettings.openRouter.dailyLimit}
                          onChange={(e) => updateOpenRouter('dailyLimit', parseInt(e.target.value, 10) || 20)}
                          className="w-full px-2.5 py-1.5 text-xs bg-serene-surfaceAlt-light dark:bg-serene-surfaceAlt-dark rounded-lg border border-serene-border-light dark:border-serene-border-dark font-mono"
                        />
                      </div>
                    </div>
                  </div>
                )}
              </div>

              </>}
            </section>

            <section id="settings-data" aria-labelledby="settings-link-data" hidden={activeGroup !== 'data'} className="mobile-settings-content space-y-5">
              {onSwitchWorkspace && cloudSync && (
                <CloudWorkspaceSettings workspace={workspace} onSwitch={onSwitchWorkspace} beforeAction={action => requestLeave(action)} sync={cloudSync} onCloudPending={onCloudPending} />
              )}

              {/* Data Backup & Restore */}
              <div className="space-y-3">
                <h3 className="font-bold text-serene-text-primary dark:text-serene-text-darkPrimary flex items-center gap-1.5">
                  <Download className="w-3.5 h-3.5 text-serene-primary dark:text-serene-primary-dark" />
                  <span>Data Backup & Storage Health</span>
                </h3>

                {/* Storage Health & Capacity */}
                {(() => {
                  const metrics = getStorageMetrics();
                  return (
                    <div className="p-3 bg-serene-surfaceAlt-light/60 dark:bg-serene-surfaceAlt-dark/60 rounded-xl border border-serene-border-light dark:border-serene-border-dark space-y-2">
                      <div className="flex items-center justify-between text-xs font-semibold">
                        <span className="text-serene-text-primary dark:text-serene-text-darkPrimary flex items-center gap-1.5">
                          <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                          <span>Local Storage Health</span>
                        </span>
                        <span className="text-serene-text-secondary dark:text-serene-text-darkSecondary font-mono text-[0.6875rem]">
                          {metrics.usedFormatted} used ({metrics.quotaUsagePercent}%)
                        </span>
                      </div>
                      <div className="w-full h-1.5 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all duration-300 ${
                            metrics.quotaUsagePercent > 80
                              ? 'bg-rose-500'
                              : metrics.quotaUsagePercent > 50
                              ? 'bg-amber-500'
                              : 'bg-emerald-500'
                          }`}
                          style={{ width: `${Math.max(2, metrics.quotaUsagePercent)}%` }}
                        />
                      </div>
                      <div className="flex items-center justify-between text-xs text-serene-text-muted">
                        <span>{metrics.taskCount} active tasks · Focus queue active</span>
                        <span>{metrics.hasBackup ? '✓ Rolling backup active' : 'Backup pending'}</span>
                      </div>
                    </div>
                  );
                })()}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                  <button
                    onClick={handleExport}
                    className="p-3 bg-serene-surfaceAlt-light dark:bg-serene-surfaceAlt-dark hover:bg-white dark:hover:bg-serene-surface-dark border border-serene-border-light dark:border-serene-border-dark rounded-xl flex items-center gap-3 transition-all hover:border-serene-primary/40 group text-left"
                  >
                    <div className="p-2 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300">
                      <Download className="w-4 h-4" />
                    </div>
                    <div>
                      <div className="font-semibold text-serene-text-primary dark:text-serene-text-darkPrimary">
                        Export Backup (.json)
                      </div>
                      <div className="text-xs text-serene-text-muted">Download all data & learning weights</div>
                    </div>
                  </button>

                  <button
                    onClick={() => fileInputRef.current?.click()}
                    className="p-3 bg-serene-surfaceAlt-light dark:bg-serene-surfaceAlt-dark hover:bg-white dark:hover:bg-serene-surface-dark border border-serene-border-light dark:border-serene-border-dark rounded-xl flex items-center gap-3 transition-all hover:border-serene-primary/40 group text-left"
                  >
                    <div className="p-2 rounded-lg bg-sky-50 dark:bg-sky-950/40 text-sky-700 dark:text-sky-300">
                      <Upload className="w-4 h-4" />
                    </div>
                    <div>
                      <div className="font-semibold text-serene-text-primary dark:text-serene-text-darkPrimary">
                        Import Backup (.json)
                      </div>
                      <div className="text-xs text-serene-text-muted">Restore data from file</div>
                    </div>
                  </button>

                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".json"
                    onChange={handleFileChange}
                    className="hidden"
                  />
                </div>
              </div>

              {/* Danger Zone: Clear All Data */}
              <div className="p-3.5 rounded-xl border border-rose-200 dark:border-rose-900/40 bg-rose-50/50 dark:bg-rose-950/20 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <div className="font-semibold text-rose-800 dark:text-rose-300 flex items-center gap-1.5 text-xs">
                    <Trash className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400" />
                    <span>Clear All Data</span>
                  </div>
                  <div className="text-[0.625rem] text-rose-600 dark:text-rose-400 mt-0.5">
                    {workspace ? 'Clear synced tasks, castle progress, and growth records across devices, and this browser’s workspace data. Your account stays signed in.' : 'Clear tasks, notes, reflections, and progress from this browser’s local workspace.'}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleClearAllDataConfirm}
                  disabled={isClearingData}
                  className="px-3.5 py-1.5 bg-rose-600 hover:bg-rose-700 text-white rounded-lg font-semibold flex items-center justify-center gap-1.5 transition-colors text-xs shrink-0 cursor-pointer disabled:opacity-50"
                >
                  <Trash className="w-3.5 h-3.5" />
                  <span>{isClearingData ? 'Clearing...' : 'Clear All Data'}</span>
                </button>
              </div>
            </section>
          </div>
        </div>

        <div className="settings-actions sticky bottom-0 flex flex-wrap items-center justify-end gap-2 border-t border-serene-border-light py-3 dark:border-serene-border-dark">
          {hasUnsavedChanges && !saveStatus && <span className="mr-auto text-xs">Unsaved changes</span>}
          {saveStatus && <span role="status" className={`mr-auto text-xs ${saveStatus === 'Saved on this device' || saveStatus === 'Saved and syncing to your account' ? 'text-emerald-700 dark:text-emerald-300' : 'text-amber-700 dark:text-amber-300'}`}>{saveStatus}</span>}
          <button type="button" onClick={onClose} className="min-h-11 rounded-lg border border-serene-border-light px-4 text-sm font-semibold dark:border-serene-border-dark">Dismiss</button>
          <button type="button" disabled={saving} onClick={handleSaveSettings} className="min-h-11 rounded-lg bg-serene-primary px-5 text-sm font-semibold text-white">{saving ? 'Saving…' : 'Save'}</button>
        </div>

      </fieldset>
      {showLeaveDialog && <dialog ref={leaveDialog} data-task-dialog role="alertdialog"
        onCancel={event => { event.preventDefault(); stayInSettings(); }}
        aria-labelledby="settings-leave-title" aria-describedby="settings-leave-description"
        className="fixed inset-0 m-auto w-[min(92vw,28rem)] space-y-4 rounded-2xl border border-serene-border-light bg-serene-surface-light p-5 text-serene-text-primary shadow-modal backdrop:bg-black/50 dark:border-serene-border-dark dark:bg-serene-surface-dark dark:text-serene-text-darkPrimary">
          <div>
            <h2 id="settings-leave-title" className="text-lg font-bold">{waitingForSave ? 'Saving settings' : 'Unsaved settings'}</h2>
            <p id="settings-leave-description" className="mt-2 text-sm text-serene-text-secondary dark:text-serene-text-darkSecondary">
              {waitingForSave
                ? 'A save is already in progress. This page will leave after it succeeds. You can cancel leaving and stay here.'
                : saveFailed
                  ? 'The last save did not finish. Your changes are still active in this session but may not be stored on this device.'
                  : 'Save your settings before leaving, discard the edits, or stay here.'}
            </p>
            {(goalError || saveStatus) && <p role="status" className="mt-2 text-sm text-amber-800 dark:text-amber-200">{goalError || saveStatus}</p>}
          </div>
          <div className="flex flex-wrap justify-end gap-2">
            <button type="button" onClick={stayInSettings} className="min-h-11 rounded-lg border border-serene-border-light px-4 text-sm font-semibold dark:border-serene-border-dark">Stay</button>
            {!waitingForSave && !saveFailed && <button type="button" onClick={discardAndLeave} className="min-h-11 rounded-lg border border-serene-border-light px-4 text-sm font-semibold dark:border-serene-border-dark">Discard</button>}
            {!waitingForSave && saveFailed && <button type="button" onClick={leaveAnyway} className="min-h-11 rounded-lg border border-amber-500 px-4 text-sm font-semibold text-amber-900 dark:text-amber-200">Leave anyway</button>}
            {!waitingForSave && <button type="button" onClick={() => void saveAndLeave()} className="min-h-11 rounded-lg bg-serene-primary px-4 text-sm font-semibold text-white">{saveFailed ? 'Retry save and leave' : 'Save and leave'}</button>}
          </div>
      </dialog>}
    {confettiPreview && <ConfettiOverlay key={confettiPreview.key} style={confettiPreview.style} />}
    <MascotShowcaseModal
      isOpen={isMascotShowcaseOpen}
      onClose={() => setIsMascotShowcaseOpen(false)}
    />
  </>
);
};
