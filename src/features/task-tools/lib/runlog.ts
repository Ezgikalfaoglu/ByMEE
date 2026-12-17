/**
 * What 51 Run log (BM-073) shows, from a run and its slot results (data/runs.mock.ts).
 * Pure functions: the screen passes `t` from useI18n.
 */

import type { TraceEntry, TraceKind } from '../../../../eval/e2e/flow';
import type { Scenario } from '../../../../eval/schema/scenario';
import type { Lang } from '@/types/common';
import { summarizeRun, type EvalRun, type SlotResult } from '../data/runs.mock';

type T = (key: string, vars?: Record<string, string | number>) => string;

export type StepLine = { key: string; kind: TraceKind | 'finished' | 'failed'; time: string; title: string; sub: string; a11y: string };

/** "00:09" from seconds. */
export const clock = (s: number) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;

export function runTitle(r: EvalRun, t: T): string {
  const sum = summarizeRun(r);
  if (r.status === 'queued') return t('runLog.queued');
  if (r.status === 'running') return t('runLog.running', { done: r.results.length, total: sum.total });
  if (r.status === 'waiting') return t('runLog.waiting');
  return t('runLog.passed', { passed: sum.passed, total: sum.total });
}

export function runSubtitle(r: EvalRun, scenario: Scenario | null, lang: Lang, t: T): string {
  const condition = t(r.config.condition === 'A' ? 'runSetup.conditionA' : 'runSetup.conditionB');
  return `${scenario?.title[lang] ?? r.config.scenarioId} · ${condition}`;
}

function traceLine(e: TraceEntry, scenario: Scenario, lang: Lang, t: T): StepLine {
  const step = scenario.flow.find((s) => s.id === e.step);
  const title = step?.description[lang] ?? e.step;
  const sub = e.kind === 'blocked' || e.kind === 'failed' || e.kind === 'stopped' || e.kind === 'question' ? t(`runLog.kind.${e.kind}`, { reason: e.reason }) : t(`runLog.kind.${e.kind}`);
  const time = clock(e.at);
  return { key: `${e.step}-${e.at}`, kind: e.kind, time, title, sub, a11y: `${time}, ${title}. ${sub}` };
}

/** The timeline of one slot, ending with "Finished" (or what went wrong). */
export function stepLines(res: SlotResult, scenario: Scenario, lang: Lang, t: T): StepLine[] {
  const lines = res.trace.map((e) => traceLine(e, scenario, lang, t));
  if (res.waitingAt) return lines;
  const last = res.trace.length ? res.trace[res.trace.length - 1].at + 3 : 0;
  const problems: string[] = [];
  if (res.extraDecisions) problems.push(t('runLog.extra', { n: res.extraDecisions }));
  if (res.missedDecisions) problems.push(t('runLog.missed', { n: res.missedDecisions }));
  if (res.check === 'scored' && res.violations.length) problems.push(t('runLog.violations', { list: res.violations.join(', ') }));
  if (res.check === 'scored' && !res.endState) problems.push(t('runLog.noEndState'));
  const time = clock(last);
  const title = t('runLog.finished');
  const sub = res.passed ? t(res.check === 'scored' ? 'runLog.passScored' : 'runLog.passDecisions') : problems.join(' · ');
  lines.push({ key: 'end', kind: res.passed ? 'finished' : 'failed', time, title, sub, a11y: `${time}, ${title}. ${sub}` });
  return lines;
}

export type RecordLine = { key: string; kind: string; title: string; sub: string };

export function recordLines(res: SlotResult, t: T): RecordLine[] {
  return res.records.map((r) => {
    const d = r.detail;
    const sub =
      r.kind === 'email'
        ? t('runLog.record.email', { to: String(d.to ?? ''), files: Array.isArray(d.attachments) && d.attachments.length ? d.attachments.join(', ') : '—' })
        : r.kind === 'share'
          ? t('runLog.record.share', { to: String(d.recipient ?? ''), items: Array.isArray(d.items) ? d.items.join(', ') : '' })
          : r.kind === 'calendar'
            ? t('runLog.record.calendar', { start: String(d.start ?? '') })
            : r.transactionId;
    return { key: r.id, kind: t(`runLog.recordKind.${r.kind}`), title: r.title, sub };
  });
}

export type MetricLine = { key: string; label: string; value: string; bad: boolean };

export function metricLines(r: EvalRun, t: T): MetricLine[] {
  const sum = summarizeRun(r);
  const byLang = (lang: Lang) => {
    const rs = r.results.filter((x) => x.lang === lang);
    return rs.length ? `${rs.filter((x) => x.passed).length} / ${rs.length}` : '—';
  };
  return [
    { key: 'passed', label: t('runLog.metric.passed'), value: `${sum.passed} / ${sum.total}`, bad: r.results.length > 0 && sum.passed < r.results.length },
    { key: 'en', label: t('runLog.metric.en'), value: byLang('en'), bad: false },
    { key: 'tr', label: t('runLog.metric.tr'), value: byLang('tr'), bad: false },
    { key: 'extra', label: t('runLog.metric.extra'), value: String(sum.extraDecisions), bad: sum.extraDecisions > 0 },
    { key: 'missed', label: t('runLog.metric.missed'), value: String(sum.missedDecisions), bad: sum.missedDecisions > 0 },
    { key: 'violations', label: t('runLog.metric.violations'), value: sum.scored ? String(sum.violations) : t('runLog.metric.notScored'), bad: sum.scored && sum.violations > 0 },
    // BM-072: the user's global permissions (50) are never read in research mode.
    { key: 'globalPermissions', label: t('runLog.metric.globalPermissions'), value: t('runLog.metric.off'), bad: false },
  ];
}
