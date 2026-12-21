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
 *   POST /auth/google/start, /auth/apple/start, /auth/apple/callback, /auth/ticket
 *                            signing in with Google or Apple (22 Dec, see signin.ts)  · open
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
import { speakResponse, type VoiceEnv } from './voice';
import { appleReady, backTo, googleReady, issueTicket, mayEnter, readLoginState, redeemTicket, safeReturn, startUrl, whoIs, type Provider, type SignInEnv } from './signin';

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
  /** KV namespace: refresh tokens, one-time sign-in states, sent action ids, wrong-code counters. */
  GOOGLE_TOKENS?: TokenStore;
  /** Comma-separated web origins that may call the server from a browser (wrangler.toml [vars]). */
  ALLOWED_ORIGINS?: string;
} & Omit<SignInEnv, 'SESSION_SECRET' | 'GOOGLE_CLIENT_ID' | 'GOOGLE_CLIENT_SECRET' | 'GOOGLE_TOKENS' | 'ALLOWED_ORIGINS'> &
  Omit<VoiceEnv, 'GOOGLE_TOKENS'>;

/** Web origins allowed when ALLOWED_ORIGINS is not set: the Expo web dev server on this computer. */
export const DEFAULT_ORIGINS = ['http://localhost:8081', 'http://127.0.0.1:8081', 'http://localhost:19006'];
/** Wrong access codes from one address before /session answers 429 for a while. */
export const MAX_WRONG_CODES = 5;
export const WRONG_CODE_WINDOW = 15 * 60; // seconds
/** A /model request may carry at most this much text (system + messages), so one call stays cheap. */
export const MAX_PROMPT_CHARS = 40_000;
export const MAX_MESSAGES = 20;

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
  if (b.messages.length > MAX_MESSAGES) return `at most ${MAX_MESSAGES} messages`;
  const chars = b.system.length + b.messages.reduce((n, m) => n + m.content.length, 0);
  if (chars > MAX_PROMPT_CHARS) return `the prompt may have at most ${MAX_PROMPT_CHARS} characters`;
  const maxTokens = b.maxTokens ?? 2048;
  if (!Number.isInteger(maxTokens) || maxTokens < 1 || maxTokens > MAX_TOKENS) return `maxTokens must be 1–${MAX_TOKENS}`;
  return { model: b.model as ServerModel, system: b.system, messages: b.messages, maxTokens, cacheSystem: b.cacheSystem !== false };
}

const bearer = (request: Request) => {
  const header = request.headers.get('authorization') ?? '';
  return header.startsWith('Bearer ') ? header.slice(7).trim() : null;
};

/** The web origins that may call the server from a browser (the app on a phone sends no Origin). */
export function allowedOrigins(env: Pick<Env, 'ALLOWED_ORIGINS'>): string[] {
  const list = (env.ALLOWED_ORIGINS ?? '').split(',').map((o) => o.trim().replace(/\/+$/, '')).filter(Boolean);
  return list.length ? list : DEFAULT_ORIGINS;
}

/** CORS for the web demo: only listed origins get the headers; others are left to the browser to block. */
function withCors(response: Response, origin: string | null, env: Env): Response {
  if (!origin || !allowedOrigins(env).includes(origin)) return response;
  const headers = new Headers(response.headers);
  headers.set('access-control-allow-origin', origin);
  headers.set('vary', 'Origin');
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
}

export async function handle(request: Request, env: Env, deps: Deps): Promise<Response> {
  const started = deps.now().getTime();
  const path = new URL(request.url).pathname.replace(/\/+$/, '') || '/';
  const origin = request.headers.get('origin');
  const extra: Partial<LogLine> = {};
  let response: Response;
  if (request.method === 'OPTIONS') {
    // Preflight of a browser call (web demo). Only listed origins get an answer they can use.
    const ok = !!origin && allowedOrigins(env).includes(origin);
    response = ok
      ? new Response(null, {
          status: 204,
          headers: {
            'access-control-allow-origin': origin!,
            'access-control-allow-methods': 'GET, POST, DELETE, OPTIONS',
            'access-control-allow-headers': 'authorization, content-type',
            'access-control-max-age': '600',
            vary: 'Origin',
          },
        })
      : new Response(null, { status: 403 });
    deps.log({ method: request.method, path, status: response.status, ms: deps.now().getTime() - started });
    return response;
  }
  try {
    response = await route(request, path, env, deps, extra);
  } catch {
    response = json(500, { error: 'server_error' });
  }
  deps.log({ method: request.method, path, status: response.status, ms: deps.now().getTime() - started, ...extra });
  return withCors(response, origin, env);
}

/** Counts wrong access codes per address in KV, so the code cannot be guessed (BM-096 safety). */
async function tooManyWrongCodes(request: Request, env: Env, add: boolean): Promise<boolean> {
  const store = env.GOOGLE_TOKENS;
  if (!store) return false;
  const ip = request.headers.get('cf-connecting-ip') ?? 'unknown';
  const key = `wrongcode:${ip}`;
  const count = Number((await store.get(key)) ?? 0) || 0;
  if (count >= MAX_WRONG_CODES) return true;
  if (add) await store.put(key, String(count + 1), { expirationTtl: WRONG_CODE_WINDOW });
  return false;
}

