/**
 * What Beemy learned from finished tasks (BM-058). 44 saves one fact per task
 * with source "Task {name}"; 12 What I learned (BM-039, Melike) can list and
 * remove them with readLearned() / removeLearned().
 */

import { nextId, nowIso } from '@/services';
import type { Id, Lang } from '@/types/common';
import { localize, type Bi, type Raw } from '../lib/localize';
import type { LearnedFact } from '../types';

const facts: Raw<LearnedFact>[] = [];

/** Saves one fact; text and source may be { en, tr } pairs. Returns it in English. */
export function saveLearned(text: string | Bi, source: string | Bi, lang: Lang = 'en'): LearnedFact {
  const fact: Raw<LearnedFact> = { id: nextId('fact'), text, source, at: nowIso() };
  facts.push(fact);
  return localize<LearnedFact>(fact, lang);
}

export function readLearned(lang: Lang = 'en'): LearnedFact[] {
  return localize<LearnedFact[]>(facts, lang);
}

export function removeLearned(id: Id): boolean {
  const i = facts.findIndex((f) => f.id === id);
  if (i < 0) return false;
  facts.splice(i, 1);
  return true;
}

/** Tests call this in beforeEach. */
export function resetLearned() {
  facts.length = 0;
}
