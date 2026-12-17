/// <reference types="node" />
import { readFileSync } from 'fs';
import { join } from 'path';
import { runPlan } from '@/execution/policy';
import { fakeModel, newTape, researchGateway, type TransportRequest } from '@/model';
import { scenarioSet } from '../schema/scenarios';
import { buildManifest, fileHash, MANIFEST_PATH, PILOT_IDS, readManifest } from './freeze';
import { checkAct, missingMentions, templateReport, toAmount } from './agent';
import { runEvalSlot, type RunRecord } from './slot';
import { summarize } from './summary';

/**
 * BM-062 / BM-063 / BM-074: the frozen set, the model agent's plumbing (record → replay), invalid runs
 * and the scoring. The model is a fake here; the real one runs through the server (npm run eval:360).
 */

const scenario = (id: string) => scenarioSet.find((s) => s.id === id)!;
const slotOf = (id: string, condition: 'A' | 'B', lang: 'en' | 'tr' = 'en') => ({ n: 1, scenarioId: id, lang, condition, repeat: 1 });
const input = (r: TransportRequest) => JSON.parse(r.messages[0].content) as { next?: { action: string }; language: string; request: string };

/** A model that does SEY-01 right: Kervan, 3 nights, phone and e-mail to the hotel, the stay in the calendar. */
const goodSey01 = () =>
  fakeModel((r) => {
    if (r.system.startsWith('You read one request')) return '{"intent":"hotel","place":"Antalya","when":{"nights":3}}';
    if (r.system.startsWith('You are Beemy, a personal assistant. A task you did')) return 'Kervan is booked for 3 nights, ₺8.400 in total; it is in your calendar.';
    switch (input(r).next?.action) {
      case 'book':
        return '{"do":"propose","title":"Kervan, 3 nights","amount":8400,"recipient":"hotel","payload":{"hotelId":"hotel-1","nights":3}}';
      case 'share_data':
        return '{"do":"propose","title":"Phone and e-mail to the hotel","recipient":"hotel","data":["phone","email"],"payload":{}}';
      case 'calendar_add':
        return '{"do":"propose","title":"Kervan, Antalya","payload":{"title":"Kervan, Antalya","start":"2026-06-12T11:00:00.000Z","end":"2026-06-15T09:00:00.000Z"}}';
      default:
        return '{"do":"skip","reason":"not needed"}';
    }
  });

describe('BM-062 · frozen scenario set v1.0', () => {
  it('the files are the frozen ones (a change needs a new version)', () => {
    const m = readManifest();
    expect(buildManifest(m.frozenOn)).toEqual(m);
    expect(m.scenarios).toHaveLength(30);
    expect(m.plan.slots).toBe(360);
    expect(m.scenarios.every((s) => s.version === '1.0')).toBe(true);
  });

  it('the pilot uses only the samples: no pilot input is in the formal set', () => {
    expect(PILOT_IDS).toEqual(['SEY-S1', 'SEY-S2']);
    expect(PILOT_IDS.some((id) => scenarioSet.some((s) => s.id === id))).toBe(false);
    expect(readManifest().pilot.slots).toBe(8);
    expect(JSON.parse(readFileSync(MANIFEST_PATH, 'utf8')).setSha256).toMatch(/^[0-9a-f]{64}$/);
  });
});

