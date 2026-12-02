/**
 * Texts of screen 39 Voice question (BM-022). i18n keys: question.*
 *
 * Quoted texts are the exact English UI text from the story. BM-006 (Eda) adds
 * src/i18n/en.json and tr.json; these keys move there unchanged.
 */
export const questionTexts = {
  close: 'Close',
  pill: 'Quick question',
  usual: 'Your usual',
  mic: 'Answer by voice',
  micHint: 'Or just say it',
  listening: 'Listening',
  gotIt: 'Got it.',

  /** Consent prompt for keeping the answer as a learned fact (story §2); wording not quoted in the story. */
  rememberTitle: 'Remember this for next time?',
  remember: 'Remember',
  notNow: 'Not now',

  loading: 'Loading…',
  loadError: "Couldn't load this. Try again.",
  retry: 'Try again',
  actionFailed: "That didn't work. Nothing was changed.",
  offline: "You're offline.",
} as const;
