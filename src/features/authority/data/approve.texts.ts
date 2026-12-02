import type { ActionKind } from '../types';

/**
 * Texts of screen 36 Approval before action (BM-021). i18n keys: approve.*
 *
 * Quoted texts are the exact English UI text from the story; the verb follows
 * the action (send / book / add). BM-006 (Eda) adds src/i18n/en.json and
 * tr.json; these keys move there unchanged.
 */
const verbs: Record<ActionKind, { verb: string; done: string }> = {
  send: { verb: 'send', done: 'sent' },
  book: { verb: 'book', done: 'booked' },
  add: { verb: 'add', done: 'added' },
  pay: { verb: 'pay', done: 'paid' },
  share: { verb: 'share', done: 'shared' },
};

export const approveTexts = {
  back: 'Back',
  question: (kind: ActionKind) => `Can I ${verbs[kind].verb} this?`,
  what: 'What',
  to: 'To',
  file: 'File',
  lastCheck: 'Last check',
  checking: 'Checking…',
  scope: 'This approval covers only this action.',
  approve: (kind: ActionKind) => `Approve and ${verbs[kind].verb}`,
  change: 'Change',
  cancel: 'Cancel',
  approveFailed: (kind: ActionKind) => `That didn't work. Nothing was ${verbs[kind].done}.`,
  offline: "You're offline.",
  cancelledNote: 'You cancelled this.',
  loading: 'Loading…',
  loadError: "Couldn't load this. Try again.",
  retry: 'Try again',
} as const;
