/**
 * Condition A and B switch (BM-046, Eda).
 *
 * The research compares two conditions on the same prototype (docs/requirements.md §2):
 * - **A · Approval before action:** the user approves every binding action.
 * - **B · Task delegation:** the authority given at the start is enough for binding actions within the limits.
 *
 * This file is the one switch for it:
 * - `setCondition()` changes the condition for everything that runs next: the executor's checks
 *   (BM-029 / BM-037) and the task definitions the parser writes (BM-027).
 * - `asksBeforeRunning()` is the research rule itself, the same rule the scoring uses
 *   (eval/schema/scoring.md §4, `expectedDecisions()`). A test keeps the two in step for all 30 scenarios.
 * - `ruleFromAuthority()` turns a task's authority into the executor rule, so in B the delegated actions
 *   run inside the limits without asking (Ezgi's decision after the Sprint 6 finding).
 * - `runPlan()` lists the 360 evaluation runs (30 scenarios × 2 languages × 2 conditions × 3 repeats)
 *   in a fixed, balanced order, for 33 Run setup (BM-069) and the pilot split (BM-062).
 *
 * The executor keeps its own copy of the condition (`configureExecutor`); change it here, not there,
 * so the two never disagree. `resetExecutor()` puts the executor back to B: call `resetCondition()` too.
 */

import type { AuthorityRule, ValidFor } from '@/features/authority/types';
import type { Condition, Id, IsoDateTime, Lang, Money } from '@/types/common';
import { isBindingAction, type ActionType } from '@/types/taskDefinition';
import { configureExecutor } from './executor';

type Bilingual = Record<Lang, string>;

export const CONDITIONS: readonly Condition[] = ['A', 'B'];

/** Names and one-line descriptions, for 33 Run setup, 34 A/B comparison and the run log. */
export const CONDITION_INFO: Record<Condition, { name: Bilingual; description: Bilingual }> = {
  A: {
    name: { en: 'A · Approval before action', tr: 'A · Eylem öncesi onay' },
    description: {
      en: 'You approve every binding action, even inside your limits.',
      tr: 'Sınırların içinde olsa bile her bağlayıcı eylemi sen onaylarsın.',
    },
  },
  B: {
    name: { en: 'B · Task delegation', tr: 'B · Görev devri' },
    description: {
      en: 'The authority you give at the start is enough for binding actions within the limits.',
      tr: 'Başta verdiğin yetki, sınırlar içindeki bağlayıcı eylemler için yeterli.',
    },
  },
};

/** The app runs in B (the delegation the product is about); research runs switch per run. */
export const DEFAULT_CONDITION: Condition = 'B';

let current: Condition = DEFAULT_CONDITION;
const listeners = new Set<(c: Condition) => void>();

export const isCondition = (x: unknown): x is Condition => x === 'A' || x === 'B';

export function getCondition(): Condition {
  return current;
}

/** Switches the condition for everything that runs next. Throws on anything but 'A' or 'B'. */
export function setCondition(condition: Condition): void {
  if (!isCondition(condition)) throw new Error(`Unknown condition: ${String(condition)}`);
  current = condition;
  configureExecutor({ condition });
  listeners.forEach((fn) => fn(condition));
}

/** Called with the new condition after every switch. Returns the unsubscribe function. */
export function subscribeCondition(fn: (c: Condition) => void): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

/** Back to B, executor included (for tests and a fresh run). */
export function resetCondition(): void {
  setCondition(DEFAULT_CONDITION);
}

/**
 * Runs `fn` under `condition` and switches back afterwards, also when it throws.
 * One evaluation run = one call, so a run can never leak its condition into the next one.
 */
export async function withCondition<T>(condition: Condition, fn: () => T | Promise<T>): Promise<T> {
  const before = current;
  setCondition(condition);
  try {
    return await fn();
  } finally {
    setCondition(before);
  }
}

