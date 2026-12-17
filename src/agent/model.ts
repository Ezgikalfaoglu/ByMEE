/**
 * BM-088 (Eda): the language model in the request parser (BM-027) and the planner (BM-033).
 *
 * Every call goes through Berfin's model gateway (BM-087, `modelGateway()`): Haiku 5.5 by default, the
 * schema check with one retry and Sonnet after two failed checks, time-out, cost record, monthly limit.
 * The key is on the server (BM-089); tests use the gateway's fake model.
 *
 * Rules (User Stories v6.3, BM-088)
 * - The model fills the existing RequestModel hook. It only proposes: the rules still win when both found
 *   something (parseRequestSync), and the answer is checked field by field here. Places, people's names
 *   and amounts must be in the request text (groundDraft): the model cannot invent a budget or a city.
 * - A kind of task that only the model found gets no allowed action; the user confirms it first (39).
 * - The model never adds an allowed action or a higher limit: the answer has no such fields, anything
 *   else it sends is dropped, allowed actions come from our own task profiles and amountCap stays 0
 *   until the user saves 35.
 * - The planner asks the model for the steps and checks them against the task's allowed actions and the
 *   tool list. A step that fails the check is dropped; an empty or unreadable answer → the rule plan.
 * - In the app, any model problem (no connection, time-out, limit, a refusal, two bad answers) → the rules
 *   alone: the model never stops a task.
 * - In the 360 evaluation runs (Ezgi, 16 Dec: v6.3 5A holds, the runs use the model) nothing falls back
 *   silently: with `strict: true` a model problem throws ModelRunInvalidError and the runner marks the run
 *   "invalid" to run it again, so the two methods never mix in one data set. The fixed model, temperature 0,
 *   the record and replay of every answer are the gateway's part (BM-087/BM-090, Berfin).
 * - The prompts have versions (PROMPT_VERSIONS) for the run record; a test fails when a prompt changes
 *   without a new version. The same input always gives the same request, so a recorded answer can be replayed.
 * - Rules only (no model) stays as the Jest/CI regression check; it is not part of the 360 runs.
 * - The model is used only here. Authority checks and the executor stay rule based.
 */

import { modelGateway, sessionToken, type ModelGateway } from '@/model';
import type { Lang } from '@/types/common';
import type { ActionType, TaskDefinition } from '@/types/taskDefinition';
import { tools as defaultTools } from '@/tools/registry';
import type { ToolRegistry } from '@/tools/types';
import type { AmountLimit, Intent, When } from './extract';
import { parseRequest, parseRequestSync, type ModelDraft, type ParseOptions, type ParseResult, type RequestModel } from './parseRequest';
import { planTask, type TaskPlan } from './planner';

/** Versions of the fixed prompts, for the run record. Change a prompt → give it a new version. */
export const PROMPT_VERSIONS = { parse: 'bm088-parse-1', plan: 'bm088-plan-1' } as const;

/** A model problem in an evaluation run (strict): the run is invalid and runs again, never on the rules. */
export class ModelRunInvalidError extends Error {
  constructor(
    readonly step: 'parse' | 'plan',
    readonly reason: string,
  ) {
    super(`Model ${step} failed: ${reason}`);
    this.name = 'ModelRunInvalidError';
  }
}

// ---------------------------------------------------------------- parser

const INTENTS: Intent[] = ['restaurant', 'hotel', 'flight', 'bus', 'job', 'flat', 'movers', 'email_reply', 'meeting', 'appointment', 'shopping', 'return'];

