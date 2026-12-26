import type { PersonalSource } from '../types';
import { sourceUrlKey } from './sourceFeedback';

/** Accept ordinary web destinations only; used for forms, backups and cloud snapshots. */
export function normalizePersonalSource(input: unknown): PersonalSource | null {
  if (!input || typeof input !== 'object') return null;
  const value = input as Record<string, unknown>;
  if (typeof value.id !== 'string' || !value.id.trim()
    || typeof value.title !== 'string' || !value.title.trim()
    || typeof value.url !== 'string') return null;
  let url: URL;
  try { url = new URL(value.url.trim()); } catch { return null; }
  if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password) return null;
  return {
    id: value.id.trim(), title: value.title.trim(), url: url.href,
    description: typeof value.description === 'string' ? value.description.trim() || undefined : undefined,
    category: typeof value.category === 'string' ? value.category.trim() || undefined : undefined,
    tags: Array.isArray(value.tags)
      ? [...new Set(value.tags.filter((tag): tag is string => typeof tag === 'string').map(tag => tag.trim()).filter(Boolean))]
      : [],
    durationEstimateMinutes: typeof value.durationEstimateMinutes === 'number' && Number.isFinite(value.durationEstimateMinutes)
      ? Math.min(240, Math.max(1, Math.round(value.durationEstimateMinutes))) : 15,
  };
}

export function normalizePersonalSources(input: unknown): PersonalSource[] {
  if (!Array.isArray(input)) return [];
  const seen = new Set<string>();
  const urls = new Set<string>();
  return input.flatMap(item => {
    const source = normalizePersonalSource(item);
    if (!source || seen.has(source.id) || urls.has(sourceUrlKey(source.url))) return [];
    seen.add(source.id);
    urls.add(sourceUrlKey(source.url));
    return [source];
  });
}
