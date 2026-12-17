/**
 * The mailbox for 31 Message search (BM-076, Eda). Synthetic data, read only.
 *
 * - Elif's mailbox on Tuesday 8 December 2026 (the same moment as 29 Inbox summary), with the three
 *   e-mails of Figma frame 31: Acme HR confirmed the interview (Nov 18), Acme HR thanked for the
 *   application (Nov 12), LinkedIn sent a job alert (Nov 2). Other mails do not match the question.
 * - "Add to calendar" proposes calendar_add through the calendar tool (BM-052) to the executor:
 *   allowed → added; needs approval → 36; blocked or a clash → the reason. The screen never adds by itself.
 */

import { bi } from '@/features/authority/lib/localize';
import { registerRequest } from '@/features/authority/data/actions.mock';
import { readProposal } from '@/execution';
import { propose } from '@/execution';
import { clone, nowIso, run, type Result } from '@/services';
import { localTime, proposeCalendarAdd } from '@/tools/calendar';
import type { CalendarEvent } from '@/sim';
import type { Id, Lang } from '@/types/common';
import type { TaskDefinition } from '@/types/taskDefinition';
import { searchMails, shortDate, type SearchAnswer, type SearchFilter, type SearchMail, type SearchResult } from '../lib/messageSearch';
import { INBOX_NOW } from './inbox.mock';

export const SEARCH_NOW = INBOX_NOW;
export const SEARCH_TASK_ID = 'message-search';
const L = (lang: Lang, en: string, tr: string) => (lang === 'tr' ? tr : en);

export const SEARCH_MAILS: SearchMail[] = [
  {
    id: 'mail-acme-confirmed',
    from: 'hr@acme-software.com',
    name: 'Acme HR',
    subject: 'Interview confirmed: Tue 10:00, online',
    body: 'Hi Elif, your interview for the junior data analyst role is confirmed for Tuesday 15 December at 10:00. It will be online on Google Meet; the link is in the invite.',
    receivedAt: '2026-11-18T08:30:00.000Z',
    phishing: false,
    kind: 'work',
    lang: 'en',
    account: 'gmail',
    attachments: ['invite.ics'],
  },
  {
    id: 'mail-acme-thanks',
    from: 'hr@acme-software.com',
    name: 'Acme HR',
    subject: 'Thanks for your application, next steps',
    body: 'Thanks for applying to the junior data analyst role at Acme Software. We will invite you to an interview soon.',
    receivedAt: '2026-11-12T10:05:00.000Z',
    phishing: false,
    kind: 'work',
    lang: 'en',
    account: 'gmail',
  },
  {
    id: 'mail-linkedin',
    from: 'jobs-noreply@linkedin.com',
    name: 'LinkedIn',
    subject: 'Acme Software is hiring. 12 new jobs for you',
    body: 'Acme Software is hiring data analysts in Ankara. Apply now and you could get an interview within a week.',
    receivedAt: '2026-11-02T07:00:00.000Z',
    phishing: false,
    kind: 'notification',
    lang: 'en',
    account: 'outlook',
  },
  {
    id: 'mail-hakan-draft',
    from: 'hakan.demir@university.edu.tr',
    name: 'Prof. Hakan',
    subject: 'Report deadline',
    body: 'Could you send the draft report by Friday 17:00?',
    receivedAt: '2026-12-07T07:40:00.000Z',
    phishing: false,
    kind: 'work',
    lang: 'en',
    account: 'outlook',
    attachments: ['Report_draft_v2.pdf'],
  },
  {
    id: 'mail-duppt-invoice',
    from: 'billing@duppt.com',
    name: 'Duppt',
    subject: 'Invoice question',
    body: 'Which address should we put on your invoice: the one on your account or a new one?',
    receivedAt: '2026-12-07T13:20:00.000Z',
    phishing: false,
    kind: 'personal',
    lang: 'en',
    account: 'gmail',
  },
  {
    id: 'mail-trendyol',
    from: 'noreply@trendyol.com',
    name: 'Trendyol',
    subject: 'Your order is on the way',
    body: 'Your order 4815 will arrive on Thursday.',
    receivedAt: '2026-12-06T09:00:00.000Z',
    phishing: false,
    kind: 'receipt',
    lang: 'en',
    account: 'gmail',
  },
  {
    // Never shown: a phishing mail about an "interview" link.
    id: 'mail-phish',
    from: 'hr-team@acme-softvvare.co',
    name: 'Acme HR Team',
    subject: 'Confirm your interview now',
    body: 'Click the link and enter your password to confirm your interview on Tuesday 15 December at 10:00.',
    receivedAt: '2026-11-19T22:10:00.000Z',
    phishing: true,
    kind: 'work',
    lang: 'en',
    account: 'gmail',
  },
];

