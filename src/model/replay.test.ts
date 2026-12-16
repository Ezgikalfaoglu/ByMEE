import { resetMode, setMode } from '@/execution/mode';
import { NotOnTapeError, RESEARCH_MODEL, createModelGateway, fakeModel, newTape, researchGateway } from './index';

/** BM-090: a research run records every model answer and can be replayed without calling the model. */

beforeEach(() => resetMode());

const SYSTEM = 'You are Beemy. Answer with the task definition as JSON.';
const user = (content: string) => [{ role: 'user' as const, content }];

async function oneRun(gateway: ReturnType<typeof researchGateway>, runId: string) {
  const parse = await gateway.ask({ runId, purpose: 'parse', system: SYSTEM, messages: user('Bus to İzmir on Friday'), promptVersion: 'bm088-parse-1' });
  const plan = await gateway.ask({ runId, purpose: 'plan', system: SYSTEM, messages: user(parse.text), promptVersion: 'bm088-plan-1', hard: 'plan_change' });
  return [parse.text, plan.text];
}

it('recording then replay gives the same answers, and the replay never calls the model', async () => {
  let n = 0;
  const model = fakeModel(() => `answer ${++n}`);
  const tape = newTape('run-1');
  const recorded = await oneRun(researchGateway({ tape, transport: model }), 'run-1');
  expect(model.calls).toHaveLength(2);
  expect(tape.entries).toHaveLength(2);

  const replay = researchGateway({ replay: JSON.parse(JSON.stringify(tape)) });
  expect(await oneRun(replay, 'run-1')).toEqual(recorded);
  expect(model.calls).toHaveLength(2); // no new model call
});

it('research uses one fixed model, also for a hard step', async () => {
  const model = fakeModel(() => 'ok');
  await oneRun(researchGateway({ tape: newTape('run-2'), transport: model }), 'run-2');
  expect(model.calls.map((c) => c.model)).toEqual([RESEARCH_MODEL, RESEARCH_MODEL]);
  expect(RESEARCH_MODEL).toBe('claude-haiku-5-5');
});

it('a request that is not on the tape makes the run invalid: no retry, no model call', async () => {
  const tape = newTape('run-3');
  await researchGateway({ tape, transport: fakeModel(() => 'ok') }).ask({ runId: 'run-3', purpose: 'parse', system: SYSTEM, messages: user('a') });
  const replay = researchGateway({ replay: tape });
  const err = await replay.ask({ runId: 'run-3', purpose: 'parse', system: SYSTEM, messages: user('something else') }).catch((e) => e);
  expect(err).toBeInstanceOf(NotOnTapeError);
  expect(err.retryable).toBe(false);
});

it('the same request twice replays its two answers in order (a schema retry)', async () => {
  const answers = ['not json', '{"ok":true}'];
  const tape = newTape('run-4');
  const check = (t: string) => (t.startsWith('{') ? JSON.parse(t) : null);
  const req = { runId: 'run-4', purpose: 'parse', system: SYSTEM, messages: user('a') };
  const first = await researchGateway({ tape, transport: fakeModel(() => answers.shift()!) }).askJson(req, check);
  const again = await researchGateway({ replay: tape }).askJson(req, check);
  expect(again.value).toEqual(first.value);
  expect(again.call.attempts).toBe(1);
});

it('the run record shows the mode, the prompt version and whether the answer was replayed; replays cost nothing this month', async () => {
  setMode('live'); // the app is live, but a research gateway always writes research
  const tape = newTape('run-5');
  const rec = researchGateway({ tape, transport: fakeModel(() => 'ok') });
  await oneRun(rec, 'run-5');
  const r1 = rec.runRecord('run-5');
  expect(r1.mode).toBe('research');
  expect(r1.calls.map((c) => [c.promptVersion, c.replayed])).toEqual([['bm088-parse-1', false], ['bm088-plan-1', false]]);

  const rep = researchGateway({ replay: tape });
  await oneRun(rep, 'run-5');
  expect(rep.runRecord('run-5').calls.every((c) => c.replayed && c.mode === 'research')).toBe(true);
  expect(rep.monthlySpend().spentUsd).toBe(0);
});

it('outside research, the record follows the app switch', async () => {
  setMode('live');
  const g = createModelGateway({ transport: fakeModel(() => 'ok') });
  const { call } = await g.ask({ runId: 'r', purpose: 'reply', system: SYSTEM, messages: user('hi') });
  expect(call.mode).toBe('live');
  expect(call.promptVersion).toBeNull();
});
