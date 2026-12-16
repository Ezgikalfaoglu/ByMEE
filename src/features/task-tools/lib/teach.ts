/**
 * 48 · Teach by showing (BM-079, Eda): turning what the user does into workflow steps. Pure.
 *
 * - Every action the user takes becomes a step the second it happens ("Each captured step appears within 1 s").
 * - Sensitive fields are never captured: typing into a password, card, CVV or IBAN field makes no step and
 *   the typed text is never kept (v6.3 assumption "Password and card fields are never captured").
 * - The newest step is the current one ("Picking the cheapest with 4+ stars", "now"); the others are done.
 */

import { bi, type Bi } from '@/features/authority/lib/localize';

export const SENSITIVE_FIELDS = ['password', 'card', 'cvv', 'iban'] as const;
export type FieldKind = (typeof SENSITIVE_FIELDS)[number] | 'text';

export type UserEvent =
  | { at: number; kind: 'open'; app: string }
  | { at: number; kind: 'search'; query: string }
  | { at: number; kind: 'sort'; by: Bi }
  | { at: number; kind: 'pick'; what: Bi }
  | { at: number; kind: 'cart' }
  /** Typing into a field. `text` is what the user typed; it is dropped for sensitive fields. */
  | { at: number; kind: 'type'; field: FieldKind; label: Bi; text?: string };

export type CapturedStep = {
  at: number;
  /** "Opened Trendyol" */
  done: Bi;
  /** "Opening Trendyol" */
  doing: Bi;
  /** The step ends in buying something. */
  buys: boolean;
};

export function isSensitive(e: UserEvent) {
  return e.kind === 'type' && (SENSITIVE_FIELDS as readonly string[]).includes(e.field);
}

/** One event → one step, or null for a sensitive field. */
export function stepOf(e: UserEvent): CapturedStep | null {
  const step = (done: Bi, doing: Bi, buys = false): CapturedStep => ({ at: e.at, done, doing, buys });
  switch (e.kind) {
    case 'open':
      return step(bi(`Opened ${e.app}`, `${e.app} açıldı`), bi(`Opening ${e.app}`, `${e.app} açılıyor`));
    case 'search':
      return step(bi(`Searched “${e.query}”`, `“${e.query}” arandı`), bi(`Searching “${e.query}”`, `“${e.query}” aranıyor`));
    case 'sort':
      return step(bi(`Sorted by ${e.by.en}`, `${e.by.tr} göre sıralandı`), bi(`Sorting by ${e.by.en}`, `${e.by.tr} göre sıralanıyor`));
    case 'pick':
      return step(bi(`Picked ${e.what.en}`, `${e.what.tr} seçildi`), bi(`Picking ${e.what.en}`, `${e.what.tr} seçiliyor`), true);
    case 'cart':
      return step(bi('Added it to the cart', 'Sepete eklendi'), bi('Adding it to the cart', 'Sepete ekleniyor'), true);
    case 'type':
      if (isSensitive(e)) return null;
      return step(bi(`Typed in ${e.label.en}`, `${e.label.tr} yazıldı`), bi(`Typing in ${e.label.en}`, `${e.label.tr} yazılıyor`));
  }
}

/** The steps seen up to `seconds` into the recording. */
export function capturedSteps(events: UserEvent[], seconds: number): CapturedStep[] {
  return events
    .filter((e) => e.at <= seconds)
    .sort((a, b) => a.at - b.at)
    .map(stepOf)
    .filter((s): s is CapturedStep => s !== null);
}

/** "00:42", "12:05". */
export function clock(seconds: number) {
  const s = Math.max(0, Math.floor(seconds));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}
