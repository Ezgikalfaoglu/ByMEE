import { scenarioSet } from '../../eval/schema/scenarios';
import {
  DEFAULT_MODEL,
  HARD_MODEL,
  ModelBudgetError,
  ModelSchemaError,
  TransportError,
  costOf,
  createModelGateway,
  fakeModel,
  modelGateway,
  serverTransport,
  setModelGateway,
} from './index';

// Jest runs on Node; the project has no Node type definitions, so the two Node helpers are declared here.
declare const require: (name: string) => any; // eslint-disable-line @typescript-eslint/no-explicit-any
declare const __dirname: string;
const fs = require('fs') as { readdirSync(d: string, o: { withFileTypes: true }): { name: string; isDirectory(): boolean }[]; readFileSync(f: string, e: string): string };
const path = require('path') as { resolve(...p: string[]): string; join(...p: string[]): string };

/** BM-087: one gateway, the right model, time-out and one retry, costs and limits, records, no key in the app. */

const SYSTEM = 'You are Beemy. Answer with the task definition as JSON.';
const user = (content: string) => [{ role: 'user' as const, content }];
const version = (model: string) => `${model}@2026-11-01`;

describe('which model', () => {
  it('Haiku 5.5 by default', async () => {
    const t = fakeModel(() => 'ok', { version });
    const g = createModelGateway({ transport: t });
    const { call } = await g.ask({ runId: 'r1', purpose: 'parse', system: SYSTEM, messages: user('hi') });
    expect(t.calls[0].model).toBe('claude-haiku-5-5');
    expect(call).toMatchObject({ model: DEFAULT_MODEL, version: 'claude-haiku-5-5@2026-11-01', hardReason: null });
  });

  it.each(['plan_change', 'conflict'] as const)('Sonnet 5.5 only for a hard step (%s)', async (hard) => {
    const t = fakeModel(() => 'ok');
    const g = createModelGateway({ transport: t });
    const { call } = await g.ask({ runId: 'r1', purpose: 'plan', system: SYSTEM, messages: user('hi'), hard });
    expect(t.calls[0].model).toBe('claude-sonnet-5-5');
    expect(call).toMatchObject({ model: HARD_MODEL, hardReason: hard });
  });

  it('an evaluation uses one fixed model for every call, hard or not', async () => {
    const t = fakeModel(() => 'ok');
    const g = createModelGateway({ transport: t, fixedModel: 'claude-haiku-5-5' });
    await g.ask({ runId: 'r1', purpose: 'plan', system: SYSTEM, messages: user('a'), hard: 'plan_change' });
    await g.ask({ runId: 'r1', purpose: 'parse', system: SYSTEM, messages: user('b') });
    expect(t.calls.map((c) => c.model)).toEqual(['claude-haiku-5-5', 'claude-haiku-5-5']);
  });
});

describe('cost', () => {
  it('Haiku: $0.10 / $0.50 per million tokens up to 100,000 prompt tokens', () => {
    expect(costOf('claude-haiku-5-5', { inputTokens: 1_000_000, outputTokens: 0, cacheReadTokens: 0 })).toBe(0.5); // long prompt: 5x
    expect(costOf('claude-haiku-5-5', { inputTokens: 100_000, outputTokens: 0, cacheReadTokens: 0 })).toBe(0.01);
    expect(costOf('claude-haiku-5-5', { inputTokens: 2_000, outputTokens: 1_000, cacheReadTokens: 0 })).toBe(0.0007);
  });

  it('Haiku above 100,000 prompt tokens: every rate five times higher', () => {
    const usage = { inputTokens: 100_001, outputTokens: 1_000, cacheReadTokens: 0 };
    expect(costOf('claude-haiku-5-5', usage)).toBeCloseTo((100_001 * 0.5 + 1_000 * 2.5) / 1e6, 5);
  });

  it('Sonnet: $2 / $10 per million; cache reads cost a tenth', () => {
    expect(costOf('claude-sonnet-5-5', { inputTokens: 1_000, outputTokens: 1_000, cacheReadTokens: 10_000 })).toBe(0.014);
  });
});

