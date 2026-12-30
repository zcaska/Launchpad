import {
  loadAppData,
  saveAppData,
  pruneExpendableData,
  importDataFromJson,
  getStorageMetrics,
  STORAGE_KEY,
  STORAGE_BACKUP_KEY,
  StorageRecoveryError,
  restoreRollingBackup,
  clearAllLocalData,
  getPrimarySaveStatus,
  readLocalConflictDrafts,
  removeLocalConflictDraft,
  saveAppDataWithLock,
  sanitizeAppData,
} from './storage';
import { DEFAULT_SEED_DATA } from '../data/seedData';
import { AppData } from '../types';

let failures = 0;

function assert(condition: boolean, message: string) {
  if (!condition) {
    console.error(`❌ Assertion FAILED: ${message}`);
    failures++;
  } else {
    console.log(`✅ ${message}`);
  }
}

function assertEqual<T>(actual: T, expected: T, message: string) {
  if (actual !== expected) {
    console.error(`❌ Assertion FAILED: ${message} (expected ${expected}, got ${actual})`);
    failures++;
  } else {
    console.log(`✅ ${message}`);
  }
}

console.log('--- Testing storage.ts ---');

// Imported preferences are validated one field at a time, retaining valid siblings.
{
  const imported = sanitizeAppData({
    ...DEFAULT_SEED_DATA,
    settings: {
      ...DEFAULT_SEED_DATA.settings,
      clockFormat: '24h',
      showQuotes: false,
      openInNewTab: 'false',
      compactView: true,
      dailyReviewRequired: false,
      activeMode: 'invalid',
      daySchedule: { startHour: 7, endHour: 99, workDays: [1, '2', 8, 1] },
      plannedDailyGoalCents: 7300,
      openRouter: { apiKey: 'keep-this-key', model: '', enabled: true, dailyLimit: 0, requestsToday: 'many' },
      pet: { enabled: false, paused: 'yes', streakCelebrationsEnabled: true },
    },
  }, false);
  assertEqual(imported.settings.clockFormat, '24h', 'valid imported clock setting survives an invalid sibling');
  assertEqual(imported.settings.showQuotes, false, 'valid false boolean preference survives import');
  assertEqual(imported.settings.openInNewTab, DEFAULT_SEED_DATA.settings.openInNewTab, 'invalid boolean preference falls back to its default');
  assertEqual(imported.settings.compactView, true, 'valid compact view preference survives import');
  assertEqual(imported.settings.dailyReviewRequired, false, 'valid daily review preference survives import');
  assertEqual(imported.settings.activeMode, DEFAULT_SEED_DATA.settings.activeMode, 'invalid active mode falls back to its default');
  assertEqual(imported.settings.daySchedule.startHour, 7, 'valid schedule start survives an invalid cutoff');
  assertEqual(imported.settings.daySchedule.endHour, DEFAULT_SEED_DATA.settings.daySchedule.endHour, 'invalid schedule cutoff falls back to its default');
  assertEqual(JSON.stringify(imported.settings.daySchedule.workDays), '[1]', 'valid workdays survive while invalid and duplicate entries are removed');
  assertEqual(imported.settings.openRouter.apiKey, 'keep-this-key', 'valid imported API key survives invalid model and limit values');
  assertEqual(imported.settings.openRouter.enabled, true, 'valid OpenRouter toggle survives invalid siblings');
  assertEqual(imported.settings.plannedDailyGoalCents, 7300, 'an inactive daily goal survives import');
  assertEqual(imported.castleEconomy, undefined, 'a planned goal does not activate accountability');
  assertEqual(imported.settings.openRouter.dailyLimit, DEFAULT_SEED_DATA.settings.openRouter.dailyLimit, 'invalid OpenRouter limit falls back to its default');
  assertEqual(imported.settings.pet?.enabled, false, 'valid pet preference survives an invalid sibling');
  assertEqual(imported.settings.pet?.paused, undefined, 'invalid pet preference is removed');
  assertEqual(imported.settings.pet?.streakCelebrationsEnabled, true, 'valid pet celebration preference survives import');
}

