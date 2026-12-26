export const FONT_SCALE_STORAGE_KEY = 'launchpad_font_scale_v1';
export const FONT_SCALE_MIN = 85;
export const FONT_SCALE_MAX = 135;
export const FONT_SCALE_STEP = 5;
export const FONT_SCALE_DEFAULT = 100;

/** Clamp and snap a candidate percentage to valid slider bounds (85%..135% in 5% steps). */
export function normalizeFontScale(value: unknown): number {
  const num = typeof value === 'string' ? Number(value) : value;
  if (typeof num !== 'number' || !Number.isFinite(num)) return FONT_SCALE_DEFAULT;
  const clamped = Math.min(FONT_SCALE_MAX, Math.max(FONT_SCALE_MIN, num));
  return Math.round(clamped / FONT_SCALE_STEP) * FONT_SCALE_STEP;
}

/** Read the device-local font scale percentage (never synced to cloud accounts). */
export function loadFontScale(storage?: Pick<Storage, 'getItem'>): number {
  try {
    const store = storage ?? (typeof localStorage !== 'undefined' ? localStorage : undefined);
    if (!store) return FONT_SCALE_DEFAULT;
    const raw = store.getItem(FONT_SCALE_STORAGE_KEY);
    if (raw === null) return FONT_SCALE_DEFAULT;
    return normalizeFontScale(raw);
  } catch {
    return FONT_SCALE_DEFAULT;
  }
}

/** Save the device-local font scale percentage without touching AppData or cloud sync. */
export function saveFontScale(scale: number, storage?: Pick<Storage, 'setItem'>): number {
  const normalized = normalizeFontScale(scale);
  try {
    const store = storage ?? (typeof localStorage !== 'undefined' ? localStorage : undefined);
    store?.setItem(FONT_SCALE_STORAGE_KEY, String(normalized));
  } catch {
    // Storage may be blocked; still apply in memory for the current session.
  }
  return normalized;
}

/** Apply percentage font scale to root <html> so browser base accessibility font size is preserved. */
export function applyFontScale(scale: number, root?: HTMLElement): number {
  const normalized = normalizeFontScale(scale);
  const target = root ?? (typeof document !== 'undefined' ? document.documentElement : undefined);
  if (target) {
    target.style.fontSize = normalized === FONT_SCALE_DEFAULT ? '' : `${normalized}%`;
    target.dataset.fontScale = String(normalized);
  }
  return normalized;
}

export function initFontScale(): number {
  return applyFontScale(loadFontScale());
}
