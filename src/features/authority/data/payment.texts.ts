/**
 * Texts of screen 37 Payment approval (BM-030). i18n keys: payment.*
 *
 * Quoted texts are the exact English UI text from the story. BM-006 (Eda) adds
 * src/i18n/en.json and tr.json; these keys move there unchanged.
 */
export const paymentTexts = {
  back: 'Back',
  title: 'Payment',
  overLimit: (limit: string) => `Over your ${limit} auto limit`,
  /** Shown when the amount is under the limit but the rule still asks (wording not quoted in the story). */
  alwaysAsks: 'Your rule asks before paying',
  card: 'Card',
  seat: 'Seat',
  leaves: 'Leaves',
  refund: 'Refund',
  slide: (amount: string) => `Slide to pay ${amount}`,
  slideHint: 'Slide to the end to pay, or double-tap and hold for 2 seconds',
  paying: 'Paying…',
  cancel: 'Cancel',
  paid: (amount: string) => `Paid ${amount}.`,
  failed: "Payment didn't go through. You were not charged.",
  offline: "You're offline.",
  loading: 'Loading…',
  loadError: "Couldn't load this. Try again.",
  retry: 'Try again',
} as const;
