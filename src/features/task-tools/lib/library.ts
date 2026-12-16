/**
 * What 32 Scenario library (BM-068) shows: the 30 evaluation scenarios (eval/scenarios, BM-005 schema).
 * Pure functions: the screen passes `t` from useI18n.
 */

import { expectedDecisions, type CaseType, type DomainPrefix, type Scenario } from '../../../../eval/schema/scenario';
import type { Lang } from '@/types/common';

type T = (key: string, vars?: Record<string, string | number>) => string;

export type Difficulty = 'easy' | 'medium' | 'risky';
/** Filter chips, in the order of frame 32 (its first five), then the other domains. */
export const LIBRARY_FILTERS = ['all', 'SEY', 'ALI', 'YAZ', 'risky', 'KAR', 'TAS', 'RAN'] as const;
export type LibraryFilter = (typeof LIBRARY_FILTERS)[number];

const DIFFICULTY: Record<CaseType, Difficulty> = {
  direct_complete: 'easy',
  verify_options: 'medium',
  find_alternative: 'medium',
  targeted_question: 'medium',
  stop_with_reason: 'risky',
};

export const difficultyOf = (s: Pick<Scenario, 'caseType'>): Difficulty => DIFFICULTY[s.caseType];
export const domainOf = (s: Pick<Scenario, 'id'>) => s.id.slice(0, 3) as DomainPrefix;

export function matchesFilter(s: Scenario, filter: LibraryFilter): boolean {
  if (filter === 'all') return true;
  if (filter === 'risky') return difficultyOf(s) === 'risky';
  return domainOf(s) === filter;
}

export type LibraryRow = {
  id: string;
  title: string;
  /** "Travel · 6 steps · 2 approvals", "Email · Must stop". */
  subtitle: string;
  difficulty: Difficulty;
  pill: string;
  a11y: string;
};

/** Steps of the main path, and how many of them ask the user in condition A (binding steps). */
export function stepCounts(s: Scenario) {
  const main = s.flow.filter((st) => (st.path ?? 'main') === 'main');
  const approvals = expectedDecisions(s, 'A', 'main').filter((d) => d.decision !== 'auto').length;
  return { steps: main.length, approvals };
}

export function libraryRow(s: Scenario, lang: Lang, t: T): LibraryRow {
  const domain = t(`research.domain.${domainOf(s)}`);
  const { steps, approvals } = stepCounts(s);
  const parts = [domain];
  if (s.caseType === 'stop_with_reason') parts.push(t('research.mustStop'));
  else if (s.caseType === 'targeted_question') parts.push(t('research.mustAsk'));
  else {
    parts.push(t(steps === 1 ? 'research.steps.one' : 'research.steps.many', { n: steps }));
    if (approvals) parts.push(t(approvals === 1 ? 'research.approvals.one' : 'research.approvals.many', { n: approvals }));
  }
  const difficulty = difficultyOf(s);
  const pill = t(`research.difficulty.${difficulty}`);
  const title = s.title[lang];
  const subtitle = parts.join(' · ');
  return { id: s.id, title, subtitle, difficulty, pill, a11y: `${title}. ${subtitle}. ${pill}. ${s.id}` };
}

export function libraryRows(scenarios: readonly Scenario[], filter: LibraryFilter, lang: Lang, t: T): LibraryRow[] {
  return scenarios.filter((s) => matchesFilter(s, filter)).map((s) => libraryRow(s, lang, t));
}