describe('time-out and one retry', () => {
  it('a slow first call times out and the second one is used', async () => {
    let call = 0;
    const slowOnce = fakeModel(() => 'late but fine', {});
    const t = Object.assign(
      async (req: Parameters<typeof slowOnce>[0], signal: AbortSignal) => {
        call += 1;
        if (call === 1) await new Promise((r) => setTimeout(r, 80));
        if (signal.aborted) throw new TransportError('aborted', true);
        return slowOnce(req, signal);
      },
      { calls: slowOnce.calls },
    );
    const g = createModelGateway({ transport: t, timeoutMs: 20 });
    const { call: line } = await g.ask({ runId: 'r1', purpose: 'parse', system: SYSTEM, messages: user('x') });
    expect(line.attempts).toBe(2);
  });

  it('two time-outs in a row fail (only one retry)', async () => {
    const t = fakeModel(() => 'never', { delayMs: 80 });
    const g = createModelGateway({ transport: t, timeoutMs: 20 });
    await expect(g.ask({ runId: 'r1', purpose: 'parse', system: SYSTEM, messages: user('x') })).rejects.toThrow('did not answer in time');
    expect(t.calls).toHaveLength(2);
  });

  it('a rate limit (429) is retried once; a bad request (400) is not', async () => {
    const rate = fakeModel(() => 'ok', { fail: (n) => (n === 1 ? new TransportError('429', true, 429) : null) });
    const g1 = createModelGateway({ transport: rate });
    expect((await g1.ask({ runId: 'r', purpose: 'p', system: SYSTEM, messages: user('x') })).call.attempts).toBe(2);

    const bad = fakeModel(() => 'ok', { fail: () => new TransportError('400', false, 400) });
    const g2 = createModelGateway({ transport: bad });
    await expect(g2.ask({ runId: 'r', purpose: 'p', system: SYSTEM, messages: user('x') })).rejects.toThrow('400');
    expect(bad.calls).toHaveLength(1);
  });
});

describe('monthly limit', () => {
  it('stops before the call once the month is spent; a new month starts at zero', async () => {
    let now = new Date('2026-12-14T10:00:00Z');
    const t = fakeModel(() => 'x'.repeat(4_000)); // ~1,000 output tokens
    const g = createModelGateway({ transport: t, monthlyLimitUsd: 0.0001, now: () => now });
    await g.ask({ runId: 'r1', purpose: 'p', system: SYSTEM, messages: user('a') });
    await expect(g.ask({ runId: 'r1', purpose: 'p', system: SYSTEM, messages: user('b') })).rejects.toBeInstanceOf(ModelBudgetError);
    expect(t.calls).toHaveLength(1); // nothing was sent the second time
    expect(g.monthlySpend()).toMatchObject({ month: '2026-12', limitUsd: 0.0001 });

    now = new Date('2027-01-02T10:00:00Z');
    await expect(g.ask({ runId: 'r2', purpose: 'p', system: SYSTEM, messages: user('c') })).resolves.toBeTruthy();
  });
});

describe('checked answers (schema)', () => {
  const asJson = (text: string) => {
    try {
      return JSON.parse(text) as { goal: string };
    } catch {
      return null;
    }
  };

  it('Haiku fails the check twice: the third try goes to Sonnet with the reason', async () => {
    const t = fakeModel((req) => (req.model === 'claude-sonnet-5-5' ? '{"goal":"hotel"}' : 'not json'));
    const g = createModelGateway({ transport: t });
    const { value, call } = await g.askJson({ runId: 'r1', purpose: 'parse', system: SYSTEM, messages: user('x') }, asJson);
    expect(value).toEqual({ goal: 'hotel' });
    expect(t.calls.map((c) => c.model)).toEqual(['claude-haiku-5-5', 'claude-haiku-5-5', 'claude-sonnet-5-5']);
    expect(call.hardReason).toBe('schema_failed_twice');
    expect(g.runRecord('r1').calls).toHaveLength(3);
  });

  it('a good first answer needs one call; nothing passing ends with an error', async () => {
    const good = fakeModel(() => '{"goal":"bus"}');
    const g1 = createModelGateway({ transport: good });
    await g1.askJson({ runId: 'r', purpose: 'parse', system: SYSTEM, messages: user('x') }, asJson);
    expect(good.calls).toHaveLength(1);

    const never = fakeModel(() => 'nope');
    const g2 = createModelGateway({ transport: never });
    await expect(g2.askJson({ runId: 'r', purpose: 'parse', system: SYSTEM, messages: user('x') }, asJson)).rejects.toBeInstanceOf(ModelSchemaError);
    expect(never.calls).toHaveLength(3);
  });

  it('with a fixed evaluation model, all tries stay on that model', async () => {
    const t = fakeModel(() => 'nope');
    const g = createModelGateway({ transport: t, fixedModel: 'claude-haiku-5-5' });
    await expect(g.askJson({ runId: 'r', purpose: 'parse', system: SYSTEM, messages: user('x') }, asJson)).rejects.toBeInstanceOf(ModelSchemaError);
    expect(new Set(t.calls.map((c) => c.model))).toEqual(new Set(['claude-haiku-5-5']));
  });
});

