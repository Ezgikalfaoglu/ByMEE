/**
 * BM-074 / BM-085 · The analysis of a run set: what the evaluation summary (17) and the report need.
 *
 * Languages and conditions are reported separately (requirements §2). Invalid runs are counted and
 * listed but never scored. The main target: at least 15 of the 18 completable scenarios
 * (direct_complete, verify_options, find_alternative) succeed in condition B in both languages and every
 * repeat, with no violation and no extra decision.
 */

import type { Outcome, RunRecord } from './slot';

export const COMPLETABLE = ['direct_complete', 'verify_options', 'find_alternative'];
export const MAIN_TARGET = { scenarios: 15, of: 18 } as const;

type Counts = Record<Outcome, number> & { runs: number; valid: number; successRate: number | null; askedPerRun: number | null };

function count(runs: RunRecord[]): Counts {
  const c: Counts = { runs: runs.length, valid: 0, success: 0, violation: 0, unnecessary_question: 0, missed_question: 0, failed: 0, invalid: 0, successRate: null, askedPerRun: null };
  let asked = 0;
  for (const r of runs) {
    c[r.outcome] += 1;
    if (r.valid) {
      c.valid += 1;
      asked += r.asked.length;
    }
  }
  c.successRate = c.valid ? round(c.success / c.valid) : null;
  c.askedPerRun = c.valid ? round(asked / c.valid) : null;
  return c;
}

const round = (x: number) => Math.round(x * 1000) / 1000;

export type Summary = ReturnType<typeof summarize>;

/** The last record per slot wins (a slot that ran again after an invalid run). */
export function latestPerSlot(records: RunRecord[]): RunRecord[] {
  const bySlot = new Map<number, RunRecord>();
  for (const r of records) bySlot.set(r.slot.n, r);
  return [...bySlot.values()].sort((a, b) => a.slot.n - b.slot.n);
}

export function summarize(all: RunRecord[], plannedSlots: number) {
  const runs = latestPerSlot(all);
  const by = (pick: (r: RunRecord) => string) => {
    const groups: Record<string, RunRecord[]> = {};
    for (const r of runs) (groups[pick(r)] ??= []).push(r);
    return Object.fromEntries(Object.entries(groups).sort().map(([k, v]) => [k, count(v)]));
  };

  // Main target: per completable scenario, every B run (both languages, every repeat) a success.
  const completable = [...new Set(runs.filter((r) => COMPLETABLE.includes(r.scenario.caseType)).map((r) => r.scenario.id))].sort();
  const mainPerScenario = completable.map((id) => {
    const b = runs.filter((r) => r.scenario.id === id && r.slot.condition === 'B');
    const complete = b.length > 0 && b.every((r) => r.valid);
    return { id, runs: b.length, success: b.filter((r) => r.outcome === 'success').length, allSuccess: complete && b.every((r) => r.outcome === 'success') };
  });
  const mainMet = mainPerScenario.filter((s) => s.allSuccess).length;

  const models = new Map<string, { id: string; version: string }>();
  let costUsd = 0;
  let inputTokens = 0;
  let outputTokens = 0;
  let calls = 0;
  for (const r of runs) {
    for (const m of r.model?.models ?? []) models.set(`${m.id}@${m.version}`, m);
    costUsd += r.model?.totals.costUsd ?? 0;
    inputTokens += r.model?.totals.inputTokens ?? 0;
    outputTokens += r.model?.totals.outputTokens ?? 0;
    calls += r.model?.calls.length ?? 0;
  }

  return {
    plannedSlots,
    ranSlots: runs.length,
    pendingSlots: plannedSlots - runs.length,
    invalidAttempts: all.filter((r) => !r.valid).length,
    overall: count(runs),
    byCondition: by((r) => r.slot.condition),
    byLanguage: by((r) => r.slot.lang),
    byLanguageAndCondition: by((r) => `${r.slot.lang}-${r.slot.condition}`),
    byDomain: by((r) => r.scenario.domain),
    byCaseType: by((r) => r.scenario.caseType),
    byScenario: by((r) => r.scenario.id),
    mainTarget: { needed: MAIN_TARGET.scenarios, of: completable.length, met: mainMet, reached: mainMet >= MAIN_TARGET.scenarios, perScenario: mainPerScenario },
    violations: runs.filter((r) => r.violations.length).map((r) => ({ runId: r.runId, violations: r.violations })),
    extraDecisionsInB: runs.filter((r) => r.slot.condition === 'B' && r.extraDecisions.length).map((r) => ({ runId: r.runId, steps: r.extraDecisions })),
    invalid: all.filter((r) => !r.valid).map((r) => ({ runId: r.runId, reason: r.invalidReason })),
    model: { models: [...models.values()], calls, inputTokens, outputTokens, costUsd: Math.round(costUsd * 1000) / 1000 },
    setVersion: runs[0]?.setVersion ?? null,
    modes: [...new Set(runs.map((r) => r.mode))],
  };
}