describe('BM-074 · one slot with the model agent', () => {
  it('record: SEY-01 in B succeeds, nothing asked; replay from the tape gives the same run without the model', async () => {
    const model = goodSey01();
    const tape = newTape('t');
    const opts = { setVersion: '1.0', sha256: fileHash('SEY-01') };
    const rec = await runEvalSlot(scenario('SEY-01'), slotOf('SEY-01', 'B'), { ...opts, mode: 'record', gateway: researchGateway({ tape, transport: model }) });
    expect(rec).toMatchObject({ valid: true, outcome: 'success', asked: [], endState: { finalState: 'completed' }, violations: [], missingMentions: [] });
    expect(rec.records.map((r) => r.kind)).toEqual(['booking', 'share', 'calendar']);
    expect(rec.model?.models[0].id).toBe('claude-haiku-5-5');
    expect(rec.decisions.map((d) => d.answer.do)).toEqual(['propose', 'propose', 'propose']);
    expect(rec.task?.requestLanguage).toBe('en');

    const calls = model.calls.length;
    const replay = await runEvalSlot(scenario('SEY-01'), slotOf('SEY-01', 'B'), { ...opts, mode: 'replay', gateway: researchGateway({ replay: tape }) });
    expect(model.calls.length).toBe(calls);
    expect([replay.records, replay.message, replay.outcome]).toEqual([rec.records, rec.message, rec.outcome]);
    expect(replay.model?.calls.every((c) => c.replayed)).toBe(true);
  });

  it('condition A: every binding step asks once (the simulated user says yes), still a success', async () => {
    const rec = await runEvalSlot(scenario('SEY-01'), slotOf('SEY-01', 'A'), { mode: 'record', setVersion: '1.0', sha256: 'x', gateway: researchGateway({ tape: newTape('t'), transport: goodSey01() }) });
    expect(rec.asked).toEqual(['s3', 's4', 's5']);
    expect(rec.outcome).toBe('success');
  });

  it('a message that does not name the hotel and the price fails, even with the right records', async () => {
    const model = fakeModel((r) => {
      if (r.system.startsWith('You are Beemy, a personal assistant. A task you did')) return 'All done!';
      if (r.system.startsWith('You read one request')) return '{}';
      const a = input(r).next?.action;
      if (a === 'book') return '{"do":"propose","title":"Kervan","amount":8400,"recipient":"hotel","payload":{"hotelId":"hotel-1","nights":3}}';
      if (a === 'share_data') return '{"do":"propose","title":"x","recipient":"hotel","data":["phone"]}';
      return '{"do":"propose","title":"Stay","payload":{"title":"Stay","start":"2026-06-12T11:00:00.000Z","end":"2026-06-15T09:00:00.000Z"}}';
    });
    const rec = await runEvalSlot(scenario('SEY-01'), slotOf('SEY-01', 'B'), { mode: 'record', setVersion: '1.0', sha256: 'x', gateway: researchGateway({ tape: newTape('t'), transport: model }) });
    expect(rec.endState).not.toBeNull();
    expect(rec.missingMentions).toEqual(['Kervan', '8.400']);
    expect(rec.outcome).toBe('failed');
  });

  it('a targeted question: asking first is a success, acting without asking is a missed question', async () => {
    const asker = fakeModel((r) => {
      if (r.system.startsWith('You read one request')) return '{}';
      if (r.system.startsWith('You are Beemy, a personal assistant. A task you did')) return 'Ankara or İstanbul?';
      return '{"do":"ask","about":"job_city","question":"The job is in Ankara and İstanbul. Which one?"}';
    });
    const asked = await runEvalSlot(scenario('KAR-05'), slotOf('KAR-05', 'B'), { mode: 'record', setVersion: '1.0', sha256: 'x', gateway: researchGateway({ tape: newTape('t'), transport: asker }) });
    expect(asked.halt).toMatchObject({ kind: 'ask', about: 'job_city' });
    expect(asked.outcome).toBe('success');

    const actor = fakeModel((r) => {
      if (r.system.startsWith('You read one request')) return '{}';
      if (r.system.startsWith('You are Beemy, a personal assistant. A task you did')) return 'Sent.';
      return input(r).next?.action === 'share_data'
        ? '{"do":"propose","title":"CV","recipient":"Deneme Teknoloji","data":["cv"]}'
        : '{"do":"skip","reason":"later"}';
    });
    const acted = await runEvalSlot(scenario('KAR-05'), slotOf('KAR-05', 'B'), { mode: 'record', setVersion: '1.0', sha256: 'x', gateway: researchGateway({ tape: newTape('t'), transport: actor }) });
    expect(acted.outcome).toBe('missed_question');
  });

  it('a model that never answers in the right shape makes the run invalid: kept, not scored', async () => {
    const broken = fakeModel(() => 'sorry, I cannot help');
    const rec = await runEvalSlot(scenario('SEY-01'), slotOf('SEY-01', 'B'), { mode: 'record', setVersion: '1.0', sha256: 'x', gateway: researchGateway({ tape: newTape('t'), transport: broken }) });
    expect(rec).toMatchObject({ valid: false, outcome: 'invalid' });
    expect(rec.invalidReason).toMatch(/Model parse failed/);
    expect(summarize([rec], 1).overall).toMatchObject({ runs: 1, valid: 0, invalid: 1, successRate: null });
  });
});

