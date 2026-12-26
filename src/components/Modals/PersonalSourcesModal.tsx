import { useEffect, useId, useMemo, useRef, useState, type FormEvent } from 'react';
import { createPortal } from 'react-dom';
import { FaviconImage } from '../Common/FaviconImage';
import { ArrowSquareOut, PencilSimple, Plus, Trash, X } from '@phosphor-icons/react';
import type { PersonalSource } from '../../types';
import { normalizePersonalSource } from '../../utils/personalSources';
import { sourceUrlKey } from '../../utils/sourceFeedback';

interface PersonalSourcesModalProps {
  sources: PersonalSource[];
  onSave: (source: PersonalSource) => void;
  onDelete: (id: string) => void;
  onClose: () => void;
}

const fieldClass = 'w-full rounded-xl border border-serene-border-light bg-serene-surfaceAlt-light px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-serene-primary/40 dark:border-serene-border-dark dark:bg-serene-surfaceAlt-dark';
const blank = { title: '', url: '', description: '', category: '', tags: '', duration: '10' };

export function PersonalSourcesModal({ sources, onSave, onDelete, onClose }: PersonalSourcesModalProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const headingId = useId();
  const fieldId = useId();
  const [draft, setDraft] = useState(blank);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');
  const [tag, setTag] = useState('');
  const [sort, setSort] = useState('title');
  const [groupByTags, setGroupByTags] = useState(true);
  const [pendingDelete, setPendingDelete] = useState<string | null>(null);
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    const element = dialog.current;
    element?.showModal();
    return () => { element?.close(); previous?.focus(); };
  }, []);
  const tags = useMemo(() => [...new Set(sources.flatMap(source => source.tags))].sort((a, b) => a.localeCompare(b)), [sources]);
  const filtered = useMemo(() => sources.filter(source => {
    const text = [source.title, source.url, source.description, source.category, ...source.tags].join(' ').toLowerCase();
    return text.includes(query.trim().toLowerCase()) && (!tag || source.tags.includes(tag));
  }).sort((a, b) => sort === 'duration' ? a.durationEstimateMinutes - b.durationEstimateMinutes || a.title.localeCompare(b.title) : sort === 'category' ? (a.category || '').localeCompare(b.category || '') || a.title.localeCompare(b.title) : a.title.localeCompare(b.title)), [sources, query, tag, sort]);
  const groups = useMemo(() => {
    if (!groupByTags) return [['', filtered] as const];
    const result = new Map<string, PersonalSource[]>();
    filtered.forEach(source => (source.tags.length ? source.tags : ['Untagged']).forEach(label => result.set(label, [...(result.get(label) || []), source])));
    return [...result.entries()].sort(([a], [b]) => a.localeCompare(b));
  }, [filtered, groupByTags]);
  const reset = () => { setDraft(blank); setEditingId(null); setShowForm(false); setError(''); };
  const edit = (source: PersonalSource) => {
    setEditingId(source.id);
    setDraft({ title: source.title, url: source.url, description: source.description || '', category: source.category || '', tags: source.tags.join(', '), duration: String(source.durationEstimateMinutes) });
    setError(''); setShowForm(true);
  };
  const save = (event: FormEvent) => {
    event.preventDefault();
    const minutes = Number(draft.duration);
    if (!Number.isFinite(minutes) || minutes < 1 || minutes > 240) { setError('Enter a duration from 1 to 240 minutes.'); return; }
    const source = normalizePersonalSource({ id: editingId || `personal-${crypto.randomUUID()}`, title: draft.title, url: draft.url, description: draft.description, category: draft.category, tags: draft.tags.split(','), durationEstimateMinutes: Number(draft.duration) });
    if (!source) { setError('Enter a title, a valid http or https link, and a duration from 1 to 240 minutes.'); return; }
    if (sources.some(item => item.id !== editingId && sourceUrlKey(item.url) === sourceUrlKey(source.url))) {
      setError('This destination is already in your sources. Edit the saved source instead.'); return;
    }
    onSave(source); reset();
  };
  return createPortal(
    <dialog ref={dialog} aria-labelledby={headingId} onCancel={event => { event.preventDefault(); onClose(); }} className="preferences-directory task-dialog fixed inset-0 m-auto max-h-[92dvh] w-[calc(100%_-_1.5rem)] max-w-3xl overflow-hidden rounded-2xl border border-serene-border-light bg-white p-0 text-serene-text-primary shadow-modal dark:border-serene-border-dark dark:bg-serene-surface-dark dark:text-serene-text-darkPrimary">
      <div className="flex max-h-[92dvh] flex-col">
        <header className="flex items-start justify-between gap-3 border-b border-serene-border-light p-5 dark:border-serene-border-dark">
          <div><h2 id={headingId} className="text-lg font-bold">Your Focus Spark sources</h2><p className="mt-1 text-sm text-serene-text-muted dark:text-serene-text-darkMuted">Keep the places you want to return to, ready for your next spark.</p></div>
          <button type="button" onClick={onClose} aria-label="Close sources" className="grid h-10 w-10 shrink-0 place-items-center rounded-lg hover:bg-black/5 dark:hover:bg-white/10"><X size={20} /></button>
        </header>
        <div className="min-h-0 space-y-4 overflow-y-auto overscroll-contain p-4 sm:p-5">
          <div className="flex items-center justify-between gap-3"><p className="text-sm text-serene-text-muted dark:text-serene-text-darkMuted">{sources.length} saved {sources.length === 1 ? 'source' : 'sources'}</p><button type="button" onClick={() => { reset(); setShowForm(true); }} className="flex min-h-10 items-center gap-2 rounded-xl bg-serene-primary px-3 text-sm font-semibold text-white"><Plus size={16} />Add source</button></div>
          {showForm && <form onSubmit={save} className="space-y-3 rounded-xl border border-serene-border-light p-4 dark:border-serene-border-dark">
            <h3 className="font-semibold">{editingId ? 'Edit source' : 'Add source'}</h3>
            <div className="grid gap-3 sm:grid-cols-2">{(['title', 'url', 'tags', 'duration'] as const).map(key => <label key={key} htmlFor={`${fieldId}-${key}`} className="space-y-1 text-sm"><span>{({ title: 'Title', url: 'Link', category: 'Category (optional)', tags: 'Tags', duration: 'Minutes' })[key]}</span><input id={`${fieldId}-${key}`} autoFocus={key === 'title'} required={['title', 'url', 'duration'].includes(key)} type={key === 'url' ? 'url' : key === 'duration' ? 'number' : 'text'} min={key === 'duration' ? 1 : undefined} max={key === 'duration' ? 240 : undefined} value={draft[key]} onChange={event => setDraft({ ...draft, [key]: event.target.value })} className={fieldClass} placeholder={key === 'url' ? 'https://example.com' : key === 'tags' ? "Use , to separate tags" : undefined} /></label>)}</div>
            <label htmlFor={`${fieldId}-description`} className="block space-y-1 text-sm"><span>Description (optional)</span><textarea id={`${fieldId}-description`} rows={2} value={draft.description} onChange={event => setDraft({ ...draft, description: event.target.value })} className={fieldClass} /></label>
            {error && <p role="alert" className="text-sm text-rose-600 dark:text-rose-400">{error}</p>}
            <div className="flex justify-end gap-2"><button type="button" onClick={reset} className="min-h-10 rounded-lg px-3 text-sm">Cancel</button><button type="submit" className="min-h-10 rounded-lg bg-serene-primary px-4 text-sm font-semibold text-white">Save source</button></div>
          </form>}
          {sources.length > 0 && <div className="grid gap-2 sm:grid-cols-3"><input aria-label="Search sources" type="search" value={query} onChange={event => setQuery(event.target.value)} placeholder="Search sources" className={fieldClass} /><select aria-label="Filter by tag" value={tag} onChange={event => setTag(event.target.value)} className={fieldClass}><option value="">All tags</option>{tags.map(value => <option key={value}>{value}</option>)}</select><select aria-label="Sort sources" value={sort} onChange={event => setSort(event.target.value)} className={fieldClass}><option value="title">Sort by title</option><option value="category">Sort by category</option><option value="duration">Shortest first</option></select></div>}
          {sources.length > 0 && <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={groupByTags} onChange={event => setGroupByTags(event.target.checked)} className="accent-serene-primary" />Group by tag</label>}
          {filtered.length === 0 && <p className="py-8 text-center text-sm text-serene-text-muted dark:text-serene-text-darkMuted">{sources.length ? 'No sources match. Try another search or tag.' : 'Add a website, newsletter, or reading source to make Focus Spark your own.'}</p>}
          {groups.map(([label, items]) => <section key={label} className="space-y-2">{label && <h3 className="text-sm font-semibold">{label} <span className="font-normal text-serene-text-muted">({items.length})</span></h3>}<ul className="divide-y divide-serene-border-light dark:divide-serene-border-dark">{items.map(source => <li key={source.id} className="py-3"><div className="flex items-start gap-3"><FaviconImage url={source.url} size={32} wrapperClassName="flex h-8 w-8 shrink-0 items-center justify-center" className="h-6 w-6 object-contain" iconClassName="h-6 w-6 text-serene-text-muted" /><div className="min-w-0 flex-1"><a href={source.url} target="_blank" rel="noopener noreferrer" className="inline-flex max-w-full items-center gap-1.5 break-words text-sm font-semibold hover:underline">{source.title}<ArrowSquareOut size={14} className="shrink-0" /></a><p className="truncate text-xs text-serene-text-muted dark:text-serene-text-darkMuted">{source.url}</p>{source.description && <p className="mt-1 text-sm text-serene-text-secondary dark:text-serene-text-darkSecondary">{source.description}</p>}<div className="mt-2 flex flex-wrap gap-1.5 text-xs text-serene-text-muted dark:text-serene-text-darkMuted"><span>{source.durationEstimateMinutes} min</span>{source.category && <span>· {source.category}</span>}{source.tags.map(value => <button key={value} onClick={() => setTag(value)} className="rounded bg-serene-surfaceAlt-light px-1.5 py-0.5 dark:bg-serene-surfaceAlt-dark">#{value}</button>)}</div></div><button type="button" aria-label={`Edit ${source.title}`} onClick={() => edit(source)} className="grid h-10 w-10 place-items-center rounded-lg hover:bg-black/5 dark:hover:bg-white/10"><PencilSimple size={17} /></button><button type="button" aria-label={`Remove ${source.title}`} onClick={() => setPendingDelete(source.id)} className="grid h-10 w-10 place-items-center rounded-lg text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950/30"><Trash size={17} /></button></div>{pendingDelete === source.id && <div className="mt-2 flex flex-wrap items-center gap-2 rounded-lg bg-serene-surfaceAlt-light p-3 text-sm dark:bg-serene-surfaceAlt-dark"><span className="mr-auto">Remove this source?</span><button type="button" onClick={() => setPendingDelete(null)} className="min-h-9 px-2">Keep</button><button type="button" onClick={() => { onDelete(source.id); setPendingDelete(null); if (editingId === source.id) reset(); }} className="min-h-9 rounded-lg bg-rose-600 px-3 font-semibold text-white">Remove</button></div>}</li>)}</ul></section>)}
        </div>
      </div>
    </dialog>, document.body,
  );
}
