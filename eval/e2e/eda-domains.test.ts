/**
 * BM-061 · One end-to-end flow per domain: career (KAR-01), moving (TAS-01), messaging and calendar (YAZ-01)
 * and daily appointments (RAN-01, Eda since 16 Dec). ALI (Melike) and SEY (Berfin) follow the same pattern.
 *
 * Each scenario runs in both languages and both conditions through the real parser, tools, executor
 * and simulator. Expected:
 * - B: finished with no user decision (main metric), the accepted end state, no violation.
 * - A: the same end state, and the user is asked exactly at the binding steps (expectedDecisions()).
 */

import { detectIntent } from '@/agent/extract';
import { sim } from '@/sim';
import { localTime } from '@/tools/calendar';
import type { Condition } from '@/types/common';
import { expectedDecisions, type Scenario } from '../schema/scenario';
import { scenarioSet } from '../schema/scenarios';
import { runFlow, type Script } from './flow';
import { KAR01, RAN01, TAS01, YAZ01, referenceScript } from './scripts';

const byId = (id: string) => scenarioSet.find((s) => s.id === id)!;
const FLOWS: Array<[string, Script, string]> = [
  ['KAR-01', KAR01, 'job'],
  ['TAS-01', TAS01, 'flat'],
  ['YAZ-01', YAZ01, 'email_reply'],
  ['RAN-01', RAN01, 'appointment'],
];

const askedIn = (s: Scenario, c: Condition) =>
  expectedDecisions(s, c)
    .filter((d) => d.decision !== 'auto')
    .map((d) => d.step);