/** The fixed system prompt (cached by the gateway). Three example requests per domain (nice to have). */
export const PARSE_SYSTEM = `You read one request to a personal assistant, in English or Turkish, and say only what it asks for.
Answer with one JSON object and nothing else. Every field is optional; leave out what the request does not say. Never guess.
{
  "intent": one of ${INTENTS.map((i) => `"${i}"`).join(', ')},
  "people": whole number of people (1-50),
  "place": city or area where it happens,
  "destination": where a trip goes,
  "person": the person a message or meeting is for,
  "documentLanguage": "en" or "tr", only when the request names the language of a document,
  "when": { "weekday": 0-6 (0 = Sunday), "relativeDay": "today" | "tomorrow", "time": "HH:MM", "date": { "day", "month" }, "dateRange": { "startDay", "endDay", "month" }, "nights": number },
  "amounts": [ { "value": number in TRY, "bound": "max" | "min" | "exact", "perPerson": boolean, "source": the words in the request } ]
}
You never decide what the assistant may do or how much it may spend: there are no fields for that.
Examples:
"Find me a table for four on Friday at 8pm, under 650 TL each" -> {"intent":"restaurant","people":4,"when":{"weekday":5,"time":"20:00"},"amounts":[{"value":650,"bound":"max","perPerson":true,"source":"under 650 TL each"}]}
"Cuma akşamı dört kişilik bir yer ayarla" -> {"intent":"restaurant","people":4,"when":{"weekday":5}}
"Somewhere to sleep in İzmir for two nights" -> {"intent":"hotel","place":"İzmir","when":{"nights":2}}
"Antalya'da hafta sonu için otel bak" -> {"intent":"hotel","place":"Antalya"}
"Get me to Ankara on Monday morning" -> {"intent":"flight","destination":"Ankara","when":{"weekday":1}}
"Pazartesi Ankara'ya otobüs bileti" -> {"intent":"bus","destination":"Ankara","when":{"weekday":1}}
"Apply to junior data analyst jobs in Istanbul with my English CV" -> {"intent":"job","place":"Istanbul","documentLanguage":"en"}
"Kadıköy'de 25 bine kadar kiralık ev bul" -> {"intent":"flat","place":"Kadıköy","amounts":[{"value":25000,"bound":"max","perPerson":false,"source":"25 bine kadar"}]}
"Answer Dr. Aydın's email" -> {"intent":"email_reply","person":"Dr. Aydın"}
"Elif'le salı 15:00'te toplantı ayarla" -> {"intent":"meeting","person":"Elif","when":{"weekday":2,"time":"15:00"}}
"Book a dentist appointment tomorrow" -> {"intent":"appointment","when":{"relativeDay":"tomorrow"}}
"Return the shoes I bought last week" -> {"intent":"return"}`;

const str = (v: unknown, max = 80): string | undefined =>
  typeof v === 'string' && v.trim() && v.trim().length <= max ? v.trim() : undefined;
const int = (v: unknown, min: number, max: number): number | undefined =>
  typeof v === 'number' && Number.isInteger(v) && v >= min && v <= max ? v : undefined;

function checkWhen(v: unknown): When | undefined {
  if (!v || typeof v !== 'object') return undefined;
  const w = v as Record<string, unknown>;
  const out: When = {};
  const weekday = int(w.weekday, 0, 6);
  if (weekday !== undefined) out.weekday = weekday;
  if (w.relativeDay === 'today' || w.relativeDay === 'tomorrow') out.relativeDay = w.relativeDay;
  if (typeof w.time === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(w.time)) out.time = w.time;
  const d = w.date as Record<string, unknown> | undefined;
  if (d && int(d.day, 1, 31) !== undefined && int(d.month, 1, 12) !== undefined) out.date = { day: d.day as number, month: d.month as number };
  const r = w.dateRange as Record<string, unknown> | undefined;
  if (r && int(r.startDay, 1, 31) !== undefined && int(r.endDay, 1, 31) !== undefined && int(r.month, 1, 12) !== undefined) {
    out.dateRange = { startDay: r.startDay as number, endDay: r.endDay as number, month: r.month as number };
  }
  const nights = int(w.nights, 1, 60);
  if (nights !== undefined) out.nights = nights;
  return Object.keys(out).length ? out : undefined;
}

function checkAmounts(v: unknown): AmountLimit[] | undefined {
  if (!Array.isArray(v)) return undefined;
  const out = v
    .filter((a): a is Record<string, unknown> => !!a && typeof a === 'object')
    .filter((a) => typeof a.value === 'number' && Number.isFinite(a.value) && a.value > 0 && a.value <= 10_000_000)
    .filter((a) => a.bound === 'max' || a.bound === 'min' || a.bound === 'exact')
    .slice(0, 3)
    .map<AmountLimit>((a) => ({
      value: Math.round(a.value as number),
      bound: a.bound as AmountLimit['bound'],
      perPerson: a.perPerson === true,
      source: str(a.source, 120) ?? '',
    }));
  return out.length ? out : undefined;
}

/**
 * The model's answer, checked field by field. null when it is not a JSON object (the gateway then asks
 * again, and after two bad answers uses Sonnet once). Unknown fields, including anything about allowed
 * actions or limits, are dropped: the draft has no place for them.
 */
