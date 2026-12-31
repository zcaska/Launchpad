import { PLANNING_CLOUD_HOLD } from './cloudWorkspace';

export function accountMessage(error: unknown, signedIn: boolean) {
  const detail = error instanceof Error ? error.message : String(error);
  if (detail === PLANNING_CLOUD_HOLD) {
    return 'Your saved plans are protected. Levier can’t open them right now. Try reconnecting.';
  }
  if (/failed to fetch|network request failed|timed out|timeout/i.test(detail)) {
    return 'Check your internet connection and try again.';
  }
  if (!signedIn && /invalid login credentials/i.test(detail)) {
    return 'That email and password don’t match. Check them and try again.';
  }
  return signedIn ? 'Levier couldn’t open your account. Try again.' : 'Levier couldn’t sign you in. Try again.';
}

export function syncAttentionMessage(message: string) {
  const prefix = 'Cloud sync paused. ';
  if (!message.startsWith(prefix)) return message;
  const detail = message.slice(prefix.length);
  if (detail === PLANNING_CLOUD_HOLD) return 'Sync is paused to protect your saved plans.';
  return 'Sync is paused. Open Account settings to try again.';
}