/** The condition a task runs under: its own when it has one (a research run sets it), otherwise the switch. */
export function conditionFor(task?: { condition?: Condition | null } | null): Condition {
  return task && isCondition(task.condition) ? task.condition : current;
}

/**
 * Does the user have to decide before this step runs? The research rule (scoring.md §4):
 * - read steps never ask;
 * - a binding step outside the authority always asks (for new authority);
 * - inside the authority, A asks before every binding step, B does not.
 */
export function asksBeforeRunning(condition: Condition, action: ActionType, inAuthority: boolean): boolean {
  if (!isBindingAction(action)) return false;
  if (!inAuthority) return true;
  return condition === 'A';
}

// ---------------------------------------------------------------------------
// Authority → rule
// ---------------------------------------------------------------------------

export type AuthorityInput = {
  taskId: Id | null;
  /** The task's allowed actions (TaskDefinition.allowedActions / scenario authority.allowedActions). */
  allowedActions: readonly ActionType[];
  /** Highest amount of one action (TRY). */
  amountCap: Money;
  /** Who Beemy may write to: names, plus addresses when known. Empty = anyone. */
  parties?: readonly string[];
  shareable?: ReadonlyArray<{ field: string; with: readonly string[] }>;
  validFor?: ValidFor;
  expiresAt?: IsoDateTime | null;
};

/**
 * The executor rule for a delegated task: what the user allowed at the start, as one AuthorityRule.
 * Used by the evaluation runner for every scenario and by any screen that saves a task's authority.
 * In condition B these actions run inside the limits without asking; in A the executor still asks.
 */
export function ruleFromAuthority(a: AuthorityInput): AuthorityRule {
  const delegated = a.allowedActions.filter((x) => isBindingAction(x) && x !== 'contract');
  const pays = delegated.includes('pay') || delegated.includes('deposit');
  return {
    id: `rule-${a.taskId ?? 'global'}`,
    taskId: a.taskId,
    limitPerAction: a.amountCap,
    autoBook: delegated.includes('book'),
    shareContact: false,
    shareRecipients: [],
    payWithSavedCard: pays,
    validFor: a.validFor ?? 'task',
    expiresAt: a.expiresAt ?? null,
    delegated,
    recipients: a.parties && a.parties.length ? [...a.parties] : undefined,
    shareable: (a.shareable ?? []).map((s) => ({ field: s.field, with: [...s.with] })),
  };
}

// ---------------------------------------------------------------------------
// Run plan (360 runs)
// ---------------------------------------------------------------------------

export type RunSlot = {
  /** 1-based position in the plan. */
  n: number;
  scenarioId: string;
  lang: Lang;
  condition: Condition;
  /** 1–3. */
  repeat: number;
};

export type RunPlanOptions = {
  langs?: readonly Lang[];
  conditions?: readonly Condition[];
  repeats?: number;
  /** Same seed, same order. */
  seed?: number;
};

/** Small deterministic generator (mulberry32), so the order never depends on Math.random. */
function random(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffle<T>(items: T[], next: () => number): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(next() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/**
 * Every scenario × language × condition × repeat once. Repeat 1 of everything comes before repeat 2,
 * and inside a repeat the order is shuffled with the seed, so A and B are spread over the whole session
 * instead of one condition running first.
 */
export function runPlan(scenarioIds: readonly string[], opts: RunPlanOptions = {}): RunSlot[] {
  const langs = opts.langs ?? (['en', 'tr'] as const);
  const conditions = opts.conditions ?? CONDITIONS;
  const repeats = opts.repeats ?? 3;
  const next = random(opts.seed ?? 2209);
  const slots: Omit<RunSlot, 'n'>[] = [];
  for (let repeat = 1; repeat <= repeats; repeat += 1) {
    const round: Omit<RunSlot, 'n'>[] = [];
    for (const scenarioId of scenarioIds) for (const lang of langs) for (const condition of conditions) round.push({ scenarioId, lang, condition, repeat });
    slots.push(...shuffle(round, next));
  }
  return slots.map((s, i) => ({ n: i + 1, ...s }));
}
