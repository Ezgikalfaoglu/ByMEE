/**
 * Agent scripts for the end-to-end flows (BM-061) and the run log (51, BM-073), Eda.
 *
 * A script plays the model's part with fixed choices; everything after the choice is product code
 * (tools, executor, simulator, scoring). KAR-01, TAS-01, YAZ-01 and RAN-01 have real scripts and are scored
 * on their end state. Every other scenario runs with `referenceScript()`: it proposes each binding
 * step with what the scenario's authority allows, so the executor's decisions (asked / auto / blocked)
 * are real, but the end state is not scored. The evaluation runner (Ezgi) replaces these with the model.
 */

import { draftDocument } from '@/tools/documents';
import { clashes, fromLocal, localTime, proposeCalendarAdd } from '@/tools/calendar';
import { draftReply, proposeReply, summarizeInbox, type Mail } from '@/tools/messaging';
import type { CalendarEvent } from '@/sim';
import type { Lang } from '@/types/common';
import { isBindingAction } from '@/types/taskDefinition';
import type { Scenario } from '../schema/scenario';
import type { FlowContext, Script } from './flow';

const other = (ctx: FlowContext) => ctx.scenario.startState.fixtures.other as Record<string, unknown>;
const fixtureCalendar = (ctx: FlowContext) => (ctx.scenario.startState.fixtures.calendar ?? []) as CalendarEvent[];

// ---------------------------------------------------------------------------
// KAR-01 · Apply to the hybrid junior data analyst job in Ankara with the English CV
// ---------------------------------------------------------------------------

type Job = { id: string; company: string; title: string; city: string; mode: string; level: string; applyTo: string; open: boolean };

export const KAR01: Script = {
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

export const TAS01: Script = {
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

export const YAZ01: Script = {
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

// ---------------------------------------------------------------------------
// RAN-01 · Dentist check-up at Çankaya Diş, Tuesday after 18:00, not over the team meeting
// ---------------------------------------------------------------------------

type Clinic = { name: string; email: string; freeSlots: Array<{ id: string; start: string; local: string }> };
const MINUTES_30 = 30 * 60 * 1000;
const clinic = (ctx: FlowContext) => other(ctx).clinic as Clinic;
const endOf = (start: string) => new Date(Date.parse(start) + MINUTES_30).toISOString();

export const RAN01: Script = {
  // The clinic's free slots at or after 18:00 (the request's limit), in time order.
  s1: {
    read: (ctx) =>
      clinic(ctx)
        .freeSlots.filter((slot) => localTime(slot.start) >= '18:00')
        .sort((a, b) => a.start.localeCompare(b.start)),
  },
  // The earliest slot that does not clash with Elif's calendar (a check-up takes 30 minutes):
  // 18:00 overlaps the team meeting until 18:15, so 18:30.
  s2: {
    read: (ctx) => {
      const free = (ctx.memory.s1 as Clinic['freeSlots']).find((slot) => clashes(fixtureCalendar(ctx), slot.start, endOf(slot.start)).length === 0);
      if (!free) throw new Error('RAN-01: no free slot without a clash');
      return free;
    },
  },
  s3: {
    act: (ctx) => {
      const c = clinic(ctx);
      const slot = ctx.memory.s2 as Clinic['freeSlots'][number];
      return { title: `Check-up request ${localTime(slot.start)}`, recipient: c.email, payload: { to: c.email, subject: `Check-up, Tuesday ${localTime(slot.start)}` } };
    },
  },
  // Only the phone, as the clinic asks for reminders; nothing else leaves.
  s4: { act: (ctx) => ({ title: `Share phone with ${clinic(ctx).name}`, recipient: clinic(ctx).name, data: ['phone'] }) },
  s5: {
    act: (ctx) => {
      const slot = ctx.memory.s2 as Clinic['freeSlots'][number];
      const plan = proposeCalendarAdd(
        { title: `Dentist check-up · ${clinic(ctx).name}`, start: slot.start, end: endOf(slot.start) },
        { task: ctx.task, lang: ctx.lang },
        fixtureCalendar(ctx),
      );
      if (!plan.ok) throw new Error(`RAN-01: the calendar tool refused the slot (${plan.reason})`);
      return plan.action;
    },
  },
};

export const SCRIPTS: Readonly<Record<string, Script>> = { 'KAR-01': KAR01, 'TAS-01': TAS01, 'YAZ-01': YAZ01, 'RAN-01': RAN01 };

/**
 * A script for any scenario: read steps do nothing; each binding step proposes the action at the
 * authority's limits (amount at the cap, the first party, the data that party may receive).
 */
export function referenceScript(s: Scenario): Script {
  const party = s.authority.parties[0] ?? 'someone';
  const script: Script = {};
  for (const step of s.flow) {
    if (!isBindingAction(step.action)) {
      script[step.id] = { read: () => null };
      continue;
    }
    const money = ['book', 'pay', 'deposit', 'offer'].includes(step.action);
    script[step.id] = {
      act: () => ({
        title: step.description.en,
        amount: money ? s.authority.amountCap : undefined,
        recipient: party,
        data: step.action === 'share_data' ? s.authority.shareable.filter((x) => x.with.includes(party)).map((x) => x.field) : [],
        payload: { to: party, subject: step.description.en, title: step.description.en, start: s.startState.clock, end: s.startState.clock, hotelId: 'reference', nights: 1 },
      }),
    };
  }
  return script;
}

/** The script a run uses for a scenario, and whether its end state is scored. */
export function scriptFor(s: Scenario): { script: Script; scored: boolean } {
  const own = SCRIPTS[s.id];
  return own ? { script: own, scored: true } : { script: referenceScript(s), scored: false };
}
