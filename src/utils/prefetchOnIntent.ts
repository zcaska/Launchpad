// Rendering a button under a stationary cursor fires pointerenter. Only warm a
// screen on movement, a press, or keyboard focus. Actual navigation still
// imports normally if this speculative request fails.
const warmed = new WeakSet<() => unknown>();

export function prefetchOnIntent(load?: () => unknown) {
  function warm() {
    if (!load || warmed.has(load)) return;
    warmed.add(load);
    void Promise.resolve().then(load).catch(() => warmed.delete(load));
  }
  return {
    onPointerMove(event: { movementX: number; movementY: number }) {
      if (event.movementX || event.movementY) warm();
    },
    onPointerDown: warm,
    onFocus: warm,
  };
}