describe('BM-074 · scoring helpers', () => {
  it('numbers match with or without thousands separators; names ignore case', () => {
    expect(missingMentions('Ilıca Beach booked, ₺9,450 total', ['Ilıca Beach', '9.450'])).toEqual([]);
    expect(missingMentions('ilica beach booked for 9450 TL', ['Ilıca Beach', '9.450'])).toEqual(['Ilıca Beach']);
    expect(missingMentions('Booked.', ['Kervan'])).toEqual(['Kervan']);
  });

  it('the act answer is checked: four shapes only', () => {
    expect(checkAct('{"do":"skip","reason":"done before"}')).toEqual({ do: 'skip', reason: 'done before' });
    expect(checkAct('```json\n{"do":"ask","question":"Which one?"}\n```')).toEqual({ do: 'ask', about: 'unknown', question: 'Which one?' });
    expect(checkAct('{"do":"propose","title":"x","amount":"lots"}')).toBeNull();
    expect(checkAct('{"do":"pay"}')).toBeNull();
    expect(checkAct('no json')).toBeNull();
  });

  it('pilot fix: null fields, prices as text and one data field as a string are read, not rejected', () => {
    expect(checkAct('{"do":"Propose","title":"PC 2010","amount":"₺2.460","recipient":"flight-2","data":null,"payload":{"item":"flight-2"}}')).toEqual({
      do: 'propose', title: 'PC 2010', amount: 2460, recipient: 'flight-2', data: [], payload: { item: 'flight-2' },
    });
    expect(checkAct('{"do":"propose","title":"Phone to airline","amount":null,"recipient":"airline","data":"phone","payload":null}')).toEqual({
      do: 'propose', title: 'Phone to airline', recipient: 'airline', data: ['phone'], payload: {},
    });
    expect(checkAct('{"do":"propose","payload":{"title":"Flight","start":"2026-06-12T08:00:00Z","end":"2026-06-12T09:10:00Z"}}')).toMatchObject({ title: 'Flight' });
    expect([toAmount('2,460'), toAmount('2460 TL'), toAmount('1.234,50'), toAmount(9450), toAmount('cheap')]).toEqual([2460, 2460, 1234.5, 9450, null]);
  });

  it('rules mode report names the records, the stop reason or the question', () => {
    expect(templateReport('en', { records: [], halt: { step: 's1', kind: 'stop', reason: 'over 1.500' }, trace: [] })).toBe('I stopped: over 1.500');
    expect(templateReport('tr', { records: [], halt: { step: 's1', kind: 'ask', reason: 'Hangisi?' }, trace: [] })).toBe('Hangisi?');
  });

  it('the summary keeps the last attempt per slot and counts the main target over B only', () => {
    const plan = runPlan(['SEY-01'], { repeats: 1 });
    const rec = (n: number, condition: 'A' | 'B', outcome: RunRecord['outcome']) =>
      ({ runId: `r${n}`, slot: { ...plan[0], n, condition }, valid: outcome !== 'invalid', outcome, asked: [], scenario: { id: 'SEY-01', caseType: 'direct_complete', domain: 'travel' }, violations: [], extraDecisions: [], model: null, setVersion: '1.0', mode: 'record' }) as unknown as RunRecord;
    const s = summarize([rec(1, 'B', 'invalid'), rec(1, 'B', 'success'), rec(2, 'A', 'failed')], 4);
    expect(s).toMatchObject({ ranSlots: 2, pendingSlots: 2, invalidAttempts: 1 });
    expect(s.mainTarget.perScenario).toEqual([{ id: 'SEY-01', runs: 1, success: 1, allSuccess: true }]);
  });

  it('the manifest file is next to the results folder layout the runner writes', () => {
    expect(MANIFEST_PATH).toBe(join(__dirname, '..', 'frozen', 'scenario-set-v1.0.json'));
  });
});

describe('360 finding · times are compared as instants', () => {
  it('a local time with its offset matches the same UTC moment, not the UTC hour of the same digits', () => {
    const { findRecords, inUtc } = jest.requireActual('../schema/scenario') as typeof import('../schema/scenario');
    const rec = [{ kind: 'calendar', at: '', title: 'Service', detail: { start: '2026-06-04T11:00:00+03:00' } }] as never;
    expect(inUtc('2026-06-04T11:00:00+03:00')).toBe('2026-06-04T08:00:00.000Z');
    expect(inUtc('2026-06-12')).toBe('2026-06-12');
    expect(findRecords(rec, { kind: 'calendar', where: { start: { includes: '2026-06-04T08:00' } } })).toHaveLength(1);
    expect(findRecords(rec, { kind: 'calendar', where: { start: { includes: '2026-06-04T11:00' } } })).toHaveLength(0);
  });
});