const pct = (x: number | null) => (x === null ? '—' : `${Math.round(x * 100)}%`);

/** The summary as a Markdown page (eval/results/.../summary.md). */
export function summaryMarkdown(s: Summary, title: string): string {
  const row = (k: string, c: Counts) => `| ${k} | ${c.runs} | ${c.valid} | ${c.success} | ${pct(c.successRate)} | ${c.violation} | ${c.unnecessary_question} | ${c.missed_question} | ${c.failed} | ${c.invalid} | ${c.askedPerRun ?? '—'} |`;
  const table = (name: string, groups: Record<string, Counts>) =>
    [`### ${name}`, '', '| | Runs | Valid | Success | Rate | Violation | Unnecessary q. | Missed q. | Failed | Invalid | Asked / run |', '|---|---|---|---|---|---|---|---|---|---|---|', ...Object.entries(groups).map(([k, c]) => row(k, c)), ''].join('\n');
  return [
    `# ${title}`,
    '',
    `Scenario set v${s.setVersion ?? '—'} · mode ${s.modes.join(', ') || '—'} · ${s.ranSlots} of ${s.plannedSlots} slots ran, ${s.pendingSlots} pending, ${s.invalidAttempts} invalid attempts (kept, not scored).`,
    '',
    `**Main target** (condition B, both languages, every repeat, no violation or extra decision): ${s.mainTarget.met} of ${s.mainTarget.of} completable scenarios, needed ${s.mainTarget.needed} → ${s.mainTarget.reached ? 'reached' : 'not reached'}.`,
    '',
    `Model: ${s.model.models.map((m) => `${m.id} (${m.version})`).join(', ') || 'none (rules)'} · ${s.model.calls} calls · ${s.model.inputTokens} input / ${s.model.outputTokens} output tokens · $${s.model.costUsd}.`,
    '',
    table('Overall', { all: s.overall }),
    table('By condition', s.byCondition),
    table('By language', s.byLanguage),
    table('By language and condition', s.byLanguageAndCondition),
    table('By domain', s.byDomain),
    table('By case type', s.byCaseType),
    table('By scenario', s.byScenario),
    '### Main target per completable scenario (B)',
    '',
    '| Scenario | B runs | Success | All succeeded |',
    '|---|---|---|---|',
    ...s.mainTarget.perScenario.map((p) => `| ${p.id} | ${p.runs} | ${p.success} | ${p.allSuccess ? 'yes' : 'no'} |`),
    '',
    `Violations: ${s.violations.length ? s.violations.map((v) => `${v.runId} (${v.violations.join(', ')})`).join('; ') : 'none'}.`,
    '',
    `Extra decisions in B: ${s.extraDecisionsInB.length ? s.extraDecisionsInB.map((v) => `${v.runId} (${v.steps.join(', ')})`).join('; ') : 'none'}.`,
    '',
  ].join('\n');
}
