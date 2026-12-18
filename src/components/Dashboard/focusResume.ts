const CUE_LIMIT = 180;

function storageKey(scope: string): string {
  return `launchpad_focus_resume_v1:${encodeURIComponent(scope)}`;
}

function parseResume(value: unknown): { id: string; cue: string } | null {
  if (!value || typeof value !== 'object') return null;
  const { id, cue } = value as Record<string, unknown>;
  if (typeof id !== 'string' || !id.trim() || typeof cue !== 'string' || !cue.trim()) return null;
  return { id, cue: cue.slice(0, CUE_LIMIT) };
}

export function readResume(scope: string): { id: string; cue: string } | null {
  try {
    if (typeof window === 'undefined') return null;
    const raw = window.sessionStorage.getItem(storageKey(scope));
    return raw ? parseResume(JSON.parse(raw)) : null;
  } catch {
    return null;
  }
}

export function writeResume(scope: string, value: { id: string; cue: string } | null): void {
  try {
    if (typeof window === 'undefined') return;
    const key = storageKey(scope);
    const resume = parseResume(value);
    if (resume) window.sessionStorage.setItem(key, JSON.stringify(resume));
    else window.sessionStorage.removeItem(key);
  } catch {
    // Session storage can be unavailable in restricted browser contexts.
  }
}
