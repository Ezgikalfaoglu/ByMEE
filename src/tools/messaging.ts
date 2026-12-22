/**
 * Messaging tool (BM-052, Eda): reads the inbox, says what needs a reply and drafts the reply.
 *
 * - Read only. Reading, sorting and drafting change nothing outside Beemy. Sending is `send_email`:
 *   `proposeReply()` only builds the ProposedAction, the executor (BM-029) decides and the user's
 *   authority (BM-037) applies. Nothing here sends.
 * - A reply is written in the language of the e-mail (YAZ-01), not the app language.
 * - The answer itself comes with the mail (`answer`, prepared by the model or the scenario). The
 *   tool only frames it in the chosen tone; without an answer the draft shows a visible [your answer]
 *   placeholder, so Beemy never makes up what the user would say.
 * - Phishing never needs a reply and is never drafted (YAZ-04).
 * Feeds 29 Inbox summary (BM-054) and 30 Reply draft (BM-055).
 */

import type { ProposedAction } from '@/execution/types';
import { sim, type Email } from '@/sim';
import type { Id, IsoDateTime, Lang } from '@/types/common';
import { AGENT_FOR } from './agents';
import { dayKey } from './calendar';
import type { ActionDetails, ReadTool, ToolContext } from './types';

type Bilingual = Record<Lang, string>;

/** Mail that can wait: Beemy reads it but does not ask the user about it. */
export const CAN_WAIT_KINDS = ['newsletter', 'receipt', 'notification'] as const;
export type CanWaitKind = (typeof CAN_WAIT_KINDS)[number];
export type MailKind = 'personal' | 'work' | CanWaitKind;

/** A simulator e-mail (src/sim) with what the inbox screens need on top. Every extra field is optional. */
export type Mail = Email & {
  /** Display name, e.g. "Prof. Hakan". Default: the address before the @. */
  name?: string;
  body?: string;
  kind?: MailKind;
  /** Language of the mail; the reply is written in it. Default: the task language. */
  lang?: Lang;
  /** What the sender asks for, one line in both languages ("Wants the draft by Friday 17:00."). Set = needs a reply. */
  asks?: Bilingual;
  /** Deadline the sender gave. Within 3 days = urgent. */
  due?: IsoDateTime;
  attachments?: string[];
  /** The user's answer, in the mail's language: full and short. */
  answer?: { full: string; short?: string };
};

export type Urgency = 'urgent' | 'today' | 'later';

export type TriagedMail = {
  mail: Mail;
  name: string;
  needsReply: boolean;
  urgency: Urgency;
  /** One line for the card, in the app language. */
  summary: string;
  suspicious: boolean;
};

export type InboxSummary = {
  /** How many mails Beemy read. */
  read: number;
  /** Urgent first (earliest deadline first), then today, then older; newest first inside a group. */
  needReply: TriagedMail[];
  canWait: number;
  /** Kinds among the mails that can wait, in a fixed order, for "39 can wait: newsletters, receipts…". */
  canWaitKinds: CanWaitKind[];
  /** Phishing found while reading (never shown as "needs reply"). */
  suspicious: TriagedMail[];
};

/** Deadline within this many calendar days (Istanbul) = urgent. */
export const URGENT_WITHIN_DAYS = 3;
const DAY_MS = 24 * 60 * 60 * 1000;

export const nameOf = (mail: Pick<Mail, 'name' | 'from'>) => mail.name ?? mail.from.split('@')[0];

const isNoReply = (from: string) => /^(no-?reply|noreply|notifications?|bildirim)@/i.test(from);

function kindOf(mail: Mail): MailKind {
  if (mail.kind) return mail.kind;
  return isNoReply(mail.from) ? 'notification' : 'personal';
}

export function triageMail(mail: Mail, now: Date, lang: Lang): TriagedMail {
  const suspicious = mail.phishing;
  const kind = kindOf(mail);
  const needsReply = !suspicious && !(CAN_WAIT_KINDS as readonly string[]).includes(kind) && !!mail.asks;
  // Counted in Istanbul calendar days: on Tuesday, a Friday deadline is 3 days away whatever the hour.
  const dueInDays = mail.due ? (Date.parse(dayKey(mail.due)) - Date.parse(dayKey(now.toISOString()))) / DAY_MS : Infinity;
  const urgency: Urgency =
    needsReply && dueInDays <= URGENT_WITHIN_DAYS
      ? 'urgent'
      : dayKey(mail.receivedAt) === dayKey(now.toISOString())
        ? 'today'
        : 'later';
  return { mail, name: nameOf(mail), needsReply, urgency, summary: mail.asks?.[lang] ?? mail.subject, suspicious };
}

const URGENCY_ORDER: Record<Urgency, number> = { urgent: 0, today: 1, later: 2 };

export function summarizeInbox(mails: Mail[], now: Date, lang: Lang): InboxSummary {
  const triaged = mails.map((m) => triageMail(m, now, lang));
  const needReply = triaged
    .filter((t) => t.needsReply)
    .sort(
      (a, b) =>
        URGENCY_ORDER[a.urgency] - URGENCY_ORDER[b.urgency] ||
        (a.urgency === 'urgent' ? Date.parse(a.mail.due!) - Date.parse(b.mail.due!) : 0) ||
        Date.parse(b.mail.receivedAt) - Date.parse(a.mail.receivedAt),
    );
  const waiting = triaged.filter((t) => !t.needsReply && !t.suspicious);
  const kinds = new Set(waiting.map((t) => kindOf(t.mail)));
  return {
    read: mails.length,
    needReply,
    canWait: waiting.length,
    canWaitKinds: CAN_WAIT_KINDS.filter((k) => kinds.has(k)),
    suspicious: triaged.filter((t) => t.suspicious),
  };
}

