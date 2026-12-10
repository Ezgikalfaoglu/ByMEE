/**
 * What 25 Comparison table (BM-044) shows, built from the compare tool's output (BM-042).
 * Pure functions: the screen passes `t` from useI18n, so both languages come from en.json / tr.json.
 * The row labels and cell texts come from the compare tool, which already writes them in the task language.
 */

import type { Comparison, RankedOption } from '@/tools/compare';
import type { Id } from '@/types/common';

type T = (key: string, vars?: Record<string, string | number>) => string;

export type CompareColumn = {
  id: Id;
  /** Column title, e.g. "Kervan". */
  short: string;
  /** The best match: its column is highlighted. */
  best: boolean;
};

export type CompareCell = { text: string; bad: boolean };

export type CompareRowView = {
  field: string;
  label: string;
  /** Same order as the columns. */
  cells: CompareCell[];
  /** What a screen reader says for the whole row, e.g. "Price: Kervan ₺8.450, Rixos ₺11.800, not good". */
  a11y: string;
};

export type CompareView = {
  columns: CompareColumn[];
  rows: CompareRowView[];
  /** "Kervan wins on 4 of 6. Rixos is over your budget." Empty when there is nothing to say. */
  note: string;
  /** The option "Choose" books: the best match, or null when nothing fits. */
  best: RankedOption | null;
};

export const shortName = (o: Pick<RankedOption, 'name' | 'short'>) => o.short ?? o.name.split(' ')[0];

/** "Rixos" / "Rixos and Sealife" / "Rixos, Sealife and Kervan". */
export function joinNames(names: string[], t: T): string {
  if (names.length <= 1) return names.join('');
  return t('compare.and', { first: names.slice(0, -1).join(', '), last: names[names.length - 1] });
}

export function compareNote(comparison: Comparison, t: T): string {
  const parts: string[] = [];
  const best = comparison.options.find((o) => o.id === comparison.bestId);
  if (best) parts.push(t('compare.wins', { name: shortName(best), wins: comparison.wins, n: comparison.rows.length }));
  else if (comparison.options.length) parts.push(t('compare.noneFits'));

  const over = comparison.options.filter((o) => o.available && o.overBudget).map(shortName);
  if (over.length) parts.push(t(over.length === 1 ? 'compare.overBudget.one' : 'compare.overBudget.many', { names: joinNames(over, t) }));
  const soldOut = comparison.options.filter((o) => !o.available).map(shortName);
  if (soldOut.length) parts.push(t(soldOut.length === 1 ? 'compare.soldOut.one' : 'compare.soldOut.many', { names: joinNames(soldOut, t) }));
  return parts.join(' ');
}

/** Columns in the compare tool's order (best first), one row per compared fact. */
export function compareView(comparison: Comparison, t: T): CompareView {
  const columns: CompareColumn[] = comparison.options.map((o) => ({ id: o.id, short: shortName(o), best: o.id === comparison.bestId }));
  const rows: CompareRowView[] = comparison.rows.map((row) => {
    const cells = comparison.options.map((o) => {
      const cell = row.cells[o.id];
      return { text: cell?.text ?? '—', bad: cell?.bad ?? false };
    });
    const values = columns.map((c, i) => `${c.short} ${cells[i].text}${cells[i].bad ? `, ${t('compare.notGood')}` : ''}`);
    return { field: row.field, label: row.label, cells, a11y: `${row.label}: ${values.join('; ')}` };
  });
  return {
    columns,
    rows,
    note: compareNote(comparison, t),
    best: comparison.options.find((o) => o.id === comparison.bestId) ?? null,
  };
}
