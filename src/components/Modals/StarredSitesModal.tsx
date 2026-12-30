import React, { useEffect, useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Star,
  X,
  ArrowSquareOut as ExternalLink,
  Plus,
  Clock,
  Tag,
  SquaresFour,
} from '@phosphor-icons/react';
import type { StarredSuggestion } from '../../types';
import { isSafeUrl } from '../../utils/textFormatting';
import { SuggestionIcon } from '../Dashboard/SmartSuggestionCard';

interface StarredSitesModalProps {
  isOpen: boolean;
  items: StarredSuggestion[];
  onClose: () => void;
  onUnstar: (id: string) => void;
  onFollowUp?: (item: StarredSuggestion) => void;
}

export const StarredSitesModal: React.FC<StarredSitesModalProps> = React.memo(({
  isOpen,
  items,
  onClose,
  onUnstar,
  onFollowUp,
}) => {
  const [selectedGenre, setSelectedGenre] = useState<string>('All');
  const [selectedTag, setSelectedTag] = useState<string>('All');

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !document.querySelector('dialog[open]')) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  const genres = useMemo(() => {
    const counts = new Map<string, number>();
    for (const item of items) {
      const genre = item.category?.trim() || 'General';
      counts.set(genre, (counts.get(genre) ?? 0) + 1);
    }
    return [...counts.entries()].sort((a, b) => a[0].localeCompare(b[0]));
  }, [items]);

  // Reset active genre/tag filter if the last matching item is unstarred
  useEffect(() => {
    if (selectedGenre !== 'All' && !genres.some(([g]) => g === selectedGenre)) {
      setSelectedGenre('All');
    }
  }, [genres, selectedGenre]);

  const genreScopedItems = useMemo(() => {
    if (selectedGenre === 'All') return items;
    return items.filter((item) => (item.category?.trim() || 'General') === selectedGenre);
  }, [items, selectedGenre]);

  const tags = useMemo(() => {
    const counts = new Map<string, number>();
    for (const item of genreScopedItems) {
      for (const tag of item.tags) {
        const clean = tag.trim();
        if (clean) counts.set(clean, (counts.get(clean) ?? 0) + 1);
      }
    }
    return [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  }, [genreScopedItems]);

  useEffect(() => {
    if (selectedTag !== 'All' && !tags.some(([t]) => t === selectedTag)) {
      setSelectedTag('All');
    }
  }, [tags, selectedTag]);

  const filteredItems = useMemo(() => {
    if (selectedTag === 'All') return genreScopedItems;
    return genreScopedItems.filter((item) => item.tags.some((t) => t.trim() === selectedTag));
  }, [genreScopedItems, selectedTag]);

  const groupedByGenre = useMemo(() => {
    const map = new Map<string, StarredSuggestion[]>();
    for (const item of filteredItems) {
      const genre = item.category?.trim() || 'General';
      const bucket = map.get(genre);
      if (bucket) bucket.push(item);
      else map.set(genre, [item]);
    }
    return [...map.entries()].sort((a, b) => a[0].localeCompare(b[0]));
  }, [filteredItems]);

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-[100] hidden md:flex items-center justify-center p-6">
          <motion.div
            className="fixed inset-0 bg-black/50"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
          />
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-labelledby="starred-sites-title"
            initial={{ opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.96 }}
            className="preferences-directory relative w-full max-w-3xl max-h-[82vh] flex flex-col bg-white dark:bg-serene-surface-dark border border-serene-border-light dark:border-serene-border-dark rounded-2xl shadow-modal overflow-hidden z-[101]"
          >
            {/* Header */}
            <div className="flex items-center justify-between gap-4 px-6 py-4 border-b border-serene-border-light/70 dark:border-serene-border-dark/70 shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="p-2 rounded-xl bg-amber-500/10 text-amber-400 shrink-0">
                  <Star size={18} weight="fill" aria-hidden="true" />
                </div>
                <div className="min-w-0">
                  <h2
                    id="starred-sites-title"
                    className="text-base font-bold text-serene-text-primary dark:text-serene-text-darkPrimary flex items-center gap-2"
                  >
                    <span>Starred Sites Collection</span>
                    <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-serene-surfaceAlt-light dark:bg-serene-surfaceAlt-dark text-serene-text-secondary dark:text-serene-text-darkSecondary tabular-nums">
                      {items.length}
                    </span>
                  </h2>
                  <p className="text-xs text-serene-text-muted dark:text-serene-text-darkMuted">
                    Saved smart suggestions organised by genre and tags for easy follow-up
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close starred sites"
                className="p-2 rounded-xl text-serene-text-muted hover:text-serene-text-primary dark:hover:text-serene-text-darkPrimary hover:bg-black/5 dark:hover:bg-white/10 transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Filters (Genres & Tags) */}
            {items.length > 0 && (
              <div className="px-6 py-3.5 border-b border-serene-border-light/50 dark:border-serene-border-dark/50 space-y-2.5 bg-stone-50/60 dark:bg-white/[0.02] shrink-0">
                {/* Genre tabs */}
                <div className="flex items-center gap-1.5 flex-wrap" role="tablist" aria-label="Filter by genre">
                  <span className="inline-flex items-center gap-1 text-[0.6875rem] font-semibold uppercase tracking-wider text-serene-text-muted mr-1">
                    <SquaresFour size={13} aria-hidden="true" />
                    Genre
                  </span>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={selectedGenre === 'All'}
                    onClick={() => setSelectedGenre('All')}
                    className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                      selectedGenre === 'All'
                        ? 'bg-serene-primary text-white shadow-2xs'
                        : 'bg-white dark:bg-serene-surfaceAlt-dark text-serene-text-secondary dark:text-serene-text-darkSecondary border border-serene-border-light dark:border-serene-border-dark hover:border-serene-primary/50'
                    }`}
                  >
                    All ({items.length})
                  </button>
                  {genres.map(([genre, count]) => (
                    <button
                      key={genre}
                      type="button"
                      role="tab"
                      aria-selected={selectedGenre === genre}
                      onClick={() => setSelectedGenre(genre)}
                      className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                        selectedGenre === genre
                          ? 'bg-serene-primary text-white shadow-2xs'
                          : 'bg-white dark:bg-serene-surfaceAlt-dark text-serene-text-secondary dark:text-serene-text-darkSecondary border border-serene-border-light dark:border-serene-border-dark hover:border-serene-primary/50'
                      }`}
                    >
                      {genre} ({count})
                    </button>
                  ))}
                </div>

                {/* Tag pills */}
                {tags.length > 0 && (
                  <div className="flex items-center gap-1.5 flex-wrap" aria-label="Filter by tag">
                    <span className="inline-flex items-center gap-1 text-[0.6875rem] font-semibold uppercase tracking-wider text-serene-text-muted mr-1">
                      <Tag size={13} aria-hidden="true" />
                      Tags
                    </span>
                    <button
                      type="button"
                      onClick={() => setSelectedTag('All')}
                      className={`px-2 py-0.5 rounded-full text-[0.6875rem] font-medium transition-colors cursor-pointer ${
                        selectedTag === 'All'
                          ? 'bg-amber-500/20 text-amber-700 dark:text-amber-300 border border-amber-500/40'
                          : 'bg-serene-surfaceAlt-light dark:bg-serene-surfaceAlt-dark text-serene-text-muted hover:text-serene-text-primary dark:hover:text-serene-text-darkPrimary border border-transparent'
                      }`}
                    >
                      All tags
                    </button>
                    {tags.map(([tag, count]) => (
                      <button
                        key={tag}
                        type="button"
                        onClick={() => setSelectedTag((prev) => (prev === tag ? 'All' : tag))}
                        className={`px-2 py-0.5 rounded-full text-[0.6875rem] font-medium transition-colors cursor-pointer ${
                          selectedTag === tag
                            ? 'bg-amber-500/20 text-amber-700 dark:text-amber-300 border border-amber-500/40'
                            : 'bg-serene-surfaceAlt-light dark:bg-serene-surfaceAlt-dark text-serene-text-muted hover:text-serene-text-primary dark:hover:text-serene-text-darkPrimary border border-serene-border-light/60 dark:border-serene-border-dark/60'
                        }`}
                      >
                        #{tag} · {count}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Content */}
            <div className="flex-1 overflow-y-auto px-6 py-4 space-y-5">
              {items.length === 0 ? (
                <div className="py-14 text-center rounded-2xl border border-dashed border-serene-border-light dark:border-serene-border-dark">
                  <Star size={32} weight="regular" className="mx-auto text-stone-400 dark:text-stone-500 mb-3" />
                  <h3 className="text-sm font-bold text-serene-text-primary dark:text-serene-text-darkPrimary">
                    No starred sites yet
                  </h3>
                  <p className="text-xs text-serene-text-muted dark:text-serene-text-darkMuted mt-1 max-w-sm mx-auto">
                    Click the star in the bottom-right corner of any smart suggestion to save it here, grouped by genre and tags.
                  </p>
                </div>
              ) : groupedByGenre.length === 0 ? (
                <div className="py-12 text-center rounded-2xl border border-dashed border-serene-border-light dark:border-serene-border-dark">
                  <p className="text-sm font-medium text-serene-text-secondary dark:text-serene-text-darkSecondary">
                    No starred sites match the selected genre and tag filter.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedGenre('All');
                      setSelectedTag('All');
                    }}
                    className="mt-3 px-3 py-1.5 rounded-lg text-xs font-semibold bg-serene-primary text-white hover:bg-serene-primary-hover cursor-pointer"
                  >
                    Reset filters
                  </button>
                </div>
              ) : (
                groupedByGenre.map(([genre, genreItems]) => (
                  <section key={genre} className="space-y-2.5">
                    <div className="flex items-center justify-between">
                      <h3 className="text-xs font-bold uppercase tracking-wider text-serene-text-secondary dark:text-serene-text-darkSecondary flex items-center gap-2">
                        <span>{genre}</span>
                        <span className="text-[0.6875rem] font-semibold px-1.5 py-0.5 rounded bg-serene-surfaceAlt-light dark:bg-serene-surfaceAlt-dark text-serene-text-muted tabular-nums">
                          {genreItems.length}
                        </span>
                      </h3>
                    </div>

                    <div className="grid grid-cols-1 gap-2.5">
                      {genreItems.map((item) => {
                        const safeHref = item.url && isSafeUrl(item.url) ? item.url : null;
                        return (
                          <div
                            key={item.id}
                            className="flex items-start justify-between gap-4 p-3.5 rounded-xl border border-serene-border-light dark:border-serene-border-dark bg-stone-50/50 dark:bg-white/[0.02] hover:border-serene-primary/40 transition-colors"
                          >
                            <div className="flex items-start gap-3 min-w-0 flex-1">
                              <SuggestionIcon candidate={item} className="w-10 h-10" />
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center gap-2 flex-wrap">
                                  {safeHref ? (
                                    <a
                                      href={safeHref}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="text-sm font-bold text-serene-text-primary dark:text-serene-text-darkPrimary hover:text-serene-primary dark:hover:text-serene-primary-dark transition-colors inline-flex items-center gap-1.5"
                                    >
                                      <span>{item.title}</span>
                                      <ExternalLink size={13} className="shrink-0 opacity-70" aria-hidden="true" />
                                    </a>
                                  ) : (
                                    <span className="text-sm font-bold text-serene-text-primary dark:text-serene-text-darkPrimary">
                                      {item.title}
                                    </span>
                                  )}
                                  <span className="inline-flex items-center gap-1 text-[0.6875rem] font-medium text-serene-text-muted tabular-nums">
                                    <Clock size={12} aria-hidden="true" />
                                    ~{item.durationEstimateMinutes}m
                                  </span>
                                </div>

                                {item.description && (
                                  <p className="text-xs text-serene-text-secondary dark:text-serene-text-darkSecondary mt-1 leading-relaxed">
                                    {item.description}
                                  </p>
                                )}

                                {item.tags.length > 0 && (
                                  <div className="flex items-center gap-1.5 flex-wrap mt-2">
                                    {item.tags.map((tag) => (
                                      <button
                                        key={tag}
                                        type="button"
                                        onClick={() => setSelectedTag((prev) => (prev === tag ? 'All' : tag))}
                                        className={`px-2 py-0.5 rounded-full text-[0.6875rem] font-medium transition-colors cursor-pointer ${
                                          selectedTag === tag
                                            ? 'bg-amber-500/20 text-amber-700 dark:text-amber-300'
                                            : 'bg-serene-surfaceAlt-light dark:bg-serene-surfaceAlt-dark text-serene-text-muted hover:text-serene-text-primary dark:hover:text-serene-text-darkPrimary'
                                        }`}
                                      >
                                        #{tag}
                                      </button>
                                    ))}
                                  </div>
                                )}
                              </div>
                            </div>

                            <div className="flex items-center gap-1.5 shrink-0">
                              {onFollowUp && (
                                <button
                                  type="button"
                                  onClick={() => onFollowUp(item)}
                                  title="Add as a task for today"
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-serene-primary/10 hover:bg-serene-primary text-serene-primary dark:text-serene-primary-dark hover:text-white transition-colors cursor-pointer"
                                >
                                  <Plus size={13} weight="bold" aria-hidden="true" />
                                  <span>Follow up</span>
                                </button>
                              )}
                              {safeHref && (
                                <a
                                  href={safeHref}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  title="Open site"
                                  aria-label={`Open ${item.title}`}
                                  className="h-8 w-8 rounded-lg inline-flex items-center justify-center text-serene-text-muted hover:text-serene-primary dark:hover:text-serene-primary-dark hover:bg-black/5 dark:hover:bg-white/10 transition-colors"
                                >
                                  <ExternalLink size={15} aria-hidden="true" />
                                </a>
                              )}
                              <button
                                type="button"
                                onClick={() => onUnstar(item.id)}
                                title="Remove from starred sites"
                                aria-label={`Unstar ${item.title}`}
                                className="h-8 w-8 rounded-lg inline-flex items-center justify-center text-amber-400 hover:bg-amber-500/10 transition-colors cursor-pointer"
                              >
                                <Star size={16} weight="fill" aria-hidden="true" />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </section>
                ))
              )}
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
});
