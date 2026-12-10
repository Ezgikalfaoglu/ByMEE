/**
 * What 24 Recommendations (BM-043) shows, built from the compare tool's output (BM-042).
 * Pure functions: the screen passes `t` from useI18n, so both languages come from en.json / tr.json.
 */

import type { Comparison, RankedOption } from '@/tools/compare';
import type { OptionKind } from '@/tools/search';
import type { TaskDefinition } from '@/types/taskDefinition';
import { formatMoney } from '@/utils/formatMoney';

type T = (key: string, vars?: Record<string, string | number>) => string;

/** Facts shown on the key-facts line of the best match card, in this order. */
const KEY_FACTS = ['sea_view', 'free_cancel'] as const;
/** Facts that can stand for an option on its row (first one that is true wins). */
const HIGHLIGHTS = ['all_inclusive', 'pool', 'sea_view', 'free_cancel'] as const;

export type BestMatchView = {
  id: string;
  name: string;
  matchLabel: string;
  facts: string;
  chips: string[];
  price: string;
  option: RankedOption;
};

export type OptionRowView = {
  id: string;
  name: string;
  detail: string;
  price: string;
  /** Over budget: price and detail in red. */
  overBudget: boolean;
  soldOut: boolean;
  option: RankedOption;
};

export type RecommendationsView = {
  title: string;
  best: BestMatchView | null;
  others: OptionRowView[];
};

const rating = (o: RankedOption) => (typeof o.facts.rating === 'number' ? `${o.facts.rating.toFixed(1)} ★` : null);

function hasBudget(task: TaskDefinition) {
  return task.hardConstraints.some((h) => ['total_price', 'price_per_person', 'price'].includes(h.field));
}

/** "2 hotels fit" / "1 hotel fits" / "No hotels fit". Counts only options that keep every hard rule. */
export function titleFor(comparison: Comparison, t: T): string {
  const kind: OptionKind = comparison.kind ?? 'hotel';
  const n = comparison.options.filter((o) => o.fits).length;
  if (n === 0) return t(`options.title.none.${kind}`);
  return t(n === 1 ? `options.title.one.${kind}` : `options.title.many.${kind}`, { n });
}

export function bestMatchView(option: RankedOption, task: TaskDefinition, t: T): BestMatchView {
  const facts = [...KEY_FACTS.filter((f) => option.facts[f] === true).map((f) => t(`options.fact.${f}`))];
  const stars = rating(option);
  if (stars) facts.push(stars);

  // Chips: the wishes it meets that are not already on the key-facts line, with "Under budget" second.
  const keyFactLabels = new Set(
    task.softPreferences.filter((p) => (KEY_FACTS as readonly string[]).includes(p.field)).map((p) => p.label),
  );
  const chips = option.reasons.filter((r) => !keyFactLabels.has(r));
  if (hasBudget(task) && !option.overBudget) chips.splice(Math.min(1, chips.length), 0, t('options.underBudget'));

  return {
    id: option.id,
    name: option.name,
    matchLabel: t('options.bestMatch', { n: option.match }),
    facts: facts.join(' · '),
    chips,
    price: formatMoney(option.total),
    option,
  };
}

export function optionRowView(option: RankedOption, t: T): OptionRowView {
  const highlight = HIGHLIGHTS.find((f) => option.facts[f] === true);
  const parts: string[] = [];
  if (highlight) parts.push(t(`options.fact.${highlight}`));
  if (!option.available) {
    parts.push(t('options.soldOut'));
  } else if (option.overBudget) {
    parts.push(t('options.overBudget'), `${option.match}%`);
  } else {
    const stars = rating(option);
    if (stars) parts.push(stars);
    parts.push(t('options.match', { n: option.match }));
  }
  return {
    id: option.id,
    name: option.name,
    detail: parts.join(' · '),
    price: formatMoney(option.total),
    overBudget: option.overBudget,
    soldOut: !option.available,
    option,
  };
}

/** Best match first (the compare tool's best fitting option), then every other option in rank order. */
export function recommendationsView(comparison: Comparison, task: TaskDefinition, t: T): RecommendationsView {
  const best = comparison.options.find((o) => o.id === comparison.bestId) ?? null;
  return {
    title: titleFor(comparison, t),
    best: best ? bestMatchView(best, task, t) : null,
    others: comparison.options.filter((o) => o.id !== best?.id).map((o) => optionRowView(o, t)),
  };
}
