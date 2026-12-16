// Jest runs on Node; the server has no Node type definitions, so the two helpers are declared here.
declare const require: (name: string) => any; // eslint-disable-line @typescript-eslint/no-explicit-any
declare const __dirname: string;
import { fakeModel } from '../../src/model/transport';
import { handle, readModelRequest, UpstreamError, type Deps, type Env, type LogLine, type ModelRequest } from './handler';
import { createSessionToken, verifySessionToken } from './session';

/**
 * BM-089: the server answers nothing without a session token (except /health),
 * keeps the key in env only, and logs no personal data. The model is the
 * BM-087 fake model; nothing calls the real Claude API here.
 */

const env: Env = { ANTHROPIC_API_KEY: 'test-key-not-real', SESSION_SECRET: 'session-secret-for-tests', ACCESS_CODE: 'bee-2026' };
const NOW = new Date('2026-12-16T10:00:00Z');

function deps(callModel?: Deps['callModel']) {
  const lines: LogLine[] = [];
  const model = fakeModel((req) => `echo: ${req.messages[0].content}`, { version: (m) => `${m}@2026-11-01` });
  const d: Deps = {
    callModel: callModel ?? ((request: ModelRequest) => model(request, new AbortController().signal)),
    now: () => NOW,
    log: (line) => lines.push(line),
  };
  return { d, lines, model };
}

const req = (path: string, init: RequestInit & { token?: string } = {}) => {
  const headers = new Headers(init.headers);
  if (init.token) headers.set('authorization', `Bearer ${init.token}`);
  return new Request(`https://beemy.example${path}`, { ...init, headers });
};

const modelBody = (extra: Partial<ModelRequest> = {}) =>
  JSON.stringify({ model: 'claude-haiku-5-5', system: 'You are Beemy.', messages: [{ role: 'user', content: 'hello' }], maxTokens: 512, cacheSystem: true, ...extra });

async function session() {
  const { d } = deps();
  const res = await handle(req('/session', { method: 'POST', body: JSON.stringify({ accessCode: 'bee-2026' }) }), env, d);
  return ((await res.json()) as { token: string }).token;
}

describe('health and session', () => {
  it('GET /health is open', async () => {
    const res = await handle(req('/health'), env, deps().d);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true, service: 'beemy-server' });
  });

  it('POST /session gives a token only for the right access code', async () => {
    const wrong = await handle(req('/session', { method: 'POST', body: JSON.stringify({ accessCode: 'guess' }) }), env, deps().d);
    expect(wrong.status).toBe(401);
    const right = await handle(req('/session', { method: 'POST', body: JSON.stringify({ accessCode: 'bee-2026' }) }), env, deps().d);
    expect(right.status).toBe(200);
    const body = (await right.json()) as { token: string; expiresAt: string };
    expect(body.token.split('.')).toHaveLength(3);
    expect(body.expiresAt).toBe('2027-01-15T10:00:00.000Z'); // 30 days
  });

  it('no session can be made when the server has no access code set', async () => {
    const res = await handle(req('/session', { method: 'POST', body: JSON.stringify({ accessCode: '' }) }), { ...env, ACCESS_CODE: '' }, deps().d);
    expect(res.status).toBe(401);
  });

  it('tokens: forged, expired or signed with another secret are refused', async () => {
    const { token } = await createSessionToken(env.SESSION_SECRET, NOW);
    expect(await verifySessionToken(token, env.SESSION_SECRET, NOW)).toBe(true);
    expect(await verifySessionToken(token, 'other-secret', NOW)).toBe(false);
    expect(await verifySessionToken(`${token}x`, env.SESSION_SECRET, NOW)).toBe(false);
    expect(await verifySessionToken(token, env.SESSION_SECRET, new Date('2027-02-01T00:00:00Z'))).toBe(false);
    const [, random, sig] = token.split('.');
    expect(await verifySessionToken(`9999999999999.${random}.${sig}`, env.SESSION_SECRET, NOW)).toBe(false);
    expect(await verifySessionToken(null, env.SESSION_SECRET, NOW)).toBe(false);
  });
});

describe('every endpoint except /health is protected', () => {
  it.each([
    ['POST', '/model'],
    ['GET', '/model'],
    ['POST', '/google/inbox'],
    ['POST', '/search'],
    ['GET', '/anything'],
  ])('%s %s without a session token → 401, the model is never called', async (method, path) => {
    const callModel = jest.fn();
    const res = await handle(req(path, { method, body: method === 'POST' ? modelBody() : undefined }), env, deps(callModel).d);
    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({ error: 'no_session' });
    expect(callModel).not.toHaveBeenCalled();
  });

  it('a wrong token is refused too', async () => {
    const res = await handle(req('/model', { method: 'POST', body: modelBody(), token: 'not.a.token' }), env, deps().d);
    expect(res.status).toBe(401);
  });
});