// In-memory mock localStorage for standalone testing
class MockLocalStorage {
  private store: Map<string, string> = new Map();
  public throwQuotaError: boolean = false;
  public getItemCalls = 0;
  public setItemCalls = 0;

  getItem(key: string): string | null {
    this.getItemCalls++;
    return this.store.get(key) || null;
  }

  setItem(key: string, value: string): void {
    this.setItemCalls++;
    if (this.throwQuotaError) {
      const err = new DOMException('The quota has been exceeded.', 'QuotaExceededError');
      throw err;
    }
    this.store.set(key, value);
  }

  removeItem(key: string): void {
    this.store.delete(key);
  }

  clear(): void {
    this.store.clear();
    this.getItemCalls = 0;
    this.setItemCalls = 0;
  }

  get length(): number {
    return this.store.size;
  }

  key(index: number): string | null {
    return Array.from(this.store.keys())[index] || null;
  }
}

const mockStorage = new MockLocalStorage();
(globalThis as any).localStorage = mockStorage;

// A backup marked stale at load may already have been refreshed elsewhere.
// Detect the matching canonical snapshot without parsing or rewriting it.
{
  mockStorage.clear();
  const stable = { ...DEFAULT_SEED_DATA, scratchpadText: 'unchanged snapshot' };
  const serialized = JSON.stringify(sanitizeAppData(stable, false));
  mockStorage.setItem(STORAGE_KEY, serialized);
  const loaded = loadAppData();
  mockStorage.setItem(STORAGE_BACKUP_KEY, serialized);
  mockStorage.getItemCalls = 0;
  mockStorage.setItemCalls = 0;
  assert(saveAppData(loaded), 'unchanged loaded snapshot is accepted as saved');
  assertEqual(mockStorage.getItemCalls, 2, 'save checks primary and current backup snapshots');
  assertEqual(mockStorage.setItemCalls, 0, 'matching backup avoids redundant primary and backup writes');
}

// 1. Test basic save and load
{
  mockStorage.clear();
  loadAppData();
  const testData: AppData = {
    ...DEFAULT_SEED_DATA,
    scratchpadText: 'Hello test storage',
  };
  const saved = saveAppData(testData);
  assert(saved, 'saveAppData returns true on success');
  assertEqual(mockStorage.getItem(STORAGE_KEY) !== null, true, 'STORAGE_KEY is populated');

  const loaded = loadAppData();
  assertEqual(loaded.scratchpadText, 'Hello test storage', 'loadAppData reads saved data correctly');
}

// 2. Test rolling backup and corruption recovery
{
  mockStorage.clear();
  loadAppData();
  const validData: AppData = {
    ...DEFAULT_SEED_DATA,
    scratchpadText: 'Crucial User Content',
  };
  saveAppData(validData);
  // Also create a backup
  mockStorage.setItem(STORAGE_BACKUP_KEY, JSON.stringify(validData));

  // Corrupt the primary storage key with invalid JSON
  mockStorage.setItem(STORAGE_KEY, '{"corrupted: true, broken json...');

  let recoveryOffered = false;
  try { loadAppData(); } catch (error) { recoveryOffered = error instanceof StorageRecoveryError && error.backup !== null; }
  assert(recoveryOffered, 'damaged primary requires explicit backup recovery');
  const repairedByOtherTab = JSON.stringify({ ...validData, scratchpadText: 'Restored in the other tab' });
  mockStorage.setItem(STORAGE_KEY, repairedByOtherTab);
  let staleRestoreRejected = false;
  try { restoreRollingBackup(); } catch { staleRestoreRejected = true; }
  assert(staleRestoreRejected, 'recovery from a stale dialog cannot replace another tab’s repair');
  assertEqual(mockStorage.getItem(STORAGE_KEY), repairedByOtherTab, 'the other tab repair remains intact');
  mockStorage.setItem(STORAGE_KEY, '{"corrupted: true, broken json...');
  restoreRollingBackup();
  const recovered = loadAppData();
  assertEqual(recovered.scratchpadText, 'Crucial User Content', 'loadAppData recovers from rolling backup when primary JSON is corrupted');
}

