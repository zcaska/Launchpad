import React from 'react';
import {
  Sun,
  Moon,
  Laptop,
  GearSix as Settings,
  Wallet,
  RocketLaunch as Rocket,
  Plus,
  NotePencil,
  Lightbulb,
  Star
} from '@phosphor-icons/react';
import { ThemeMode } from '../../types';
import { GuideTarget } from '../Common/GuideTarget';

interface HeaderProps {
  cashBalanceCents?: number;
  showMobileCash?: boolean;
  onOpenTreasury?: () => void;
  starredCount?: number;
  onOpenStarredSites?: () => void;
  onOpenSparkIdea?: () => void;
  onNewTask: (event: React.MouseEvent<HTMLButtonElement>) => void;
  newTaskButtonRef?: React.Ref<HTMLButtonElement>;
  onOpenScratchpad: () => void;
  onOpenSettings: () => void;
  theme: ThemeMode;
  onThemeChange: (theme: ThemeMode) => void;
}

export const Header: React.FC<HeaderProps> = ({
  cashBalanceCents,
  showMobileCash = true,
  onOpenTreasury,
  starredCount = 0,
  onOpenStarredSites,
  onOpenSparkIdea,
  onNewTask,
  newTaskButtonRef,
  onOpenScratchpad,
  onOpenSettings,
  theme,
  onThemeChange,
}) => {

  const toggleTheme = () => {
    if (theme === 'light') onThemeChange('dark');
    else if (theme === 'dark') onThemeChange('pitch-black');
    else if (theme === 'pitch-black') onThemeChange('system');
    else onThemeChange('light');
  };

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
    <header className="launchpad-header w-full bg-white/55 dark:bg-black/35 backdrop-blur-xl border-b border-serene-border-light/60 dark:border-white/[0.08] sticky top-0 z-30 transition-colors">
      <div className="launchpad-header-inner max-w-[1680px] mx-auto px-3 sm:px-6 lg:px-8 py-2 sm:py-3.5">
        <div className="flex items-center justify-between gap-2 sm:gap-4">
          
          {/* Logo and brand */}
          <GuideTarget id="header.brand" hoverLabel="Focus Hub" className="min-w-0">
            <div className="flex items-center gap-2 sm:gap-3 min-w-0 cursor-default">
              <div className="hidden min-[360px]:flex w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-serene-primary-soft dark:bg-serene-primary/20 text-serene-primary dark:text-serene-primary-dark border border-serene-primary/25 dark:border-serene-primary/30 items-center justify-center shadow-xs shrink-0 transition-transform hover:scale-105">
                <Rocket className="w-4 h-4 sm:w-5 sm:h-5 stroke-[2.2]" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 sm:gap-2">
                  <h1 className="launchpad-wordmark text-sm sm:text-base font-bold tracking-tight leading-tight text-serene-text-primary dark:text-serene-text-darkPrimary truncate">
                    LaunchPad
                  </h1>
                  <span className="hidden sm:inline-block text-[10px] uppercase font-semibold tracking-wider px-1.5 py-0.5 rounded bg-serene-primary-soft dark:bg-serene-primary/20 text-serene-primary dark:text-serene-primary-dark border border-serene-primary/20 dark:border-transparent shrink-0">
                    Focus Hub
                  </span>
                </div>
                {cashBalanceCents !== undefined && showMobileCash && (
                  <button
                    type="button"
                    onClick={onOpenTreasury}
                    title="Open treasury · Virtual dollars"
                    aria-label={cashAriaLabel}
                    className="mt-0.5 inline-flex md:hidden items-center gap-1 text-xs font-semibold leading-tight tabular-nums"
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

          <div className="ml-auto flex shrink-0 items-center gap-1 sm:gap-2 md:justify-self-end">
            {/* New Task - Icon First */}
            <GuideTarget id="header.newTask" hoverLabel="New task (Ctrl+N)">
              <button
                ref={newTaskButtonRef}
                type="button"
                onClick={onNewTask}
                aria-label="New task"
                className="launchpad-new-task flex h-9 w-9 sm:h-10 sm:w-10 items-center justify-center rounded-xl bg-serene-primary hover:bg-serene-primary-hover text-white shadow-xs hover:scale-105 active:scale-95 transition-all"
              >
                <Plus size={19} weight="bold" aria-hidden="true" />
              </button>
            </GuideTarget>

            {/* Spark Focus Idea - Icon First */}
            {onOpenSparkIdea && (
              <GuideTarget id="header.sparkIdea" hoverLabel="Spark idea">
                <button
                  type="button"
                  onClick={onOpenSparkIdea}
                  aria-label="Spark idea"
                  className="flex h-9 w-9 sm:h-10 sm:w-10 items-center justify-center rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/30 text-amber-600 dark:text-amber-400 shadow-xs hover:scale-105 active:scale-95 transition-all"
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
                  aria-label={starredCount > 0 ? `Starred sites (${starredCount})` : 'Starred sites'}
                  className="relative flex h-10 w-10 items-center justify-center rounded-xl border border-serene-border-light dark:border-serene-border-dark bg-serene-surfaceAlt-light dark:bg-serene-surfaceAlt-dark text-serene-text-secondary hover:text-serene-text-primary dark:text-serene-text-darkSecondary dark:hover:text-serene-text-darkPrimary hover:scale-105 active:scale-95 transition-all"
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
                className="flex h-9 w-9 sm:h-10 sm:w-10 items-center justify-center rounded-xl border border-serene-border-light dark:border-serene-border-dark bg-serene-surfaceAlt-light dark:bg-serene-surfaceAlt-dark text-serene-text-secondary hover:text-serene-text-primary dark:text-serene-text-darkSecondary hover:scale-105 active:scale-95 transition-all"
              >
                <NotePencil size={19} aria-hidden="true" />
              </button>
            </GuideTarget>

            {/* Theme Toggle - Icon First */}
            <GuideTarget id="header.theme" hoverLabel={`Theme: ${theme}`}>
              <button
                type="button"
                onClick={toggleTheme}
                aria-label={`Current theme: ${theme}. Click to change.`}
                className="flex h-9 w-9 sm:h-10 sm:w-10 items-center justify-center bg-serene-surfaceAlt-light dark:bg-serene-surfaceAlt-dark border border-serene-border-light dark:border-serene-border-dark text-serene-text-secondary hover:text-serene-text-primary dark:text-serene-text-darkSecondary dark:hover:text-serene-text-darkPrimary rounded-xl hover:scale-105 active:scale-95 transition-all"
              >
                {theme === 'light' && <Sun size={19} className="text-amber-500" />}
                {theme === 'dark' && <Moon size={19} className="text-sky-400" />}
                {theme === 'pitch-black' && <Moon size={19} weight="fill" className="text-emerald-400" />}
                {theme === 'system' && <Laptop size={19} className="text-serene-text-muted" />}
              </button>
            </GuideTarget>

            {/* Settings Modal Trigger - Icon First */}
            <GuideTarget id="header.settings" hoverLabel="Settings" className="hidden md:inline-flex">
              <button
                type="button"
                onClick={onOpenSettings}
                aria-label="Settings"
                className="flex h-9 w-9 sm:h-10 sm:w-10 items-center justify-center bg-serene-surfaceAlt-light dark:bg-serene-surfaceAlt-dark border border-serene-border-light dark:border-serene-border-dark text-serene-text-secondary hover:text-serene-text-primary dark:text-serene-text-darkSecondary dark:hover:text-serene-text-darkPrimary rounded-xl hover:scale-105 active:scale-95 transition-all"
              >
                <Settings size={19} />
              </button>
            </GuideTarget>
          </div>
        </div>
      </div>
    </header>
  );
};
