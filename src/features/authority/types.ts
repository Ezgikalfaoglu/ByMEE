/**
 * Types that only src/features/authority uses (BM-013, Berfin).
 *
 * AuthorityRule follows the data model in the User Stories doc (1.4 Data models):
 * id, taskId | null, limitPerAction (TRY), autoBook, shareContact (+ recipients),
 * payWithSavedCard (always ask), validFor ('task' | '7d' | 'always'), expiresAt.
 */

import type { ActionType, ApprovalChannel } from '@/execution/types';
import type { Id, IsoDateTime, Money } from '@/types/common';

/** "Valid for" on screen 35: This task / 7 days / Always. */
export type ValidFor = 'task' | '7d' | 'always';

/** The rule the user saves on screen 35. The execution layer reads only this before a binding action. */
export type AuthorityRule = {
  id: Id;
  /** null = a global rule (BM-072). Screen 35 always saves for one task. */
  taskId: Id | null;
  /** Highest amount of one action that Beemy may do on its own. 0 = ask before every action. */
  limitPerAction: Money;
  /** "Book under the limit without asking". Condition A ignores it and always asks. */
  autoBook: boolean;
  /** "Share my phone and email", only with `shareRecipients`. */
  shareContact: boolean;
  shareRecipients: string[];
  /** "Pay with my saved card". On still means Beemy asks before every payment; off means the card is never used. */
  payWithSavedCard: boolean;
  validFor: ValidFor;
  /** End of task / +7 days / null for Always. */
  expiresAt: IsoDateTime | null;
  /**
   * Binding actions the task delegates (condition B), from the task's allowed actions / the scenario
   * authority (BM-046, see ruleFromAuthority in src/execution/policy.ts). Inside the limits these run
   * without asking in B. Not set = the switches above decide, as before. Contracts always ask.
   */
  delegated?: ActionType[];
  /** Who Beemy may write to on its own (names or addresses). Not set = anyone the task names. */
  recipients?: string[];
  /** Personal data Beemy may share, per recipient. Set = replaces the "Share my phone and email" switch. */
  shareable?: Array<{ field: string; with: string[] }>;
  /** Set by saveRule. */
  savedAt?: IsoDateTime;
};

/** What screen 35 needs to know about the task (from the task definition, BM-004). */
export type AuthorityTask = {
  id: Id;
  /** Shown in the header, e.g. "Antalya trip". */
  title: string;
  /** Who contact details may be shared with, e.g. ["hotel"]. */
  shareRecipients: string[];
  /** Used as expiresAt for "This task"; null when the task has no end yet. */
  endsAt: IsoDateTime | null;
};

/** What the execution layer decides for one proposed action. */
export type Decision = 'auto' | 'needs_approval' | 'blocked';

/** What Beemy wants to do; the verb picks the question ("Can I send this?") and the button. */
export type ActionKind = 'send' | 'book' | 'add' | 'pay' | 'share' | 'cancel';

/**
 * What an approval sheet shows for a ProposedAction (36 Approval before action,
 * 37 Payment approval). The decision, approval and log live in the executor
 * (src/execution); this is the presentation beside it.
 */
export type ApprovalRequest = {
  id: Id;
  taskId: Id;
  /** Shown on the dimmed task header behind the sheet, e.g. "Internship application". */
  taskTitle: string;
  step: { index: number; total: number };
  kind: ActionKind;
  /** One line under the question, e.g. "Application to Acme Software". */
  summary: string;
  what: string;
  to: string;
  file: string | null;
  lastCheckAt: IsoDateTime;
  lastCheckNote: string;
  lastCheckOk: boolean;
  status: 'proposed' | 'done' | 'blocked';
  blockedReason?: string;
  /** Only for kind 'pay' (37 Payment approval). Only the last 4 card digits are ever kept. */
  payment?: PaymentDetails;
  /** Only for kind 'share' (38 Data sharing approval). */
  share?: ShareDetails;
};

export type ShareItem = {
  id: Id;
  /** e.g. "Phone number" */
  label: string;
  /** Why it is unticked, e.g. "Not needed for this form", "Never shared without asking". */
  hint?: string;
  ticked: boolean;
};

export type ShareDetails = {
  /** e.g. "Acme HR" */
  recipient: string;
  items: ShareItem[];
};

export type PaymentDetails = {
  amount: Money;
  /** e.g. "Bus to İzmir · Kamil Koç" */
  purpose: string;
  cardLast4: string;
  seat: string;
  leaves: string;
  refund: string;
  /** The per-action auto limit this payment is compared with, for the reason pill. */
  autoLimit: Money;
};

/** One answer card on 39 Voice question. `voiceAliases` are the words that pick it by voice. */
export type QuestionOption = {
  id: Id;
  label: string;
  voiceAliases: string[];
};

