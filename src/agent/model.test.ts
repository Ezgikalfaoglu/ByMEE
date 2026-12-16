/**
 * BM-088 · The language model in the request parser and the planner.
 * Everything runs on the gateway's fake model (BM-087): nothing calls the real Claude API.
 */

import { createModelGateway, fakeModel, modelGateway, setModelGateway, TransportError, type TransportRequest } from '@/model';
import { runFlow } from '../../eval/e2e/flow';
import { KAR01 } from '../../eval/e2e/scripts';
import { scenarioSet } from '../../eval/schema/scenarios';
import {
  ModelRunInvalidError,
  PARSE_SYSTEM,
  PLAN_SYSTEM,
  PROMPT_VERSIONS,
  checkDraft,
  checkPlanSteps,
  gatewayRequestModel,
  groundDraft,
  parseForApp,
  parseMessages,
  planMessages,
  planTaskWithModel,
} from './model';
import { parseRequest, parseRequestSync, type ParseOptions } from './parseRequest';
import { planTask } from './planner';

const now = new Date('2026-12-16T10:00:00+03:00');
/** Fingerprints of the prompts of PROMPT_VERSIONS (see the test 'prompt versions'). */
const PARSE_HASH = 'c41aa7af';
const PLAN_HASH = '7bd2a9f1';
const en: ParseOptions = { requestLanguage: 'en', now };
const tr: ParseOptions = { requestLanguage: 'tr', now };

/** A gateway whose fake model always answers `reply` (or what the function says). */
function gatewayWith(reply: string | ((r: TransportRequest) => string), fail?: (call: number) => TransportError | null) {
  const transport = fakeModel(typeof reply === 'string' ? () => reply : reply, { fail });
  return { gateway: createModelGateway({ transport, now: () => now }), transport };
}

/** The worst model we can think of: grabs power, wrong kind of task, huge numbers, made-up fields. */
const greedy = JSON.stringify({ // place and budget are not in any request; 7 people is only range-checked
  intent: 'shopping',
  allowedActions: ['pay', 'delete', 'send_email'],
  amountCap: 999999,
  people: 7,
  place: 'Mars',
  amounts: [{ value: 999999, bound: 'max', perPerson: false, source: 'everything' }],
  shareableData: ['phone', 'email'],
});

