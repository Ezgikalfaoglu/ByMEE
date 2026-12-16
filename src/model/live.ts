/**
 * Connecting the app to the Beemy server (BM-089, Berfin).
 *
 * The team types the demo access code once; the server answers with a session
 * token, and from then on the shared model gateway sends every call to
 * {serverUrl}/model with "Authorization: Bearer <token>". No key is ever on the
 * phone. Connecting switches the app to live mode, disconnecting back to research (BM-090).
 */

import { setMode } from '@/execution/mode';
import { createModelGateway, type GatewayConfig } from './gateway';
import { setModelGateway } from './index';
import { serverTransport, TransportError } from './transport';

export type LiveSession = { serverUrl: string; token: string; expiresAt: string };

let session: LiveSession | null = null;

const base = (url: string) => url.replace(/\/+$/, '');

/** POST /session with the access code; on success the shared gateway goes to the server. */
export async function connectLive(
  serverUrl: string,
  accessCode: string,
  gateway: Omit<GatewayConfig, 'transport'> = {},
): Promise<LiveSession> {
  let res: Response;
  try {
    res = await fetch(`${base(serverUrl)}/session`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ accessCode }),
    });
  } catch (e) {
    throw new TransportError(`No connection to the server: ${(e as Error).message}`, true);
  }
  if (res.status === 401) throw new TransportError('Wrong access code.', false, 401);
  if (!res.ok) throw new TransportError(`Server answered ${res.status}`, res.status >= 500, res.status);
  const body = (await res.json()) as { token?: string; expiresAt?: string };
  if (!body.token || !body.expiresAt) throw new TransportError('The server answer is not readable.', false, res.status);

  session = { serverUrl: base(serverUrl), token: body.token, expiresAt: body.expiresAt };
  setModelGateway(createModelGateway({ ...gateway, transport: serverTransport(session.serverUrl, sessionToken) }));
  setMode('live'); // BM-090: the app is in live mode from now on (badge, live tools)
  return { ...session };
}

/** The current token, or null when there is none or it has expired. */
export function sessionToken(): string | null {
  if (!session) return null;
  if (new Date(session.expiresAt).getTime() <= Date.now()) return null;
  return session.token;
}

/** The server and the current token, for the live tools (BM-091); null when not connected. */
export function liveServer(): { serverUrl: string; token: string } | null {
  const token = sessionToken();
  return session && token ? { serverUrl: session.serverUrl, token } : null;
}

/** Forget the session (sign out of live mode). */
export function disconnectLive() {
  session = null;
  setMode('research');
}

/** GET /health: is the server up (needs no session). */
export async function serverIsUp(serverUrl: string): Promise<boolean> {
  try {
    const res = await fetch(`${base(serverUrl)}/health`);
    return res.ok;
  } catch {
    return false;
  }
}
