import { handle, type Env } from '../../server/src/handler';
import { getMode } from '@/execution/mode';
import { connectLive, disconnectLive, fakeModel, modelGateway, serverIsUp, sessionToken } from './index';

/**
 * BM-089 story test: the app works in live mode with no key in the app code,
 * and a request without a session token is refused. The "server" here is the
 * real handler with the BM-087 fake model behind it; fetch is routed to it.
 */

const env: Env = { ANTHROPIC_API_KEY: 'only-on-the-server', SESSION_SECRET: 'secret-for-tests', ACCESS_CODE: 'bee-2026' };
const realFetch = globalThis.fetch;
const model = fakeModel(() => '{"goal":"bus to İzmir"}');

beforeEach(() => {
  disconnectLive();
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) =>
    handle(new Request(String(input), init), env, {
      callModel: (r) => model(r, new AbortController().signal),
      now: () => new Date(),
      log: () => undefined,
    })) as typeof fetch;
});
afterEach(() => {
  globalThis.fetch = realFetch;
});

it('live mode: the access code gives a session, the shared gateway then reaches the model through the server', async () => {
  expect(await serverIsUp('https://beemy.example/')).toBe(true);
  const live = await connectLive('https://beemy.example/', 'bee-2026');
  expect(live.serverUrl).toBe('https://beemy.example');
  expect(sessionToken()).toBe(live.token);
  const { text, call } = await modelGateway().ask({ runId: 'r1', purpose: 'parse', system: 'You are Beemy.', messages: [{ role: 'user', content: 'Bus to İzmir' }] });
  expect(text).toBe('{"goal":"bus to İzmir"}');
  expect(call.model).toBe('claude-haiku-5-5');
  expect(model.calls.at(-1)?.model).toBe('claude-haiku-5-5');
});

it('a wrong access code is refused; without a session the server refuses every model call', async () => {
  await expect(connectLive('https://beemy.example', 'guess')).rejects.toThrow('Wrong access code');
  const res = await fetch('https://beemy.example/model', { method: 'POST', body: JSON.stringify({ model: 'claude-haiku-5-5', system: 's', messages: [{ role: 'user', content: 'x' }] }) });
  expect(res.status).toBe(401);
});

it('after disconnecting, the gateway has no token and asks for a session again', async () => {
  await connectLive('https://beemy.example', 'bee-2026');
  disconnectLive();
  expect(sessionToken()).toBeNull();
  await expect(modelGateway().ask({ runId: 'r', purpose: 'p', system: 's', messages: [{ role: 'user', content: 'x' }] })).rejects.toThrow('No session');
});

it('BM-090: connecting switches the app to live mode, disconnecting back to research', async () => {
  await connectLive('https://beemy.example', 'bee-2026');
  expect(getMode()).toBe('live');
  disconnectLive();
  expect(getMode()).toBe('research');
});
