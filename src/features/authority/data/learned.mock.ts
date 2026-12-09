/**
 * What Beemy learned from finished tasks (BM-058). 44 saves one fact per task
 * with source "Task {name}"; 12 What I learned (BM-039, Melike) can list and
 * remove them with readLearned() / removeLearned().
 */

import { clone, nextId, nowIso } from '@/services';
import type { Id } from '@/types/common';
import type { LearnedFact } from '../types';

const facts: LearnedFact[] = [];

export function saveLearned(text: string, source: string): LearnedFact {
  const fact: LearnedFact = { id: nextId('fact'), text, source, at: nowIso() };
  facts.push(fact);
  return clone(fact);
}

export function readLearned(): LearnedFact[] {
  return clone(facts);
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
