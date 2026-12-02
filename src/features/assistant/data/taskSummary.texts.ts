/**
 * Texts of screen 21 Task summary (BM-020). i18n keys: taskSummary.*
 *
 * Quoted texts are the exact English UI text from the story. BM-006 (Eda) adds
 * src/i18n/en.json and tr.json; these keys move there unchanged.
 * The last three lines are the standard messages from "1.2 Standard messages".
 */
export const taskSummaryTexts = {
  back: 'Back',
  title: 'New task',
  heading: "Here's what I understood",

  goal: 'Goal',
  when: 'When',
  who: 'Who',
  budget: 'Budget',
  mustHave: 'Must have',
  avoid: 'Avoid',
  edited: 'Edited',
  edit: 'Edit',

  /** The story quotes the budget question; the other two follow its form. */
  missingGoal: "What's the goal?",
  missingWhen: 'When is it?',
  missingBudget: "What's the budget?",

  permissionNote: (limit: string) => `I'll ask before paying anything over ${limit}.`,
  hint: 'Something wrong? Just say it, or tap a line to fix it.',
  mic: 'Correct by voice',
  start: 'Looks good, start',

  save: 'Save',
  cancel: 'Cancel',
  listHint: 'Separate items with a comma',

  loading: 'Loading…',
  loadError: "Couldn't load this. Try again.",
  retry: 'Try again',
  actionFailed: "That didn't work. Nothing was changed.",
} as const;
