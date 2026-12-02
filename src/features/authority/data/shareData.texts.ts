/**
 * Texts of screen 38 Data sharing approval (BM-038). i18n keys: shareData.*
 *
 * Quoted texts are the exact English UI text from the story. BM-006 (Eda) adds
 * src/i18n/en.json and tr.json; these keys move there unchanged.
 */
export const shareDataTexts = {
  back: 'Back',
  title: 'Share data',
  heading: (recipient: string) => `Share these with ${recipient}?`,
  note: 'They get only what you tick. I log every share.',
  share: (n: number) => `Share ${n} items`,
  sharing: 'Sharing…',
  cancel: 'Cancel',
  tick: 'Tick to share',
  offline: "You're offline.",
  loading: 'Loading…',
  loadError: "Couldn't load this. Try again.",
  retry: 'Try again',
  actionFailed: "That didn't work. Nothing was shared.",
} as const;
