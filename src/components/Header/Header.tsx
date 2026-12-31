import { prefetchOnIntent } from '../../utils/prefetchOnIntent';
import React from 'react';
import {
  GearSix as Settings,
  Wallet,
  Plus,
  NotePencil,
  Lightbulb,
  Star,
  ArrowsOutSimple,
  ArrowsInSimple
} from '@phosphor-icons/react';
import { GuideTarget } from '../Common/GuideTarget';
import { LevierMark } from '../Common/LevierLogo';

interface HeaderProps {
  workspaceFocus?: boolean;
  onToggleWorkspaceFocus?: () => void;
  cashBalanceCents?: number;
  showMobileCash?: boolean;
  onOpenTreasury?: () => void;
  starredCount?: number;
  onOpenStarredSites?: () => void;
  onPrefetchStarredSites?: () => void;
  onPrefetchReading?: () => void;
  onOpenSparkIdea?: () => void;
  onNewTask: (event: React.MouseEvent<HTMLButtonElement>) => void;
  newTaskButtonRef?: React.Ref<HTMLButtonElement>;
  onOpenScratchpad: () => void;
  onOpenSettings: () => void;
  onPrefetchSettings?: () => void;
}

export const Header: React.FC<HeaderProps> = React.memo(({
  workspaceFocus = false,
  onToggleWorkspaceFocus,
  cashBalanceCents,
  showMobileCash = true,
  onOpenTreasury,
  starredCount = 0,
  onOpenStarredSites,
  onPrefetchStarredSites,
  onPrefetchReading,
  onOpenSparkIdea,
  onNewTask,
  newTaskButtonRef,
  onOpenScratchpad,
  onOpenSettings,
  onPrefetchSettings,
}) => {

  const cashFormatted = cashBalanceCents !== undefined
    ? new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: 0, maximumFractionDigits: 0 }).format(Math.abs(cashBalanceCents) / 100)
    : '';
  const cashAriaLabel = cashBalanceCents !== undefined
    ? `Open treasury, ${cashBalanceCents < 0 ? 'debt' : 'cash'} ${cashFormatted} virtual dollars`
    : '';
  const cashAmountClass = cashBalanceCents !== undefined && cashBalanceCents < 0
    ? 'text-rose-500 dark:text-rose-400 font-bold'
    : 'text-serene-text-primary dark:text-serene-text-darkPrimary';

  return (
    <header className="launchpad-header w-full bg-transparent border-b border-serene-border-light dark:border-serene-border-dark sticky top-0 z-30 transition-colors">
      <div className="launchpad-header-inner max-w-[1680px] mx-auto px-3 sm:px-6 lg:px-8 py-2 sm:py-3.5 md:py-1.5">
        <div className="flex items-center justify-between gap-2 sm:gap-4">
          
          {/* Logo and brand */}
          <GuideTarget id="header.brand" hoverLabel="Focus Hub" className="min-w-0">
            <div className="flex items-center gap-2 sm:gap-3 min-w-0 cursor-default">
              <div className="levier-brand-mark hidden min-[360px]:flex w-8 h-8 sm:w-9 sm:h-9 items-center justify-center shrink-0 transition-transform hover:scale-105">
                <LevierMark className="w-8 h-8 sm:w-9 sm:h-9" />
              </div>
              <div className="min-w-0 flex items-center gap-2">
                <h1 className="launchpad-wordmark text-sm sm:text-base font-bold tracking-tight leading-tight text-serene-text-primary dark:text-serene-text-darkPrimary truncate">
                  Levier
                </h1>
                {cashBalanceCents !== undefined && showMobileCash && (
                  <button
                    type="button"
                    onClick={onOpenTreasury}
                    title="Open treasury · Virtual dollars"
                    aria-label={cashAriaLabel}
                    className="inline-flex md:hidden shrink-0 items-center gap-1 border-l border-serene-border-light/60 dark:border-serene-border-dark/60 pl-2 text-xs font-semibold leading-tight tabular-nums"
                  >
                    <Wallet size={13} className="text-serene-text-secondary dark:text-serene-text-darkSecondary shrink-0" aria-hidden="true" />
                    <span className={cashAmountClass}>{cashFormatted}</span>
                  </button>
                )}
              </div>
            </div>
          </GuideTarget>

          {cashBalanceCents !== undefined && (
            <button
              type="button"
              onClick={onOpenTreasury}
              title="Open treasury · Virtual dollars"
              aria-label={cashAriaLabel}
              className="hidden md:inline-flex min-h-10 items-center gap-2 border-l border-serene-border-light/50 pl-5 text-sm font-semibold tabular-nums dark:border-serene-border-dark/50"
            >
              <Wallet size={20} className="text-serene-text-secondary dark:text-serene-text-darkSecondary shrink-0" aria-hidden="true" />
              <span className={cashAmountClass}>{cashFormatted}</span>
            </button>
          )}

          <div className="levier-shortcuts ml-auto flex shrink-0 items-center gap-1 sm:gap-2 md:justify-self-end">
            <button type="button" onClick={onToggleWorkspaceFocus} aria-pressed={workspaceFocus} aria-label={workspaceFocus ? 'Exit focus mode' : 'Enter focus mode'} title={workspaceFocus ? 'Exit focus mode (Esc)' : 'Enter focus mode'} className="hidden md:flex h-10 w-10 items-center justify-center rounded-xl border border-serene-border-light dark:border-serene-border-dark bg-serene-surfaceAlt-light dark:bg-serene-surfaceAlt-dark text-serene-text-secondary dark:text-serene-text-darkSecondary">
              {workspaceFocus ? <ArrowsInSimple size={20} /> : <ArrowsOutSimple size={20} />}
            </button>
            {/* New Task - Icon First */}
            <GuideTarget id="header.newTask" hoverLabel="New task (N)">
              <button
                ref={newTaskButtonRef}
                type="button"
                onClick={onNewTask}
                aria-label="New task"
                className="launchpad-new-task flex h-9 w-9 sm:h-10 sm:w-10 md:w-auto md:px-4 gap-2 text-sm font-semibold items-center justify-center rounded-xl bg-serene-primary hover:bg-serene-primary-hover text-white shadow-xs active:scale-95 transition-colors"
              >
                <Plus size={19} weight="bold" aria-hidden="true" />
                <span className="hidden md:inline">New task</span>
              </button>
            </GuideTarget>

            {/* Spark Focus Idea - Icon First */}
            {onOpenSparkIdea && (
              <GuideTarget id="header.sparkIdea" hoverLabel="Spark idea">
                <button
                  type="button"
                  {...prefetchOnIntent(onPrefetchReading)}
                  onClick={onOpenSparkIdea}
                  aria-label="Spark idea"
                  className="flex h-9 w-9 sm:h-10 sm:w-10 items-center justify-center rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/30 text-amber-600 dark:text-amber-400 shadow-xs active:scale-95 transition-colors"
                >
                  <Lightbulb size={19} weight="fill" />
                </button>
              </GuideTarget>
            )}

            {/* Starred Sites Collection - Desktop only */}
            {onOpenStarredSites && (
              <GuideTarget id="header.starredSites" hoverLabel={starredCount > 0 ? `Starred sites (${starredCount})` : 'Starred sites'} className="hidden md:inline-flex">
                <button
                  type="button"
                  onClick={onOpenStarredSites}
                  {...prefetchOnIntent(onPrefetchStarredSites)}
                  aria-label={starredCount > 0 ? `Starred sites (${starredCount})` : 'Starred sites'}
                  className="relative flex h-10 w-10 items-center justify-center rounded-xl border border-serene-border-light dark:border-serene-border-dark bg-serene-surfaceAlt-light dark:bg-serene-surfaceAlt-dark text-serene-text-secondary hover:text-serene-text-primary dark:text-serene-text-darkSecondary dark:hover:text-serene-text-darkPrimary active:scale-95 transition-colors"
                >
                  <Star
                    size={19}
                    weight="regular"
                    aria-hidden="true"
                  />
                </button>
              </GuideTarget>
            )}

            {/* Scratchpad - Icon First */}
            <GuideTarget id="header.scratchpad" hoverLabel="Quick scratchpad">
              <button
                type="button"
                onClick={onOpenScratchpad}
                aria-label="Scratchpad"
                className="flex h-9 w-9 sm:h-10 sm:w-10 items-center justify-center rounded-xl border border-serene-border-light dark:border-serene-border-dark bg-serene-surfaceAlt-light dark:bg-serene-surfaceAlt-dark text-serene-text-secondary hover:text-serene-text-primary dark:text-serene-text-darkSecondary active:scale-95 transition-colors"
              >
                <NotePencil size={19} aria-hidden="true" />
              </button>
            </GuideTarget>

            {/* Settings Modal Trigger - Icon First */}
            <GuideTarget id="header.settings" hoverLabel="Settings" className="hidden md:inline-flex">
              <button
                type="button"
                onClick={onOpenSettings}
                {...prefetchOnIntent(onPrefetchSettings)}
                aria-label="Settings"
                className="flex h-9 w-9 sm:h-10 sm:w-10 items-center justify-center bg-serene-surfaceAlt-light dark:bg-serene-surfaceAlt-dark border border-serene-border-light dark:border-serene-border-dark text-serene-text-secondary hover:text-serene-text-primary dark:text-serene-text-darkSecondary dark:hover:text-serene-text-darkPrimary rounded-xl active:scale-95 transition-colors"
              >
                <Settings size={19} />
              </button>
            </GuideTarget>
          </div>
        </div>
      </div>
    </header>
  );
});