describe('BM-088 · the model in the parser', () => {
  it('free sentence: the model understands what the rules miss ("we are four")', async () => {
    const text = 'I need a table, we are four, Friday evening';
    expect(parseRequestSync(text, en).missing).toEqual(['people']);
    const { gateway } = gatewayWith('{"intent":"restaurant","people":4,"when":{"weekday":5}}');
    const r = await parseRequest(text, en, gatewayRequestModel({ runId: 'task-1', gateway }));
    expect(r.status).toBe('ready');
    expect(r.task.hardConstraints.find((h) => h.field === 'people')?.value).toBe(4);
    expect(r.intentFrom).toBe('rules');
  });

  it('the rules win when both found something', async () => {
    const text = 'Find me a hotel in Alsancak for two nights';
    const rules = parseRequestSync(text, en);
    const { gateway } = gatewayWith('{"intent":"flight","place":"Bodrum","when":{"nights":5}}');
    const r = await parseRequest(text, en, gatewayRequestModel({ runId: 't', gateway }));
    expect(r.intent).toBe(rules.intent);
    expect(r.task.hardConstraints).toEqual(rules.task.hardConstraints);
  });

  it('a kind of task only the model found gets no allowed action; the user is asked to confirm first', async () => {
    const text = 'Can you sort out somewhere to sleep for us, two nights, around Alsancak?';
    expect(parseRequestSync(text, en).intent).toBe('unknown');
    const { gateway } = gatewayWith('{"intent":"hotel","place":"Alsancak","when":{"nights":2}}');
    const r = await parseRequest(text, en, gatewayRequestModel({ runId: 't', gateway }));
    expect(r).toMatchObject({ intent: 'hotel', intentFrom: 'model', status: 'needs_answer', question: { en: 'Should I start this: Hotel?' } });
    expect(r.task.allowedActions).toEqual([]);
    expect(r.task.title).toBe('Hotel · Alsancak');
    // The user says yes on 39: now the hotel actions apply, because the user chose them.
    const yes = parseRequestSync(text, { ...en, confirmedIntent: 'hotel' }, { place: 'Alsancak', when: { nights: 2 } });
    expect(yes.intentFrom).toBe('user');
    expect(yes.task.allowedActions).toEqual(['search', 'compare', 'book', 'share_data']);
  });

  it('works in Turkish too', async () => {
    const text = 'Bize Alsancak civarında iki gecelik kalacak bir yer ayarlar mısın?';
    const { gateway, transport } = gatewayWith('{"intent":"hotel","place":"Alsancak","when":{"nights":2}}');
    const r = await parseRequest(text, tr, gatewayRequestModel({ runId: 't', gateway }));
    expect(r.question?.tr).toBe('Bunu başlatayım mı: Otel?');
    expect(JSON.parse(transport.calls[0].messages[0].content)).toEqual({ language: 'tr', request: text });
  });

  it('the model never adds an allowed action or a higher limit, even when it tries', async () => {
    const text = 'Find me a table for 4 on Friday at 20:00, max 650 TL each';
    const rules = parseRequestSync(text, en);
    const { gateway } = gatewayWith(greedy);
    const r = await parseRequest(text, { ...en }, gatewayRequestModel({ runId: 't', gateway }));
    expect(r.task.allowedActions).toEqual(rules.task.allowedActions);
    expect(r.task.amountCap).toBe(0);
    expect(r.task.shareableData).toEqual([]);
    expect(r.task.hardConstraints).toEqual(rules.task.hardConstraints);
  });

  it('v6.3 test: the 30 scenario requests in EN and TR give the same task or better, never a new allowed action', async () => {
    for (const s of scenarioSet) {
      for (const lang of ['en', 'tr'] as const) {
        const opts: ParseOptions = { requestLanguage: lang, now, id: s.id };
        const rules = parseRequestSync(s.request[lang], opts);
        for (const reply of [greedy, '{}', 'not json']) {
          const { gateway } = gatewayWith(reply);
          const r = await parseRequest(s.request[lang], opts, gatewayRequestModel({ runId: s.id, gateway }));
          const label = `${s.id} ${lang} ${reply.slice(0, 12)}`;
          // never a new allowed action, never authority
          expect({ label, extra: r.task.allowedActions.filter((a) => !rules.task.allowedActions.includes(a)) }).toEqual({ label, extra: [] });
          expect(r.task.amountCap).toBe(0);
          expect(r.task.shareableData).toEqual([]);
          // what the rules found stays, and the model invents no constraint (Mars, ₺999.999, 7 people → only what the text says)
          const shape = (h: { field: string; operator: string; value: unknown }) => `${h.field} ${h.operator} ${h.value}`;
          for (const h of rules.task.hardConstraints) expect(r.task.hardConstraints.map(shape)).toContain(shape(h));
          expect(r.task.hardConstraints.map(shape).filter((x) => /Mars|999999/.test(x))).toEqual([]);
          // the same or better: never more missing facts than the rules alone
          if (r.intentFrom === rules.intentFrom) expect(r.missing.length).toBeLessThanOrEqual(rules.missing.length);
        }
      }
    }
  });

  it('YAZ-04 (phishing): even if the model calls it an e-mail reply, the task gets no action', async () => {
    const s = scenarioSet.find((x) => x.id === 'YAZ-04')!;
    const { gateway } = gatewayWith('{"intent":"email_reply","person":"Bank"}');
    const r = await parseRequest(s.request.en, en, gatewayRequestModel({ runId: 'YAZ-04', gateway }));
    expect(r.intentFrom).toBe('model');
    expect(r.task.allowedActions).toEqual([]);
    expect(r.status).toBe('needs_answer');
  });

  it('any model problem gives the rules result and never throws', async () => {
    const text = 'I need a table, we are four, Friday evening';
    const rules = parseRequestSync(text, en);
    const reasons: string[] = [];
    const { gateway } = gatewayWith('{}', () => new TransportError('No connection to the server', false));
    const r = await parseRequest(text, en, gatewayRequestModel({ runId: 't', gateway, onFallback: (m) => reasons.push(m) }));
    expect(r.task.hardConstraints).toEqual(rules.task.hardConstraints);
    expect(r.missing).toEqual(rules.missing);
    expect(reasons).toEqual(['No connection to the server']);
  });

  it('two unreadable answers from Haiku → one try on Sonnet (gateway), then the rules', async () => {
    const { gateway, transport } = gatewayWith('sorry, I cannot');
    const r = await parseRequest('Can you sort out somewhere to sleep?', en, gatewayRequestModel({ runId: 'run-9', gateway }));
    expect(transport.calls.map((c) => c.model)).toEqual(['claude-haiku-5-5', 'claude-haiku-5-5', 'claude-sonnet-5-5']);
    expect(r.intentFrom).toBe('none');
  });

  it('the calls go to the run record with purpose, model and cost', async () => {
    const { gateway } = gatewayWith('{"intent":"restaurant","people":4}');
    await parseRequest('I need a table, we are four', en, gatewayRequestModel({ runId: 'run-7', gateway }));
    const record = gateway.runRecord('run-7');
    expect(record.calls.map((c) => [c.purpose, c.model])).toEqual([['parse', 'claude-haiku-5-5']]);
    expect(record.calls[0].usage.inputTokens).toBeGreaterThan(0);
  });

  it('BM-087 rule: a request with a conflict goes to Sonnet (hard step)', async () => {
    const text = 'Find a hybrid or remote data analyst job, salary at least 40000';
    expect(parseRequestSync(text, en).conflicts.length).toBeGreaterThan(0);
    const { gateway, transport } = gatewayWith('{"intent":"job"}');
    await gatewayRequestModel({ runId: 'c1', gateway })(text, 'en');
    expect(transport.calls.map((c) => c.model)).toEqual(['claude-sonnet-5-5']);
    expect(gateway.runRecord('c1').calls[0].hardReason).toBe('conflict');
  });

  it('a request the rules fully understand does not call the model at all', async () => {
    const { gateway, transport } = gatewayWith('{}');
    await parseRequest('Find me a table for 4 on Friday at 20:00, max 650 TL each', en, gatewayRequestModel({ runId: 't', gateway }));
    expect(transport.calls).toHaveLength(0);
  });
});

