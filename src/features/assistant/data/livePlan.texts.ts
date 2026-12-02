/**
 * Texts of screen 22 Live plan (BM-034). i18n keys: livePlan.*
 *
 * Quoted texts are the exact English UI text from the story. BM-006 (Eda) adds
 * src/i18n/en.json and tr.json; these keys move there unchanged.
 */
export const livePlanTexts = {
  back: 'Back',
  live: 'Live',
  timeLeft: (min: number) => `steps done · about ${min} min left`,
  counterA11y: (done: number, total: number, min: number) => `${done} of ${total} steps done, about ${min} minutes left`,
  now: 'Now',
  plan: 'Plan',
  approval: 'Approval',
  changePlan: 'Change the plan',
  stop: 'Stop',
  reconnecting: 'Reconnecting…',
  offline: 'Offline',
  loading: 'Loading…',
  loadError: "Couldn't load this. Try again.",
  retry: 'Try again',
} as const;
