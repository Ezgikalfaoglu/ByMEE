/**
 * The Beemy server (BM-089, Berfin): one small Cloudflare Worker.
 *
 *   GET  /health      open: is the server up
 *   POST /session     the demo access code → a session token
 *   POST /model       the language model (BM-087 gateway contract)  · needs a session
 *   POST   /google/connect   → Google sign-in link (BM-091)            · needs a session
 *   GET    /auth/google/callback  Google sends the user back here; only works with the
 *                            one-time state from /google/connect (10 minutes)
 *   GET    /google/status    connected?, which account, the e-mail allow-list · needs a session
 *   DELETE /google           remove the tokens (Settings), also at Google    · needs a session
 *   GET    /google/inbox     the latest inbox mails                          · needs a session
 *   POST   /google/send      send an approved e-mail, allow-list only        · needs a session
 *   POST   /google/calendar  add an approved event                           · needs a session
 *   /search                  live search (BM-094)                            · needs a session
 *
 * Every endpoint except /health, /session and the Google callback answers 401 without a valid
 * session token. Keys live only in the Worker's secrets (env). The logs never
 * contain bodies, tokens or personal data: only method, path, status, time,
 * the model and token counts.
 */

import {
  GoogleError,
  addEvent,
  allowList,
  authUrl,
  exchangeCode,
  listInbox,
  profileEmail,
  readEvent,
  readSend,
  refreshAccess,
  revoke,
  sendMail,
  type GoogleConfig,
  type TokenStore,
} from './google';
import { createSessionToken, createState, readState, sameText, sessionIdOf, verifySessionToken } from './session';

export type Env = {
  /** Claude API key of this environment (dev or demo), a Worker secret. */
  ANTHROPIC_API_KEY: string;
  /** Signs session tokens, a Worker secret. */
  SESSION_SECRET: string;
  /** The code the team types once in the app to get a session, a Worker secret. */
  ACCESS_CODE: string;
  /** BM-091: Google OAuth client (wrangler.toml [vars]) and its secret (Worker secret). */
  GOOGLE_CLIENT_ID?: string;
  GOOGLE_CLIENT_SECRET?: string;
  /** Comma-separated addresses Beemy may e-mail in the demo (Worker secret). */
  ALLOWED_RECIPIENTS?: string;
  /** KV namespace: refresh tokens, one-time sign-in states, sent action ids. */
  GOOGLE_TOKENS?: TokenStore;
};

export const MODELS = ['claude-haiku-5-5', 'claude-sonnet-5-5'] as const;
export type ServerModel = (typeof MODELS)[number];
export const MAX_TOKENS = 4096;

/** What /model receives: the same shape as the app's TransportRequest (src/model/transport.ts). */
export type ModelRequest = {
  model: ServerModel;
  system: string;
  messages: { role: 'user' | 'assistant'; content: string }[];
  maxTokens: number;
  cacheSystem: boolean;
};

/** What /model answers: the app's TransportResponse. */
export type ModelAnswer = {
  text: string;
  model: string;
  stopReason: string;
  usage: { inputTokens: number; outputTokens: number; cacheReadTokens: number };
};

/** A failed model call, already sorted into what the app should do. */
export class UpstreamError extends Error {
  constructor(
    readonly kind: 'rate_limited' | 'unavailable' | 'refused' | 'bad_request' | 'server_key',
    message: string,
  ) {
    super(message);
    this.name = 'UpstreamError';
  }
}

export type LogLine = { method: string; path: string; status: number; ms: number; model?: string; inputTokens?: number; outputTokens?: number };

export type Deps = {
  callModel: (request: ModelRequest) => Promise<ModelAnswer>;
  now: () => Date;
  log: (line: LogLine) => void;
  /** Calls to Google (BM-091); the global fetch in the Worker, a fake Google in the tests. */
  fetch?: (input: string, init?: RequestInit) => Promise<Response>;
};

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json; charset=utf-8' } });