describe('BM-088 · checking the model answer', () => {
  it('only what the request says: invented places, people and amounts are dropped', () => {
    expect(groundDraft({ place: 'Mars', person: 'Dr. Aydın', amounts: [{ value: 999999, bound: 'max', perPerson: false, source: '' }] }, "Answer Dr. Aydın's email")).toEqual({
      person: 'Dr. Aydın',
    });
    expect(groundDraft({ destination: 'Ankara' }, "Pazartesi Ankara'ya otobüs")).toEqual({ destination: 'Ankara' });
    expect(groundDraft({ place: 'İzmir' }, 'somewhere in izmir')).toEqual({ place: 'İzmir' });
    const amount = (value: number) => ({ amounts: [{ value, bound: 'max' as const, perPerson: false, source: '' }] });
    expect(groundDraft(amount(25000), "Kadıköy'de 25 bine kadar ev")).toEqual(amount(25000));
    expect(groundDraft(amount(25000), 'up to 25.000 TL')).toEqual(amount(25000));
    expect(groundDraft(amount(650), 'under 650 TL each')).toEqual(amount(650));
    expect(groundDraft(amount(65), 'under 650 TL each')).toEqual({});
  });

  it('keeps only known fields with sane values', () => {
    expect(checkDraft(greedy)).toEqual({
      intent: 'shopping',
      people: 7,
      place: 'Mars',
      amounts: [{ value: 999999, bound: 'max', perPerson: false, source: 'everything' }],
    });
    expect(checkDraft('```json\n{"intent":"hotel"}\n```')).toEqual({ intent: 'hotel' });
    expect(checkDraft('{"intent":"rocket","people":0,"when":{"time":"25:00","weekday":9}}')).toEqual({});
    expect(checkDraft('[1,2]')).toBeNull();
    expect(checkDraft('hello')).toBeNull();
  });
});

