/**
 * Texts of screen 18 Voice assistant (BM-016). i18n keys: voice.*
 *
 * Quoted texts are the exact English UI text from the story. BM-006 (Eda) adds
 * src/i18n/en.json and tr.json; these keys move there unchanged.
 * The last line is the standard message from "1.2 Standard messages".
 */
export const voiceTexts = {
  close: 'Close',
  keyboard: 'Type instead',
  listening: 'Listening',
  paused: 'Paused',
  thinking: 'Thinking',

  pause: 'Pause',
  resume: 'Resume',
  done: 'Done',
  doneHint: 'Finish and review',
  attach: 'Attach',

  noGoal: "I didn't catch the goal. What should I do?",
  discardTitle: 'Discard this request?',
  discard: 'Discard',
  keepTalking: 'Keep talking',

  micOff: 'Microphone is off.',
  turnOn: 'Turn on',
  typeInstead: 'Type instead',

  actionFailed: "That didn't work. Try again.",
  retry: 'Try again',
} as const;
