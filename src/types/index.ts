import type { CastleEconomy } from '../utils/castleEconomy';
import type { Planning, EnergyEntry } from '../utils/planning/types';

export type FolderColor = 
  | 'forest'
  | 'emerald'
  | 'slate'
  | 'amber'
  | 'sky'
  | 'indigo'
  | 'rose'
  | 'purple';

export interface LinkItem {
  id: string;
  title: string;
  url: string;
  description?: string;
  folderId: string;
  isFavorite: boolean;
  tags: string[];
  createdAt: number;
  lastOpenedAt?: number;
  clickCount?: number;
  /** Manual sidebar ordering. Absent = fall back to createdAt (legacy links). */
  order?: number;
}

export interface Folder {
  id: string;
  name: string;
  description?: string;
  icon: string; // Lucide icon name
  color: FolderColor;
  isCollapsible?: boolean;
  isCollapsed?: boolean;
  order: number;
  parentId?: string; // ID of parent folder if this is a subfolder
  isHidden?: boolean; // When true, folder is hidden from sidebar and standard views
}

export type TaskPriority = 'urgent' | 'high' | 'medium' | 'low';

export interface TaskUrl {
  id: string;
  title?: string;
  url: string;
}

export interface Subtask {
  id: string;
  text: string;
  isDone: boolean;
  durationMinutes?: number;
}

export interface QuickNote {
  pendingReflection?: boolean;
  completedOn?: string; // Local calendar date of the completion transition.
  completedAt?: number; // Time of the completion transition, before daily review.
  rewardAlreadyGranted?: boolean;
  id: string;
  text: string;
  description?: string;
  isDone: boolean;
  createdAt: number;
  durationMinutes?: number; // e.g. 15, 30, 45, 60, 90, 120
  deadline?: string; // Optional HH:MM or date string
  priority?: TaskPriority;
  difficulty?: 'light' | 'moderate' | 'demanding';
  attachedUrls?: TaskUrl[];
  subtasks?: Subtask[];


  timeSpentSeconds?: number; // Actual focused seconds logged by the focus timer
  actualMinutes?: number; // User-reported time, separate from the focus timer
  partialMinutes?: number; // Previously reflected partial work for this task
  pendingProgress?: Array<{ id: string; date: string; minutes: number }>; // Recorded work awaiting daily review; not yet paid.
  workLog?: Array<{ id: string; date: string; minutes: number }>; // Ordinary manual progress; never paid by Castle.




}

export interface DailyFocus {
  date: string; // YYYY-MM-DD
  goal: string;
  isCompleted: boolean;
  durationMinutes?: number;
}

export type ThemeMode = 'dark';
export type ConfettiStyle = 'cascade' | 'burst' | 'sparkle';
export type TimeOfDayBucket = 'morning' | 'afternoon' | 'evening' | 'night';

// Launchpad Pet preferences (optional so older persisted data stays valid)
export interface PetSettings {
  enabled?: boolean;   // show the pet at all
  paused?: boolean;    // pause roaming/movement only (pet stays visible)
  streakCount?: number;            // consecutive days with at least one task completed
  lastStreakDate?: string;         // ISO date of the last day that counted toward the streak
  streakCelebrationsEnabled?: boolean; // show the crown + celebration animation at milestones
};

export interface DaySchedule {
  /** Noon, Evening and Night starts, in minutes from local midnight. */
  phaseStarts?: [number, number, number];
  startHour: number;
  endHour: number; // May exceed 24 when Night crosses midnight.
  workDays: number[]; // e.g. [1,2,3,4,5]
}

export interface OpenRouterConfig {
  apiKey?: string;
  model: string;
  enabled: boolean;
  dailyLimit: number;
  requestsToday: number;
  lastRequestDate?: string;
}

export interface LearnedPreferences {
  categoryWeights: Record<string, number>; // folderId / category -> weight (-5 to +10)
  tagWeights: Record<string, number>;      // tag -> weight (-5 to +10)
  timeOfDayAffinity: Record<TimeOfDayBucket, Record<string, number>>; // bucket -> category -> weight
  approvalsCount: number;
  rejectionsCount: number;
  recentRejections: Array<{ id: string; timestamp: number }>;
  recentShown?: Array<{ id: string; timestamp: number }>;
}

export interface PersonalSource {
  id: string;
  title: string;
  url: string;
  description?: string;
  category?: string;
  tags: string[];
  durationEstimateMinutes: number;
}