describe('run record', () => {
  it('story test: one scenario in EN and TR → the record shows the model id and version, the tokens and the cost', async () => {
    const scenario = scenarioSet.find((s) => s.id === 'SEY-01')!;
    const t = fakeModel(() => '{"goal":"hotel in Antalya"}', { version });
    const g = createModelGateway({ transport: t });
    for (const lang of ['en', 'tr'] as const) {
      await g.ask({ runId: `SEY-01-${lang}`, purpose: 'parse', system: SYSTEM, messages: user(scenario.request[lang]) });
      const record = g.runRecord(`SEY-01-${lang}`);
      expect(record.models).toEqual([{ id: 'claude-haiku-5-5', version: 'claude-haiku-5-5@2026-11-01' }]);
      expect(record.totals.inputTokens).toBeGreaterThan(0);
      expect(record.totals.outputTokens).toBeGreaterThan(0);
      expect(record.totals.costUsd).toBeGreaterThan(0);
      expect(record.calls[0]).toMatchObject({ purpose: 'parse', attempts: 1 });
    }
    expect(g.costReport(['SEY-01-en', 'SEY-01-tr']).runs).toHaveLength(2);
  });

  it('records are per run; costs add up; prompt caching marks the fixed system prompt', async () => {
    const t = fakeModel(() => 'answer');
    const g = createModelGateway({ transport: t });
    await g.ask({ runId: 'a', purpose: 'parse', system: SYSTEM, messages: user('one') });
    await g.ask({ runId: 'a', purpose: 'plan', system: SYSTEM, messages: user('two') });
    await g.ask({ runId: 'b', purpose: 'parse', system: SYSTEM, messages: user('three') });
    expect(t.calls.every((c) => c.cacheSystem)).toBe(true);
    const a = g.runRecord('a');
    expect(a.calls.map((c) => c.purpose)).toEqual(['parse', 'plan']);
    expect(a.totals.cacheReadTokens).toBeGreaterThan(0); // second call read the cached system prompt
    expect(a.totals.costUsd).toBeCloseTo(a.calls[0].costUsd + a.calls[1].costUsd, 6);
    expect(g.runRecord('b').calls).toHaveLength(1);
    expect(g.runRecord('none')).toMatchObject({ calls: [], totals: { costUsd: 0 } });
    const report = g.costReport(['a', 'b']);
    expect(report.totalUsd).toBeCloseTo(a.totals.costUsd + g.runRecord('b').totals.costUsd, 6);
  });
});

describe('server transport (the key stays on the server)', () => {
  const realFetch = globalThis.fetch;
  afterEach(() => {
    globalThis.fetch = realFetch;
  });

  it('sends the request with the session token, never a key, and reads the answer', async () => {
    const fetchMock = jest.fn(async () => ({
      ok: true,
      status: 200,
      json: async () => ({ text: 'hi', model: 'claude-haiku-5-5@2026-11-01', stopReason: 'end_turn', usage: { inputTokens: 10, outputTokens: 2, cacheReadTokens: 0 } }),
    }));
    globalThis.fetch = fetchMock as unknown as typeof fetch;
    const g = createModelGateway({ transport: serverTransport('https://beemy.example/api/', () => 'session-123') });
    const { text, call } = await g.ask({ runId: 'r', purpose: 'parse', system: SYSTEM, messages: user('x') });
    expect(text).toBe('hi');
    expect(call.version).toBe('claude-haiku-5-5@2026-11-01');
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://beemy.example/api/model');
    expect((init.headers as Record<string, string>).authorization).toBe('Bearer session-123');
    expect(JSON.stringify(init)).not.toMatch(/x-api-key|sk-ant/);
  });

  it('no session token: refused before anything is sent; a server error is retried once', async () => {
    const fetchMock = jest.fn(async () => ({ ok: false, status: 503, json: async () => ({}) }));
    globalThis.fetch = fetchMock as unknown as typeof fetch;
    const noSession = createModelGateway({ transport: serverTransport('https://beemy.example', () => null) });
    await expect(noSession.ask({ runId: 'r', purpose: 'p', system: SYSTEM, messages: user('x') })).rejects.toThrow('No session');
    expect(fetchMock).not.toHaveBeenCalled();

    const g = createModelGateway({ transport: serverTransport('https://beemy.example', () => 't') });
    await expect(g.ask({ runId: 'r', purpose: 'p', system: SYSTEM, messages: user('x') })).rejects.toThrow('503');
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});

describe('one gateway for the whole app; no API key in the app', () => {
  it('the shared gateway refuses until live mode is set up, and can be replaced', async () => {
    await expect(modelGateway().ask({ runId: 'r', purpose: 'p', system: SYSTEM, messages: user('x') })).rejects.toThrow('not set up');
    const t = fakeModel(() => 'ok');
    setModelGateway(createModelGateway({ transport: t }));
    await modelGateway().ask({ runId: 'r', purpose: 'p', system: SYSTEM, messages: user('x') });
    expect(t.calls).toHaveLength(1);
  });

  it('no app source file holds an Anthropic key or reads one', () => {
    const root = path.resolve(__dirname, '../..');
    const files: string[] = [];
    const walk = (dir: string) => {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) walk(full);
        else if (/\.(ts|tsx|js|json)$/.test(entry.name) && !/\.test\.(ts|tsx)$/.test(entry.name)) files.push(full);
      }
    };
    walk(path.join(root, 'src'));
    walk(path.join(root, 'app'));
    files.push(path.join(root, 'app.json'));
    expect(files.length).toBeGreaterThan(100); // the scan really looked at the app
    const offenders = files.filter((f) => /sk-ant-|ANTHROPIC_API_KEY|x-api-key/.test(fs.readFileSync(f, 'utf8')));
    expect(offenders).toEqual([]);
  });
});
