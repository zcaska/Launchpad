const UPDATE_CHECK_COOLDOWN_MS = 15_000;
const PERIODIC_UPDATE_CHECK_MS = 5 * 60_000;

type UpdateListener = (available: boolean) => void;

let waitingWorker: ServiceWorker | null = null;
let updateAvailable = false;
let initialized = false;
let reloading = false;
const listeners = new Set<UpdateListener>();

function notify(available: boolean) {
  updateAvailable = available;
  listeners.forEach(listener => {
    try { listener(available); } catch { /* UI listener errors must not break updates */ }
  });
}

function trackInstalling(worker: ServiceWorker | null) {
  if (!worker) return;
  worker.addEventListener('statechange', () => {
    if (worker.state === 'installed' && navigator.serviceWorker.controller) {
      waitingWorker = worker;
      notify(true);
    }
  });
}

export function subscribeAppUpdate(listener: UpdateListener): () => void {
  listeners.add(listener);
  listener(updateAvailable);
  return () => { listeners.delete(listener); };
}

export function applyAppUpdate(): void {
  if (!waitingWorker || reloading) return;
  reloading = true;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    window.location.reload();
  }, { once: true });
  waitingWorker.postMessage({ type: 'SKIP_WAITING' });
}

export function initPwaUpdates(): void {
  if (initialized || !('serviceWorker' in navigator)) return;
  initialized = true;

  let registration: ServiceWorkerRegistration | null = null;
  let lastCheckAt = 0;

  const checkForUpdate = () => {
    if (!registration || document.visibilityState === 'hidden' || !navigator.onLine) return;
    const now = Date.now();
    if (now - lastCheckAt < UPDATE_CHECK_COOLDOWN_MS) return;
    lastCheckAt = now;
    void registration.update().catch(() => { /* offline or transient fetch failure */ });
  };

  window.addEventListener('load', () => {
    void navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' })
      .then(reg => {
        registration = reg;
        lastCheckAt = Date.now();
        if (reg.waiting && navigator.serviceWorker.controller) {
          waitingWorker = reg.waiting;
          notify(true);
        }
        reg.addEventListener('updatefound', () => {
          trackInstalling(reg.installing);
        });
        document.addEventListener('visibilitychange', () => {
          if (document.visibilityState === 'visible') checkForUpdate();
        });
        window.addEventListener('focus', checkForUpdate);
        window.addEventListener('online', checkForUpdate);
        window.setInterval(checkForUpdate, PERIODIC_UPDATE_CHECK_MS);
      })
      .catch(error => console.warn('Offline app setup unavailable:', error));
  });
}
