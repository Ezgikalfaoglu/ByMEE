import type { Id, IsoDateTime, Lang, Money } from '@/types/common';

/** Text in both app languages. Mock data only; real tasks keep the user's own words. */
export type Localized = Record<Lang, string>;

/** Which tab a task is listed under on 20 · My tasks. */
export type MyTaskGroup = 'needs_you' | 'running' | 'done';

/** What the user has to do on a "Needs you" card. Approve → 36, Answer → 39. */
export type NeedsYouAction = 'approve' | 'answer';

/** One card on 20 · My tasks (BM-028). */
export type MyTask = {
  id: Id;
  group: MyTaskGroup;
  title: Localized;
  /** Second line, e.g. "Lara Kervan · 3 nights" or the open question. */
  detail: Localized;
  /** Only for "Needs you" cards. */
  action?: NeedsYouAction;
  /** Shown on approval cards. */
  amount?: Money;
  /** The action 36 Approval asks about (approval cards). Without it 36 would show its sample action. */
  actionId?: Id;
  /** Plan progress; the card shows "Step {step} of {total}" and the step bar. */
  step?: number;
  totalSteps?: number;
  updatedAt: IsoDateTime;
};
