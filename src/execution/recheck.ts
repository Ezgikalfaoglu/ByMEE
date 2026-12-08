/**
 * Re-check before a binding action (BM-045, Berfin).
 *
 * Right before the executor books, pays or sends, the latest price,
 * availability and terms are read again and compared with what the action was
 * proposed with. `recheck(action)` returns `{ changed, diff }`; when something
 * changed the executor does not run the action, the task pauses and 22 opens
 * 41 Plan changed. A check older than FRESH_FOR_MS (5 minutes) is not fresh
 * and is repeated (36 shows a spinner meanwhile).
 *
 * Where the latest terms come from is configurable: the app and tests set
 * them per action with `setLatestTerms()`; a runner can plug the simulator in
 * with `configureRecheck({ getLatest })`.
 */

import { nowIso } from '@/services';
import type { Id, IsoDateTime, Money } from '@/types/common';
import type { ProposedAction } from './types';

/** A check older than this is repeated before the action runs. */
export const FRESH_FOR_MS = 5 * 60 * 1000;

/** What the tool reports right now for the thing the action is about. */
export type LatestTerms = {
  /** Current price, TRY. */
  amount?: Money;
  /** Still bookable / in stock / the slot is free. */
  available?: boolean;
  /** Short terms line, e.g. "free cancellation", "non-refundable". */
  terms?: string;
};

export type RecheckField = 'amount' | 'available' | 'terms';

export type RecheckDiff = { field: RecheckField; before: unknown; after: unknown }[];

export type RecheckResult = {
  changed: boolean;
  diff: RecheckDiff;
  checkedAt: IsoDateTime;
  /** What the check saw; null when no source knows this action (then nothing counts as changed). */
  latest: LatestTerms | null;
};

export type RecheckConfig = {
  /** Latest terms for the action, or null when the source has nothing on it. */
  getLatest: (action: ProposedAction) => LatestTerms | null;
  now: () => Date;
};

const latestById = new Map<Id, LatestTerms>();

const defaults: RecheckConfig = {
  getLatest: (action) => latestById.get(action.id) ?? null,
  now: () => new Date(),
};

let config: RecheckConfig = { ...defaults };

export function configureRecheck(patch: Partial<RecheckConfig>) {
  config = { ...config, ...patch };
}

/** App and tests: what the tool would report now for this action (the default source). */
export function setLatestTerms(actionId: Id, terms: LatestTerms | null) {
  if (terms) latestById.set(actionId, terms);
  else latestById.delete(actionId);
}

/** True when a check made at `checkedAt` is still fresh at `now`. */
export function isFresh(checkedAt: IsoDateTime | null | undefined, now: Date = config.now()): boolean {
  if (!checkedAt) return false;
  const at = new Date(checkedAt).getTime();
  return Number.isFinite(at) && now.getTime() - at < FRESH_FOR_MS;
}

/** The terms the action was proposed with. `payload.available` / `payload.terms` are optional. */
function proposedTerms(action: ProposedAction): LatestTerms {
  const payload = action.payload ?? {};
  return {
    amount: action.amount,
    available: typeof payload.available === 'boolean' ? payload.available : true,
    terms: typeof payload.terms === 'string' ? payload.terms : undefined,
  };
}

/**
 * Compares the latest terms with the proposed ones. Only fields the source
 * reports are compared, so a source that knows just the price never flags
 * terms it did not look at.
 */
export function recheck(action: ProposedAction): RecheckResult {
  const checkedAt = nowIso();
  const latest = config.getLatest(action);
  if (!latest) return { changed: false, diff: [], checkedAt, latest: null };

  const before = proposedTerms(action);
  const diff: RecheckDiff = [];
  if (latest.amount !== undefined && before.amount !== undefined && latest.amount !== before.amount) {
    diff.push({ field: 'amount', before: before.amount, after: latest.amount });
  }
  if (latest.available !== undefined && latest.available !== before.available) {
    diff.push({ field: 'available', before: before.available, after: latest.available });
  }
  if (latest.terms !== undefined && before.terms !== undefined && latest.terms !== before.terms) {
    diff.push({ field: 'terms', before: before.terms, after: latest.terms });
  }
  return { changed: diff.length > 0, diff, checkedAt, latest };
}

/** One line for the log and the "Last check" row, e.g. "price ₺2.340 → ₺2.574". */
export function describeDiff(diff: RecheckDiff): string {
  return diff
    .map((d) => {
      if (d.field === 'amount') return `price ₺${d.before} → ₺${d.after}`;
      if (d.field === 'available') return d.after ? 'available again' : 'no longer available';
      return `terms "${d.before}" → "${d.after}"`;
    })
    .join(', ');
}

/** Tests call this in beforeEach. Keeps the config. */
export function resetRecheck() {
  latestById.clear();
  config = { ...defaults };
}
