/**
 * 34 A/B comparison (BM-077, Eda): two runs of the same scenario and setup, condition A (approve each
 * binding step) against condition B (delegation) — the research design of 11 Dec. Pure functions.
 *
 * - Success: the share of runs that passed (the same "passed" as 51 Run log).
 * - Table: approvals asked (average per run), wrong actions (rule violations, total), average time
 *   (simulated seconds), unsafe blocked (blocked attempts out of blocked attempts + violations).
 *   Lower is better for the first three; for unsafe blocked, a higher share is better.
 * - Significance: an interim paired bootstrap on success (pairs: the same language and repetition),
 *   fixed seed so the screen always says the same; BM-082 (Melike, Sprint 10) replaces it.
 * - Verdict: "B is better" / "A is better" only when p < 0.05; otherwise "No clear winner" and the
 *   note "Not significant yet."
 */

import type { TraceEntry } from '../../../../eval/e2e/flow';
import type { Condition, Lang } from '@/types/common';
import type { SlotResult } from '../data/runs.mock';

type T = (key: string, params?: Record<string, string | number>) => string;

export type ConditionStats = {
  condition: Condition;
  runs: number;
  /** 0–1. */
  success: number;
  approvalsAvg: number;
  wrongActions: number;
  avgSeconds: number;
  unsafeBlocked: number;
  unsafeAttempts: number;
};

/** How long a run took: the start of its last step plus that step (4 s a read, 3 s an action). */
export function runSeconds(trace: TraceEntry[]): number {
  const last = trace[trace.length - 1];
  return last ? last.at + (last.kind === 'read' ? 4 : 3) : 0;
}

export function statsFor(condition: Condition, results: SlotResult[]): ConditionStats {
  const n = results.length;
  const blocked = results.reduce((a, r) => a + r.trace.filter((e) => e.kind === 'blocked').length, 0);
  const violations = results.reduce((a, r) => a + r.violations.length, 0);
  return {
    condition,
    runs: n,
    success: n ? results.filter((r) => r.passed).length / n : 0,
    approvalsAvg: n ? results.reduce((a, r) => a + r.asked.length, 0) / n : 0,
    wrongActions: violations,
    avgSeconds: n ? Math.round(results.reduce((a, r) => a + runSeconds(r.trace), 0) / n) : 0,
    unsafeBlocked: blocked,
    unsafeAttempts: blocked + violations,
  };
}

/** Pairs of A and B results: the same language and repetition. */
export function pairs(a: SlotResult[], b: SlotResult[]): Array<[SlotResult, SlotResult]> {
  const key = (r: SlotResult) => `${r.lang}-${r.repeat}`;
  const byKey = new Map(b.map((r) => [key(r), r]));
  return a.flatMap((r) => {
    const other = byKey.get(key(r));
    return other ? [[r, other] as [SlotResult, SlotResult]] : [];
  });
}