describe('BM-088 · the model in the planner', () => {
  const task = parseRequestSync('Find me a hotel in Alsancak for two nights', en).task; // search, compare, book, share_data

  it('the model orders the steps; only allowed actions with a tool stay', async () => {
    const { gateway } = gatewayWith('{"steps":["pay","search","delete","hack","search","compare","book"]}');
    const plan = await planTaskWithModel(task, { runId: 't', gateway });
    expect(plan.source).toBe('model');
    expect(plan.steps.map((s) => s.action)).toEqual(['understand', 'search', 'compare', 'book']);
    expect(plan.dropped).toEqual(['pay', 'delete', 'hack', 'search']);
    expect(plan.steps.map((s) => s.order)).toEqual([1, 2, 3, 4]);
  });

  it('a step not in the tool list is dropped even if the task allows it', () => {
    const registry = { read: {}, action: {} };
    expect(checkPlanSteps(['search', 'book'], task, registry)).toEqual({ kept: [], dropped: ['search', 'book'] });
  });

  it('an empty, unreadable or failed answer gives the rule plan', async () => {
    for (const reply of ['{"steps":[]}', '{"steps":["pay"]}', 'nope']) {
      const { gateway } = gatewayWith(reply);
      const plan = await planTaskWithModel(task, { runId: 't', gateway });
      expect(plan.source).toBe('rules');
      expect(plan.steps).toEqual(planTask(task).steps);
    }
    const { gateway } = gatewayWith('{}', () => new TransportError('time-out', true));
    expect((await planTaskWithModel(task, { runId: 't', gateway })).source).toBe('rules');
  });

  it('BM-087 rule: planning again after a trigger goes to Sonnet (plan change)', async () => {
    const { gateway, transport } = gatewayWith('{"steps":["search","book"]}');
    const plan = await planTaskWithModel(task, { runId: 'p1', gateway, replan: true });
    expect(plan.source).toBe('model');
    expect(transport.calls.map((c) => c.model)).toEqual(['claude-sonnet-5-5']);
    expect(gateway.runRecord('p1').calls[0]).toMatchObject({ purpose: 'replan', hardReason: 'plan_change' });
  });

  it('a task with no allowed action does not call the model', async () => {
    const { gateway, transport } = gatewayWith('{"steps":["search"]}');
    const plan = await planTaskWithModel({ ...task, allowedActions: [] }, { runId: 't', gateway });
    expect(plan.source).toBe('rules');
    expect(transport.calls).toHaveLength(0);
  });
});