const STATUS: Record<UpstreamError['kind'], number> = {
  rate_limited: 429, // the app retries once
  unavailable: 502, // the app retries once
  refused: 422, // the model declined; no retry
  bad_request: 400,
  server_key: 500, // our key is wrong or out of credit: not the app's fault
};

/** Checks the /model body; returns the request or the reason it is wrong. */
export function readModelRequest(body: unknown): ModelRequest | string {
  const b = body as Partial<ModelRequest> | null;
  if (!b || typeof b !== 'object') return 'body must be JSON';
  if (!MODELS.includes(b.model as ServerModel)) return `model must be one of ${MODELS.join(', ')}`;
  if (typeof b.system !== 'string') return 'system must be text';
  if (!Array.isArray(b.messages) || b.messages.length === 0) return 'messages must be a non-empty list';
  for (const m of b.messages) {
    if (!m || (m.role !== 'user' && m.role !== 'assistant') || typeof m.content !== 'string') return 'every message needs role user|assistant and text content';
  }
  if (b.messages[0].role !== 'user') return 'the first message must come from the user';
  const maxTokens = b.maxTokens ?? 2048;
  if (!Number.isInteger(maxTokens) || maxTokens < 1 || maxTokens > MAX_TOKENS) return `maxTokens must be 1–${MAX_TOKENS}`;
  return { model: b.model as ServerModel, system: b.system, messages: b.messages, maxTokens, cacheSystem: b.cacheSystem !== false };
}

const bearer = (request: Request) => {
  const header = request.headers.get('authorization') ?? '';
  return header.startsWith('Bearer ') ? header.slice(7).trim() : null;
};

export async function handle(request: Request, env: Env, deps: Deps): Promise<Response> {
  const started = deps.now().getTime();
  const path = new URL(request.url).pathname.replace(/\/+$/, '') || '/';
  const extra: Partial<LogLine> = {};
  let response: Response;
  try {
    response = await route(request, path, env, deps, extra);
  } catch {
    response = json(500, { error: 'server_error' });
  }
  deps.log({ method: request.method, path, status: response.status, ms: deps.now().getTime() - started, ...extra });
  return response;
}

async function route(request: Request, path: string, env: Env, deps: Deps, extra: Partial<LogLine>): Promise<Response> {
  // Open: is the server up.
  if (path === '/health' && request.method === 'GET') return json(200, { ok: true, service: 'beemy-server' });

  // Open, but only with the signed one-time state that a signed-in app asked for (BM-091).
  if (path === '/auth/google/callback' && request.method === 'GET') return googleCallback(request, env, deps);

  // Open, but needs the access code: hands out a session token.
  if (path === '/session' && request.method === 'POST') {
    const body = (await request.json().catch(() => null)) as { accessCode?: unknown } | null;
    const code = typeof body?.accessCode === 'string' ? body.accessCode : '';
    if (!env.ACCESS_CODE || !env.SESSION_SECRET || !sameText(code, env.ACCESS_CODE)) return json(401, { error: 'wrong_access_code' });
    return json(200, await createSessionToken(env.SESSION_SECRET, deps.now()));
  }

  // Everything else needs a valid session token.
  const token = bearer(request);
  if (!token || !(await verifySessionToken(token, env.SESSION_SECRET, deps.now()))) return json(401, { error: 'no_session' });

  if (path === '/model') {
    if (request.method !== 'POST') return json(405, { error: 'method_not_allowed' });
    const body = await request.json().catch(() => null);
    const read = readModelRequest(body);
    if (typeof read === 'string') return json(400, { error: 'bad_request', message: read });
    extra.model = read.model;
    try {
      const answer = await deps.callModel(read);
      extra.inputTokens = answer.usage.inputTokens;
      extra.outputTokens = answer.usage.outputTokens;
      return json(200, answer);
    } catch (e) {
      if (e instanceof UpstreamError) return json(STATUS[e.kind], { error: e.kind, message: e.message });
      return json(502, { error: 'unavailable' });
    }
  }

  if (path === '/google' || path.startsWith('/google/')) return google(request, path, env, deps, sessionIdOf(token));

  // Live search comes with BM-094; already behind the session check.
  if (path === '/search') return json(501, { error: 'not_yet', story: 'BM-094' });

  return json(404, { error: 'not_found' });
}

