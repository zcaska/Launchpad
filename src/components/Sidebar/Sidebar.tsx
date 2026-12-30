import { prefetchOnIntent } from '../../utils/prefetchOnIntent';
import React, { useMemo } from 'react';
import { motion } from 'motion/react';
import {
  CaretLeft as ChevronLeft,
  CaretRight as ChevronRight,
  CheckSquare,
  Compass, CalendarDots,
  Trophy,
  CastleTurret,
  Lightbulb,
  BookOpenText,
} from '@phosphor-icons/react';
import { SmartSuggestionCard } from '../Dashboard/SmartSuggestionCard';
import { Folder, LinkItem, GamificationState, RecommendationCandidate, ReadingMode } from '../../types';
import { ReadingSwitch } from '../Dashboard/ReadingLibrary';
import { getHeroById } from '../../data/heroRoster';
import { getCurrentSubLevel } from '../../utils/gamification';
import type { SourceFeedbackReason } from '../../utils/sourceFeedback';

export interface SidebarProps {
  isCollapsed: boolean;
  readingLoading?: boolean;
  onPrefetchReading?: () => void;
  onToggleCollapse: () => void;
  currentView?: 'dashboard' | 'plan' | 'tasks' | 'growth' | 'settings';
  onSelectView?: (view: 'dashboard' | 'plan' | 'tasks' | 'growth' | 'settings') => void;
  pendingTasksCount?: number;
  gamification?: GamificationState;
  castleActive?: boolean;
  userEmail?: string;
  suggestionCandidate?: RecommendationCandidate | null;
  readingMode?: ReadingMode;
  onReadingModeChange?: (mode: ReadingMode) => void;
  onApproveSuggestion?: (candidate: RecommendationCandidate) => void;
  onRejectSuggestion?: (candidate: RecommendationCandidate) => void;
  onSourceFeedback?: (candidate: RecommendationCandidate, reason: SourceFeedbackReason) => void;
  onBrowseSources?: () => void;
  onNextSuggestion?: () => void;
  onManageSources?: () => void;
  onPrefetchTasks?: () => void;
  onPrefetchGrowth?: () => void;
  // Legacy props kept optional for backward compatibility
  folders?: Folder[];
  links?: LinkItem[];
  selectedFolderId?: string | null;
  onSelectFolder?: (folderId: string | null) => void;
  onOpenManageFolders?: () => void;
  onOpenAddFolder?: () => void;
  onHideFolder?: (folder: Folder) => void;
  onDeleteFolder?: (folder: Folder) => void;
}

const ActivePill: React.FC<{ layoutId: string; tone: 'primary' | 'amber'; transition: object }> = ({
  layoutId,
  tone,
  transition,
}) => (
  <motion.span
    layoutId={layoutId}
    aria-hidden="true"
    transition={transition}
    className={`absolute inset-0 -z-10 rounded-xl shadow-xs pointer-events-none ${
      tone === 'primary' ? 'bg-serene-primary' : 'bg-amber-600'
    }`}
  />
);