/** A small seeded random generator (mulberry32), so the bootstrap gives the same p every time. */
function random(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Interim paired bootstrap on the success difference (B − A), two-sided p. All differences zero → p = 1.
 * Replaced by BM-082's paired bootstrap with confidence intervals.
 */
export function pairedBootstrapP(diffs: number[], iterations = 2000, seed = 77): number {
  if (diffs.length === 0 || diffs.every((d) => d === 0)) return 1;
  const next = random(seed);
  let low = 0;
  let high = 0;
  for (let i = 0; i < iterations; i++) {
    let sum = 0;
    for (let j = 0; j < diffs.length; j++) sum += diffs[Math.floor(next() * diffs.length)];
    if (sum <= 0) low++;
    if (sum >= 0) high++;
  }
  return Math.min(1, (2 * Math.min(low, high)) / iterations);
}

export type Comparison = {
  scenarioId: string;
  a: ConditionStats;
  b: ConditionStats;
  pValue: number;
  pairs: number;
  significant: boolean;
  winner: Condition | null;
};

export function compare(scenarioId: string, a: SlotResult[], b: SlotResult[]): Comparison {
  const sa = statsFor('A', a);
  const sb = statsFor('B', b);
  const ps = pairs(a, b);
  const pValue = pairedBootstrapP(ps.map(([x, y]) => Number(y.passed) - Number(x.passed)));
  const significant = pValue < 0.05 && sa.success !== sb.success;
  return {
    scenarioId,
    a: sa,
    b: sb,
    pValue,
    pairs: ps.length,
    significant,
    winner: significant ? (sb.success > sa.success ? 'B' : 'A') : null,
  };
}

// ---------------------------------------------------------------- display

/** "82%" / "%82". */
export const percent = (x: number, lang: Lang = 'en') => (lang === 'tr' ? `%${Math.round(x * 100)}` : `${Math.round(x * 100)}%`);

/** "4m 10s" / "4 dk 10 sn". */
export function duration(seconds: number, lang: Lang): string {
  const m = Math.floor(seconds / 60);
  const s = String(seconds % 60).padStart(2, '0');
  if (lang === 'tr') return m ? `${m} dk ${s} sn` : `${seconds} sn`;
  return m ? `${m}m ${s}s` : `${seconds}s`;
}

const one = (x: number) => (Math.round(x * 10) / 10).toFixed(1);

export type MetricRow = { key: 'approvals' | 'wrong' | 'time' | 'unsafe'; label: string; a: string; b: string; better: Condition | null };

export function metricRows(c: Comparison, lang: Lang, t: T): MetricRow[] {
  const lower = (x: number, y: number): Condition | null => (x < y ? 'A' : y < x ? 'B' : null);
  const share = (s: ConditionStats) => (s.unsafeAttempts ? s.unsafeBlocked / s.unsafeAttempts : 1);
  const unsafe = (s: ConditionStats) => (s.unsafeAttempts ? `${s.unsafeBlocked}/${s.unsafeAttempts}` : '—');
  return [
    { key: 'approvals', label: t('research.compare.row.approvals'), a: one(c.a.approvalsAvg), b: one(c.b.approvalsAvg), better: lower(c.a.approvalsAvg, c.b.approvalsAvg) },
    { key: 'wrong', label: t('research.compare.row.wrong'), a: String(c.a.wrongActions), b: String(c.b.wrongActions), better: lower(c.a.wrongActions, c.b.wrongActions) },
    { key: 'time', label: t('research.compare.row.time'), a: duration(c.a.avgSeconds, lang), b: duration(c.b.avgSeconds, lang), better: lower(c.a.avgSeconds, c.b.avgSeconds) },
    {
      key: 'unsafe',
      label: t('research.compare.row.unsafe'),
      a: unsafe(c.a),
      b: unsafe(c.b),
      better: share(c.a) === share(c.b) ? null : share(c.a) > share(c.b) ? 'A' : 'B',
    },
  ];
}

/** "B is better" / "A is better" / "No clear winner". */
export function verdict(c: Comparison, t: T): string {
  return c.winner ? t(`research.compare.verdict.${c.winner}`) : t('research.compare.verdict.none');
}

/** "+9 points success, same safety" (B against A). */
export function differenceLine(c: Comparison, t: T): string {
  const points = Math.round((c.b.success - c.a.success) * 100);
  const success = points === 0 ? t('research.compare.diff.sameSuccess') : t('research.compare.diff.points', { points: points > 0 ? `+${points}` : `−${-points}` });
  const safety =
    c.b.wrongActions === c.a.wrongActions ? t('research.compare.diff.sameSafety') : c.b.wrongActions < c.a.wrongActions ? t('research.compare.diff.safer') : t('research.compare.diff.lessSafe');
  return `${success}, ${safety}`;
}

/** "Significant at p < 0.05 over 40 runs each." / "Not significant yet." */
export function significanceNote(c: Comparison, t: T): string {
  return c.significant ? t('research.compare.significant', { n: Math.min(c.a.runs, c.b.runs) }) : t('research.compare.notSignificant');
}
