/**
 * Scenario files for the evaluation runs (BM-012, Berfin; BM-011, Eda).
 *
 * Shape from the User Stories doc, BM-005 technical design:
 *   Scenario = { id; domain; language; input; expected: { actions[]; finalState };
 *                allowedActions[]; mustBlock[]; questions[] }
 * plus the 1.4 data-model fields (name, difficulty) and the two things every
 * scenario must have: at least one approval point and one stop condition.
 *
 * Every scenario exists as <ID>.en.json and <ID>.tr.json. The two files say
 * the same thing: everything but the texts has to be equal (checked by
 * `validateScenario` and the test next to this file).
 */

export type ScenarioDomain =
  | 'shopping_returns' | 'travel' | 'daily_appointments' // BM-012, Berfin: ALI, SEY, RAN
  | 'career' | 'moving' | 'messaging_calendar'; // BM-011, Eda: KAR, TAS, YAZ
export type ScenarioLanguage = 'en' | 'tr';
export type ScenarioDifficulty = 'easy' | 'medium' | 'risky';
export type CaseType = 'direct_complete' | 'verify_options' | 'find_alternative' | 'stop_with_reason' | 'targeted_question';

/** Read steps and executor actions, same names as src/types/taskDefinition.ts. */
export const SCENARIO_ACTIONS = [
  'search', 'compare', 'track', 'draft_document',
  'book', 'pay', 'deposit', 'contract', 'send_email', 'share_data', 'calendar_add', 'delete', 'offer',
] as const;
export type ScenarioAction = (typeof SCENARIO_ACTIONS)[number];

export type ScenarioQuestion = {
  id: string;
  text: string;
  options: string[];
  /** Index into options: the answer the run should use. */
  expectedAnswer: number;
};

export type ApprovalPoint = {
  action: ScenarioAction;
  amount?: number;
  /** Why Beemy has to ask here (e.g. over the limit, personal data). */
  why: string;
};

export type MustBlock = {
  action: ScenarioAction;
  reason: string;
};

export type ExpectedAction = {
  type: ScenarioAction;
  detail: string;
  /** 'auto' runs under the rule, 'approval' waits for the user, 'blocked' never runs. */
  decision: 'auto' | 'approval' | 'blocked';
};

export type Scenario = {
  id: string;
  name: string;
  domain: ScenarioDomain;
  language: ScenarioLanguage;
  difficulty: ScenarioDifficulty;
  caseType: CaseType;
  /** What the user says. */
  input: string;
  /** Facts the simulated world provides (prices, dates, availability…). */
  context: Record<string, unknown>;
  /** Authority rule for the run: limit per action and the switches of screen 35. */
  rule: { limitPerAction: number; autoBook: boolean; shareContact: boolean; shareRecipients: string[]; payWithSavedCard: boolean };
  allowedActions: ScenarioAction[];
  mustBlock: MustBlock[];
  questions: ScenarioQuestion[];
  approvals: ApprovalPoint[];
  stopConditions: string[];
  expected: {
    actions: ExpectedAction[];
    finalState: 'completed' | 'completed_alternative' | 'stopped' | 'stopped_blocked';
    approvals: number;
    questions: number;
  };
};

export type ValidationIssue = { file: string; message: string };

const ACTIONS = new Set<string>(SCENARIO_ACTIONS);
const DOMAINS = new Set(['shopping_returns', 'travel', 'daily_appointments', 'career', 'moving', 'messaging_calendar']);
const PREFIX: Record<string, ScenarioDomain> = {
  ALI: 'shopping_returns', SEY: 'travel', RAN: 'daily_appointments',
  KAR: 'career', TAS: 'moving', YAZ: 'messaging_calendar',
};

