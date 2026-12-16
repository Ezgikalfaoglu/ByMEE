import { parseForApp, parseRequestSync, toTaskDraft } from '@/agent';
import type { SpeechLanguage } from '@/voice';

/**
 * Understood facts for the chips on 18 Voice assistant (BM-016).
 *
 * A thin adapter over the request parser (BM-027, Eda): the chips are the
 * parser's facts labelled in the app language, and the draft for 21 Task
 * summary comes from toTaskDraft(). The parser never gives authority; a
 * missing goal leaves `goal` null so 18 keeps the hint on screen.
 */
export type FactKind = 'when' | 'who' | 'place' | 'budget';

export type UnderstoodFact = { kind: FactKind; label: string };

export type TaskDraft = {
  goal: string | null;
  when: string | null;
  who: string | null;
  place: string | null;
  budget: string | null;
  facts: UnderstoodFact[];
  transcript: string;
  language: SpeechLanguage;
  /** The one question the parser wants answered first (39), in the app language. */
  question?: string | null;
};

/** Facts in the parser's order (when, who, place, budget), duplicates merged. */
export function understoodFacts(text: string, lang: SpeechLanguage): UnderstoodFact[] {
  if (!text.trim()) return [];
  return parseRequestSync(text, { requestLanguage: lang, appLanguage: lang }).facts;
}

/** Draft task from a transcript. goal is null when the parser could not find one. */
export function draftTaskDefinition(transcript: string, language: SpeechLanguage): TaskDraft {
  const text = transcript.trim();
  if (!text) return { goal: null, when: null, who: null, place: null, budget: null, facts: [], transcript: '', language, question: null };
  const result = parseRequestSync(text, { requestLanguage: language, appLanguage: language });
  return { ...toTaskDraft(result, text, language), question: result.question?.[language] ?? null };
}

/**
 * The same draft, but with a live session (Settings → Live mode) the language model reads the request
 * (BM-088 parseForApp); without one, the rules. Used by 18 Voice and 19 Type mode.
 */
export async function understandRequest(transcript: string, language: SpeechLanguage): Promise<TaskDraft> {
  const text = transcript.trim();
  if (!text) return draftTaskDefinition(text, language);
  const result = await parseForApp(text, { requestLanguage: language, appLanguage: language });
  return { ...toTaskDraft(result, text, language), question: result.question?.[language] ?? null };
}