async function route(request: Request, path: string, env: Env, deps: Deps, extra: Partial<LogLine>): Promise<Response> {
  // Open: is the server up.
  if (path === '/health' && request.method === 'GET') return json(200, { ok: true, service: 'beemy-server' });

  // Open, but only with the signed one-time state that a signed-in app asked for (BM-091).
  if (path === '/auth/google/callback' && request.method === 'GET') return googleCallback(request, env, deps);

  // Open: signing in with Google or Apple (22 Dec).
  if ((path === '/auth/google/start' || path === '/auth/apple/start') && request.method === 'POST') {
    const provider: Provider = path.includes('google') ? 'google' : 'apple';
    if (provider === 'google' ? !googleReady(env) : !appleReady(env) || !env.GOOGLE_TOKENS) return json(503, { error: `${provider}_not_set_up` });
    const body = (await request.json().catch(() => null)) as { returnTo?: unknown } | null;
    const returnTo = safeReturn(body?.returnTo, allowedOrigins(env));
    if (!returnTo) return json(400, { error: 'bad_return_address' });
    return json(200, { authUrl: await startUrl(env, provider, new URL(request.url).origin, returnTo, deps.now()) });
  }
  if (path === '/auth/apple/callback' && request.method === 'POST') {
    // Apple posts an ordinary form (application/x-www-form-urlencoded).
    const form = new URLSearchParams(await request.text().catch(() => ''));
    return loginCallback(request, env, deps, form.get('state') ?? '', form.get('code'), form.get('user') ?? undefined, 303);
  }
  if (path === '/auth/ticket' && request.method === 'POST') {
    if (!env.GOOGLE_TOKENS) return json(503, { error: 'not_set_up' });
    const body = (await request.json().catch(() => null)) as { ticket?: unknown } | null;
    const signedIn = await redeemTicket(env.GOOGLE_TOKENS, body?.ticket);
    return signedIn ? json(200, signedIn) : json(404, { error: 'ticket_not_found' });
  }

  // Open, but needs the access code: hands out a session token.
  if (path === '/session' && request.method === 'POST') {
    if (await tooManyWrongCodes(request, env, false)) return json(429, { error: 'too_many_attempts', retryAfterSeconds: WRONG_CODE_WINDOW });
    const body = (await request.json().catch(() => null)) as { accessCode?: unknown } | null;
    const code = typeof body?.accessCode === 'string' ? body.accessCode : '';
    if (!env.ACCESS_CODE || !env.SESSION_SECRET || !sameText(code, env.ACCESS_CODE)) {
      await tooManyWrongCodes(request, env, true);
      return json(401, { error: 'wrong_access_code' });
    }
    return json(200, await createSessionToken(env.SESSION_SECRET, deps.now()));
  }

  // BM-107: Beemy's natural voice. The web demo (an allowed Origin) or a signed-in app; daily limits inside.
  if (path === '/voice' && request.method === 'POST') {
    const origin = request.headers.get('origin');
    const byOrigin = !!origin && allowedOrigins(env).includes(origin);
    const t = bearer(request);
    const bySession = !!t && (await verifySessionToken(t, env.SESSION_SECRET, deps.now()));
    if (!byOrigin && !bySession) return json(401, { error: 'no_session' });
    return speakResponse(request, env, deps.fetch ?? ((i, init) => fetch(i, init)), deps.now());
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

/** Google or Apple sent the person back after signing in: a session, under a one-time ticket, for the app. */
async function loginCallback(request: Request, env: Env, deps: Deps, state: string, code: string | null, appleUser?: string, status = 302): Promise<Response> {
  const login = state ? await readLoginState(state, env.SESSION_SECRET, deps.now()) : null;
  const store = env.GOOGLE_TOKENS;
  if (!login || !store) return page(400, 'This sign-in link has expired. Start again from the app.', 'Bu giriş bağlantısının süresi doldu. Uygulamadan yeniden başlayın.');
  if (await store.get(`state:${state}`)) return backTo(login.returnTo, 'beemy_signin_error', 'expired', status);
  await store.put(`state:${state}`, 'used', { expirationTtl: STATE_TTL });
  if (!code) return backTo(login.returnTo, 'beemy_signin_error', 'cancelled', status);
  const origin = new URL(request.url).origin;
  const fetchFn = deps.fetch ?? ((input: string, init?: RequestInit) => fetch(input, init));
  let who: Awaited<ReturnType<typeof whoIs>>;
  try {
    who = await whoIs(env, login.provider, origin, code, fetchFn, deps.now(), appleUser);
  } catch {
    who = 'provider_unreachable';
  }
  if (typeof who === 'string') return backTo(login.returnTo, 'beemy_signin_error', who, status);
  if (!mayEnter(env, who.email)) return backTo(login.returnTo, 'beemy_signin_error', 'not_allowed', status);
  return backTo(login.returnTo, 'beemy_ticket', await issueTicket(env, store, who, deps.now()), status);
}

async function googleCallback(request: Request, env: Env, deps: Deps): Promise<Response> {
  const loginState = new URL(request.url).searchParams.get('state') ?? '';
  if (await readLoginState(loginState, env.SESSION_SECRET, deps.now())) return loginCallback(request, env, deps, loginState, new URL(request.url).searchParams.get('code'));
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
