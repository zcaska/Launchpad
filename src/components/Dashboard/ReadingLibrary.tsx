import { useMemo, useState } from 'react';
import { ArrowSquareOut, CaretDown, Books } from '@phosphor-icons/react';
import type { ReadingMode, RecommendationCandidate } from '../../types';

export function ReadingSwitch({ mode, onChange }: { mode: ReadingMode; onChange: (mode: ReadingMode) => void }) {
  return (
    <div className="reading-switch" role="group" aria-label="Reading length">
      <button type="button" aria-pressed={mode === 'light'} onClick={() => onChange('light')}>Light reading</button>
      <button type="button" aria-pressed={mode === 'long'} onClick={() => onChange('long')}>Long form</button>
    </div>
  );
}

export function ReadingDirectory({ sources, open, onToggle, onOpen }: {
  sources: RecommendationCandidate[];
  open: boolean;
  onToggle: () => void;
  onOpen: (source: RecommendationCandidate) => void;
}) {
  const [query, setQuery] = useState('');
  const [topic, setTopic] = useState('');
  const sorted = useMemo(() => [...sources].sort((a, b) => a.title.localeCompare(b.title)), [sources]);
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
        <Books size={18} /> {open ? 'Back to suggestion' : `Browse ${sources.length} sources`}
        <CaretDown className="ml-auto" />
      </button>
      {open && <>
      <div className="reading-filters">
        <input type="search" aria-label="Find a source" value={query} placeholder="Search sources"
          onChange={event => setQuery(event.target.value)} />
        <select aria-label="Filter sources by topic" value={topic} onChange={event => setTopic(event.target.value)}>
          <option value="">All topics ({sources.length})</option>
          {[...topics.keys()].sort().map(value => <option key={value} value={value}>{value} ({topics.get(value)})</option>)}
        </select>
      </div>
      {(query || topic) && <p role="status" className="text-xs py-1">{matches.length ? `${matches.length} of ${sources.length} sources` : 'No matches. Try another topic or search term.'}</p>}
      <ul aria-label="Reading sources" key={JSON.stringify([topic, needle])}>
        {matches.map(item => (
          <li key={item.id}>
            <button type="button" onClick={() => onOpen(item)}>
              <span>{item.title} <ArrowSquareOut size={14} /></span>
              <small>{item.category} · ~{item.durationEstimateMinutes} min</small>
            </button>
          </li>
        ))}
      </ul>
      </>}
    </div>
  );
}