// 2b. Test v2 legacy migration to v3
{
  mockStorage.clear();
  const legacyV2Data = {
    version: 2,
    folders: [{ id: 'f-legacy', name: 'Legacy Folder' }],
    links: [{ id: 'l-legacy', title: 'Legacy Link', url: 'https://example.com', folderId: 'f-legacy' }],
    quickNotes: [{ id: 't-preserved', text: 'Important task', isDone: false, durationMinutes: 30 }],
    scratchpadText: 'Preserved notes',
    learnedPreferences: { approvalsCount: 5, rejectionsCount: 2, categoryWeights: {}, tagWeights: {}, timeOfDayAffinity: { morning: {}, afternoon: {}, evening: {}, night: {} }, recentRejections: [] },
  };
  mockStorage.setItem('launchpad_app_data_v2', JSON.stringify(legacyV2Data));

  const migrated = loadAppData();
  assertEqual(migrated.version, 3, 'loadAppData migrates legacy v2 data to version 3');
  assertEqual(migrated.settings.dailyReviewRequired, true, 'Legacy data keeps the daily review requirement by default');
  assertEqual(migrated.quickNotes.length, 1, 'Preserves quickNotes across migration');
  assertEqual(migrated.quickNotes[0].text, 'Important task', 'Preserves task text');
  assertEqual(migrated.scratchpadText, 'Preserved notes', 'Preserves scratchpadText');
  assertEqual(migrated.learnedPreferences.approvalsCount, 5, 'Preserves learnedPreferences approvals count');
  assertEqual(migrated.folders?.length ?? 0, 0, 'Folders are cleanly removed in v3');
  assertEqual(migrated.links?.length ?? 0, 0, 'Links are cleanly removed in v3');
}

// A reload partway through both libraries must not truncate history at the old 150-source cap.
{
  mockStorage.clear();
  const recentShown = Array.from({ length: 300 }, (_, index) => ({
    id: `source:${index % 2 ? 'light' : 'long'}:${index}`, timestamp: Date.now() - index,
  }));
  saveAppData({ ...DEFAULT_SEED_DATA, learnedPreferences: { ...DEFAULT_SEED_DATA.learnedPreferences, recentShown } });
  assertEqual(loadAppData().learnedPreferences.recentShown?.length, recentShown.length, 'Full reading rotation survives reloading');
}

// 3. Test QuotaExceededError detection and self-healing
{
  mockStorage.clear();
  loadAppData();
  const dummyData: AppData = {
    ...DEFAULT_SEED_DATA,
    growthHistory: {
      '2024-01-01': { tasksCompleted: 5, focusMinutes: 120, xpEarned: 100, dailyGoalCompleted: false },
      '2026-10-21': { tasksCompleted: 2, focusMinutes: 45, xpEarned: 50, dailyGoalCompleted: true },
    },
  };

  const pruned = pruneExpendableData(dummyData);
  assert(Boolean(pruned.growthHistory['2026-10-21']), 'pruneExpendableData preserves recent growthHistory');

  // Trigger simulated quota failure
  mockStorage.throwQuotaError = true;
  const didSave = saveAppData(dummyData);
  assertEqual(didSave, false, 'saveAppData returns false when quota remains exceeded');
  mockStorage.throwQuotaError = false;
}