// ---------------------------------------------------------------------------- Google (BM-091)

const STATE_TTL = 600; // seconds to finish the Google sign-in
const SENT_TTL = 60 * 60 * 24 * 30; // a sent action id is remembered 30 days (no second send)
const keys = {
  refresh: (sid: string) => `refresh:${sid}`,
  access: (sid: string) => `access:${sid}`,
  state: (state: string) => `state:${state}`,
  done: (sid: string, actionId: string) => `done:${sid}:${actionId}`,
};

function googleSetup(request: Request, env: Env, deps: Deps): { config: GoogleConfig; store: TokenStore; fetch: NonNullable<Deps['fetch']> } | null {
  if (!env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET || !env.GOOGLE_TOKENS) return null;
  const origin = new URL(request.url).origin;
  return {
    config: { clientId: env.GOOGLE_CLIENT_ID, clientSecret: env.GOOGLE_CLIENT_SECRET, redirectUri: `${origin}/auth/google/callback` },
    store: env.GOOGLE_TOKENS,
    fetch: deps.fetch ?? ((input, init) => fetch(input, init)),
  };
}

const page = (status: number, en: string, tr: string) =>
  new Response(
    `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Beemy</title></head>` +
      `<body style="font-family:system-ui,sans-serif;padding:32px;max-width:480px;margin:auto"><h2>Beemy</h2><p>${en}</p><p>${tr}</p></body></html>`,
    { status, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } },
  );

async function googleCallback(request: Request, env: Env, deps: Deps): Promise<Response> {
  const g = googleSetup(request, env, deps);
  if (!g) return page(503, 'Google is not set up on the server.', 'Sunucuda Google ayarlı değil.');
  const url = new URL(request.url);
  const state = url.searchParams.get('state') ?? '';
  const sid = state ? await readState(state, env.SESSION_SECRET, deps.now()) : null;
  // A used state is remembered until it would expire anyway, so the same link works once.
  if (!sid || (await g.store.get(keys.state(state)))) return page(400, 'This sign-in link has expired. Start again from the app.', 'Bu giriş bağlantısının süresi doldu. Uygulamadan yeniden başlayın.');
  await g.store.put(keys.state(state), 'used', { expirationTtl: STATE_TTL });
  const code = url.searchParams.get('code');
  if (!code) return page(400, 'Google sign-in was cancelled.', 'Google girişi iptal edildi.');
  let tokens: Awaited<ReturnType<typeof exchangeCode>>;
  try {
    tokens = await exchangeCode(g.fetch, g.config, code);
  } catch (e) {
    // Only Google's fixed error word (e.g. invalid_client = the client secret on the server is wrong).
    const code = /\(([a-z_]{3,40}|\d{3})\)$/.exec((e as Error).message)?.[1] ?? 'unknown';
    return page(502, `Google did not finish the sign-in (${code}). Try again from the app.`, `Google girişi tamamlanmadı (${code}). Uygulamadan tekrar deneyin.`);
  }
  await g.store.put(keys.refresh(sid), tokens.refreshToken);
  await g.store.put(keys.access(sid), tokens.accessToken, { expirationTtl: Math.max(60, tokens.expiresIn - 60) });
  return page(200, 'Your Google account is connected. You can go back to Beemy.', 'Google hesabınız bağlandı. Beemy\'ye dönebilirsiniz.');
}

