import { useSyncExternalStore } from 'react';
import { detectLanguage } from './language';
import type { SpeechLanguage } from './types';
import { createRecognizer, webRecognitionAvailable, type BrowserRecognition, type Recognizer } from './webRecognizer';

/**
 * Talking with Beemy at the same time (22 Dec, Ezgi: "eşzamanlı olarak onunla konuşabilelim, hmm
 * dinliyorum gibi"). One shared state for the voice bar at the top of every screen:
 *
 * - muted: Beemy stays quiet; its words are still on screen.
 * - talk: the microphone stays open. When you start talking Beemy stops mid-sentence (barge-in);
 *   when you pause for a moment it shows (and says, quietly) "Mm-hmm, I'm listening"; when you
 *   have finished, what you said goes to the screen's handler and Beemy answers.
 * - collapsed: the bar is a small round button at the top.
 *
 * What Beemy itself says comes back through the speakers into the microphone, so words that match
 * the sentence Beemy is saying are ignored.
 */

export type TalkPhase = 'off' | 'listening' | 'hearing' | 'backchannel' | 'thinking';
export type TalkState = {
  muted: boolean;
  collapsed: boolean;
  phase: TalkPhase;
  /** What Beemy hears right now, while you talk. */
  heard: string;
  /** The last thing you said (shown until Beemy answers). */
  said: string;
  /** Why the microphone could not open. */
  problem: '' | 'denied' | 'no_mic' | 'unsupported' | 'error';
};

const initial: TalkState = { muted: false, collapsed: true, phase: 'off', heard: '', said: '', problem: '' };
let state: TalkState = { ...initial };
const listeners = new Set<() => void>();
const set = (patch: Partial<TalkState>) => {
  state = { ...state, ...patch };
  listeners.forEach((l) => l());
};

export function readTalk(): TalkState {
  return state;
}

export function useTalk(): TalkState {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => state,
    () => state,
  );
}

// Hooks the speech side fills in (src/features/proactive/speech.ts), so this file needs no screen code.
type Hooks = {
  /** Stop Beemy talking now. */
  interrupt: () => void;
  /** Say something short in Beemy's voice (the "mm-hmm"). */
  murmur: (text: string, language: SpeechLanguage) => void;
};
let hooks: Hooks = { interrupt: () => undefined, murmur: () => undefined };
export function connectSpeech(h: Partial<Hooks>) {
  hooks = { ...hooks, ...h };
}

/** What a screen does with what you said. The voice bar answers when no screen took it. */
export type UtteranceHandler = (text: string, language: SpeechLanguage) => void | Promise<void>;
let handler: UtteranceHandler | null = null;
let fallback: UtteranceHandler | null = null;
/** A screen takes what you say while it is open; returns the function that gives it back. */
export function onUtterance(fn: UtteranceHandler): () => void {
  handler = fn;
  return () => {
    if (handler === fn) handler = null;
  };
}
export function setFallbackUtterance(fn: UtteranceHandler | null) {
  fallback = fn;
}

// What Beemy is saying right now, to tell its own voice from yours.
let saying = '';
export function noteSaying(text: string) {
  saying = text;
}
const words = (t: string) => t.toLocaleLowerCase('tr').split(/[^\p{L}\p{N}]+/u).filter(Boolean);
/** True when what the microphone heard is mostly Beemy's own sentence. */
export function isEcho(heard: string, spoken = saying): boolean {
  const h = words(heard);
  if (!h.length) return true;
  const s = new Set(words(spoken));
  if (!s.size) return false;
  return h.filter((w) => s.has(w)).length / h.length >= 0.6;
}

export const BACKCHANNEL_MS = 900;
export const END_OF_TURN_MS = 1100;
const MURMUR: Record<SpeechLanguage, string[]> = { tr: ['Hı hı.', 'Dinliyorum.', 'Evet?'], en: ['Mm-hmm.', "I'm listening.", 'Go on.'] };

