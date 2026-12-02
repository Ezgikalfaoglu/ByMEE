/**
 * Texts of screen 23 Agents (BM-035). i18n keys: agents.*
 *
 * Quoted texts are the exact English UI text from the story. BM-006 (Eda) adds
 * src/i18n/en.json and tr.json; these keys move there unchanged.
 */
export const agentsTexts = {
  back: 'Back',
  title: 'Agents',
  heading: (n: number, task: string) => `${n} agents on your ${task}`,
  done: 'Done',
  working: 'Working',
  needsYou: 'Needs you',
  blocked: 'Blocked',
  limitsTitle: 'What each agent may do',
  booking: 'Booking',
  messages: 'Messages',
  payments: 'Payments',
  upTo: (limit: string) => `Up to ${limit}`,
  draftsOnly: 'Drafts only',
  alwaysAsks: 'Always asks you',
  loading: 'Loading…',
  loadError: "Couldn't load this. Try again.",
  retry: 'Try again',
} as const;
