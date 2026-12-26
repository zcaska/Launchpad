import { useMemo, useState } from 'react';
import { ArrowSquareOut, CaretDown, Books } from '@phosphor-icons/react';
import type { ReadingMode, RecommendationCandidate } from '../../types';
import { availableReadingSources, type SourceFeedback, type SourceFeedbackReason } from '../../utils/sourceFeedback';

export function SourceFeedbackControls({ source, onFeedback }: {
  source: RecommendationCandidate;
  onFeedback: (source: RecommendationCandidate, reason: SourceFeedbackReason) => void;
}) {
  return <details className="source-feedback-controls">
    <summary>Source options<span className="sr-only"> for {source.title}</span></summary>
    <div role="group" aria-label={`Options for ${source.title}`}>
      <button type="button" onClick={() => onFeedback(source, 'hidden')}>Hide source</button>
      <button type="button" onClick={() => onFeedback(source, 'broken')}>Mark broken</button>
      <button type="button" onClick={() => onFeedback(source, 'paywalled')}>Mark paywalled</button>
    </div>
    <p>Removes this source from suggestions on this device. Restore it in Browse sources. Nothing is reported to the publisher.</p>
  </details>;
}

export function ReadingSwitch({ mode, onChange }: { mode: ReadingMode; onChange: (mode: ReadingMode) => void }) {
  return (
    <div className="reading-switch" role="group" aria-label="Reading length">
      <button type="button" aria-pressed={mode === 'light'} onClick={() => onChange('light')}>Light reading</button>
      <button type="button" aria-pressed={mode === 'long'} onClick={() => onChange('long')}>Long form</button>
    </div>
  );
}

export function ReadingDirectory({ sources, open, onToggle, onOpen, feedback = [], onFeedback, onRestore, persistenceError = false }: {
  sources: RecommendationCandidate[];
  open: boolean;
  onToggle: () => void;
  onOpen: (source: RecommendationCandidate) => void;
  feedback?: SourceFeedback[];
  onFeedback?: (source: RecommendationCandidate, reason: SourceFeedbackReason) => void;
  onRestore?: (key: string) => void;
  persistenceError?: boolean;
}) {
  const [query, setQuery] = useState('');
  const [topic, setTopic] = useState('');
  const sorted = useMemo(() => availableReadingSources(sources, feedback).sort((a, b) => a.title.localeCompare(b.title)), [sources, feedback]);
  const topics = new Map<string, number>();
  for (const item of sorted) {
    if (item.category) topics.set(item.category, (topics.get(item.category) ?? 0) + 1);
  }
  const needle = query.trim().toLowerCase();
  const matches = sorted.filter(item =>
    (!topic || item.category === topic) &&
    [item.title, item.category, item.description, item.url, ...item.tags].join(' ').toLowerCase().includes(needle));

  return (
    <div className="reading-directory">
      <button type="button" className="reading-toggle" aria-expanded={open} onClick={onToggle}>
        <Books size={18} /> {open ? 'Back to suggestion' : `Browse sources (${sorted.length})`}
        <CaretDown className="ml-auto" />
      </button>
      {open && <>
      {persistenceError && <p role="alert" className="source-feedback-message">This change works for this visit, but could not be saved on this device.</p>}
      {onRestore && <details className="source-feedback-manager">
        <summary>Hidden &amp; marked sources ({feedback.length})</summary>
        <p>Private to this device, across both reading modes. Hidden, broken and paywalled sources stay out of suggestions until you restore them.</p>
        {!feedback.length && <p>No sources hidden or marked.</p>}
        <ul aria-label="Hidden and marked sources">
          {feedback.map(item => <li key={item.key}>
            <span>{item.title}<small>{item.reason === 'hidden' ? 'Hidden' : item.reason === 'broken' ? 'Marked broken' : 'Marked paywalled'}</small></span>
            <button type="button" onClick={() => onRestore(item.key)} aria-label={`Restore ${item.title}`}>Restore</button>
          </li>)}
        </ul>
      </details>}
      <div className="reading-filters">
        <input type="search" aria-label="Find a source" value={query} placeholder="Search sources"
          onChange={event => setQuery(event.target.value)} />
        <select aria-label="Filter sources by topic" value={topic} onChange={event => setTopic(event.target.value)}>
          <option value="">All topics ({sorted.length})</option>
          {[...topics.keys()].sort().map(value => <option key={value} value={value}>{value} ({topics.get(value)})</option>)}
        </select>
      </div>
      {(query || topic) && <p role="status" className="text-xs py-1">{matches.length ? `${matches.length} of ${sorted.length} sources` : 'No matches. Try another topic or search term.'}</p>}
      {!sorted.length && <p role="status" className="source-feedback-message">All sources in this reading mode are hidden or marked. Restore a source above to see suggestions again.</p>}
      <ul aria-label="Reading sources" key={JSON.stringify([topic, needle])}>
        {matches.map(item => (
          <li key={item.id}>
            <button type="button" onClick={() => onOpen(item)}>
              <span>{item.title} <ArrowSquareOut size={14} /></span>
              <small>{item.category} · ~{item.durationEstimateMinutes} min</small>
            </button>
            {onFeedback && <SourceFeedbackControls source={item} onFeedback={onFeedback} />}
          </li>
        ))}
      </ul>
      </>}
    </div>
  );
}
