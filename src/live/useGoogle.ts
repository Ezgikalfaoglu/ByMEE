import { useCallback, useEffect, useState } from 'react';
import { AppState, Linking } from 'react-native';
import { subscribeLive, currentLiveSession } from '@/model';
import { connectGoogle, disconnectGoogle, googleStatus, LiveGoogleError, type GoogleStatus, type LiveGoogleErrorKind } from './google';

/**
 * BM-092 / BM-093: the real Google account on 14 Connected sources.
 *   off        live mode is off (Settings → Live mode)
 *   loading    asking the server
 *   error      offline / server / revoked, with a retry
 *   ready      connected or not, the account and the e-mail allow-list
 * Google sends the user back to the server's page; when the app comes back to the front,
 * the status is read again, so the card updates without a reload.
 */
export type GoogleView =
  | { state: 'off' }
  | { state: 'loading' }
  | { state: 'error'; kind: LiveGoogleErrorKind | 'unknown' }
  | { state: 'ready'; status: GoogleStatus };

let last: GoogleStatus | null = null;
/** The last status read in this app session (29 Inbox uses it to pick the real inbox). */
export const lastGoogleStatus = () => last;

/**
 * The status for screens that only need to know (29, the trip's calendar): null outside live mode,
 * the last connected status, else the server is asked. Errors (offline, access removed) are thrown,
 * so the screen can say what is wrong instead of quietly showing sample data.
 */
export async function ensureGoogleStatus(): Promise<GoogleStatus | null> {
  if (!currentLiveSession()) { last = null; return null; }
  if (last?.connected) return last;
  last = await googleStatus();
  return last;
}

// Live mode off or another session: forget the account state.
subscribeLive(() => { last = null; });

export function useGoogle() {
  const [live, setLive] = useState(() => currentLiveSession() !== null);
  const [view, setView] = useState<GoogleView>(() => (live ? { state: 'loading' } : { state: 'off' }));
  const [busy, setBusy] = useState(false);

  const refresh = useCallback(async () => {
    if (!currentLiveSession()) { last = null; setView({ state: 'off' }); return; }
    setView((v) => (v.state === 'ready' ? v : { state: 'loading' }));
    try {
      last = await googleStatus();
      setView({ state: 'ready', status: last });
    } catch (e) {
      setView({ state: 'error', kind: e instanceof LiveGoogleError ? e.kind : 'unknown' });
    }
  }, []);

  useEffect(() => subscribeLive(() => setLive(currentLiveSession() !== null)), []);
  useEffect(() => { void refresh(); }, [live, refresh]);
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => { if (s === 'active') void refresh(); });
    return () => sub.remove();
  }, [refresh]);

  const connect = useCallback(async () => {
    setBusy(true);
    try {
      const { authUrl } = await connectGoogle();
      await Linking.openURL(authUrl);
    } catch (e) {
      setView({ state: 'error', kind: e instanceof LiveGoogleError ? e.kind : 'unknown' });
    } finally { setBusy(false); }
  }, []);

  const disconnect = useCallback(async () => {
    setBusy(true);
    try { await disconnectGoogle(); last = { connected: false, email: null, allowList: [] }; setView({ state: 'ready', status: last }); }
    catch (e) { setView({ state: 'error', kind: e instanceof LiveGoogleError ? e.kind : 'unknown' }); }
    finally { setBusy(false); }
  }, []);

  return { view, busy, refresh, connect, disconnect };
}