export type ReadingMode = 'light' | 'long';

export interface RecommendationCandidate {
  readingMode?: ReadingMode;
  id: string;
  title: string;
  url?: string;
  kind?: 'web' | 'habit';
  description?: string;
  folderName?: string;
  category?: string;
  folderId?: string;
  tags: string[];
  durationEstimateMinutes: number;
  recurrence?: 'ongoing' | 'one-time';
  sourceType: 'bookmark' | 'reading_list' | 'micro_quest' | 'ai_web' | 'curated_web' | 'habit_idea' | 'personal';
  rationale: string;
  score?: number;
}

export interface DailyGrowthRecord {
  tasksCompleted: number;
  focusMinutes: number;
  xpEarned: number;
  dailyGoalCompleted: boolean;
}

export interface SubLevelStage {
  stage: number; // 1, 2, 3...
  roman: string; // 'I', 'II', 'III', 'IV'
  title: string;
  minStreakDays: number;
  minLifetimeXp: number;
}

export interface HeroLevelDef {
  id: string;
  level: number;
  name: string;
  title: string;
  category: 'anime' | 'fiction' | 'real_world';
  minStreakDays: number;
  minLifetimeXp: number;
  avatarIcon: string;
  badgeImage: string;
  gradient: string;
  realLifeMeaning: string;
  quote: string;
  subLevels?: SubLevelStage[];
}

export interface GamificationState {
  currentXp: number;
  currentStreak: number;
  longestStreak: number;
  lastActiveDate: string; // 'YYYY-MM-DD'
  unlockedHeroIds: string[];
  activeHeroId: string;
  lastBackupTimestamp: number;
}

export interface ReflectionEntry {
  date: string;
  questions: string[];
  answers: string[];
  taskTitles: string[];

}

export interface StarredSuggestion {
  id: string;
  title: string;
  url?: string;
  kind?: 'web' | 'habit';
  description?: string;
  category?: string;
  tags: string[];
  durationEstimateMinutes: number;
  starredAt: number;
}

export interface AppData {
  planning?: Planning;
  energy?: EnergyEntry[];
  castleEconomy?: CastleEconomy;
  reflections?: ReflectionEntry[];
  starredSuggestions?: StarredSuggestion[];
  personalSources?: PersonalSource[];
  completedSuggestions?: Record<string, number>;
  version: number;
  folders?: Folder[];
  links?: LinkItem[];
  quickNotes: QuickNote[];
  scratchpadText: string;
  dailyFocus: DailyFocus;
  learnedPreferences: LearnedPreferences;

  gamification: GamificationState;
  growthHistory: Record<string, DailyGrowthRecord>;
  settings: {
    theme: ThemeMode;
    clockFormat: '12h' | '24h';
    showQuotes: boolean;
    openInNewTab: boolean;
    compactView: boolean;
    dailyReviewRequired: boolean;
    plannedDailyGoalCents?: number;
    daySchedule: DaySchedule;
    openRouter: OpenRouterConfig;
    activeMode: 'auto' | 'work' | 'free';

    confettiStyle?: ConfettiStyle;
    pet?: PetSettings;
  };
}

export type BookmarkClassificationConfidence = 'high' | 'medium' | 'low';

export interface BookmarkClassificationRule {
  id?: string;
  pattern: string;
  type: 'domain' | 'keyword' | 'folder';
  folderId: string;
  tag?: string;
  confidence?: BookmarkClassificationConfidence;
}

export interface BookmarkClassificationResult {
  folderId: string;
  tags: string[];
  matchedRule: string;
  confidence: BookmarkClassificationConfidence;
}

export interface ParsedBookmark {
  url: string;
  title: string;
  folderId: string;
  tags: string[];
  sourceFolder?: string;
  folderHierarchy?: string[];
  addDate?: number;
  matchedRule?: string;
  confidence?: BookmarkClassificationConfidence;
  isDuplicate?: boolean;
  selected?: boolean;
}

export interface FolderTreeNode {
  folder: Folder;
  children: FolderTreeNode[];
  directLinks: LinkItem[];
  totalLinkCount: number;
  level: number; // 0 (root) up to 4 (5th level)
}

export interface ImportBookmarkResult {
  bookmarks: ParsedBookmark[];
  totalCount: number;
  newCount: number;
  duplicateCount: number;
  foldersDetected?: string[];
  createdFolders?: Folder[];
  categoryDistribution?: Record<string, number>;
}


