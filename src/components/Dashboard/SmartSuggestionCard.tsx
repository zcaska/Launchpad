import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Sparkle as Sparkles,
  Check,
  ArrowClockwise as RotateCw,
  ArrowSquareOut as ExternalLink,
  Clock,
  Lightning as Zap,
  Globe,
  Lightbulb,
  EnvelopeSimple as Mail,
  Coffee,
  Compass,
  X,
  Bank,
  ChartLineUp,
  Article,
  GraduationCap,
  Scales,
  BookOpenText,
  Brain,
  Headphones,
  Code,
  Star
} from '@phosphor-icons/react';
import { RecommendationCandidate } from '../../types';
import { getFaviconUrl } from '../../utils/favicon';
import { fadeScaleVariants } from '../../utils/motion';
import { SourceFeedbackControls } from './ReadingLibrary';
import type { SourceFeedbackReason } from '../../utils/sourceFeedback';

export function getSuggestionHabitIcon(cand: Pick<RecommendationCandidate, 'title' | 'category' | 'tags'>) {
  const text = (cand.title + ' ' + (cand.category || '') + ' ' + (cand.tags || []).join(' ')).toLowerCase();
  if (cand.category === 'Finance' || text.includes('finance') || text.includes('investing') || text.includes('markets')) {
    return <Bank className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />;
  }
  if (cand.category === 'Economics' || text.includes('economics') || text.includes('trade')) {
    return <ChartLineUp className="w-5 h-5 text-teal-600 dark:text-teal-400" />;
  }
  if (cand.category === 'Journalism' || text.includes('journalism') || text.includes('investigative') || text.includes('news')) {
    return <Article className="w-5 h-5 text-blue-600 dark:text-blue-400" />;
  }
  if (cand.category === 'Academia' || text.includes('courseware') || text.includes('lecture') || text.includes('university')) {
    return <GraduationCap className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />;
  }
  if (cand.category === 'Philosophy' || text.includes('philosophy') || text.includes('ethics') || text.includes('rationality')) {
    return <Scales className="w-5 h-5 text-purple-600 dark:text-purple-400" />;
  }
  if (cand.category === 'Literature' || text.includes('book') || text.includes('reading') || text.includes('literature') || text.includes('poetry')) {
    return <BookOpenText className="w-5 h-5 text-amber-600 dark:text-amber-400" />;
  }
  if (cand.category === 'Psychology' || text.includes('psychology') || text.includes('neuroscience') || text.includes('brain') || text.includes('behavior')) {
    return <Brain className="w-5 h-5 text-rose-600 dark:text-rose-400" />;
  }
  if (cand.category === 'Focus' && (text.includes('audio') || text.includes('sound') || text.includes('lofi') || text.includes('noise'))) {
    return <Headphones className="w-5 h-5 text-amber-500" />;
  }
  if (cand.category === 'Technology' || cand.category === 'Engineering' || text.includes('code') || text.includes('tech')) {
    return <Code className="w-5 h-5 text-slate-600 dark:text-slate-400" />;
  }
  if (text.includes('mail') || text.includes('inbox')) return <Mail className="w-5 h-5 text-sky-600 dark:text-sky-400" />;
  if (text.includes('posture') || text.includes('hydrate') || text.includes('breath') || text.includes('coffee') || text.includes('water')) {
    return <Coffee className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />;
  }
  if (text.includes('walk') || text.includes('outside') || text.includes('optic flow')) {
    return <Compass className="w-5 h-5 text-teal-600 dark:text-teal-400" />;
  }
  return <Sparkles className="w-5 h-5 text-amber-500" />;
}

