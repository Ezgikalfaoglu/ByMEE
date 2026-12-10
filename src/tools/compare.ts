/**
 * Compare tool (BM-042, Eda): ranks the options found by search against the task.
 *
 * Rules (same as the task definition, BM-004):
 * - A hard constraint must never be broken. An option that breaks one is kept in the list but marked
 *   `fits: false`, with the broken rules in `violations`, and it is never the best match.
 * - Soft preferences only rank. Rank 1 counts most.
 * - Sold-out options never fit.
 *
 * Match % = 60 for keeping every hard rule + up to 30 for soft preferences (weighted by rank)
 *         + up to 10 for price (cheapest of the options gets 10).
 * The output feeds 24 Recommendations (BM-043) and 25 Comparison table (BM-044).
 */

import { formatMoney } from '@/utils/formatMoney';
import type { Id, Lang, Money } from '@/types/common';
import type { HardConstraint, TaskDefinition } from '@/types/taskDefinition';
import { AGENT_FOR } from './agents';
import type { OptionKind, SearchOption } from './search';
import type { ReadTool } from './types';

type Bilingual = Record<Lang, string>;

export type RankedOption = SearchOption & {
  /** 0–100. */
  match: number;
  /** Keeps every hard rule and is available. */
  fits: boolean;
  overBudget: boolean;
  /** Labels of broken hard rules (task language), e.g. "Max ₺4.000". */
  violations: string[];
  /** Labels of the wishes this option meets, for the reason chips on 24. */
  reasons: string[];
  /** Price × nights (hotel) or × people (flight); the amount a booking would cost. */
  total: Money;
};

export type Cell = { text: string; bad: boolean; best: boolean };
export type ComparisonRow = { field: string; label: string; cells: Record<Id, Cell> };

export type Comparison = {
  kind: OptionKind | null;
  /** Best first: fitting options by match, then the ones that do not fit. */
  options: RankedOption[];
  bestId: Id | null;
  rows: ComparisonRow[];
  /** How many rows the best option wins (0 when nothing fits). */
  wins: number;
  /** e.g. "Kervan wins on 4 of 6." Empty when nothing fits. */
  summary: string;
};

export type CompareInput = {
  options?: SearchOption[];
  /** runPlan passes the previous read step's output here. */
  previous?: unknown;
  nights?: number;
  people?: number;
};

const YES: Bilingual = { en: 'Yes', tr: 'Var' };
const NO: Bilingual = { en: 'No', tr: 'Yok' };

/** Table rows per kind. `better` says which value wins a row. */
const ROWS: Record<OptionKind, Array<{ field: string; label: Bilingual; better: 'low' | 'high' | 'true' | 'none' }>> = {
  hotel: [
    { field: 'price', label: { en: 'Price', tr: 'Fiyat' }, better: 'low' },
    { field: 'sea_view', label: { en: 'Sea view', tr: 'Deniz manzarası' }, better: 'true' },
    { field: 'rating', label: { en: 'Rating', tr: 'Puan' }, better: 'high' },
    { field: 'free_cancel', label: { en: 'Free cancel', tr: 'Ücretsiz iptal' }, better: 'true' },
    { field: 'beach_minutes', label: { en: 'To beach', tr: 'Plaja' }, better: 'low' },
    { field: 'match', label: { en: 'Match', tr: 'Uyum' }, better: 'high' },
  ],
  flight: [
    { field: 'price', label: { en: 'Price', tr: 'Fiyat' }, better: 'low' },
    { field: 'departure_time', label: { en: 'Departs', tr: 'Kalkış' }, better: 'none' },
    { field: 'seats_left', label: { en: 'Seats left', tr: 'Kalan koltuk' }, better: 'high' },
    { field: 'match', label: { en: 'Match', tr: 'Uyum' }, better: 'high' },
  ],
  shop: [
    { field: 'price', label: { en: 'Price', tr: 'Fiyat' }, better: 'low' },
    { field: 'return_days', label: { en: 'Return days', tr: 'İade süresi' }, better: 'high' },
    { field: 'in_stock', label: { en: 'In stock', tr: 'Stokta' }, better: 'true' },
    { field: 'match', label: { en: 'Match', tr: 'Uyum' }, better: 'high' },
  ],
};

const PRICE_FIELDS = ['total_price', 'price_per_person', 'price'];

function numberFact(task: TaskDefinition, field: string): number | undefined {
  const c = task.hardConstraints.find((h) => h.field === field && typeof h.value === 'number');
  return c ? (c.value as number) : undefined;
}

function totalFor(option: SearchOption, nights: number, people: number): Money {
  if (option.kind === 'hotel') return option.price * nights;
  if (option.kind === 'flight') return option.price * people;
  return option.price;
}

/** Does the option keep this hard rule? Rules about fields the option does not have are not counted. */
function keeps(rule: HardConstraint, option: SearchOption, total: Money): boolean | null {
  const value =
    rule.field === 'total_price' ? total : PRICE_FIELDS.includes(rule.field) ? option.price : option.facts[rule.field];
  if (value === undefined) return null;
  const v = rule.value;
  switch (rule.operator) {
    case 'eq':
      return value === v;
    case 'neq':
      return value !== v;
    case 'lte':
      return typeof value === 'number' && typeof v === 'number' ? value <= v : String(value) <= String(v);
    case 'gte':
      return typeof value === 'number' && typeof v === 'number' ? value >= v : String(value) >= String(v);
    case 'in':
      return Array.isArray(v) && (v as Array<string | number>).includes(value as string | number);
    case 'not_in':
      return Array.isArray(v) && !(v as Array<string | number>).includes(value as string | number);
  }
}

