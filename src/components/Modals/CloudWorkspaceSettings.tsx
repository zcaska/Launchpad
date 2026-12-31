/// <reference types="vite/client" />
import { useState } from 'react';
import {
  DEFAULT_CLOUD_PROJECT, getCloudClient, openCloudWorkspace, readCloudProjects,
  type CloudWorkspace,
} from '../../services/cloudWorkspace';
import type { useCloudSync } from '../../services/useCloudSync';
import { accountMessage, syncAttentionMessage } from '../../services/accountMessages';
import { flushAppDataSaveWithLock } from '../../utils/storage';

const field = 'w-full rounded-lg border border-stone-300 bg-transparent px-3 py-2 text-sm dark:border-stone-700';
const button = 'rounded-lg border border-stone-300 px-3 py-2 text-xs font-semibold hover:bg-stone-100 dark:border-stone-700 dark:hover:bg-stone-800 disabled:opacity-50';
const primary = 'rounded-lg bg-teal-700 px-3 py-2 text-xs font-semibold text-white hover:bg-teal-800 disabled:opacity-50';

export function CloudWorkspaceSettings({ workspace, onSwitch, beforeAction, sync, initialProjectUrl, onCloudPending }: {
  workspace: CloudWorkspace | null;
  onSwitch: (workspace: CloudWorkspace | null) => void;
  beforeAction?: (action: () => void) => void;
  sync?: ReturnType<typeof useCloudSync>;
  initialProjectUrl?: string;
  onCloudPending?: (projectUrl: string) => void;
}) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const project = workspace?.project ?? (initialProjectUrl
    ? readCloudProjects().find(item => item.url === initialProjectUrl)
    : DEFAULT_CLOUD_PROJECT);
  const canCreateAccount = !initialProjectUrl && project?.url === DEFAULT_CLOUD_PROJECT.url
    && import.meta.env?.VITE_LAUNCHPAD_CLOUD_SIGNUP === 'true';

  const connect = async (action: 'sign-in' | 'sign-up') => {
    if (!project || (action === 'sign-up' && !canCreateAccount)) return;
    const importGuest = !workspace && !initialProjectUrl;
    setBusy(true);
    setMessage('');
    let authenticated = false;
    try {
      if (importGuest && !await flushAppDataSaveWithLock()) {
        throw new Error('This tab’s changes could not be saved. Export a backup and reload before connecting your account.');
      }
      const client = await getCloudClient(project);
      if (action === 'sign-up') {
        const { data, error } = await client.auth.signUp({ email: email.trim(), password });
        if (error) throw error;
        if (!data.session) {
          setMessage('Check your email to confirm your account, then return here and sign in.');
          setPassword('');
          return;
        }
        authenticated = true;
      } else {
        const { error } = await client.auth.signInWithPassword({ email: email.trim(), password });
        if (error) throw error;
        authenticated = true;
      }
      const next = await openCloudWorkspace(project, { importGuest });
      if (!next) {
        if (authenticated) onCloudPending?.(project.url);
        setMessage(authenticated
          ? 'Signed in, but this browser could not restore the session. Check that site storage is enabled and try again.'
          : 'Sign in to your account.');
        return;
      }
      setPassword('');
      onSwitch(next);
    } catch (error) {
      setMessage(accountMessage(error, authenticated));
      if (authenticated && !workspace) onCloudPending?.(project.url);
    } finally {
      setBusy(false);
    }
  };

  const resume = async () => {
    if (!project) return;
    setBusy(true);
    setMessage('');
    try {
      const next = await openCloudWorkspace(project);
      if (next) onSwitch(next);
      else setMessage('Sign in to continue.');
    } catch (error) {
      setMessage(accountMessage(error, true));
    } finally {
      setBusy(false);
    }
  };

  const signOut = async () => {
    if (!workspace) return;
    setBusy(true);
    try {
      const { error } = await workspace.client.auth.signOut({ scope: 'local' });
      if (error) throw error;
      onSwitch(null);
    } catch (error) {
      setMessage('Levier couldn’t sign you out. Try again.');
    } finally {
      setBusy(false);
    }
  };

  const runBeforeAction = (action: () => void) => {
    if (beforeAction) beforeAction(action);
    else action();
  };

  return (
    <section aria-labelledby={initialProjectUrl ? 'levier-sign-in-title' : 'cloud-sync-title'} className={initialProjectUrl ? 'space-y-3' : 'space-y-3 rounded-xl border border-stone-300 p-4 dark:border-stone-700'}>
      {!initialProjectUrl && <h3 id="cloud-sync-title" className="font-bold">Account</h3>}
      {!project && <p role="status" className="text-sm">This device can’t reconnect to your saved account. Try opening Levier on a device where you’re already signed in.</p>}
      {workspace && message && <p role="alert">{message}</p>}
      {workspace && sync && (
        <div className="space-y-2 rounded-lg bg-teal-500/10 p-3 text-sm">
          <p className="break-words font-semibold">{workspace.email}</p>
          <p role="status">{sync.attention ? syncAttentionMessage(sync.attention) : sync.status}</p>
          <div className="flex flex-wrap gap-2">
            <button className={button} type="button" onClick={() => void sync.sync()}>Sync now</button>
            <button className={button} type="button" onClick={() => runBeforeAction(() => { void signOut(); })} disabled={busy}>Sign out of this device</button>
          </div>
        </div>
      )}
      {!workspace && project && (
        <form className="grid gap-2" onSubmit={(event) => {
          event.preventDefault();
          runBeforeAction(() => { void connect('sign-in'); });
        }}>
          <label className="text-sm">Email<input className={field} type="email" autoComplete="username" required value={email} onChange={(event) => setEmail(event.target.value)} disabled={busy} /></label>
          <label className="text-sm">Password<input className={field} type="password" autoComplete="current-password" required value={password} onChange={(event) => setPassword(event.target.value)} disabled={busy} /></label>
          {!workspace && !initialProjectUrl && <p className="text-sm">Your guest tasks and progress move to the cloud when the account has no cloud workspace yet.</p>}
          {message && <p role="alert" className="break-words rounded-lg border border-amber-400/40 bg-amber-500/10 p-3 text-sm">{message}</p>}
          <div className="flex flex-wrap gap-2">
            <button className={primary} type="submit" disabled={busy}>{busy ? 'Connecting…' : 'Sign in'}</button>
            {initialProjectUrl && <button className={button} type="button" onClick={() => void resume()} disabled={busy}>Try reconnecting</button>}
            {canCreateAccount && <button className={button} type="button" disabled={busy} onClick={(event) => {
              if (!event.currentTarget.form?.reportValidity()) return;
              runBeforeAction(() => { void connect('sign-up'); });
            }}>Create account</button>}
          </div>
        </form>
      )}
    </section>
  );
}