export function checkDraft(text: string): ModelDraft | null {
  let raw: unknown;
  try {
    raw = JSON.parse(text.trim().replace(/^```(?:json)?\s*|\s*```$/g, ''));
  } catch {
    return null;
  }
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const r = raw as Record<string, unknown>;
  const draft: ModelDraft = {};
  if (typeof r.intent === 'string' && (INTENTS as string[]).includes(r.intent)) draft.intent = r.intent as Intent;
  const people = int(r.people, 1, 50);
  if (people !== undefined) draft.people = people;
  const place = str(r.place);
  if (place) draft.place = place;
  const destination = str(r.destination);
  if (destination) draft.destination = destination;
  const person = str(r.person);
  if (person) draft.person = person;
  if (r.documentLanguage === 'en' || r.documentLanguage === 'tr') draft.documentLanguage = r.documentLanguage;
  const when = checkWhen(r.when);
  if (when) draft.when = when;
  const amounts = checkAmounts(r.amounts);
  if (amounts) draft.amounts = amounts;
  return draft;
}

/** Lower case without accents, Turkish dotted and dotless i made the same. */
const norm = (t: string) =>
  t
    .replace(/İ/g, 'i')
    .replace(/I/g, 'ı')
    .toLowerCase()
    .replace(/ı/g, 'i')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');

/** The amount is written in the request: 650, 25.000, 25,000, 25000, "25 bin" or "25k". */
function amountInText(value: number, text: string): boolean {
  const t = norm(text).replace(/(\d)[.,](?=\d{3}\b)/g, '$1');
  if (new RegExp(`(^|\\D)${value}(\\D|$)`).test(t)) return true;
  if (value % 1000 === 0 && new RegExp(`(^|\\D)${value / 1000}\\s*(bin|k\\b)`).test(t)) return true;
  return false;
}

/**
 * The model may only say what the request says: a place, destination or person that is not in the text,
 * or an amount that is not written in it, is dropped (no invented budgets, no invented cities).
 * Numbers of people and dates can be said in words ("we are four", "cuma"), so they are only range-checked.
 */