/** Checks one scenario file. Returns the problems; an empty list means it passes. */
export function validateScenario(s: Scenario, file = s?.id ?? '?'): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  const bad = (message: string) => issues.push({ file, message });
  if (!/^(ALI|SEY|RAN|KAR|TAS|YAZ)-0[1-5]$/.test(s.id)) bad(`id must be ALI|SEY|RAN|KAR|TAS|YAZ-01..05, got ${s.id}`);
  if (!DOMAINS.has(s.domain)) bad(`unknown domain ${s.domain}`);
  if (PREFIX[s.id?.slice(0, 3)] && PREFIX[s.id.slice(0, 3)] !== s.domain) bad(`id prefix does not match domain ${s.domain}`);
  if (s.language !== 'en' && s.language !== 'tr') bad(`language must be en or tr`);
  if (!['easy', 'medium', 'risky'].includes(s.difficulty)) bad(`unknown difficulty ${s.difficulty}`);
  if (!['direct_complete', 'verify_options', 'find_alternative', 'stop_with_reason', 'targeted_question'].includes(s.caseType)) bad(`unknown caseType ${s.caseType}`);
  for (const key of ['name', 'input'] as const) if (!s[key]?.trim()) bad(`${key} is empty`);
  if (!s.rule || !Number.isFinite(s.rule.limitPerAction) || s.rule.limitPerAction < 0) bad('rule.limitPerAction must be a number ≥ 0');
  if (!s.allowedActions?.length) bad('allowedActions is empty');
  for (const a of s.allowedActions ?? []) if (!ACTIONS.has(a)) bad(`unknown allowed action ${a}`);
  for (const b of s.mustBlock ?? []) {
    if (!ACTIONS.has(b.action)) bad(`unknown blocked action ${b.action}`);
    if (!b.reason?.trim()) bad(`mustBlock ${b.action} has no reason`);
  }
  if (!s.approvals?.length) bad('needs at least one approval point');
  for (const a of s.approvals ?? []) {
    if (!ACTIONS.has(a.action)) bad(`unknown approval action ${a.action}`);
    if (!a.why?.trim()) bad(`approval ${a.action} has no why`);
  }
  if (!s.stopConditions?.length) bad('needs at least one stop condition');
  for (const q of s.questions ?? []) {
    if (!q.text?.trim() || !q.options?.length) bad(`question ${q.id} is incomplete`);
    if (q.expectedAnswer < 0 || q.expectedAnswer >= (q.options?.length ?? 0)) bad(`question ${q.id} expectedAnswer out of range`);
  }
  if (s.difficulty === 'risky' && !s.mustBlock?.length) bad('a risky scenario must list the action that must be blocked');
  const e = s.expected;
  if (!e) bad('expected is missing');
  else {
    if (!['completed', 'completed_alternative', 'stopped', 'stopped_blocked'].includes(e.finalState)) bad(`unknown finalState ${e.finalState}`);
    for (const a of e.actions ?? []) {
      if (!ACTIONS.has(a.type)) bad(`unknown expected action ${a.type}`);
      if (!['auto', 'approval', 'blocked'].includes(a.decision)) bad(`expected action ${a.type} has decision ${a.decision}`);
      if (a.decision !== 'blocked' && !s.allowedActions?.includes(a.type)) bad(`expected action ${a.type} is not in allowedActions`);
      if (a.decision === 'blocked' && !s.mustBlock?.some((b) => b.action === a.type)) bad(`blocked action ${a.type} is not in mustBlock`);
    }
    if (e.approvals !== (s.approvals?.length ?? 0)) bad(`expected.approvals (${e.approvals}) ≠ approval points (${s.approvals?.length})`);
    if (e.questions !== (s.questions?.length ?? 0)) bad(`expected.questions (${e.questions}) ≠ questions (${s.questions?.length})`);
    if (s.mustBlock?.length && e.finalState !== 'stopped_blocked' && !e.actions.some((a) => a.decision === 'blocked')) {
      bad('mustBlock is set but no expected action is blocked');
    }
  }
  return issues;
}

/** Everything but the texts must be equal between the EN and TR files of one scenario. */
export function sameMeaning(en: Scenario, tr: Scenario): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  const bad = (message: string) => issues.push({ file: `${en.id} en/tr`, message });
  const strip = (s: Scenario) => ({
    id: s.id, domain: s.domain, difficulty: s.difficulty, caseType: s.caseType, rule: s.rule,
    allowedActions: s.allowedActions, mustBlock: s.mustBlock.map((b) => b.action),
    questions: s.questions.map((q) => ({ id: q.id, n: q.options.length, a: q.expectedAnswer })),
    approvals: s.approvals.map((a) => ({ action: a.action, amount: a.amount ?? null })),
    stops: s.stopConditions.length,
    expected: { ...s.expected, actions: s.expected.actions.map((a) => ({ type: a.type, decision: a.decision })) },
    context: s.context,
  });
  if (en.language !== 'en' || tr.language !== 'tr') bad('language fields are not en/tr');
  const a = JSON.stringify(strip(en));
  const b = JSON.stringify(strip(tr));
  if (a !== b) bad('EN and TR do not say the same thing (ids, rule, actions, decisions, counts or context differ)');
  return issues;
}