export const SuggestionIcon: React.FC<{
  candidate: Pick<RecommendationCandidate, 'title' | 'category' | 'tags' | 'url' | 'kind'>;
  className?: string;
}> = ({ candidate, className = 'w-8 h-8 md:w-10 md:h-10' }) => {
  const isHabit = candidate.kind === 'habit' || !candidate.url;
  const faviconUrl = candidate.url ? getFaviconUrl(candidate.url, 32) : null;
  return (
    <div className={`flex rounded-xl bg-serene-surfaceAlt-light dark:bg-serene-surfaceAlt-dark border border-serene-border-light/60 dark:border-serene-border-dark items-center justify-center shrink-0 overflow-hidden shadow-2xs ${className}`}>
      {isHabit ? (
        getSuggestionHabitIcon(candidate)
      ) : faviconUrl ? (
        <img
          src={faviconUrl}
          alt=""
          className="w-5 h-5 object-contain"
          onError={(e) => {
            (e.currentTarget as HTMLElement).style.display = 'none';
          }}
        />
      ) : (
        <Globe className="w-5 h-5 text-serene-text-muted" />
      )}
    </div>
  );
};

interface SmartSuggestionCardProps {
  candidate: RecommendationCandidate | null;
  compact?: boolean;
  onApprove: (candidate: RecommendationCandidate) => void;
  onReject: (candidate: RecommendationCandidate) => void;
  onNext?: () => void;
  onComplete?: (candidate: RecommendationCandidate) => void;
  isStarred?: boolean;
  onToggleStar?: (candidate: RecommendationCandidate) => void;
  onSourceFeedback?: (candidate: RecommendationCandidate, reason: SourceFeedbackReason) => void;
  onFetchAiIdea?: () => void;
  isOpenRouterEnabled?: boolean;
  isAiLoading?: boolean;
  approvalsCount?: number;
  rejectionsCount?: number;
}

function ReadingSourceCard({ candidate, onApprove, onReject, onNext, onToggleStar, onSourceFeedback, isStarred, compact }: SmartSuggestionCardProps & { candidate: RecommendationCandidate }) {
  return (
    <section className={compact ? 'light-read light-read-small' : 'light-read'} aria-label="Suggested reading source">
      <div className="flex items-center gap-2 text-xs text-serene-text-secondary dark:text-serene-text-darkSecondary">
        <Clock size={16} aria-hidden="true" />
        <span title="Estimated reading time per visit">~{candidate.durationEstimateMinutes} min</span>
        <span aria-hidden="true">·</span>
        <span>{candidate.category}</span>
        {onToggleStar && (
          <button type="button" className="ml-auto grid place-items-center w-10 h-10 rounded-lg hover:bg-amber-500/10"
            aria-pressed={!!isStarred} aria-label={isStarred ? 'Unsave source' : 'Save source'}
            onClick={() => onToggleStar(candidate)}>
            <Star size={19} weight={isStarred ? 'fill' : 'regular'} className={isStarred ? 'text-amber-500' : ''} />
          </button>
        )}
      </div>
      <div aria-live="polite">
        <h4>{candidate.title}</h4>
        {candidate.description && <p>{candidate.description}</p>}
      </div>
      <button type="button" className="light-read-action" onClick={() => onApprove(candidate)}>
        Open source <ExternalLink size={16} aria-hidden="true" />
      </button>
      <div className="flex items-center justify-between gap-2 text-sm">
        <button type="button" onClick={() => onReject(candidate)} className="min-h-11 text-serene-text-muted hover:underline">Less like this</button>
        {onNext && <button type="button" onClick={onNext} className="flex items-center gap-1.5 min-h-11 font-medium">
          <RotateCw size={15} aria-hidden="true" /> Next
        </button>}
      </div>
      {onSourceFeedback && <SourceFeedbackControls source={candidate} onFeedback={onSourceFeedback} />}
    </section>
  );
}

