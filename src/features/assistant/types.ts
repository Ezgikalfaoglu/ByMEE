import type { Id } from '@/types/common';
import type { SpeechLanguage } from '@/voice';

/**
 * Task definition as 21 Task summary shows it (BM-020).
 *
 * BM-004 (Eda) defines the shared TaskDefinition; until it lands this local
 * shape keeps the six rows of the summary card. Values are display strings
 * from the parser or the user; goal, when and budget are required.
 */
export type TaskField = 'goal' | 'when' | 'who' | 'budget' | 'mustHave' | 'avoid';

export const REQUIRED_FIELDS: readonly TaskField[] = ['goal', 'when', 'budget'];

export type TaskDefinition = {
  id: Id;
  /** Short title for headers, e.g. "Antalya trip". */
  title: string;
  goal: string | null;
  when: string | null;
  who: string | null;
  budget: string | null;
  mustHave: string[];
  avoid: string[];
  /** Fields the user changed on 21; they show the "Edited" tag. */
  edited: TaskField[];
  status: 'draft' | 'running';
  language: SpeechLanguage;
  transcript: string;
};

export type TaskPatch = Partial<Pick<TaskDefinition, TaskField>>;

/** useI18n().t — the screens build their texts from it (BM-006 en.json / tr.json). */
export type Translate = (key: string, params?: Record<string, string | number>) => string;
