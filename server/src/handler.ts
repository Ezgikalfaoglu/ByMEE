/**
 * The Beemy server (BM-089, Berfin): one small Cloudflare Worker.
 *
 *   GET  /health      open: is the server up
 *   POST /session     the demo access code → a session token
 *   POST /model       the language model (BM-087 gateway contract)  · needs a session
 *   /google/*, /search  live tools (BM-091, BM-094)                  · needs a session
 *
 * Every endpoint except /health and /session answers 401 without a valid
 * session token. Keys live only in the Worker's secrets (env). The logs never
 * contain bodies, tokens or personal data: only method, path, status, time,
 * the model and token counts.
 */

import { createSessionToken, sameText, verifySessionToken } from './session';

export type Env = {
  /** Claude API key of this environment (dev or demo), a Worker secret. */
  ANTHROPIC_API_KEY: string;
  /** Signs session tokens, a Worker secret. */
  SESSION_SECRET: string;
  /** The code the team types once in the app to get a session, a Worker secret. */
  ACCESS_CODE: string;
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

  // Open, but needs the access code: hands out a session token.
  if (path === '/session' && request.method === 'POST') {
    const body = (await request.json().catch(() => null)) as { accessCode?: unknown } | null;
    const code = typeof body?.accessCode === 'string' ? body.accessCode : '';
    if (!env.ACCESS_CODE || !env.SESSION_SECRET || !sameText(code, env.ACCESS_CODE)) return json(401, { error: 'wrong_access_code' });
    return json(200, await createSessionToken(env.SESSION_SECRET, deps.now()));
  }

  // Everything else needs a valid session token.
  if (!(await verifySessionToken(bearer(request), env.SESSION_SECRET, deps.now()))) return json(401, { error: 'no_session' });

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

  // Live tools come with BM-091 (Google) and BM-094 (search); already behind the session check.
  if (path.startsWith('/google') || path === '/search') return json(501, { error: 'not_yet', story: path === '/search' ? 'BM-094' : 'BM-091' });

  return json(404, { error: 'not_found' });
}
