/**
 * Texts of screen 19 Type mode (BM-024). i18n keys: chat.*
 *
 * Quoted texts are the exact English UI text from the story. BM-006 (Eda) adds
 * src/i18n/en.json and tr.json; these keys move there unchanged.
 */
export const chatTexts = {
  back: 'Back',
  title: 'Type it',
  mic: 'Talk instead',
  placeholder: 'Message Beemy…',
  attach: 'Attach',
  send: 'Send',
  book: 'Book',
  booked: 'Booked.',
  notSent: 'Not sent. Tap to retry.',
  /** Shown under a message waiting for the connection (wording not quoted in the story). */
  queued: 'Queued · sends when you are back online',
  typing: 'Beemy is typing',
  you: 'You',
  beemy: 'Beemy',
  loading: 'Loading…',
  loadError: "Couldn't load this. Try again.",
  retry: 'Try again',
} as const;
