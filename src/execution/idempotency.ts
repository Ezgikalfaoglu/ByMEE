/**
 * Idempotent transaction ids (BM-045, Berfin).
 *
 * Every binding action runs at most once: the first call of
 * `withIdempotency(actionId, fn)` runs `fn` and remembers its result under the
 * action id; every later call with the same id returns that result without
 * running `fn` again. The executor wraps the "run the tool" step with it, so a
 * double tap, a retry after a timeout or a repeated approve never books or pays
 * twice. `newTransactionId()` is the id the tool call gets.
 */

import { nextId } from '@/services';
import type { Id } from '@/types/common';

const results = new Map<Id, unknown>();

/** Runs `fn` once per action id; repeats return the first result. */
export function withIdempotency<T>(actionId: Id, fn: () => T): T {
  if (results.has(actionId)) return results.get(actionId) as T;
  const result = fn();
  results.set(actionId, result);
  return result;
}

/** True when the action already ran (a repeat would be ignored). */
export function hasRun(actionId: Id): boolean {
  return results.has(actionId);
}

/** Unique transaction id for one tool call, e.g. "tx-7". */
export function newTransactionId(): Id {
  return nextId('tx');
}

/** Tests call this in beforeEach. */
export function resetIdempotency() {
  results.clear();
}