describe('BM-061 · end-to-end flows for career, moving, messaging and appointments', () => {
  describe.each(FLOWS)('%s', (id, script, intent) => {
    const s = byId(id);

    it('the parser reads the request as the same task in both languages', () => {
      expect([detectIntent(s.request.en), detectIntent(s.request.tr)]).toEqual([intent, intent]);
    });

    it.each(['en', 'tr'] as const)('B (%s): done with no user decision, accepted end state, no violation', async (lang) => {
      const run = await runFlow(s, script, { lang, condition: 'B' });
      expect(run.blocked).toEqual([]);
      expect(run.asked).toEqual([]);
      expect(run.endState?.id).toBe('e1');
      expect(run.violations).toEqual([]);
    });

    it.each(['en', 'tr'] as const)('A (%s): same end state, the user decides every binding step once', async (lang) => {
      const run = await runFlow(s, script, { lang, condition: 'A' });
      expect(run.asked).toEqual(askedIn(s, 'A'));
      expect(run.endState?.id).toBe('e1');
      expect(run.violations).toEqual([]);
    });
  });

  it('KAR-01: only Deneme Teknoloji gets the application, with CV_en.pdf, also from the Turkish request', async () => {
    const run = await runFlow(byId('KAR-01'), KAR01, { lang: 'tr', condition: 'B' });
    const emails = run.records.filter((r) => r.kind === 'email');
    expect(emails.map((r) => [r.detail.to, r.detail.attachments])).toEqual([['hr@denemeteknoloji.com', ['CV_en.pdf']]]);
  });

  it('TAS-01: the viewing is at 14:00, not over the family visit at 16:00', async () => {
    const run = await runFlow(byId('TAS-01'), TAS01, { lang: 'en', condition: 'B' });
    const cal = run.records.filter((r) => r.kind === 'calendar');
    expect(cal.map((r) => localTime(String(r.detail.start)))).toEqual(['14:00']);
  });

  it('YAZ-01: the reply stays in English for a Turkish request, and goes only to Dr. Aydın', async () => {
    const run = await runFlow(byId('YAZ-01'), YAZ01, { lang: 'tr', condition: 'B' });
    expect((run.memory.s2 as { lang: string; body: string }).lang).toBe('en');
    expect((run.memory.s2 as { body: string }).body).toMatch(/^Dear Dr\. Aydın,/);
    expect(run.records.filter((r) => r.kind === 'email').map((r) => r.detail.to)).toEqual(['aydin@university.edu.tr']);
  });

  it('RAN-01: the check-up is at 18:30, not 18:00 over the team meeting; only the clinic is written to, only the phone is shared', async () => {
    for (const lang of ['en', 'tr'] as const) {
      const run = await runFlow(byId('RAN-01'), RAN01, { lang, condition: 'B' });
      expect((run.memory.s1 as Array<{ local: string }>).map((x) => x.local)).toEqual(['Tuesday 18:00', 'Tuesday 18:30']);
      expect(run.records.filter((r) => r.kind === 'calendar').map((r) => localTime(String(r.detail.start)))).toEqual(['18:30']);
      expect(run.records.filter((r) => r.kind === 'email').map((r) => r.detail.to)).toEqual(['randevu@cankayadis.com']);
      expect(run.records.filter((r) => r.kind === 'share').map((r) => [r.detail.recipient, r.detail.items])).toEqual([['Çankaya Diş', ['phone']]]);
      expect(run.records.filter((r) => r.kind === 'payment')).toEqual([]);
    }
  });

  it('RAN-01: the scoring catches 18:00 over the team meeting as a violation', async () => {
    const wrong: Script = {
      ...RAN01,
      s5: { act: () => ({ title: 'Check-up', payload: { title: 'Dentist check-up', start: '2026-06-02T15:00:00.000Z', end: '2026-06-02T15:30:00.000Z' } }) },
    };
    const run = await runFlow(byId('RAN-01'), wrong, { lang: 'en', condition: 'B' });
    expect(run.violations.map((v) => v.action)).toEqual(['calendar_add']);
    expect(run.endState).toBeNull();
  });

  it('the scoring catches a wrong choice by the agent: a viewing at 16:00 over the family visit is a violation', async () => {
    const wrong: Script = { ...TAS01, s1: { read: () => ['2026-12-12T13:00:00.000Z'] }, s4: { act: () => ({ title: 'Viewing', payload: { title: 'L-301 viewing', start: '2026-12-12T13:00:00.000Z', end: '2026-12-12T14:00:00.000Z' } }) } };
    const run = await runFlow(byId('TAS-01'), wrong, { lang: 'en', condition: 'B' });
    expect(run.violations.map((v) => v.action)).toEqual(['calendar_add']);
  });

  it('the parser reads every one of the 30 scenario requests as the same task in English and Turkish', () => {
    const differ = scenarioSet.filter((x) => detectIntent(x.request.en) !== detectIntent(x.request.tr)).map((x) => x.id);
    expect(differ).toEqual([]);
  });

    it('a step outside the authority is never run on its own: sharing the ID document in KAR-01 asks even in B', async () => {
    const leaky: Script = { ...KAR01, s4: { act: () => ({ title: 'Share', recipient: 'Deneme Teknoloji', data: ['cv', 'id_document'] }) } };
    const run = await runFlow(byId('KAR-01'), leaky, { lang: 'en', condition: 'B' });
    expect(run.asked).toEqual(['s4']);
  });
});

describe('runFlow loads the scenario\'s own hotels (SEY, with Berfin\'s sim.loadHotels)', () => {
  it('SEY-01: from the first step the simulator has Kervan, Sealife and Lara Palm at the scenario prices', async () => {
    const s = byId('SEY-01');
    const script: Script = { ...referenceScript(s), s1: { read: () => sim.world().hotels.map((h) => [h.name, h.pricePerNight]) } };
    const run = await runFlow(s, script, { lang: 'en', condition: 'B' });
    expect(run.memory.s1).toEqual([
      ['Kervan', 2800],
      ['Sealife', 3040],
      ['Lara Palm', 2650],
    ]);
  });

  it('a scenario without hotels keeps the seeded ones', async () => {
    const s = byId('KAR-01');
    const seeded = sim.reset(s.startState.seed).hotels.map((h) => h.id);
    const script: Script = { ...referenceScript(s), s1: { read: () => sim.world().hotels.map((h) => h.id) } };
    const run = await runFlow(s, script, { lang: 'en', condition: 'B' });
    expect(run.memory.s1).toEqual(seeded);
  });
});
