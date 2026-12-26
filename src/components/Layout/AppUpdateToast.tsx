import React from 'react';
import { ArrowsClockwise, X } from '@phosphor-icons/react';

export interface AppUpdateToastProps {
  onUpdate: () => void;
  onDismiss: () => void;
}

export const AppUpdateToast: React.FC<AppUpdateToastProps> = ({
  onUpdate,
  onDismiss,
}) => {
  return (
    <div
      role="status"
      aria-live="polite"
      className="flex max-w-[calc(100vw-2rem)] items-center gap-2 rounded-2xl border border-serene-primary/40 bg-white py-1 pl-4 pr-1 text-sm shadow-lg dark:border-serene-primary-dark/40 dark:bg-serene-surface-dark"
    >
      <span className="font-medium text-serene-text-primary dark:text-serene-text-darkPrimary">
        Update available
      </span>
      <button
        type="button"
        onClick={onUpdate}
        className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-serene-primary px-3 py-1.5 text-sm font-semibold text-white transition-colors hover:bg-serene-primary-hover focus:outline-hidden focus:ring-2 focus:ring-serene-primary/40 cursor-pointer"
      >
        <ArrowsClockwise className="h-3.5 w-3.5" aria-hidden="true" />
        <span>Update</span>
      </button>
      <button
        type="button"
        onClick={onDismiss}
        aria-label="Dismiss update notification"
        className="grid size-10 place-items-center rounded-xl text-serene-text-secondary hover:bg-black/5 dark:text-serene-text-darkSecondary dark:hover:bg-white/10 cursor-pointer"
      >
        <X size={16} aria-hidden="true" />
      </button>
    </div>
  );
};