export const Sidebar: React.FC<SidebarProps> = React.memo(({
  isCollapsed,
  readingLoading,
  onPrefetchReading,
  onToggleCollapse,
  currentView = 'dashboard',
  onSelectView,
  pendingTasksCount = 0,
  gamification,
  castleActive = false,
  suggestionCandidate,
  readingMode,
  onReadingModeChange,
  onApproveSuggestion,
  onRejectSuggestion,
  onSourceFeedback,
  onBrowseSources,
  onNextSuggestion,
  onManageSources,
  onPrefetchTasks,
  onPrefetchGrowth,
}) => {
  const GrowthIcon = castleActive ? CastleTurret : Trophy;
  const activeHero = useMemo(() => {
    if (!gamification?.activeHeroId) return null;
    return getHeroById(gamification.activeHeroId);
  }, [gamification?.activeHeroId]);

  const subLevelInfo = useMemo(() => {
    if (!activeHero) return null;
    return getCurrentSubLevel(
      activeHero,
      gamification?.currentStreak || 0,
      gamification?.currentXp || 0
    );
  }, [activeHero, gamification?.currentStreak, gamification?.currentXp]);

  const heroLevelBadge = activeHero
    ? subLevelInfo?.currentStage
      ? `Lvl ${activeHero.level}.${subLevelInfo.currentStage.stage}`
      : `Lvl ${activeHero.level}`
    : 'Lvl 1.1';

  return (
    <>
      <aside
        className={`levier-sidebar relative h-full border-r border-serene-border-light dark:border-serene-border-dark hidden md:flex flex-col shrink-0 transition-all duration-300 select-none ${
          isCollapsed ? 'w-[88px]' : 'w-64 lg:w-72'
        }`}
      >
        {/* Floating Border Collapse/Expand Trigger Button */}
        <button
          type="button"
          {...prefetchOnIntent(onPrefetchReading)}
          onClick={onToggleCollapse}
          title={isCollapsed ? 'Expand Sidebar' : 'Collapse Sidebar'}
          aria-label={isCollapsed ? 'Expand Sidebar' : 'Collapse Sidebar'}
          className="absolute -right-3 top-5 w-6 h-6 bg-white dark:bg-serene-surface-dark border border-serene-border-light dark:border-serene-border-dark rounded-full flex items-center justify-center text-serene-text-muted hover:text-serene-primary dark:hover:text-serene-primary-dark shadow-xs z-30 transition-transform hover:scale-110 cursor-pointer"
        >
          {isCollapsed ? <ChevronRight className="w-3.5 h-3.5" /> : <ChevronLeft className="w-3.5 h-3.5" />}
        </button>

        {/* Desktop Sidebar Scrollable Content */}
        <div className="p-3 flex-1 flex flex-col gap-2 overflow-y-auto">
          {/* Primary Navigation Items */}
          <div className="levier-navigation space-y-1.5">
            {/* Overview / Today */}
            <button
              type="button"
              onClick={() => onSelectView?.('dashboard')}
              aria-current={currentView === 'dashboard' ? 'page' : undefined}
              title={isCollapsed ? 'Today' : undefined}
              className={`relative flex items-center transition-all cursor-pointer ${
                isCollapsed
                  ? 'w-full h-16 flex-col gap-1 mx-auto justify-center rounded-xl text-xs'
                  : 'w-full gap-3.5 px-3.5 py-2.5 rounded-xl text-sm'
              } ${
                currentView === 'dashboard'
                  ? 'text-white'
                  : 'text-serene-text-secondary dark:text-serene-text-darkSecondary hover:bg-serene-surfaceAlt-light dark:hover:bg-serene-surfaceAlt-dark hover:text-serene-text-primary dark:hover:text-serene-text-darkPrimary'
              }`}
            >
              {currentView === 'dashboard' && (
                <ActivePill layoutId="navPillDesktop" tone="primary" transition={{ type: 'spring', bounce: 0.15, duration: 0.3 }} />
              )}
              <Compass
                className={`shrink-0 stroke-[2] ${
                  isCollapsed ? 'w-6 h-6' : 'w-5 h-5'
                }`}
              />
              <span className={isCollapsed ? undefined : "flex-1 text-left truncate"}>Today</span>
            </button>
            {/* Overview / Plan */}
            <button
              type="button"
              onClick={() => onSelectView?.('plan')}
              aria-current={currentView === 'plan' ? 'page' : undefined}
              title={isCollapsed ? 'Plan' : undefined}
              className={`relative flex items-center transition-all cursor-pointer ${
                isCollapsed
                  ? 'w-full h-16 flex-col gap-1 mx-auto justify-center rounded-xl text-xs'
                  : 'w-full gap-3.5 px-3.5 py-2.5 rounded-xl text-sm'
              } ${
                currentView === 'plan'
                  ? 'text-white'
                  : 'text-serene-text-secondary dark:text-serene-text-darkSecondary hover:bg-serene-surfaceAlt-light dark:hover:bg-serene-surfaceAlt-dark hover:text-serene-text-primary dark:hover:text-serene-text-darkPrimary'
              }`}
            >
              {currentView === 'plan' && (
                <ActivePill layoutId="navPillDesktop" tone="primary" transition={{ type: 'spring', bounce: 0.15, duration: 0.3 }} />
              )}
              <CalendarDots
                className={`shrink-0 stroke-[2] ${
                  isCollapsed ? 'w-6 h-6' : 'w-5 h-5'
                }`}
              />
              <span className={isCollapsed ? undefined : "flex-1 text-left truncate"}>Plan</span>
            </button>

            {/* Tasks & Action Items */}
            <button
              type="button"
              onClick={() => onSelectView?.('tasks')}
              aria-current={currentView === 'tasks' ? 'page' : undefined}
              {...prefetchOnIntent(onPrefetchTasks)}
              title={isCollapsed ? `Tasks (${pendingTasksCount} pending)` : undefined}
              aria-label={`Tasks (${pendingTasksCount} pending)`}
              className={`relative flex items-center transition-all cursor-pointer ${
                isCollapsed
                  ? 'w-full h-16 flex-col gap-1 mx-auto justify-center rounded-xl text-xs'
                  : 'w-full gap-3.5 px-3.5 py-2.5 rounded-xl text-sm'
              } ${
                currentView === 'tasks'
                  ? 'text-white'
                  : 'text-serene-text-secondary dark:text-serene-text-darkSecondary hover:bg-serene-surfaceAlt-light dark:hover:bg-serene-surfaceAlt-dark hover:text-serene-text-primary dark:hover:text-serene-text-darkPrimary'
              }`}
            >
              {currentView === 'tasks' && (
                <ActivePill layoutId="navPillDesktop" tone="primary" transition={{ type: 'spring', bounce: 0.15, duration: 0.3 }} />
              )}
              <CheckSquare
                className={`shrink-0 stroke-[2] ${
                  isCollapsed ? 'w-6 h-6' : 'w-5 h-5'
                }`}
              />
              {isCollapsed && <span>Tasks</span>}
              {!isCollapsed ? (
                <>
                  <span className="flex-1 text-left truncate">Tasks & Queue</span>
                  {pendingTasksCount > 0 && (
                    <span
                      className={`text-xs font-mono font-bold px-2 py-0.5 rounded-full ${
                        currentView === 'tasks'
                          ? 'bg-white/25 text-white'
                          : 'bg-teal-500/15 text-teal-700 dark:text-teal-300 border border-teal-500/20'
                      }`}
                    >
                      {pendingTasksCount}
                    </span>
                  )}
                </>
              ) : (
                pendingTasksCount > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-[20px] h-5 px-1 rounded-full bg-teal-100 text-teal-900 font-mono font-bold text-[0.625rem] flex items-center justify-center shadow-xs">
                    {pendingTasksCount > 99 ? '99+' : pendingTasksCount}
                  </span>
                )
              )}
            </button>

            {/* Growth & Mastery */}
            <button
              type="button"
              onClick={() => onSelectView?.('growth')}
              aria-current={currentView === 'growth' ? 'page' : undefined}
              {...prefetchOnIntent(onPrefetchGrowth)}
              title={isCollapsed ? (castleActive ? 'Your castle' : `Growth & Mastery (${heroLevelBadge})`) : undefined}
              className={`relative flex items-center transition-all cursor-pointer ${
                isCollapsed
                  ? 'w-full h-16 flex-col gap-1 mx-auto justify-center rounded-xl text-xs'
                  : 'w-full gap-3.5 px-3.5 py-2.5 rounded-xl text-sm'
              } ${
                currentView === 'growth'
                  ? 'text-white'
                  : 'text-serene-text-secondary dark:text-serene-text-darkSecondary hover:bg-serene-surfaceAlt-light dark:hover:bg-serene-surfaceAlt-dark hover:text-serene-text-primary dark:hover:text-serene-text-darkPrimary'
              }`}
            >
              {currentView === 'growth' && (
                <ActivePill layoutId="navPillDesktop" tone="primary" transition={{ type: 'spring', bounce: 0.15, duration: 0.3 }} />
              )}
              <GrowthIcon
                className={`shrink-0 stroke-[2] ${
                  isCollapsed ? 'w-6 h-6' : 'w-5 h-5'
                }`}
              />
              {isCollapsed && <span>{castleActive ? 'Castle' : 'Growth'}</span>}
              {!isCollapsed && (
                <>
                  <span className="flex-1 text-left truncate">{castleActive ? 'Your castle' : 'Growth & Mastery'}</span>
                  {!castleActive && <span
                    className={`text-xs font-semibold px-2 py-0.5 rounded-md ${
                      currentView === 'growth'
                        ? 'bg-white/25 text-white'
                        : 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/20'
                    }`}
                  >
                    {heroLevelBadge}
                  </span>}
                </>
              )}
            </button>

          </div>

          {/* Section Divider */}
          <div
            className={`h-[1px] bg-serene-border-light/70 dark:bg-serene-border-dark/70 my-2 ${
              isCollapsed ? 'w-8 mx-auto' : 'mx-1'
            }`}
          />

          {/* Embedded Live Focus Spark Idea Card */}
          <div className="flex-1 flex flex-col justify-start min-h-0">
            {!isCollapsed ? (
              readingLoading ? <span role="status" className="p-4 text-xs">Loading suggestions…</span> : suggestionCandidate ? (
                <div className="rounded-2xl bg-amber-500/5 border border-amber-500/20 p-3">
                  {readingMode && onReadingModeChange && <ReadingSwitch mode={readingMode} onChange={onReadingModeChange} />}
                  <SmartSuggestionCard compact candidate={suggestionCandidate}
                    onApprove={item => onApproveSuggestion?.(item)}
                    onReject={item => onRejectSuggestion?.(item)}
                    onSourceFeedback={onSourceFeedback}
                    onNext={onNextSuggestion} />
                  {onBrowseSources && <button type="button" onClick={onBrowseSources}
                    className="w-full min-h-11 text-xs hover:underline">Browse &amp; restore sources</button>}
                  <button type="button" onClick={onManageSources}
                    className="w-full pt-2 border-t border-amber-500/15 text-xs text-serene-text-secondary dark:text-serene-text-darkSecondary hover:underline">
                    My sources
                  </button>
                </div>
              ) : (
                <div className="p-4 text-center rounded-2xl border border-dashed border-serene-border-light dark:border-serene-border-dark text-xs text-serene-text-muted">
                  <Lightbulb className="w-5 h-5 mx-auto mb-1.5 text-amber-500" />
                  <span>No reading suggestions available.</span>
                  {readingMode && onReadingModeChange && <ReadingSwitch mode={readingMode} onChange={onReadingModeChange} />}
                  {onBrowseSources && <button type="button" onClick={onBrowseSources} className="min-h-11 mt-2 hover:underline">Browse &amp; restore sources</button>}
                  {onManageSources && <button type="button" onClick={onManageSources} className="min-h-11 block w-full hover:underline">My sources</button>}
                </div>
              )
            ) : (
              (
                <button
                  type="button"
                  onClick={onManageSources}
                  title="Manage your Focus Spark sources"
                  className="w-full h-16 flex flex-col items-center justify-center gap-1 rounded-xl text-xs font-medium text-serene-text-secondary dark:text-serene-text-darkSecondary hover:bg-teal-500/10"
                >
                  <BookOpenText size={23} />
                  <span aria-hidden="true">Sources</span>
                  <span className="sr-only">Manage Focus Spark sources</span>
                </button>
              )
            )}
          </div>
        </div>
      </aside>
    </>
  );
});

Sidebar.displayName = 'Sidebar';