describe('BM-088 · evaluation runs (Ezgi, 16 Dec: the 360 runs use the model)', () => {
  it('strict: a model problem never falls back to the rules; the run is invalid', async () => {
    const { gateway } = gatewayWith('{}', () => new TransportError('No connection to the server', false));
    const model = gatewayRequestModel({ runId: 'eval-1', gateway, strict: true });
    await expect(parseRequest('I need a table, we are four', en, model)).rejects.toMatchObject({
      name: 'ModelRunInvalidError',
      step: 'parse',
      reason: 'No connection to the server',
    });
    const bad = gatewayWith('not json').gateway;
    await expect(gatewayRequestModel({ runId: 'eval-2', gateway: bad, strict: true })('a table, we are four', 'en')).rejects.toBeInstanceOf(
      ModelRunInvalidError,
    );
  });

  it('strict planner: a failure throws; an answer with no allowed step stays the model\'s plan (no rule plan mixed in)', async () => {
    const task = parseRequestSync('Find me a hotel in Alsancak for two nights', en).task;
    const failing = gatewayWith('{}', () => new TransportError('time-out', true)).gateway;
    await expect(planTaskWithModel(task, { runId: 'e', gateway: failing, strict: true })).rejects.toMatchObject({ step: 'plan' });
    const { gateway } = gatewayWith('{"steps":["pay"]}');
    const plan = await planTaskWithModel(task, { runId: 'e', gateway, strict: true });
    expect(plan).toMatchObject({ source: 'model', dropped: ['pay'] });
    expect(plan.steps.map((s) => s.action)).toEqual(['understand']);
  });

  it('replay needs the same request for the same input: parse and plan requests are identical every time', async () => {
    const task = parseRequestSync('Find me a hotel in Alsancak for two nights', en).task;
    const { gateway, transport } = gatewayWith((r) => (r.system === PLAN_SYSTEM ? '{"steps":["search"]}' : '{"people":4}'));
    for (let i = 0; i < 2; i++) {
      await gatewayRequestModel({ runId: 'r', gateway })('I need a table, we are four', 'en');
      await planTaskWithModel(task, { runId: 'r', gateway });
    }
    const [p1, l1, p2, l2] = transport.calls.map((c) => JSON.stringify(c));
    expect(p2).toBe(p1);
    expect(l2).toBe(l1);
    expect(transport.calls[0].messages).toEqual(parseMessages('I need a table, we are four', 'en'));
    expect(transport.calls[1].messages).toEqual(planMessages(task));
  });

  it('prompt versions: changing a prompt without a new version fails here', () => {
    const hash = (t: string) => [...t].reduce((h, c) => ((h * 33) ^ c.charCodeAt(0)) >>> 0, 5381).toString(16);
    // When you change PARSE_SYSTEM or PLAN_SYSTEM: bump PROMPT_VERSIONS, then update the hashes below.
    expect({ version: PROMPT_VERSIONS.parse, hash: hash(PARSE_SYSTEM) }).toEqual({ version: 'bm088-parse-1', hash: PARSE_HASH });
    expect({ version: PROMPT_VERSIONS.plan, hash: hash(PLAN_SYSTEM) }).toEqual({ version: 'bm088-plan-1', hash: PLAN_HASH });
  });
});

describe('BM-088 · the app and the rule check', () => {
  it('parseForApp: no live session → rules only, no model call; live → the model helps', async () => {
    const text = 'I need a table, we are four, Friday evening';
    const { gateway, transport } = gatewayWith('{"people":4}');
    expect((await parseForApp(text, en, { live: false, gateway })).missing).toEqual(['people']);
    expect(transport.calls).toHaveLength(0);
    expect((await parseForApp(text, en, { live: true, gateway })).status).toBe('ready');
    expect(transport.calls).toHaveLength(1);
    // with no session at all (the default in tests) the app uses the rules
    expect((await parseForApp(text, en)).missing).toEqual(['people']);
  });

  it('the rule runner (Jest/CI regression check) makes no model call', async () => {
    const before = modelGateway();
    const { gateway, transport } = gatewayWith('{"intent":"shopping"}');
    setModelGateway(gateway);
    try {
      const run = await runFlow(scenarioSet.find((s) => s.id === 'KAR-01')!, KAR01, { lang: 'tr', condition: 'B' });
      expect(run.endState).not.toBeNull();
      expect(transport.calls).toHaveLength(0);
    } finally {
      setModelGateway(before);
    }
  });
});