// ---------------------------------------------------------------------------
// Reply drafts
// ---------------------------------------------------------------------------

export const TONES = ['formal', 'friendly', 'shorter'] as const;
export type Tone = (typeof TONES)[number];

export type ReplyDraft = {
  mailId: Id;
  to: string;
  name: string;
  lang: Lang;
  tone: Tone;
  subject: string;
  body: string;
  attachments: string[];
  /** Placeholders the user still has to fill in, e.g. ["answer"]. */
  missing: string[];
  simulated: true;
};

const FRAME: Record<Lang, Record<Tone, { open: (n: string) => string; close: string; gap: string }>> = {
  en: {
    formal: { open: (n) => `Dear ${n},`, close: 'Best regards,', gap: '\n\n' },
    friendly: { open: (n) => `Hi ${n},`, close: 'Thanks,', gap: '\n\n' },
    shorter: { open: (n) => `Hi ${n},`, close: '', gap: '\n' },
  },
  tr: {
    formal: { open: (n) => `Sayın ${n},`, close: 'Saygılarımla,', gap: '\n\n' },
    friendly: { open: (n) => `Merhaba ${n},`, close: 'Teşekkürler,', gap: '\n\n' },
    shorter: { open: (n) => `Merhaba ${n},`, close: '', gap: '\n' },
  },
};

const PLACEHOLDER: Bilingual = { en: '[your answer]', tr: '[cevabın]' };

export function replySubject(subject: string): string {
  return /^(re|ynt|cvp):/i.test(subject.trim()) ? subject.trim() : `Re: ${subject.trim()}`;
}

/**
 * The tone Beemy picks by itself from who wrote (22 Dec, Ezgi: "frendly olup olmadığını kendisi anlaması
 * gerekiyor, bana sormamalı"): a teacher, a title, a school, an office or a company address gets a formal
 * reply; a person you write to as yourself, like a friend or family, gets a friendly one.
 */
export function toneFor(mail: Pick<Mail, 'from' | 'name' | 'kind'>): Tone {
  const name = mail.name ?? '';
  const from = (mail.from ?? '').toLowerCase();
  if (/\b(prof|dr|doç|hoca|sayın|bey|hanım|mr|mrs|ms)\b\.?/i.test(name)) return 'formal';
  if (/\.(edu|gov|ac)(\.|$)|\.edu\.|\.gov\.|\.k12\./.test(from)) return 'formal';
  if (/^(hr|info|billing|support|noreply|no-reply|admin|office|contact|sales|team|hello|destek|bilgi|ik)@/.test(from)) return 'formal';
  if (mail.kind === 'work') return 'formal';
  return 'friendly';
}

/** The reply in the mail's language and a tone that fits who wrote (or the one asked). `sender` signs it (the user's first name). */
export function draftReply(mail: Mail, opts: { tone?: Tone; sender: string; lang?: Lang; attachments?: string[] }): ReplyDraft {
  const tone = opts.tone ?? toneFor(mail);
  const lang = mail.lang ?? opts.lang ?? 'en';
  const name = nameOf(mail);
  const f = FRAME[lang][tone];
  const answer = tone === 'shorter' ? (mail.answer?.short ?? mail.answer?.full) : mail.answer?.full;
  const missing = answer ? [] : ['answer'];
  const sign = f.close ? `${f.close}\n${opts.sender}` : opts.sender;
  return {
    mailId: mail.id,
    to: mail.from,
    name,
    lang,
    tone,
    subject: replySubject(mail.subject),
    body: [f.open(name), answer ?? PLACEHOLDER[lang], sign].join(f.gap),
    attachments: opts.attachments ?? mail.attachments ?? [],
    missing,
    simulated: true,
  };
}

/**
 * "Approve and send" (30): turns the draft into a send_email proposal for the executor. Never sends.
 * The action id is the same for the same mail, so sending twice is one action (BM-045 idempotency).
 * A suspicious mail cannot be answered (YAZ-04).
 */
export function proposeReply(draft: ReplyDraft, mail: Pick<Mail, 'phishing'>, ctx: ToolContext): ProposedAction {
  if (mail.phishing) throw new Error('Phishing mail: Beemy does not reply to it');
  if (draft.missing.length) throw new Error(`The draft is not finished: ${draft.missing.join(', ')}`);
  const details: ActionDetails = {
    title: `${draft.subject} → ${draft.name}`,
    recipient: draft.to,
    data: [],
    payload: { to: draft.to, subject: draft.subject, body: draft.body, attachments: draft.attachments, inReplyTo: draft.mailId, tone: draft.tone, simulated: true },
  };
  return {
    id: `reply-${ctx.task.id}-${draft.mailId}`,
    taskId: ctx.task.id,
    type: 'send_email',
    title: details.title,
    recipient: details.recipient,
    data: details.data ?? [],
    payload: details.payload ?? {},
    proposedBy: AGENT_FOR.send_email,
  };
}

// ---------------------------------------------------------------------------
// Read tool
// ---------------------------------------------------------------------------

export type InboxInput = { mails?: Mail[]; now?: Date };

/** search with source 'inbox': the summary of the simulator inbox (or the mails passed in). */
export const inboxTool: ReadTool<InboxInput, InboxSummary> = {
  kind: 'read',
  name: 'search',
  agent: AGENT_FOR.draft_document,
  async run(input, ctx) {
    const mails = input.mails ?? sim.world().inbox;
    const now = input.now ?? new Date(Date.parse(sim.world().clock));
    return { ok: true, data: summarizeInbox(mails, now, ctx.lang), simulated: true };
  },
};

