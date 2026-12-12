/**
 * Mock authorityService for 43 New limit (BM-057, Berfin):
 * getLimitContext(taskId, actionId?, suggested?), raiseLimit(taskId, amount, options).
 *
 * "Only for this task" on: the new limit is saved on this task's rule; the
 * general rule (key 'global', screen 50) does not change. Off: the general
 * rule changes (the screen warns first). "Expires in 24 hours" sets expiresAt.
 * A payment still asks first; only the reason on 37 changes. Logged.
 */

import { appendLog } from '@/execution';
import { run, type Result } from '@/services';
import type { Id, Lang } from '@/types/common';
import { createDefaultRule } from '../lib/authority';
import { bi, localize, type Raw } from '../lib/localize';
import { readAction, updatePaymentLimit } from './actions.mock';
import { readRule, saveRule, sampleTask } from './authority.mock';
import type { AuthorityRule, LimitContext, RaiseLimitOptions } from '../types';

const DAY_MS = 24 * 60 * 60 * 1000;

/** Frame "43 · BM-057 · New limit": the ₺650 bus ticket over the ₺500 limit. */
export const sampleLimitContextRaw: Raw<LimitContext> = {
  taskId: 'izmir-bus',
  title: bi('Bus to İzmir', 'İzmir otobüsü'),
  current: 500,
  suggested: 700,
  min: 500,
  max: 1000,
  step: 50,
  itemAmount: 650,
  actionId: null,
};
export const sampleLimitContext: LimitContext = localize<LimitContext>(sampleLimitContextRaw, 'en');

/** Smallest limit that works, rounded up to ₺100 (nice to have "Suggest the smallest limit"). */
export const suggestFor = (amount: number) => Math.ceil(amount / 100) * 100;

/** The suggestion is always above the current limit, so "Set" really raises it. */
const above = (target: number, current: number, step: number) => Math.max(target, current + step);

export function limitContextOf(taskId: Id, actionId?: Id | null, suggested?: number, lang: Lang = 'en'): LimitContext {
  const request = actionId ? readAction(actionId, lang) : null;
  const payment = request?.payment;
  if (payment) {
    const current = payment.autoLimit;
    const target = above(suggested ?? suggestFor(payment.amount), current, 50);
    return { taskId, title: request.taskTitle, current, suggested: target, min: current, max: Math.max(current * 2, target), step: 50, itemAmount: payment.amount, actionId: actionId ?? null };
  }
  const rule = readRule(taskId);
  const current = rule?.limitPerAction ?? sampleLimitContext.current;
  const target = above(suggested ?? sampleLimitContext.suggested, current, sampleLimitContext.step);
  return {
    ...localize<LimitContext>(sampleLimitContextRaw, lang),
    taskId,
    current,
    suggested: target,
    min: current,
    max: Math.max(current * 2, target),
    itemAmount: suggested ?? sampleLimitContext.itemAmount,
  };
}

/** What 43 shows. */
export function getLimitContext(taskId: Id, actionId?: Id | null, suggested?: number, lang: Lang = 'en'): Promise<Result<LimitContext>> {
  return run('execution', () => limitContextOf(taskId, actionId, suggested, lang));
}

/** authorityService.raiseLimit(taskId, amount, expiresAt): "Set ₺700". */
export async function raiseLimit(taskId: Id, amount: number, options: RaiseLimitOptions, now: Date = new Date()): Promise<Result<AuthorityRule>> {
  const expiresAt = options.expiresIn24h ? new Date(now.getTime() + DAY_MS).toISOString() : null;
  const key = options.onlyThisTask ? taskId : null;
  const base = (key ? readRule(key) : readRule('global')) ?? createDefaultRule({ ...sampleTask, id: taskId }, now);
  const rule: AuthorityRule = { ...base, id: key ? `rule-${taskId}` : 'rule-global', taskId: key, limitPerAction: amount, validFor: key ? 'task' : 'always', expiresAt };
  const result = await saveRule(rule, options.onlyThisTask ? taskId : 'all tasks');
  if (options.actionId) updatePaymentLimit(options.actionId, amount);
  appendLog({
    taskId,
    title: `Limit raised to ₺${amount}${options.onlyThisTask ? ' for this task' : ' for all tasks'}`,
    actor: 'beemy',
    status: 'approved',
    approvedBy: 'you',
    channel: 'tap',
    amount,
    dataShared: [],
    ruleId: rule.id,
    result: `new limit · ${options.expiresIn24h ? 'expires in 24 hours' : 'no expiry'} · payments still ask first`,
  });
  return result;
}
