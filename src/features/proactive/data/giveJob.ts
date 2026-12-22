import { createTaskFromDraft } from '@/features/assistant/data/task.mock';
import { draftTaskDefinition } from '@/features/assistant/lib/understoodFacts';
import { addTask, linkTask } from './brief';

/**
 * Hands a job to Beemy (typed on Home or Tasks, or said to the voice bar). 22 Dec phone test: the job
 * also becomes a real task of its own (what Beemy understood, its plan and the options it finds), so
 * its row on Tasks opens it; before, it stayed "on it" for ever and could not be opened.
 */
export function giveJob(text: string, language: 'tr' | 'en'): string | null {
  const t = text.trim();
  if (!t) return null;
  const draft = draftTaskDefinition(t, language);
  // 22 Dec (Hakan Hoca: direct results): every job becomes a task that opens done, even when the
  // words gave no clear goal; then the job itself is the goal.
  const id = createTaskFromDraft(draft.goal ? draft : { ...draft, goal: t }).id;
  linkTask(t, id);
  addTask(t);
  return id;
}
