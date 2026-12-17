import { fakeModel } from '../../src/model/transport';
import type { TokenStore } from './google';
import { DEFAULT_ORIGINS, allowedOrigins, MAX_PROMPT_CHARS, MAX_WRONG_CODES, handle, readModelRequest, type Deps, type Env } from './handler';

/** 17 Dec hardening: web demo (CORS for listed origins only), no guessing the access code, cheap calls only. */

function memoryStore(): TokenStore {
  const data = new Map<string, string>();
  return { get: async (k) => data.get(k) ?? null, put: async (k, v) => { data.set(k, v); }, delete: async (k) => { data.delete(k); } };
}
const base: Env = { ANTHROPIC_API_KEY: 'test-key-not-real', SESSION_SECRET: 'session-secret-for-tests', ACCESS_CODE: 'bee-2026' };
const model = fakeModel(() => 'ok');
const deps: Deps = { callModel: (r) => model(r, new AbortController().signal), now: () => new Date('2026-12-17T10:00:00Z'), log: () => undefined };
const call = (env: Env, path: string, init: RequestInit = {}) => handle(new Request(`https://beemy.example${path}`, init), env, deps);
const session = (env: Env, code: string, ip = '203.0.113.7', origin?: string) =>
  call(env, '/session', { method: 'POST', body: JSON.stringify({ accessCode: code }), headers: { 'cf-connecting-ip': ip, ...(origin ? { origin } : {}) } });

describe('CORS for the web demo', () => {
  it('answers the preflight of a listed origin and adds the header to the answer', async () => {
    const pre = await call(base, '/session', { method: 'OPTIONS', headers: { origin: DEFAULT_ORIGINS[0], 'access-control-request-method': 'POST' } });
    expect(pre.status).toBe(204);
    expect(pre.headers.get('access-control-allow-origin')).toBe(DEFAULT_ORIGINS[0]);
    expect(pre.headers.get('access-control-allow-headers')).toContain('authorization');
    const res = await session(base, 'bee-2026', '203.0.113.1', DEFAULT_ORIGINS[0]);
    expect(res.status).toBe(200);
    expect(res.headers.get('access-control-allow-origin')).toBe(DEFAULT_ORIGINS[0]);
  });

  it('an unlisted site gets no CORS header, so a browser keeps it out', async () => {
    const env = { ...base, ALLOWED_ORIGINS: 'https://beemy-demo.example' };
    expect((await call(env, '/model', { method: 'OPTIONS', headers: { origin: 'https://evil.example' } })).status).toBe(403);
    const res = await session(env, 'bee-2026', '203.0.113.2', 'https://evil.example');
    expect(res.headers.get('access-control-allow-origin')).toBeNull();
    expect((await session(env, 'bee-2026', '203.0.113.2', 'https://beemy-demo.example')).headers.get('access-control-allow-origin')).toBe('https://beemy-demo.example');
  });
});

describe('the access code cannot be guessed', () => {
  it(`after ${MAX_WRONG_CODES} wrong codes the address gets 429, even with the right code; others are not affected`, async () => {
    const env = { ...base, GOOGLE_TOKENS: memoryStore() };
    for (let i = 0; i < MAX_WRONG_CODES; i++) expect((await session(env, `guess-${i}`)).status).toBe(401);
    expect((await session(env, 'bee-2026')).status).toBe(429);
    expect((await session(env, 'bee-2026', '198.51.100.9')).status).toBe(200);
  });
});

describe('one model call stays small', () => {
  it('refuses a prompt over the size limit', () => {
    const big = 'x'.repeat(MAX_PROMPT_CHARS + 1);
    expect(readModelRequest({ model: 'claude-haiku-5-5', system: 's', messages: [{ role: 'user', content: big }] })).toMatch(/at most/);
    expect(typeof readModelRequest({ model: 'claude-haiku-5-5', system: 's', messages: [{ role: 'user', content: 'hi' }] })).toBe('object');
  });
});

describe('the Codespace web demo can reach the server (17 Dec)', () => {
  it('lists the Codespace address in wrangler.toml', () => {
    const toml = require('fs').readFileSync(require('path').join(__dirname, '..', 'wrangler.toml'), 'utf8') as string;
    const line = toml.split('\n').find((l) => l.startsWith('ALLOWED_ORIGINS')) ?? '';
    const value = line.slice(line.indexOf('"') + 1, line.lastIndexOf('"'));
    expect(allowedOrigins({ ALLOWED_ORIGINS: value })).toContain('https://urban-space-dollop-x6xpgrwj96wcxjp-8081.app.github.dev');
  });
});
