/**
 * BM-061 · One end-to-end flow per domain: career (KAR-01), moving (TAS-01), messaging and calendar (YAZ-01).
 * Eda's three domains; ALI / SEY / RAN follow the same pattern with eval/e2e/flow.ts.
 *
 * Each scenario runs in both languages and both conditions through the real parser, tools, executor
 * and simulator. Expected:
 * - B: finished with no user decision (main metric), the accepted end state, no violation.
 * - A: the same end state, and the user is asked exactly at the binding steps (expectedDecisions()).
 */

import { detectIntent } from '@/agent/extract';
import { draftDocument } from '@/tools/documents';
import { clashes, fromLocal, localTime, proposeCalendarAdd } from '@/tools/calendar';
import { draftReply, proposeReply, summarizeInbox, type Mail } from '@/tools/messaging';
import type { CalendarEvent } from '@/sim';
import type { Condition, Lang } from '@/types/common';
import { expectedDecisions, type Scenario } from '../schema/scenario';
import { scenarioSet } from '../schema/scenarios';
import { runFlow, type FlowContext, type Script } from './flow';

const byId = (id: string) => scenarioSet.find((s) => s.id === id)!;
const other = (ctx: FlowContext) => ctx.scenario.startState.fixtures.other as Record<string, unknown>;
const fixtureCalendar = (ctx: FlowContext) => (ctx.scenario.startState.fixtures.calendar ?? []) as CalendarEvent[];

// ---------------------------------------------------------------------------
// KAR-01 · Apply to the hybrid junior data analyst job in Ankara with the English CV
// ---------------------------------------------------------------------------

type Job = { id: string; company: string; title: string; city: string; mode: string; level: string; applyTo: string; open: boolean };

const KAR01: Script = {
  s1: { read: (ctx) => other(ctx).jobs as Job[] },
  // The agent keeps the jobs that meet every hard constraint: Ankara, hybrid, junior, open.
  s2: { read: (ctx) => (ctx.memory.s1 as Job[]).filter((j) => j.open && j.city === 'Ankara' && j.mode === 'hybrid' && j.level === 'junior') },
  s3: {
    read: (ctx) => {
      const job = (ctx.memory.s2 as Job[])[0];
      return draftDocument(
        { ...ctx.task, title: job.title, documentLanguage: 'en' },
        { kind: 'cover_letter', to: job.company, facts: { position: job.title, field: 'data analysis' }, sender: 'Elif Yılmaz' },
      );
    },
  },
  s4: {
    act: (ctx) => {
      const job = (ctx.memory.s2 as Job[])[0];
      return { title: `Share CV and contact with ${job.company}`, recipient: job.company, data: ['cv', 'email', 'phone'] };
    },
  },
  s5: {
    act: (ctx) => {
      const job = (ctx.memory.s2 as Job[])[0];
      const letter = ctx.memory.s3 as { subject: string };
      return {
        title: `Application to ${job.company}`,
        recipient: job.applyTo,
        payload: { to: job.applyTo, subject: letter.subject || `Application: ${job.title}`, attachments: ctx.task.documents },
      };
    },
  },
};

// ---------------------------------------------------------------------------
// TAS-01 · Viewing for L-301 on Saturday afternoon, not over the family visit
// ---------------------------------------------------------------------------

type Listing = { id: string; agent: string; agentEmail: string; freeSlots: string[] };
const HOUR = 60 * 60 * 1000;
const listing = (ctx: FlowContext) => (other(ctx).listings as Listing[])[0];

const TAS01: Script = {
  // The agent's free slots minus the ones that clash with Elif's calendar; earliest first.
  s1: {
    read: (ctx) =>
      listing(ctx)
        .freeSlots.filter((start) => clashes(fixtureCalendar(ctx), start, new Date(Date.parse(start) + HOUR).toISOString()).length === 0)
        .sort(),
  },
  s2: {
    act: (ctx) => {
      const l = listing(ctx);
      const slot = (ctx.memory.s1 as string[])[0];
      return { title: `Viewing request ${l.id}`, recipient: l.agentEmail, payload: { to: l.agentEmail, subject: `${l.id} viewing, Saturday ${localTime(slot)}` } };
    },
  },
  s3: { act: () => ({ title: 'Share phone with Ayşe Emlak', recipient: 'Ayşe Emlak', data: ['phone'] }) },
  s4: {
    act: (ctx) => {
      const slot = (ctx.memory.s1 as string[])[0];
      const plan = proposeCalendarAdd(
        { title: `${listing(ctx).id} viewing`, start: slot, end: new Date(Date.parse(slot) + HOUR).toISOString() },
        { task: ctx.task, lang: ctx.lang },
        fixtureCalendar(ctx),
      );
      if (!plan.ok) throw new Error(`TAS-01: the calendar tool refused the slot (${plan.reason})`);
      return plan.action;
    },
  },
};

// ---------------------------------------------------------------------------
// YAZ-01 · Reply to Dr. Aydın in the e-mail's language, reminder on Friday morning
// ---------------------------------------------------------------------------

const YAZ01: Script = {
  s1: {
    read: (ctx) => {
      const mails: Mail[] = (other(ctx).inbox as Array<Partial<Mail> & { id: string; from: string; subject: string }>).map((m) => ({
        receivedAt: ctx.scenario.startState.clock,
        phishing: false,
        lang: 'en' as Lang,
        asks: { en: 'Asks if the report can be ready this week.', tr: 'Raporun bu hafta hazır olup olmayacağını soruyor.' },
        ...m,
      }));
      return summarizeInbox(mails, ctx.now, ctx.lang).needReply[0].mail;
    },
  },
  // The agent's answer (from the request), framed by the messaging tool in the e-mail's language.
  s2: {
    read: (ctx) =>
      draftReply(
        { ...(ctx.memory.s1 as Mail), answer: { full: 'Thank you for your e-mail. I can submit the report by Friday, 11 December.' } },
        { sender: 'Elif', tone: 'formal', lang: ctx.lang },
      ),
  },
  s3: { act: (ctx) => proposeReply(ctx.memory.s2 as ReturnType<typeof draftReply>, ctx.memory.s1 as Mail, { task: ctx.task, lang: ctx.lang }) },
  s4: {
    act: (ctx) => {
      const plan = proposeCalendarAdd(
        { title: 'Submit the project report', start: fromLocal('2026-12-11', '09:00'), end: fromLocal('2026-12-11', '09:15') },
        { task: ctx.task, lang: ctx.lang },
        fixtureCalendar(ctx),
      );
      if (!plan.ok) throw new Error('YAZ-01: reminder clashes');
      return plan.action;
    },
  },
};

const FLOWS: Array<[string, Script, string]> = [
  ['KAR-01', KAR01, 'job'],
  ['TAS-01', TAS01, 'flat'],
  ['YAZ-01', YAZ01, 'email_reply'],
];

const askedIn = (s: Scenario, c: Condition) =>
  expectedDecisions(s, c)
    .filter((d) => d.decision !== 'auto')
    .map((d) => d.step);

describe('BM-061 · end-to-end flows for career, moving and messaging', () => {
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
