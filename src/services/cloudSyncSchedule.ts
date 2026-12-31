/** Realtime is primary; polling remains a safety net and backs off on failure. */
export function cloudPollDelay(realtimeHealthy: boolean, failures = 0, random = Math.random) {
  const base = Math.min(120000, (realtimeHealthy ? 120000 : 12000) * 2 ** Math.min(4, Math.max(0, failures)));
  // Spread devices reconnecting together across a window, even at the backoff cap.
  return Math.round(base * (0.8 + 0.2 * random()));
}

/** Focus, reconnect, and realtime bursts share one trailing check. */
export function createSyncTrigger(run: () => void, delay = 120) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  return {
    request() {
      if (timer !== undefined) return;
      timer = setTimeout(() => { timer = undefined; run(); }, delay);
    },
    cancel() { clearTimeout(timer); timer = undefined; },
  };
}