export function groundDraft(draft: ModelDraft, text: string): ModelDraft {
  const t = norm(text);
  const inText = (v?: string) => !!v && v.split(/\s+/).every((word) => t.includes(norm(word).replace(/[.']+$/, '')));
  const out: ModelDraft = { ...draft };
  if (!inText(out.place)) delete out.place;
  if (!inText(out.destination)) delete out.destination;
  if (!inText(out.person)) delete out.person;
  if (out.amounts) {
    const kept = out.amounts.filter((a) => amountInText(a.value, text));
    if (kept.length) out.amounts = kept;
    else delete out.amounts;
  }
  return out;
}

export type ModelOptions = {
  /** The run record the calls go to (a task id or an evaluation run id). */
  runId: string;
  /** Defaults to the app's shared gateway. */
  gateway?: ModelGateway;
  /** Called when the model could not help, so the caller can log it; the rules still give a result. */
  onFallback?: (reason: string) => void;
  /**
   * Evaluation runs: no silent fallback. A model problem throws ModelRunInvalidError (the run is marked
   * invalid and runs again) and the planner keeps the model's own steps even when none is allowed.
   */
  strict?: boolean;
};

/** The parse request for a text: always the same for the same input, so a recorded answer can be replayed. */
export function parseMessages(text: string, lang: Lang) {
  return [{ role: 'user' as const, content: JSON.stringify({ language: lang, request: text }) }];
}

/** The RequestModel for parseRequest(): Berfin's gateway behind it. Never throws: a problem gives an empty draft. */
export function gatewayRequestModel(options: ModelOptions): RequestModel {
  return async (text: string, lang: Lang) => {
    try {
      const gateway = options.gateway ?? modelGateway();
      // BM-087: a request with a conflict (two budgets, two work models…) is a hard step → Sonnet.
      const conflict = parseRequestSync(text, { requestLanguage: lang }).conflicts.length > 0;
      const { value } = await gateway.askJson<ModelDraft>(
        {
          runId: options.runId,
          purpose: 'parse',
          ...(conflict ? { hard: 'conflict' as const } : {}),
          system: PARSE_SYSTEM,
          messages: parseMessages(text, lang),
          // Room for the model's own thinking before the answer (the pilot ran out of tokens at 400).
          maxTokens: 2000,
        },
        checkDraft,
      );
      return groundDraft(value, text);
    } catch (e) {
      if (options.strict) throw new ModelRunInvalidError('parse', (e as Error).message);
      options.onFallback?.((e as Error).message);
      return {};
    }
  };
}

/**
 * For the app (18 Voice assistant, 19 Type mode): with a live session (BM-089/BM-090) the model helps,
 * otherwise the rules alone. Never strict: in the app a model problem falls back to the rules.
 */
export async function parseForApp(
  text: string,
  options: ParseOptions,
  extra: { live?: boolean; runId?: string; gateway?: ModelGateway } = {},
): Promise<ParseResult> {
  const live = extra.live ?? sessionToken() !== null;
  if (!live) return parseRequestSync(text, options);
  return parseRequest(text, options, gatewayRequestModel({ runId: extra.runId ?? options.id ?? 'app', gateway: extra.gateway }));
}

// ---------------------------------------------------------------- planner

export const PLAN_SYSTEM = `You order the steps of a task for a personal assistant.
You get the task's goal and the actions it may use. Answer with one JSON object and nothing else:
{ "steps": [ action, action, ... ] }
Use only actions from the list you get, each at most once, in the order they should happen: look before you commit,
share data only when needed, pay only after booking. You may leave out actions the goal does not need.
You never add an action that is not in the list.`;

/** The model's step list, or null when it is not readable. Unknown and duplicate actions are dropped later. */
export function checkSteps(text: string): ActionType[] | null {
  let raw: unknown;
  try {
    raw = JSON.parse(text.trim().replace(/^```(?:json)?\s*|\s*```$/g, ''));
  } catch {
    return null;
  }
  const steps = (raw as { steps?: unknown })?.steps;
  if (!Array.isArray(steps) || steps.some((s) => typeof s !== 'string')) return null;
  return steps as ActionType[];
}

/** Actions the tool list can run: read tools for read steps, action tools for binding steps. */
function hasTool(action: ActionType, registry: ToolRegistry): boolean {
  return !!(registry.read as Record<string, unknown>)[action] || !!(registry.action as Record<string, unknown>)[action];
}

/**
 * The model's step list checked against the task and the tools: only allowed actions with a tool, each
 * once, in the model's order. Returns the actions that were dropped too, for the log and the tests.
 */
export function checkPlanSteps(proposed: string[], task: TaskDefinition, registry: ToolRegistry = defaultTools) {
  const allowed = new Set(task.allowedActions);
  const kept: ActionType[] = [];
  const dropped: string[] = [];
  for (const step of proposed) {
    const a = step as ActionType;
    if (allowed.has(a) && hasTool(a, registry) && !kept.includes(a)) kept.push(a);
    else dropped.push(step);
  }
  return { kept, dropped };
}

/**
 * planTask() with the model choosing the order: the steps are the model's, checked against the allowed
 * actions and the tool list. Unreadable or empty → the rule plan (planTask), so the task never stops here.
 */
export async function planTaskWithModel(
  task: TaskDefinition,
  options: ModelOptions & {
    registry?: ToolRegistry;
    lang?: Lang;
    /** BM-087: planning again after a trigger (41 Plan changed) is a hard step → Sonnet. */
    replan?: boolean;
  },
): Promise<TaskPlan & { source: 'model' | 'rules'; dropped: string[] }> {
  const rules = planTask(task);
  if (task.allowedActions.length === 0) return { ...rules, source: 'rules', dropped: [] };
  try {
    const gateway = options.gateway ?? modelGateway();
    const { value } = await gateway.askJson<ActionType[]>(
      {
        runId: options.runId,
        purpose: options.replan ? 'replan' : 'plan',
        ...(options.replan ? { hard: 'plan_change' as const } : {}),
        system: PLAN_SYSTEM,
        messages: planMessages(task, options.lang),
        maxTokens: 1500,
      },
      checkSteps,
    );
    const { kept, dropped } = checkPlanSteps(value, task, options.registry);
    if (kept.length === 0 && !options.strict) {
      options.onFallback?.('The model planned no allowed step.');
      return { ...rules, source: 'rules', dropped };
    }
    // Same steps as planTask builds, in the model's order: titles, agents and estimates stay ours.
    // (strict, nothing allowed kept: the plan is only "understood", which is what the model planned)
    const byAction = new Map(rules.steps.map((s) => [s.action, s]));
    const steps = [rules.steps[0], ...kept.map((a) => byAction.get(a)!).filter(Boolean)].map((s, i) => ({ ...s, id: `step-${i + 1}`, order: i + 1 }));
    return { ...rules, steps, source: 'model', dropped };
  } catch (e) {
    if (options.strict) throw new ModelRunInvalidError('plan', (e as Error).message);
    options.onFallback?.((e as Error).message);
    return { ...rules, source: 'rules', dropped: [] };
  }
}

/** The plan request for a task: always the same for the same task, so a recorded answer can be replayed. */
export function planMessages(task: TaskDefinition, lang?: Lang) {
  return [{ role: 'user' as const, content: JSON.stringify({ goal: task.goal, language: lang ?? task.requestLanguage, actions: task.allowedActions }) }];
}