// 4. Test Deep Validation on Import
{
  // Valid JSON import (both legacy with folders/links, and v3)
  const legacyJson = JSON.stringify({
    version: 2,
    folders: [{ id: 'f1', name: 'Work' }],
    links: [
      { id: 'l1', title: 'Google', url: 'https://google.com', folderId: 'f1' },
      { id: 'l2', url: 'https://github.com' },
    ],
    quickNotes: [
      { id: 't1', text: 'Task 1', isDone: false, durationMinutes: 45 },
    ],
  });

  const imported = importDataFromJson(legacyJson);
  assertEqual(imported.version, 3, 'importDataFromJson upgrades version to 3');
  assertEqual(imported.quickNotes[0].durationMinutes, 45, 'importDataFromJson preserves task duration');
  assertEqual(imported.quickNotes[0].text, 'Task 1', 'importDataFromJson preserves task text');
  const optedOut = importDataFromJson(JSON.stringify({
    ...imported,
    settings: { ...imported.settings, dailyReviewRequired: false },
  }));
  assertEqual(optedOut.settings.dailyReviewRequired, false, 'Import preserves daily review opt-out');
  assert(saveAppData(optedOut), 'Saves the daily review opt-out');
  assertEqual(loadAppData().settings.dailyReviewRequired, false, 'Reload preserves daily review opt-out');

  // Corrupted / invalid imports
  let caught = false;
  try {
    importDataFromJson('not a json');
  } catch (e: any) {
    caught = true;
    assert(e.message.includes('Invalid JSON format'), 'Rejects non-JSON string');
  }
  assert(caught, 'Caught non-JSON error');

  caught = false;
  try {
    importDataFromJson(JSON.stringify({ someWrong: 'object' }));
  } catch (e: any) {
    caught = true;
    assert(e.message.includes('Invalid LaunchPad backup file format'), 'Rejects invalid root schema');
  }
  assert(caught, 'Caught invalid schema error');
}

// 5. Test getStorageMetrics
{
  mockStorage.clear();
  mockStorage.setItem(STORAGE_KEY, JSON.stringify(DEFAULT_SEED_DATA));
  const metrics = getStorageMetrics();
  assert(metrics.usedBytes > 0, 'getStorageMetrics computes positive usedBytes');
  assert(typeof metrics.usedFormatted === 'string', 'getStorageMetrics provides formatted size string');
  assertEqual(metrics.folderCount, DEFAULT_SEED_DATA.folders?.length ?? 0, 'getStorageMetrics counts folders');
  assertEqual(metrics.linkCount, DEFAULT_SEED_DATA.links?.length ?? 0, 'getStorageMetrics counts links');
}

// 6. Existing imported tasks survive without retired integration metadata or credentials.
{
  mockStorage.clear();
  loadAppData();
  mockStorage.setItem('launchpad_ticktick_settings_v1', 'legacy token');
  mockStorage.setItem('launchpad_gcal_token_v1', 'legacy token');
  const linkedTask = {
    id: 'tt-1', text: 'Review draft', isDone: false, createdAt: 1000,
    source: 'ticktick' as const, ticktickTaskId: 'remote-1',
    ticktickProjectId: 'project-1', ticktickLastModified: 2000,
    syncStatus: 'synced' as const,
    subtasks: [
      { id: 'sub-1', text: 'Read introduction', isDone: false, durationMinutes: 25 },
      { id: 'sub-2', text: 'Skim appendix', isDone: false, durationMinutes: 0 },
    ],
  };
  saveAppData({ ...DEFAULT_SEED_DATA, quickNotes: [linkedTask] });
  const restored = loadAppData().quickNotes[0];
  for (const key of ['source', 'ticktickTaskId', 'ticktickProjectId', 'ticktickLastModified', 'syncStatus']) {
    assert(!(key in restored), 'reload strips retired task metadata: ' + key);
  }
  assertEqual(mockStorage.getItem('launchpad_ticktick_settings_v1'), null, 'reload removes retired TickTick credentials');
  assertEqual(mockStorage.getItem('launchpad_gcal_token_v1'), null, 'reload removes retired calendar credentials');
  assertEqual(restored.subtasks?.[0].text, 'Read introduction', 'reload retains subtask text');
  assertEqual(restored.subtasks?.[0].durationMinutes, 25, 'reload retains valid subtask durationMinutes');
  assertEqual(restored.subtasks?.[1].durationMinutes, undefined, 'reload omits zero subtask durationMinutes');
}