describe('POST /model', () => {
  it('with a session: calls the model and answers in the BM-087 gateway shape', async () => {
    const token = await session();
    const { d, model } = deps();
    const res = await handle(req('/model', { method: 'POST', body: modelBody(), token }), env, d);
    expect(res.status).toBe(200);
    const body = (await res.json()) as { text: string; model: string; usage: { inputTokens: number } };
    expect(body.text).toBe('echo: hello');
    expect(body.model).toBe('claude-haiku-5-5@2026-11-01');
    expect(body.usage.inputTokens).toBeGreaterThan(0);
    expect(model.calls[0]).toMatchObject({ model: 'claude-haiku-5-5', maxTokens: 512, cacheSystem: true });
  });

  it('only Haiku 5.5 and Sonnet 5.5, at most 4096 tokens, a user message first', () => {
    expect(readModelRequest(JSON.parse(modelBody()))).toMatchObject({ model: 'claude-haiku-5-5' });
    expect(readModelRequest(JSON.parse(modelBody({ model: 'claude-sonnet-5-5' })))).toMatchObject({ model: 'claude-sonnet-5-5' });
    expect(readModelRequest(JSON.parse(modelBody({ model: 'claude-opus-5-5' as never })))).toMatch('model must be');
    expect(readModelRequest(JSON.parse(modelBody({ maxTokens: 100000 })))).toMatch('maxTokens');
    expect(readModelRequest(JSON.parse(modelBody({ messages: [{ role: 'assistant', content: 'x' }] })))).toMatch('first message');
    expect(readModelRequest(JSON.parse(modelBody({ messages: [] })))).toMatch('non-empty');
    expect(readModelRequest(null)).toMatch('JSON');
  });

  it('a bad body is 400 and the model is not called', async () => {
    const token = await session();
    const callModel = jest.fn();
    const res = await handle(req('/model', { method: 'POST', body: modelBody({ model: 'gpt' as never }), token }), env, deps(callModel).d);
    expect(res.status).toBe(400);
    expect(callModel).not.toHaveBeenCalled();
  });

  it.each([
    ['rate_limited', 429],
    ['unavailable', 502],
    ['refused', 422],
    ['bad_request', 400],
    ['server_key', 500],
  ] as const)('model error %s → %d (the app retries 429 and 5xx once)', async (kind, status) => {
    const token = await session();
    const res = await handle(
      req('/model', { method: 'POST', body: modelBody(), token }),
      env,
      deps(async () => {
        throw new UpstreamError(kind, 'x');
      }).d,
    );
    expect(res.status).toBe(status);
  });
});

describe('logs without personal data', () => {
  it('a log line has method, path, status, time, model and token counts; never the text, token or key', async () => {
    const token = await session();
    const { d, lines } = deps();
    await handle(req('/model', { method: 'POST', body: modelBody({ messages: [{ role: 'user', content: 'my phone is 555 010 2030' }] }), token }), env, d);
    expect(lines).toHaveLength(1);
    expect(Object.keys(lines[0]).sort()).toEqual(['inputTokens', 'method', 'model', 'ms', 'outputTokens', 'path', 'status']);
    const logged = JSON.stringify(lines);
    expect(logged).not.toContain('555');
    expect(logged).not.toContain(token);
    expect(logged).not.toContain(env.ANTHROPIC_API_KEY);
  });
});

describe('live tools behind the session check', () => {
  it('/google answers 503 while Google is not set up (BM-091); /search waits for BM-094 (501)', async () => {
    const token = await session();
    expect((await handle(req('/google/inbox', { token }), env, deps().d)).status).toBe(503);
    expect((await handle(req('/search', { method: 'POST', token }), env, deps().d)).status).toBe(501);
  });
});

it('no key is written in the server files; the key is only read from env', () => {
  const fs = require('fs') as { readdirSync(d: string): string[]; readFileSync(f: string, e: string): string };
  const path = require('path') as { join(...p: string[]): string };
  const root = path.join(__dirname, '..');
  const files = [
    ...fs.readdirSync(path.join(root, 'src')).map((f) => path.join(root, 'src', f)),
    path.join(root, 'wrangler.toml'),
    path.join(root, '.dev.vars.example'),
    path.join(root, 'README.md'),
  ];
  for (const f of files) expect(fs.readFileSync(f, 'utf8')).not.toMatch(/sk-ant-[A-Za-z0-9]/);
  expect(fs.readFileSync(path.join(root, '.gitignore'), 'utf8')).toMatch(/^\.dev\.vars$/m);
});