/** A valid access token for the session: the cached one, or a new one from the refresh token. */
async function accessFor(g: NonNullable<ReturnType<typeof googleSetup>>, sid: string): Promise<string> {
  const cached = await g.store.get(keys.access(sid));
  if (cached) return cached;
  const refresh = await g.store.get(keys.refresh(sid));
  if (!refresh) throw new GoogleError('not_connected', 409, 'No Google account is connected.');
  try {
    const fresh = await refreshAccess(g.fetch, g.config, refresh);
    await g.store.put(keys.access(sid), fresh.accessToken, { expirationTtl: Math.max(60, fresh.expiresIn - 60) });
    return fresh.accessToken;
  } catch (e) {
    if (e instanceof GoogleError && e.kind === 'revoked') await g.store.delete(keys.refresh(sid));
    throw e;
  }
}

async function google(request: Request, path: string, env: Env, deps: Deps, sid: string): Promise<Response> {
  const g = googleSetup(request, env, deps);
  if (!g) return json(503, { error: 'google_not_set_up' });
  const allowed = allowList(env.ALLOWED_RECIPIENTS);
  try {
    if (path === '/google/connect' && request.method === 'POST') {
      const state = await createState(env.SESSION_SECRET, sid, deps.now(), STATE_TTL);
      return json(200, { authUrl: authUrl(g.config, state), expiresInSeconds: STATE_TTL });
    }

    if (path === '/google/status' && request.method === 'GET') {
      if (!(await g.store.get(keys.refresh(sid)))) return json(200, { connected: false, email: null, allowList: allowed });
      const email = await profileEmail(g.fetch, await accessFor(g, sid));
      return json(200, { connected: true, email, allowList: allowed });
    }

    // Settings → remove: the tokens go from KV and Google forgets Beemy's access.
    if (path === '/google' && request.method === 'DELETE') {
      const refresh = await g.store.get(keys.refresh(sid));
      if (refresh) await revoke(g.fetch, refresh);
      await g.store.delete(keys.refresh(sid));
      await g.store.delete(keys.access(sid));
      return json(200, { connected: false });
    }

    if (path === '/google/inbox' && request.method === 'GET') {
      const max = Math.min(20, Math.max(1, Number(new URL(request.url).searchParams.get('max') ?? 10) || 10));
      return json(200, { mails: await listInbox(g.fetch, await accessFor(g, sid), max) });
    }

    if (path === '/google/send' && request.method === 'POST') {
      const read = readSend(await request.json().catch(() => null));
      if (typeof read === 'string') return json(400, { error: 'bad_request', message: read });
      // Demo rule: only addresses on the allow-list, whatever the app sends.
      if (!allowed.includes(read.to)) return json(403, { error: 'recipient_not_allowed' });
      const done = await g.store.get(keys.done(sid, read.actionId));
      if (done) return json(200, { ...JSON.parse(done), repeated: true });
      const sent = await sendMail(g.fetch, await accessFor(g, sid), read);
      await g.store.put(keys.done(sid, read.actionId), JSON.stringify(sent), { expirationTtl: SENT_TTL });
      return json(200, sent);
    }

    if (path === '/google/calendar' && request.method === 'POST') {
      const read = readEvent(await request.json().catch(() => null));
      if (typeof read === 'string') return json(400, { error: 'bad_request', message: read });
      const done = await g.store.get(keys.done(sid, read.actionId));
      if (done) return json(200, { ...JSON.parse(done), repeated: true });
      const added = await addEvent(g.fetch, await accessFor(g, sid), read);
      await g.store.put(keys.done(sid, read.actionId), JSON.stringify({ id: added.id, htmlLink: added.htmlLink }), { expirationTtl: SENT_TTL });
      return json(200, { id: added.id, htmlLink: added.htmlLink });
    }

    return json(404, { error: 'not_found' });
  } catch (e) {
    if (e instanceof GoogleError) return json(e.status, { error: e.kind, message: e.message });
    throw e;
  }
}