// Test clearAllLocalData
{
  mockStorage.clear();
  mockStorage.setItem(STORAGE_KEY, JSON.stringify({ ...DEFAULT_SEED_DATA, quickNotes: [{ id: '1', text: 'Task', isDone: false, createdAt: Date.now() }] }));
  mockStorage.setItem(STORAGE_BACKUP_KEY, JSON.stringify({ ...DEFAULT_SEED_DATA, quickNotes: [{ id: '1', text: 'Task', isDone: false, createdAt: Date.now() }] }));
  mockStorage.setItem('launchpad_app_data_v2', '{"old": true}');
  mockStorage.setItem('launchpad_focus_timer_v1', '{"timer": true}');
  mockStorage.setItem('launchpad_focus_timer_v1:cloud-scope', '{"cloud": true}');
  mockStorage.setItem('launchpad_app_data_corrupt_123', 'bad json');
  loadAppData();

  const cleared = clearAllLocalData();
  assertEqual(cleared.quickNotes.length, 0, 'clearAllLocalData returns empty quickNotes');
  assertEqual(cleared.scratchpadText, '', 'clearAllLocalData returns empty scratchpad');
  assertEqual(loadAppData().quickNotes.length, 0, 'loadAppData reads empty quickNotes after clear');
  assertEqual(mockStorage.getItem('launchpad_app_data_v2'), null, 'clears legacy v2 storage');
  assertEqual(mockStorage.getItem('launchpad_focus_timer_v1'), null, 'clears timer storage');
  assertEqual(mockStorage.getItem('launchpad_focus_timer_v1:cloud-scope'), '{"cloud": true}', 'local clear preserves scoped cloud timer');
  assertEqual(mockStorage.getItem('launchpad_app_data_corrupt_123'), null, 'clears corrupt backup storage');
}

// Each tab starts with its own base. A stale edit must not replace the
// other tab's workspace or backup and must survive a later reload.
{
  mockStorage.clear();
  const base = loadAppData();
  assert(await saveAppDataWithLock(base), 'initial snapshot saves');
  const tabA = { ...base, scratchpadText: 'Latest tab A note' };
  mockStorage.setItem(STORAGE_KEY, JSON.stringify(tabA));
  mockStorage.setItem(STORAGE_BACKUP_KEY, JSON.stringify(tabA));
  const tabB = { ...base, scratchpadText: 'Stale tab B note' };
  assertEqual(await saveAppDataWithLock(tabB), false, 'stale tab cannot replace primary');
  assertEqual(getPrimarySaveStatus(), 'conflict', 'stale save reports a conflict');
  assertEqual(mockStorage.getItem(STORAGE_BACKUP_KEY), JSON.stringify(tabA), 'other tab backup stays intact');
  let staleClearRejected = false;
  try { clearAllLocalData(); } catch { staleClearRejected = true; }
  assert(staleClearRejected, 'stale clear does not delete another tab workspace');
  assertEqual(loadAppData().scratchpadText, tabA.scratchpadText, 'reloading opens the winning snapshot');
  const [draft] = readLocalConflictDrafts();
  assertEqual(draft?.data.scratchpadText, tabB.scratchpadText, 'reloading preserves the other tab in an exportable draft');
  if (draft) removeLocalConflictDraft(draft.key);
  assertEqual(readLocalConflictDrafts().length, 0, 'resolved draft can be removed explicitly');
}

console.log('------------------------------------');
if (failures === 0) {
  console.log('🎉 ALL STORAGE TESTS PASSED SUCCESSFULLY!');
} else {
  console.error(`💥 ${failures} TEST(S) FAILED!`);
  process.exit(1);
}