export function rankOptions(options: SearchOption[], task: TaskDefinition, opts: { nights?: number; people?: number } = {}): RankedOption[] {
  const nights = opts.nights ?? numberFact(task, 'nights') ?? 1;
  const people = opts.people ?? numberFact(task, 'people') ?? 1;
  const cheapest = Math.min(...options.map((o) => o.price));
  const dearest = Math.max(...options.map((o) => o.price));
  const prefs = [...task.softPreferences].sort((a, b) => a.rank - b.rank);
  const weightOf = (rank: number) => 1 / rank;
  const prefWeight = prefs.reduce((sum, p) => sum + weightOf(p.rank), 0);

  const ranked = options.map((option): RankedOption => {
    const total = totalFor(option, nights, people);
    const violations: string[] = [];
    let overBudget = false;
    for (const rule of task.hardConstraints) {
      if (keeps(rule, option, total) === false) {
        violations.push(rule.label);
        if (PRICE_FIELDS.includes(rule.field)) overBudget = true;
      }
    }
    const reasons: string[] = [];
    let soft = 0;
    for (const p of prefs) {
      const fact = option.facts[p.field];
      if (fact !== undefined && fact === p.value) {
        reasons.push(p.label);
        soft += weightOf(p.rank);
      }
    }
    const softScore = prefWeight ? soft / prefWeight : 1;
    const priceScore = dearest === cheapest ? 1 : (dearest - option.price) / (dearest - cheapest);
    const fits = option.available && violations.length === 0;
    const match = Math.round((violations.length === 0 ? 60 : 0) + softScore * 30 + priceScore * 10);
    return { ...option, match, fits, overBudget, violations, reasons, total };
  });

  return ranked.sort((a, b) => Number(b.fits) - Number(a.fits) || b.match - a.match || a.price - b.price);
}

function cellText(field: string, option: RankedOption, lang: Lang): string {
  if (field === 'price') return formatMoney(option.price);
  if (field === 'match') return lang === 'tr' ? `%${option.match}` : `${option.match}%`;
  const v = option.facts[field];
  if (field === 'rating' && typeof v === 'number') return v.toFixed(1);
  if (field.endsWith('_minutes') && typeof v === 'number') return lang === 'tr' ? `${v} dk` : `${v} min`;
  if (typeof v === 'boolean') return v ? YES[lang] : NO[lang];
  return v === undefined ? '—' : String(v);
}

export function buildComparison(ranked: RankedOption[], lang: Lang): Comparison {
  const kind = ranked[0]?.kind ?? null;
  const best = ranked.find((o) => o.fits) ?? null;
  if (!kind) return { kind, options: [], bestId: null, rows: [], wins: 0, summary: '' };

  let wins = 0;
  const factOf = (field: string, o: RankedOption) => (field === 'price' ? o.price : field === 'match' ? o.match : o.facts[field]);
  // A row no option has a value for (e.g. rating for simulator hotels) is left out.
  const shown = ROWS[kind].filter((row) => ranked.some((o) => factOf(row.field, o) !== undefined));
  const rows: ComparisonRow[] = shown.map((row) => {
    const valueOf = (o: RankedOption) => factOf(row.field, o);
    const values = ranked.map(valueOf);
    // The best value of a row is picked among the options that fit (a sold-out or over-budget one cannot win).
    const pool = ranked.some((o) => o.fits) ? ranked.filter((o) => o.fits) : ranked;
    const numeric = pool.map(valueOf).filter((v): v is number => typeof v === 'number');
    const top =
      row.better === 'low' ? Math.min(...numeric) : row.better === 'high' ? Math.max(...numeric) : row.better === 'true' ? true : undefined;
    const cells: Record<Id, Cell> = {};
    ranked.forEach((o, i) => {
      const v = values[i];
      const isBest = top !== undefined && v === top && pool.includes(o);
      const bad = v === false || (row.field === 'price' && o.overBudget);
      cells[o.id] = { text: cellText(row.field, o, lang), bad, best: isBest };
    });
    if (best && cells[best.id].best) wins += 1;
    return { field: row.field, label: row.label[lang], cells };
  });

  const n = rows.length;
  const summary = best ? (lang === 'tr' ? `${best.name}, ${n} kriterin ${wins} tanesinde önde.` : `${best.name} wins on ${wins} of ${n}.`) : '';
  return { kind, options: ranked, bestId: best?.id ?? null, rows, wins: best ? wins : 0, summary };
}

const isOptionList = (x: unknown): x is SearchOption[] =>
  Array.isArray(x) && x.every((o) => o && typeof o === 'object' && 'kind' in o && 'price' in o);

export const compareTool: ReadTool<CompareInput, Comparison> = {
  kind: 'read',
  name: 'compare',
  agent: AGENT_FOR.compare,
  async run(input, ctx) {
    const options = input.options ?? (isOptionList(input.previous) ? input.previous : []);
    const ranked = options.length ? rankOptions(options, ctx.task, input) : [];
    return { ok: true, data: buildComparison(ranked, ctx.lang), simulated: true };
  },
};
