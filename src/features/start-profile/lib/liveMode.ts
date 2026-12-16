import { useEffect, useState } from 'react';
import { connectLive, currentLiveSession, disconnectLive, restoreLive, subscribeLive } from '@/model';
import { getStoredLiveSession, setStoredLiveSession } from '@/storage/settings';

/**
 * Live mode from 16 Settings (BM-090 UI): the team types the demo access code once, the Beemy server
 * (BM-089) gives a session token, and the request parser and planner use Claude Haiku through the
 * server (BM-087/BM-088). The access code is never saved; the token is, until it expires.
 * Evaluation runs stay in research mode whatever is set here (withRunMode, BM-090).
 */
export const LIVE_SERVER_URL = 'https://beemy-server.selinezgikal.workers.dev';

export async function connectLiveMode(accessCode: string, serverUrl = LIVE_SERVER_URL) {
  const session = await connectLive(serverUrl, accessCode.trim());
  await setStoredLiveSession(session);
  return session;
}

export async function disconnectLiveMode() {
  disconnectLive();
  await setStoredLiveSession(null);
}

/** Called once at app start (app/_layout.tsx): a saved, still valid session goes live again. */
export async function restoreLiveMode() {
  const saved = await getStoredLiveSession();
  if (!restoreLive(saved) && saved) await setStoredLiveSession(null);
}

export function useLiveSession() {
  const [session, setSession] = useState(currentLiveSession);
  useEffect(() => subscribeLive(() => setSession(currentLiveSession())), []);
  return session;
}
