export type DeviceSizeClass = 'compact' | 'standard' | 'tablet' | 'desktop' | 'wide';

export interface DeviceContext {
  viewportWidth: number;
  viewportHeight: number;
  screenWidth: number;
  screenHeight: number;
  dpr: number;
  isTouch: boolean;
  canHover: boolean;
  isStandalone: boolean;
  orientation: 'portrait' | 'landscape';
  sizeClass: DeviceSizeClass;
  keyboardOpen: boolean;
}

export function classifyViewportWidth(width: number): DeviceSizeClass {
  if (width < 390) return 'compact';
  if (width < 640) return 'standard';
  if (width < 1024) return 'tablet';
  if (width < 1536) return 'desktop';
  return 'wide';
}

export function isSoftwareKeyboardOpen(
  layoutHeight: number,
  visualHeight: number,
  isTouch: boolean,
): boolean {
  if (!isTouch || layoutHeight <= 0 || visualHeight <= 0) return false;
  return visualHeight < layoutHeight * 0.78;
}

export function readDeviceContext(): DeviceContext {
  if (typeof window === 'undefined') {
    return {
      viewportWidth: 1280,
      viewportHeight: 720,
      screenWidth: 1280,
      screenHeight: 720,
      dpr: 1,
      isTouch: false,
      canHover: true,
      isStandalone: false,
      orientation: 'landscape',
      sizeClass: 'desktop',
      keyboardOpen: false,
    };
  }

  const vv = window.visualViewport;
  const layoutWidth = Math.round(window.innerWidth);
  const layoutHeight = Math.round(window.innerHeight);
  const viewportWidth = Math.round(vv?.width ?? layoutWidth);
  const viewportHeight = Math.round(vv?.height ?? layoutHeight);
  const screenWidth = Math.round(window.screen?.width ?? layoutWidth);
  const screenHeight = Math.round(window.screen?.height ?? layoutHeight);
  const dpr = Number.isFinite(window.devicePixelRatio) && window.devicePixelRatio > 0 ? window.devicePixelRatio : 1;

  const mediaMatches = (query: string) => {
    try { return window.matchMedia?.(query).matches ?? false; } catch { return false; }
  };

  const isTouch = mediaMatches('(pointer: coarse)') || (navigator.maxTouchPoints ?? 0) > 0;
  const canHover = mediaMatches('(hover: hover)');
  const iosStandalone = Boolean((navigator as Navigator & { standalone?: boolean }).standalone);
  const isStandalone = mediaMatches('(display-mode: standalone)') || iosStandalone;
  const orientation = viewportWidth >= viewportHeight ? 'landscape' : 'portrait';
  const sizeClass = classifyViewportWidth(viewportWidth);
  const keyboardOpen = isSoftwareKeyboardOpen(layoutHeight, viewportHeight, isTouch);

  return {
    viewportWidth,
    viewportHeight,
    screenWidth,
    screenHeight,
    dpr,
    isTouch,
    canHover,
    isStandalone,
    orientation,
    sizeClass,
    keyboardOpen,
  };
}

export function applyDeviceContext(ctx: DeviceContext, root?: HTMLElement): void {
  const target = root ?? (typeof document !== 'undefined' ? document.documentElement : undefined);
  if (!target) return;
  target.dataset.deviceSize = ctx.sizeClass;
  target.dataset.input = ctx.isTouch ? 'touch' : 'pointer';
  target.dataset.hover = ctx.canHover ? 'hover' : 'none';
  target.dataset.orientation = ctx.orientation;
  target.dataset.displayMode = ctx.isStandalone ? 'standalone' : 'browser';
  target.dataset.keyboard = ctx.keyboardOpen ? 'open' : 'closed';
  target.style.setProperty('--lp-vv-height', `${ctx.viewportHeight}px`);
  target.style.setProperty('--lp-vv-width', `${ctx.viewportWidth}px`);
}

export function formatDeviceSummary(ctx: DeviceContext): string {
  const parts = [`${ctx.viewportWidth}×${ctx.viewportHeight}`];
  parts.push(ctx.isTouch ? 'Touch' : 'Pointer');
  if (ctx.isStandalone) parts.push('Installed app');
  if (ctx.dpr >= 2) parts.push(`${Math.round(ctx.dpr * 10) / 10}× DPR`);
  return parts.join(' · ');
}

type DeviceListener = (ctx: DeviceContext) => void;
const listeners = new Set<DeviceListener>();
let initialized = false;
let currentContext: DeviceContext = readDeviceContext();
let rafId: number | null = null;

function refreshDeviceContext() {
  rafId = null;
  const next = readDeviceContext();
  currentContext = next;
  applyDeviceContext(next);
  listeners.forEach(listener => {
    try { listener(next); } catch { /* UI listener errors must not break viewport updates */ }
  });
}

function scheduleRefresh() {
  if (rafId !== null) return;
  if (typeof window !== 'undefined' && typeof window.requestAnimationFrame === 'function') {
    rafId = window.requestAnimationFrame(refreshDeviceContext);
  } else {
    refreshDeviceContext();
  }
}

/** Detect device capabilities immediately and keep CSS attributes synced on resize/orientation/keyboard changes. */
export function initDeviceContext(): DeviceContext {
  currentContext = readDeviceContext();
  applyDeviceContext(currentContext);
  if (!initialized && typeof window !== 'undefined') {
    initialized = true;
    window.addEventListener('resize', scheduleRefresh, { passive: true });
    window.addEventListener('orientationchange', scheduleRefresh, { passive: true });
    window.visualViewport?.addEventListener('resize', scheduleRefresh, { passive: true });
    try {
      const pointerMq = window.matchMedia?.('(pointer: coarse)');
      const hoverMq = window.matchMedia?.('(hover: hover)');
      const displayMq = window.matchMedia?.('(display-mode: standalone)');
      pointerMq?.addEventListener?.('change', scheduleRefresh);
      hoverMq?.addEventListener?.('change', scheduleRefresh);
      displayMq?.addEventListener?.('change', scheduleRefresh);
    } catch {
      // Older browsers may not support MediaQueryList change events.
    }
  }
  return currentContext;
}

export function subscribeDeviceContext(listener: DeviceListener): () => void {
  listeners.add(listener);
  listener(currentContext);
  return () => { listeners.delete(listener); };
}