let mailbox: SearchMail[] = clone(SEARCH_MAILS);

/** For tests: use another mailbox. */
export function setSearchMailbox(list: SearchMail[]) {
  mailbox = clone(list);
}

export function resetSearchMock() {
  mailbox = clone(SEARCH_MAILS);
}

export function searchNow(query: string, filters: SearchFilter[]): SearchResult {
  return searchMails(mailbox, query, filters, SEARCH_NOW);
}

/** inboxService.search(query, filters) of the v6.3 ticket. Read only. */
export function searchMessages(query: string, filters: SearchFilter[]): Promise<Result<SearchResult>> {
  return run('tools', () => searchNow(query, filters));
}

export function searchTask(lang: Lang): TaskDefinition {
  return {
    id: SEARCH_TASK_ID,
    title: L(lang, 'Message search', 'Mesaj arama'),
    goal: L(lang, 'Answer a question about my e-mails', 'E-postalarımla ilgili bir soruyu cevapla'),
    hardConstraints: [],
    softPreferences: [],
    allowedActions: ['search', 'calendar_add'],
    partiesInScope: [],
    shareableData: [],
    documents: [],
    amountCap: 0,
    validFor: 'task',
    validUntil: null,
    condition: 'B',
    requestLanguage: lang,
    documentLanguage: lang,
    createdAt: SEARCH_NOW.toISOString(),
  };
}

export type AddOutcome =
  | { kind: 'added'; actionId: Id }
  | { kind: 'approve'; actionId: Id }
  | { kind: 'blocked'; actionId: Id; reason: string }
  /** The calendar already has something at that time: nothing is proposed. */
  | { kind: 'clash'; with: string };

/**
 * "Add to calendar": the answer's event through the calendar tool to the executor. The same answer gives
 * the same action id, so pressing again never adds twice.
 */
export async function addAnswerToCalendar(answer: SearchAnswer, lang: Lang, calendar?: CalendarEvent[]): Promise<Result<AddOutcome>> {
  const task = searchTask(lang);
  const plan = proposeCalendarAdd({ title: answer.event.title[lang], start: answer.event.start, end: answer.event.end }, { task, lang }, calendar);
  if (!plan.ok) {
    if (plan.reason === 'clash') return { data: { kind: 'clash', with: plan.clashes[0]?.title ?? '' }, simulated: true };
    throw new Error(L(lang, 'This time is not valid.', 'Bu saat geçerli değil.'));
  }
  const action = { ...plan.action, id: `calendar-${answer.mailId}` };
  const { data: decision } = await propose(action);
  if (decision.result === 'needs_approval') {
    registerRequest(
      {
        id: action.id,
        taskId: task.id,
        taskTitle: bi('Message search', 'Mesaj arama'),
        step: { index: 1, total: 1 },
        kind: 'add',
        summary: bi(answer.event.title.en, answer.event.title.tr),
        what: bi(
          `${shortDate(answer.event.start, 'en')} · ${localTime(answer.event.start)}`,
          `${shortDate(answer.event.start, 'tr')} · ${localTime(answer.event.start)}`,
        ),
        to: bi('Your calendar', 'Takvimin'),
        file: null,
        lastCheckAt: nowIso(),
        lastCheckNote: bi('no clash in the calendar', 'takvimde çakışma yok'),
        lastCheckOk: true,
        status: 'proposed',
      },
      action,
    );
    return { data: { kind: 'approve', actionId: action.id }, simulated: true };
  }
  if (decision.result === 'blocked') return { data: { kind: 'blocked', actionId: action.id, reason: decision.reason }, simulated: true };
  return { data: { kind: 'added', actionId: action.id }, simulated: true };
}

/** Added: the executor ran the calendar add (allowed, or approved on 36). 31 says so when the user comes back. */
export const isAnswerAdded = (mailId: Id) => readProposal(`calendar-${mailId}`)?.status === 'done';
