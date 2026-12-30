/** Realtime is primary; polling remains a safety net and backs off on failure. */
export function cloudPollDelay(realtimeHealthy: boolean, failures = 0) {
  return Math.min(120000, (realtimeHealthy ? 120000 : 12000) * 2 ** Math.min(4, Math.max(0, failures)));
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
