import React from 'react';
import { FileText, X } from '@phosphor-icons/react';

interface QuickNotesWidgetProps {
  scratchpadText: string;
  onUpdateScratchpad: (text: string) => void;
  onClose: () => void;
}

export const QuickNotesWidget: React.FC<QuickNotesWidgetProps> = ({
  scratchpadText,
  onUpdateScratchpad,
  onClose,
}) => (
  <div className="lp-notebook flex flex-col h-full bg-white dark:bg-serene-surface-dark border border-serene-border-light dark:border-serene-border-dark rounded-2xl shadow-card overflow-hidden">
    <div className="p-4 border-b border-serene-border-light dark:border-serene-border-dark flex items-center justify-between bg-serene-surfaceAlt-light/50 dark:bg-serene-surfaceAlt-dark/50">
      <div className="flex items-center gap-2">
        <div className="p-1.5 rounded-lg bg-serene-primary-soft dark:bg-serene-primary/20 text-serene-primary dark:text-serene-primary-dark">
          <FileText className="w-4 h-4" aria-hidden="true" />
        </div>
        <div>
          <h3 className="text-lg font-semibold text-serene-text-primary dark:text-serene-text-darkPrimary">Scratchpad</h3>
          <span className="text-xs text-serene-text-muted dark:text-serene-text-darkMuted">{scratchpadText.length} characters</span>
        </div>
      </div>
      <button
        type="button"
        onClick={onClose}
        aria-label="Close scratchpad"
        title="Close scratchpad"
        className="p-2 rounded-md text-serene-text-muted hover:text-serene-text-primary dark:hover:text-serene-text-darkPrimary hover:bg-black/5 dark:hover:bg-white/10"
      >
        <X className="w-5 h-5" aria-hidden="true" />
      </button>
    </div>
    <div className="flex-1 p-4 overflow-y-auto min-h-0 flex flex-col">
      <textarea
        aria-label="Scratchpad"
        value={scratchpadText}
        onChange={(e) => onUpdateScratchpad(e.target.value)}
        placeholder="Jot down an idea, a link or a reminder?"
        className="w-full flex-1 min-h-[220px] text-xs bg-serene-surfaceAlt-light dark:bg-serene-surfaceAlt-dark p-3 rounded-xl border border-serene-border-light dark:border-serene-border-dark text-serene-text-primary dark:text-serene-text-darkPrimary placeholder:text-serene-text-muted focus:outline-none focus:ring-1 focus:ring-serene-primary font-mono leading-relaxed resize-none"
      />
    </div>
  </div>
);