export const SmartSuggestionCard: React.FC<SmartSuggestionCardProps> = ({
  candidate,
  compact = false,
  onApprove,
  onReject,
  onNext,
  onComplete,
  isStarred = false,
  onToggleStar,
  onSourceFeedback,
  onFetchAiIdea,
  isOpenRouterEnabled = false,
  isAiLoading = false,
}) => {
  const [isApproving, setIsApproving] = useState(false);

  if (!candidate) {
    return (
      <div className="p-6 rounded-2xl bg-white dark:bg-serene-surface-dark border border-serene-border-light dark:border-serene-border-dark text-center space-y-3">
        <Sparkles className="w-8 h-8 mx-auto text-amber-500" />
        <h3 className="text-[1.375rem] md:text-sm font-bold text-serene-text-primary dark:text-serene-text-darkPrimary">
          No reading suggestions available.
        </h3>
        <p className="text-xs text-serene-text-muted max-w-md mx-auto">
          Browse sources to restore hidden or marked sources, or try the other reading length.
        </p>
      </div>
    );
  }

  if (candidate.readingMode) {
    return <ReadingSourceCard key={candidate.id} candidate={candidate} compact={compact} onApprove={onApprove}
      onNext={onNext} onReject={onReject} onToggleStar={onToggleStar} onSourceFeedback={onSourceFeedback} isStarred={isStarred} />;
  }

  const isHabit = candidate.kind === 'habit' || !candidate.url;
  const handleApproveClick = () => {
    setIsApproving(true);
    onApprove(candidate);
    setTimeout(() => setIsApproving(false), 500);
  };

  const handleRejectClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    onReject(candidate);
  };

  return (
      <div className="@container relative animate-fadeIn">
      {!compact && (
        <div className="flex flex-col @sm:flex-row @sm:items-center justify-between gap-2.5 mb-3.5">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="p-1 rounded-lg bg-serene-primary-soft dark:bg-serene-primary/20 text-serene-primary dark:text-serene-primary-dark shrink-0">
              <Lightbulb className="w-4 h-4" />
            </span>
            <span className="text-sm font-semibold md:text-xs md:uppercase md:tracking-wider text-serene-primary dark:text-serene-primary-dark">
              {isHabit ? 'Mindful focus habit' : 'Suggested focus'}
            </span>
          </div>
          <div className="flex items-center gap-1.5 text-xs font-semibold text-serene-text-secondary dark:text-serene-text-darkSecondary shrink-0">
            <Clock className="w-3.5 h-3.5 text-serene-text-muted" />
            <span>~{candidate.durationEstimateMinutes} min focus</span>
          </div>
        </div>
      )}
      <AnimatePresence mode="wait">
        <motion.div
          key={candidate.id}
          variants={fadeScaleVariants}
          initial="initial"
          animate="animate"
          exit="exit"
        >
          {/* Main Candidate Card Item */}
          <div
            className={`relative flex flex-col @lg:flex-row @lg:items-center justify-between gap-3.5 sm:gap-4 ${
              compact
                ? 'md:pr-10 md:min-h-[84px]'
                : 'md:p-4 md:pr-12 md:min-h-[100px] md:rounded-xl md:bg-white md:dark:bg-serene-surface-dark md:border md:border-serene-border-light md:dark:border-serene-border-dark md:shadow-subtle'
            }`}
          >
            <div className="flex items-start gap-3 min-w-0 flex-1 pr-9 md:pr-0">
              {/* Icon / Favicon */}
              <SuggestionIcon candidate={candidate} />

              <div className="min-w-0 flex-1">
                <h4 className={`${compact ? 'text-lg md:text-xl' : 'text-sm md:text-sm'} font-bold text-serene-text-primary dark:text-serene-text-darkPrimary leading-snug break-words`}>
                  {candidate.title}
                </h4>
                {candidate.description && (
                    <p className={`${compact ? 'text-base mt-1.5 md:line-clamp-3' : 'text-base md:text-xs mt-1 md:line-clamp-2'} text-serene-text-secondary dark:text-serene-text-darkSecondary leading-relaxed break-words`}>
                    {candidate.description}
                  </p>
                )}
              </div>
            </div>

            {/* Action Controls: Horizontal split bar on mobile, vertical stack on desktop */}
            <div className="flex items-stretch gap-2 shrink-0 pt-2.5 @lg:pt-0 border-t @lg:border-t-0 border-serene-border-light/50 dark:border-serene-border-dark/50">
              <div className={`flex-1 grid ${candidate.recurrence === 'one-time' && onComplete ? 'grid-cols-3' : 'grid-cols-2'} items-stretch rounded-xl overflow-hidden border border-serene-border-light dark:border-white/15 divide-x divide-serene-border-light dark:divide-white/15 shadow-sm md:flex md:flex-col md:gap-2 md:rounded-none md:overflow-visible md:border-0 md:divide-x-0 md:shadow-none @lg:min-w-[116px]`}>
                {/* Approve button */}
                <button
                  type="button"
                  onClick={handleApproveClick}
                  title={isHabit ? "I'll do this activity (Press 'Enter')" : "Open this resource (Press 'Enter')"}
                  className="min-h-[44px] md:min-h-0 w-full px-3 md:px-4 py-2 bg-serene-primary hover:bg-serene-primary-hover text-white text-xs font-semibold rounded-none md:rounded-xl md:shadow-sm md:hover:shadow transition-all flex items-center justify-center gap-1.5 text-center cursor-pointer"
                >
                  {isApproving ? (
                    <Check className="w-3.5 h-3.5 shrink-0" />
                  ) : isHabit ? (
                    <Check className="w-3.5 h-3.5 shrink-0 text-emerald-200" />
                  ) : (
                    <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                  )}
                  <span className="truncate">{isHabit ? 'Try this' : 'Open'}</span>
                </button>

                {candidate.recurrence === 'one-time' && onComplete && (
                  <button type="button" onClick={() => onComplete(candidate)}
                    className="min-h-11 px-3 py-2 text-xs font-semibold text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/10 rounded-xl">
                    Mark complete
                  </button>
                )}
                {/* Next button */}
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    if (onNext) {
                      onNext();
                    } else {
                      onReject(candidate);
                    }
                  }}
                  title="Shuffle next suggestion without penalty (Press 'R')"
                  className="min-h-[44px] md:min-h-0 w-full px-3 py-2 bg-serene-surfaceAlt-light dark:bg-serene-surfaceAlt-dark hover:bg-amber-500/10 hover:text-amber-600 dark:hover:text-amber-400 border-0 md:border md:border-serene-border-light md:dark:border-serene-border-dark text-xs font-semibold rounded-none md:rounded-xl transition-all flex items-center justify-center gap-1.5 text-center cursor-pointer"
                >
                  <RotateCw className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">Next</span>
                </button>
              </div>
            </div>

            <button
              type="button"
              onClick={handleRejectClick}
              title="Less like this"
              aria-label="Less like this"
              className={`absolute -top-1 -right-1 h-10 w-10 md:h-8 md:w-8 rounded-lg flex items-center justify-center text-serene-text-muted hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-colors cursor-pointer shrink-0 ${
                compact ? 'md:top-0 md:right-0' : 'md:top-2.5 md:right-2.5'
              }`}
            >
              <X className="w-4 h-4" />
            </button>

            {onToggleStar && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onToggleStar(candidate);
                }}
                title={isStarred ? 'Remove from starred sites' : 'Star this site'}
                aria-label={isStarred ? 'Remove from starred sites' : 'Star this site'}
                aria-pressed={isStarred}
                className={`hidden md:inline-flex absolute h-8 w-8 rounded-lg items-center justify-center transition-colors cursor-pointer shrink-0 ${
                  isStarred
                    ? 'text-amber-400 hover:bg-amber-500/10'
                    : 'text-stone-400 dark:text-stone-500 hover:text-amber-400 hover:bg-amber-500/10'
                } ${compact ? 'md:bottom-0 md:right-0' : 'md:bottom-2.5 md:right-2.5'}`}
              >
                <Star size={16} weight={isStarred ? 'fill' : 'regular'} aria-hidden="true" />
              </button>
            )}
          </div>
        </motion.div>
      </AnimatePresence>

      {/* AI Discovery fallback option */}
      {isOpenRouterEnabled && onFetchAiIdea && (
        <div className="mt-3 pt-2 border-t border-serene-border-light/40 dark:border-serene-border-dark/40 flex items-center justify-between text-[0.6875rem] text-serene-text-muted">
          <span>Want an AI-discovered web idea?</span>
          <button
            onClick={onFetchAiIdea}
            disabled={isAiLoading}
            className="text-serene-primary dark:text-serene-primary-dark hover:underline font-semibold flex items-center gap-1"
          >
            <Zap className="w-3 h-3 text-amber-500" />
            <span>{isAiLoading ? 'Discovering...' : 'Fetch AI Web Idea'}</span>
          </button>
        </div>
      )}
    </div>
  );
};