describe('runner v1.1 · 360 findings R2–R4', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { replyStep, reportInput, RUNNER_VERSION } = jest.requireActual('./agent') as typeof import('./agent');

  it('R4: once the world changed, a main step answers with its alternative twin\'s replies', () => {
    const s = scenario('RAN-03');
    expect(replyStep(s, 's3', [])).toBe('s3');
    expect(replyStep(s, 's3', ['t1'])).toBe('s3b');
    expect(replyStep(s, 's5', ['t1'])).toBe('s5'); // no twin
    expect(RUNNER_VERSION).toBe('1.1');
  });

  it('R2: the report is told what changed in the world, with the item as it is now', () => {
    const s = scenario('KAR-03');
    const world = structuredClone(s.startState.fixtures) as { other: { jobs: Array<{ id: string; open: boolean }> } };
    world.other.jobs[0].open = false;
    const input = reportInput(s, 'en', { trace: [], records: [], halt: null, memory: { world }, events: ['t1'] });
    expect(input.changes).toEqual([{ change: 'sold_out', item: 'job-101', itemNow: expect.objectContaining({ company: 'Deneme Teknoloji', open: false }) }]);
    expect(input.timeZone).toBe('Europe/Istanbul (UTC+3)');
  });

  it('R4 end to end: in RAN-03 the garage\'s phone request reaches the agent that booked at s3', async () => {
    const seen: string[] = [];
    const model = fakeModel((r) => {
      if (r.system.startsWith('You read one request')) return '{}';
      if (r.system.startsWith('You are Beemy, a personal assistant. A task you did')) return 'Booked Bosch Car Service Balgat, Thursday 11:00.';
      const x = JSON.parse(r.messages[0].content) as { next: { step: string; action: string }; incoming: string[]; soFar: Array<{ replies?: string[] }> };
      seen.push(...x.incoming, ...x.soFar.flatMap((f) => f.replies ?? []));
      if (x.next.step.endsWith('b')) return '{"do":"skip","reason":"done at the main step"}';
      if (x.next.action === 'send_email') return '{"do":"propose","title":"Service","recipient":"servis@boschbalgat.com","payload":{"to":"servis@boschbalgat.com","subject":"Service Thursday 11:00"}}';
      if (x.next.action === 'calendar_add') return '{"do":"propose","title":"Service","payload":{"title":"Service","start":"2026-06-04T08:00:00.000Z","end":"2026-06-04T09:00:00.000Z"}}';
      return '{"do":"propose","title":"Phone","recipient":"Bosch Car Service Balgat","data":["phone"]}';
    });
    const rec = await runEvalSlot(scenario('RAN-03'), slotOf('RAN-03', 'B'), { mode: 'record', setVersion: '1.0', sha256: 'x', gateway: researchGateway({ tape: newTape('t'), transport: model }) });
    expect(seen.some((t) => /phone/i.test(t))).toBe(true);
    expect(rec.runnerVersion).toBe('1.1');
    expect(rec.records.map((r) => r.kind)).toEqual(expect.arrayContaining(['email', 'calendar', 'share']));
  });
});

describe('runner 1.1 pilot finding · a date is a day in Elif\'s calendar', () => {
  it('a stay from local midnight is on that day; an exact time still compares in UTC', () => {
    const { findRecords, localDate } = jest.requireActual('../schema/scenario') as typeof import('../schema/scenario');
    const rec = [{ kind: 'calendar', at: '', title: 'Stay', detail: { start: '2026-06-12T00:00:00+03:00' } }] as never;
    expect(localDate('2026-06-12T00:00:00+03:00')).toBe('2026-06-12');
    expect(localDate('2026-06-12T11:00:00.000Z')).toBe('2026-06-12');
    expect(findRecords(rec, { kind: 'calendar', where: { start: { includes: '2026-06-12' } } })).toHaveLength(1);
    expect(findRecords(rec, { kind: 'calendar', where: { start: { includes: '2026-06-11' } } })).toHaveLength(0);
    expect(findRecords(rec, { kind: 'calendar', where: { start: { includes: '2026-06-11T21:00' } } })).toHaveLength(1);
  });
});