let rec: Recognizer | null = null;
let language: SpeechLanguage = 'en';
let parts: string[] = [];
let pauseTimer: ReturnType<typeof setTimeout> | null = null;
let turnTimer: ReturnType<typeof setTimeout> | null = null;
let murmured = 0;
let makeRecognition: (() => BrowserRecognition | undefined) | undefined;

/** Tests pass a fake browser recogniser. */
export function setRecognitionFactory(make: (() => BrowserRecognition | undefined) | undefined) {
  makeRecognition = make;
}

const clearTimers = () => {
  if (pauseTimer) clearTimeout(pauseTimer);
  if (turnTimer) clearTimeout(turnTimer);
  pauseTimer = turnTimer = null;
};

function heardSomething(text: string, final: boolean) {
  if (!text || isEcho(text)) return;
  // You are talking: Beemy stops mid-sentence.
  if (saying) {
    saying = '';
    hooks.interrupt();
  }
  if (final) parts.push(text);
  const so_far = [...parts, final ? '' : text].filter(Boolean).join(' ');
  set({ phase: 'hearing', heard: so_far });
  clearTimers();
  // A short pause: "mm-hmm" (said once or twice per turn, so it does not get in your way).
  pauseTimer = setTimeout(() => {
    set({ phase: 'backchannel' });
    if (!state.muted && murmured < 2) {
      const line = MURMUR[language][murmured % MURMUR[language].length];
      murmured += 1;
      saying = line;
      hooks.murmur(line, language);
    }
  }, BACKCHANNEL_MS);
  // A longer pause after a finished piece: your turn is over.
  if (final) turnTimer = setTimeout(endTurn, END_OF_TURN_MS + BACKCHANNEL_MS);
}

async function endTurn() {
  clearTimers();
  const text = parts.join(' ').trim();
  parts = [];
  murmured = 0;
  if (!text) {
    set({ phase: rec?.running ? 'listening' : 'off', heard: '' });
    return;
  }
  const lang = detectLanguage(text, language);
  set({ phase: 'thinking', heard: '', said: text });
  try {
    await (handler ?? fallback)?.(text, lang);
  } finally {
    if (state.phase === 'thinking') set({ phase: rec?.running ? 'listening' : 'off' });
  }
}

/** Opens the microphone and keeps it open (the mic button on the bar). */
export function startTalking(appLanguage: SpeechLanguage) {
  if (rec?.running) return;
  language = appLanguage;
  if (!makeRecognition && !webRecognitionAvailable()) {
    set({ problem: 'unsupported', phase: 'off', collapsed: false });
    return;
  }
  parts = [];
  murmured = 0;
  rec = createRecognizer(
    appLanguage,
    {
      onInterim: (t) => heardSomething(t, false),
      onFinal: (t) => heardSomething(t, true),
      onFail: (reason) => {
        clearTimers();
        set({ problem: reason, phase: 'off', heard: '' });
      },
    },
    makeRecognition,
  );
  set({ phase: 'listening', problem: '', heard: '', collapsed: false });
  rec.start();
}

export function stopTalking() {
  clearTimers();
  rec?.stop();
  rec = null;
  parts = [];
  set({ phase: 'off', heard: '' });
}

export function toggleTalking(appLanguage: SpeechLanguage) {
  if (state.phase === 'off') startTalking(appLanguage);
  else stopTalking();
}

export function setMuted(muted: boolean) {
  if (muted) hooks.interrupt();
  set({ muted });
}

export function setCollapsed(collapsed: boolean) {
  set({ collapsed });
}

/** Tests call this in beforeEach. */
export function resetTalk() {
  stopTalking();
  handler = null;
  fallback = null;
  saying = '';
  state = { ...initial };
  listeners.forEach((l) => l());
}

/** Test helper: end the current turn now instead of waiting for the pause. */
export function finishTurnNow() {
  return endTurn();
}