/** A question Beemy asks when something is missing (39 Voice question). */
export type Question = {
  id: Id;
  taskId: Id;
  text: string;
  reason: string;
  options: QuestionOption[];
  /** Option that matches a learned fact; shown with "Your usual". */
  usual: Id | null;
  status: 'open' | 'answered';
  /** A reminder push goes out once at this time if still open (2 hours after opening). */
  reminderDueAt: IsoDateTime;
};

export type QuestionAnswer = {
  questionId: Id;
  optionId: Id;
  label: string;
  channel: ApprovalChannel;
  transcript?: string;
  /** The user agreed to keep the answer as a learned fact. */
  remember: boolean;
  at: IsoDateTime;
};

/** useI18n().t — the screens build their texts from it (BM-006 en.json / tr.json). */
/** One row of "This will stop" on 40 Emergency stop (BM-047). */
export type StoppableTask = {
  id: Id;
  title: string;
  /** Second line: what the task is doing. 'watch' shows "{n} items". */
  kind: 'booking' | 'payment' | 'watch';
  count?: number;
  status: 'running' | 'waiting';
};

/** What taskService.stopAll did (BM-047). */
export type StopResult = {
  stopped: StoppableTask[];
  /** Tasks that did not stop; the screen shows them with "Some tasks didn't stop." */
  failed: StoppableTask[];
  /** Pending executor actions that were cancelled. */
  cancelledActions: Id[];
  /** The single "Emergency stop" log entry. */
  logEntryId: Id;
};

/** One constraint on 42 No valid option (BM-048): why it blocked, or "Fine". */
export type Blocker = {
  id: Id;
  constraint: string;
  reason: string;
  status: 'blocked' | 'ok';
};

/** A chip on 42: one constraint Beemy could relax, only if the user picks it. */
export type Suggestion = {
  id: Id;
  label: string;
  kind: 'time' | 'place' | 'budget';
  /** Budget chips: the new per-person or total amount; above the rule's limit it goes through 43. */
  amount?: Money;
};

export type TaskBlockers = {
  taskId: Id;
  title: string;
  blockers: Blocker[];
  suggestions: Suggestion[];
};

/** One line of "What this changes" on 41 Plan changed (BM-056). */
export type PlanImpact = {
  id: Id;
  title: string;
  detail: string;
  /** done = still fits / moved without cost; waiting = needs your OK. */
  status: 'done' | 'waiting';
};

/** taskService.getChange(taskId): PlanChange {before, after, diff, impacts[]} (BM-056). */
export type PlanChange = {
  taskId: Id;
  title: string;
  /** e.g. "Your airline cancelled TK 2412." */
  reason: string;
  before: { label: string; amount: Money };
  after: { label: string; amount: Money };
  /** after − before, TRY (the pill "+₺120"). */
  diff: Money;
  impacts: PlanImpact[];
};

/** What "Accept the new plan" led to: the plan runs again, or the extra cost goes through 37. */
export type AcceptResult = { next: 'plan' } | { next: 'payment'; actionId: Id };

/** What 43 New limit needs (BM-057). */
export type LimitContext = {
  taskId: Id;
  title: string;
  /** The per-action limit now, e.g. ₺500. */
  current: Money;
  /** The smallest limit that works, rounded up, e.g. ₺700. */
  suggested: Money;
  min: Money;
  max: Money;
  step: Money;
  /** The amount that hit the limit, e.g. the ₺650 ticket. */
  itemAmount: Money;
  actionId: Id | null;
};

export type RaiseLimitOptions = { onlyThisTask: boolean; expiresIn24h: boolean; actionId?: Id | null };

/** One fact Beemy learned from a task; the user can remove it in 12 What I learned. */
export type LearnedFact = { id: Id; text: string; source: string; at: IsoDateTime };

/** taskService.getResult(taskId): TaskResult {items[], paid, saved, timeSavedMin, learnedFact?} (BM-058). */
export type TaskResult = {
  taskId: Id;
  title: string;
  /** The simulator / executor record of the booking is there (honest results). */
  verified: boolean;
  /** 'booking' for the hotel booking on frame 44; 'done' for a finished task from My tasks (its own ending). */
  ending: 'booking' | 'done';
  booking: { kind: string; name: string; dates: string; status: 'confirmed' };
  /** null when the task paid nothing (e.g. a reminder or a reply); the line is hidden. */
  paid: Money | null;
  saved: Money | null;
  items: { label: string; value: string }[];
  timeSavedMin: number;
  learnedFact: LearnedFact | null;
  /** The log entry of the booking (receipt → 46). */
  receiptLogEntryId: Id | null;
};

export type Translate = (key: string, params?: Record<string, string | number>) => string;
