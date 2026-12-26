import type { RecommendationCandidate } from '../types';

export type SourceFeedbackReason = 'hidden' | 'broken' | 'paywalled';
export interface SourceFeedback {
  key: string;
  title: string;
  reason: SourceFeedbackReason;
  timestamp: number;
}
export const SOURCE_FEEDBACK_KEY = 'launchpad_source_feedback_v1';
export function sourceFeedbackStorageKey(workspaceScope?: string): string {
  return workspaceScope ? `${SOURCE_FEEDBACK_KEY}:${encodeURIComponent(workspaceScope)}` : SOURCE_FEEDBACK_KEY;
}

/** Comparison key only: the actual destination is never rewritten. Keep functional queries and fragments. */
export function sourceUrlKey(input: string): string {
  try {
    const url = new URL(input);
    if (!['https:', 'http:'].includes(url.protocol)) return input;
    for (const key of [...url.searchParams.keys()]) {
      if (/^utm_/i.test(key) || /^(fbclid|gclid|dclid|msclkid|mc_cid|mc_eid|igshid)$/i.test(key)) url.searchParams.delete(key);
    }
    url.searchParams.sort();
    return url.href;
  } catch { return input; }
}

export function sourceKey(source: Pick<RecommendationCandidate, 'id' | 'url'>): string {
  return source.url ? sourceUrlKey(source.url) : `id:${source.id}`;
}

export function sourcePublisher(source: Pick<RecommendationCandidate, 'url'>): string {
  try { return new URL(source.url!).hostname.toLowerCase().replace(/^www\./, ''); } catch { return ''; }
}

export function normalizeSourceFeedback(input: unknown): SourceFeedback[] {
  if (!Array.isArray(input)) return [];
  const seen = new Set<string>();
  return input.flatMap(value => {
    if (!value || typeof value !== 'object' || typeof value.key !== 'string' || !value.key
      || typeof value.title !== 'string' || !['hidden', 'broken', 'paywalled'].includes(value.reason)
      || typeof value.timestamp !== 'number' || !Number.isFinite(value.timestamp)) return [];
    const key = sourceUrlKey(value.key);
    if (seen.has(key)) return [];
    seen.add(key);
    return [{ key, title: value.title, reason: value.reason as SourceFeedbackReason, timestamp: value.timestamp }];
  });
}

export function markSourceFeedback(previous: SourceFeedback[], source: RecommendationCandidate, reason: SourceFeedbackReason, now = Date.now()): SourceFeedback[] {
  const key = sourceKey(source);
  return [{ key, title: source.title, reason, timestamp: now }, ...previous.filter(item => item.key !== key)];
}

export function availableReadingSources(sources: RecommendationCandidate[], feedback: SourceFeedback[]): RecommendationCandidate[] {
  const blocked = new Set(feedback.map(item => item.key));
  return sources.filter(source => !blocked.has(sourceKey(source)));
}

export function loadSourceFeedback(storage: Pick<Storage, 'getItem'>, workspaceScope?: string): SourceFeedback[] {
  try { return normalizeSourceFeedback(JSON.parse(storage.getItem(sourceFeedbackStorageKey(workspaceScope)) || '[]')); } catch { return []; }
}

export function saveSourceFeedback(storage: Pick<Storage, 'setItem'>, feedback: SourceFeedback[], workspaceScope?: string): boolean {
  try { storage.setItem(sourceFeedbackStorageKey(workspaceScope), JSON.stringify(feedback)); return true; } catch { return false; }
}
