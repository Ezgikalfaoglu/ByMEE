import type { ActionKind } from '../types';

/**
 * "Yes, send it" while an approval sheet is open (BM-021 §2). English and
 * Turkish; a bare yes also counts. "No" and "cancel" are deliberately not
 * handled by voice: cancelling stays a tap.
 */
const YES = /\b(yes|yeah|yep|sure|okay|ok|go ahead|evet|tamam|olur|onaylıyorum|onayla)\b/iu;
const VERBS: Record<ActionKind, RegExp> = {
  send: /\b(send|gönder|yolla)\b/iu,
  book: /\b(book|reserve|ayırt|rezerve)\b/iu,
  add: /\b(add|ekle)\b/iu,
  pay: /\b(pay|öde)\b/iu,
  share: /\b(share|paylaş)\b/iu,
  // Approving a cancellation needs a plain "yes": the word "cancel" alone must never approve anything.
  cancel: /(?!)/u,
};

export function isApproveCommand(transcript: string, kind: ActionKind): boolean {
  const text = transcript.trim();
  if (!text) return false;
  return YES.test(text) || VERBS[kind].test(text);
}
