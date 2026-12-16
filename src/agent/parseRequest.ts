/**
 * BM-027 (Eda): request parser, English and Turkish.
 *
 *   parseRequest(text, options) → ParseResult
 *
 * 1. Extract: rules find intent, limits, people, time, place and wishes (extract.ts). An optional
 *    model can fill in what the rules missed, but it only proposes: it never adds an allowed action
 *    and never gives authority.
 * 2. Build: the facts become a TaskDefinition (BM-004). Hard constraints and soft preferences stay apart.
 *    The parser never sets authority: amountCap is 0 until the user saves screen 35.
 * 3. Validate: a separate step runs validateTaskDefinition and the task's own rules.
 * 4. Decide: a missing or conflicting hard constraint stops here with ONE targeted question
 *    (screen 39 Voice question). Nothing runs until it is answered.
 *
 * 21 Task summary shows the result; 18 Voice assistant shows `facts` as chips (same shape as
 * Berfin's understoodFacts, so the screen can switch with toTaskDraft()).
 */

import type { Id, IsoDateTime, Lang } from '@/types/common';
import {
  validateTaskDefinition,
  type ActionType,
  type HardConstraint,
  type PartyInScope,
  type SoftPreference,
  type TaskDefinition,
  type ValidationError,
} from '@/types/taskDefinition';
import { getCondition } from '@/execution/policy';
import { formatMoney } from '@/utils/formatMoney';
import { extract, type AmountLimit, type Extracted, type Intent, type When } from './extract';

export type Bilingual = Record<Lang, string>;

/** Facts that a task can need before it starts. */
export type RequiredFact = 'goal' | 'when' | 'people' | 'place' | 'destination' | 'budget' | 'person';

/** Chip on 18 Voice assistant. Same shape as UnderstoodFact in src/features/assistant. */
export type FactKind = 'when' | 'who' | 'place' | 'budget';
export type UnderstoodFact = { kind: FactKind; label: string };

export type Conflict = { field: 'budget' | 'work_model' | 'when'; values: string[] };

export type ParseResult = {
  /** ready → 21 Task summary; needs_answer → 39 Voice question first. */
  status: 'ready' | 'needs_answer';
  intent: Intent;
  task: TaskDefinition;
  /** Chips for 18, labelled in the app language. */
  facts: UnderstoodFact[];
  missing: RequiredFact[];
  conflicts: Conflict[];
  /** The one question to ask, or null when the task can start. */
  question: Bilingual | null;
  /** Problems from the validation step (BM-004). */
  errors: ValidationError[];
  /**
   * BM-088: who found the kind of task. 'model' means only the language model did: the task then gets no
   * allowed actions and asks the user to confirm first (the model never adds an allowed action).
   */
  intentFrom: 'rules' | 'model' | 'user' | 'none';
};

/** What a language model may add. Every field is optional; the rules win when both found something. */
export type ModelDraft = Partial<Pick<Extracted, 'intent' | 'people' | 'place' | 'destination' | 'person' | 'documentLanguage'>> & {
  when?: When;
  amounts?: AmountLimit[];
};
export type RequestModel = (text: string, lang: Lang) => Promise<ModelDraft>;

export type ParseOptions = {
  /** Language of the request (detected from speech or chosen in type mode). */
  requestLanguage: Lang;
  /** Language of the app, for the chip labels. Defaults to the request language. */
  appLanguage?: Lang;
  /** Task id to use; a new one is made otherwise. */
  id?: Id;
  now?: Date;
  /** BM-088: the user confirmed the kind of task the model proposed (an answer on 39); its actions apply. */
  confirmedIntent?: Intent;
};

// ---------------------------------------------------------------- what each kind of task needs

type Profile = { title: Bilingual; actions: ActionType[]; required: RequiredFact[] };

const PROFILES: Record<Intent, Profile> = {
  restaurant: { title: { en: 'Table', tr: 'Masa' }, actions: ['search', 'compare', 'book', 'share_data'], required: ['when', 'people'] },
  hotel: { title: { en: 'Hotel', tr: 'Otel' }, actions: ['search', 'compare', 'book', 'share_data'], required: ['when', 'place'] },
  flight: { title: { en: 'Flight', tr: 'Uçuş' }, actions: ['search', 'compare', 'book', 'share_data'], required: ['when', 'destination'] },
  bus: { title: { en: 'Bus', tr: 'Otobüs' }, actions: ['search', 'compare', 'book', 'share_data'], required: ['when', 'destination'] },
  job: { title: { en: 'Job application', tr: 'İş başvurusu' }, actions: ['search', 'compare', 'draft_document', 'send_email', 'share_data'], required: ['place'] },
  flat: { title: { en: 'Flat', tr: 'Ev' }, actions: ['search', 'compare', 'send_email', 'calendar_add', 'share_data'], required: ['place', 'budget'] },
  movers: { title: { en: 'Movers', tr: 'Nakliyeci' }, actions: ['search', 'compare', 'book'], required: ['when'] },
  email_reply: { title: { en: 'Reply', tr: 'Yanıt' }, actions: ['draft_document', 'send_email'], required: ['person'] },
  meeting: { title: { en: 'Meeting', tr: 'Toplantı' }, actions: ['calendar_add', 'send_email', 'delete'], required: ['person'] },
  appointment: { title: { en: 'Appointment', tr: 'Randevu' }, actions: ['search', 'book', 'calendar_add'], required: ['when'] },
  shopping: { title: { en: 'Shopping', tr: 'Alışveriş' }, actions: ['search', 'compare', 'track', 'pay'], required: [] },
  return: { title: { en: 'Return', tr: 'İade' }, actions: ['search', 'send_email'], required: [] },
  unknown: { title: { en: 'New task', tr: 'Yeni görev' }, actions: [], required: ['goal'] },
};

const QUESTIONS: Record<RequiredFact, Bilingual> = {
  goal: { en: 'What should I do for you?', tr: 'Senin için ne yapayım?' },
  when: { en: 'When should it be?', tr: 'Ne zaman olsun?' },
  people: { en: 'For how many people?', tr: 'Kaç kişilik olsun?' },
  place: { en: 'Which city or area?', tr: 'Hangi şehir ya da semt?' },
  destination: { en: 'Where to?', tr: 'Nereye?' },
  budget: { en: 'What is the most you want to spend?', tr: 'En fazla ne kadar harcamak istersin?' },
  person: { en: 'Who is it for?', tr: 'Kime?' },
};

// ---------------------------------------------------------------- labels

const WEEKDAY_LABEL: Record<Lang, string[]> = {
  en: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
  tr: ['Paz', 'Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt'],
};
const MONTH_LABEL: Record<Lang, string[]> = {
  en: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
  tr: ['Oca', 'Şub', 'Mar', 'Nis', 'May', 'Haz', 'Tem', 'Ağu', 'Eyl', 'Eki', 'Kas', 'Ara'],
};

export function whenLabel(when: When, lang: Lang): string | null {
  const day =
    when.weekday !== undefined
      ? WEEKDAY_LABEL[lang][when.weekday]
      : when.relativeDay
        ? { today: { en: 'Today', tr: 'Bugün' }, tomorrow: { en: 'Tomorrow', tr: 'Yarın' } }[when.relativeDay][lang]
        : null;
  const nights = when.nights ? (lang === 'tr' ? `${when.nights} gece` : `${when.nights} night${when.nights === 1 ? '' : 's'}`) : null;
  if (when.dateRange) {
    const { startDay, endDay, month } = when.dateRange;
    const range = `${startDay}–${endDay} ${MONTH_LABEL[lang][month - 1]}`;
    return nights ? `${range} · ${nights}` : range;
  }
  if (when.date) {
    const date = `${when.date.day} ${MONTH_LABEL[lang][when.date.month - 1]}`;
    return when.time ? `${date} ${when.time}` : date;
  }
  if (day && when.time) return `${day} ${when.time}`;
  return day ?? when.time ?? nights ?? null;
}

function budgetLabel(limit: AmountLimit, lang: Lang): string {
  const sign = limit.bound === 'max' ? '≤ ' : limit.bound === 'min' ? '≥ ' : '';
  const per = limit.perPerson ? (lang === 'tr' ? ' / kişi' : ' / person') : '';
  return `${sign}${formatMoney(limit.value)}${per}`;
}

const peopleLabel = (n: number, lang: Lang) => (lang === 'tr' ? `${n} kişi` : `${n} ${n === 1 ? 'person' : 'people'}`);

// ---------------------------------------------------------------- conflicts and missing facts

function findConflicts(x: Extracted): Conflict[] {
  const conflicts: Conflict[] = [];
  const maxes = [...new Set(x.amounts.filter((a) => a.bound === 'max').map((a) => `${a.value}|${a.perPerson}`))];
  if (maxes.length > 1) {
    conflicts.push({ field: 'budget', values: maxes.map((m) => formatMoney(Number(m.split('|')[0]))) });
  }
  const max = x.amounts.find((a) => a.bound === 'max');
  const min = x.amounts.find((a) => a.bound === 'min');
  if (max && min && min.value > max.value && min.perPerson === max.perPerson) {
    conflicts.push({ field: 'budget', values: [`≥ ${formatMoney(min.value)}`, `≤ ${formatMoney(max.value)}`] });
  }
  if (x.workModels.length > 1) conflicts.push({ field: 'work_model', values: x.workModels });
  const range = x.when.dateRange;
  if (range && range.endDay < range.startDay) conflicts.push({ field: 'when', values: [`${range.startDay}`, `${range.endDay}`] });
  return conflicts;
}

function conflictQuestion(c: Conflict): Bilingual {
  if (c.field === 'budget') {
    return {
      en: `You said ${c.values.join(' and ')}. Which one is the limit?`,
      tr: `${c.values.join(' ve ')} dedin. Sınır hangisi?`,
    };
  }
  if (c.field === 'work_model') {
    // Turkish question particle follows vowel harmony: "hibrit mi", "uzaktan mı", "ofisten mi".
    const name: Record<string, Bilingual> = {
      hybrid: { en: 'hybrid', tr: 'hibrit mi' },
      remote: { en: 'remote', tr: 'uzaktan mı' },
      onsite: { en: 'on-site', tr: 'ofisten mi' },
    };
    const [a, b] = c.values.map((v) => name[v]);
    return { en: `Should it be ${a.en} or ${b.en}?`, tr: `${cap(a.tr)}, ${b.tr} olsun?` };
  }
  return { en: 'The end date is before the start date. Which dates?', tr: 'Bitiş tarihi başlangıçtan önce. Hangi tarihler?' };
}

const cap = (s: string) => s.charAt(0).toLocaleUpperCase('tr-TR') + s.slice(1);

function hasFact(x: Extracted, fact: RequiredFact, text: string): boolean {
  switch (fact) {
    case 'goal':
      return x.intent !== 'unknown' && text.trim().split(/\s+/).length >= 3;
    case 'when':
      return Boolean(whenLabel(x.when, 'en'));
    case 'people':
      return x.people !== undefined;
    case 'place':
      return Boolean(x.place ?? x.destination);
    case 'destination':
      return Boolean(x.destination);
    case 'budget':
      return x.amounts.some((a) => a.bound !== 'min');
    case 'person':
      return Boolean(x.person);
  }
}

// ---------------------------------------------------------------- building the task

let counter = 0;
const slug = (s: string) => s.toLocaleLowerCase('tr-TR').replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '');
const addDays = (now: Date, days: number): IsoDateTime => new Date(now.getTime() + days * 86_400_000).toISOString();

function buildTask(
  text: string,
  x: Extracted,
  opts: Required<Pick<ParseOptions, 'requestLanguage' | 'now'>> & { id?: Id; noActions?: boolean },
): TaskDefinition {
  const lang = opts.requestLanguage;
  const profile = PROFILES[x.intent];
  const hard: HardConstraint[] = [];
  const add = (field: string, operator: HardConstraint['operator'], value: HardConstraint['value'], label: string) =>
    hard.push({ id: `hc-${hard.length + 1}`, field, operator, value, label });

  for (const a of x.amounts) {
    if (a.bound === 'exact') continue;
    const field = x.intent === 'job' && a.bound === 'min' ? 'salary' : a.perPerson ? 'price_per_person' : 'total_price';
    add(field, a.bound === 'max' ? 'lte' : 'gte', a.value, budgetLabel(a, lang));
  }
  if (!x.amounts.some((a) => a.bound !== 'exact')) {
    const exact = x.amounts.find((a) => a.bound === 'exact');
    if (exact) add(exact.perPerson ? 'price_per_person' : 'total_price', 'lte', exact.value, budgetLabel({ ...exact, bound: 'max' }, lang));
  }
  if (x.people !== undefined) add('people', 'eq', x.people, peopleLabel(x.people, lang));
  const when = whenLabel(x.when, lang);
  if (when) add('when', 'eq', when, when);
  if (x.place) add(x.intent === 'flight' || x.intent === 'bus' ? 'from' : 'area', 'eq', x.place, x.place);
  if (x.destination) add('destination', 'eq', x.destination, x.destination);
  if (x.workModels.length === 1) {
    const label = { hybrid: { en: 'Hybrid', tr: 'Hibrit' }, remote: { en: 'Remote', tr: 'Uzaktan' }, onsite: { en: 'On-site', tr: 'Ofisten' } }[x.workModels[0]];
    add('work_model', 'eq', x.workModels[0], label[lang]);
  }
  for (const a of x.avoid) add(a.field, a.operator, a.value, a.label[lang]);
  for (const w of x.wishes.filter((w) => w.required)) add(w.field, 'eq', true, w.label[lang]);

  const soft: SoftPreference[] = x.wishes
    .filter((w) => !w.required)
    .map((w, i) => ({ id: `sp-${i + 1}`, field: w.field, value: true, rank: i + 1, label: w.label[lang] }));

  const parties: PartyInScope[] = x.person ? [{ id: slug(x.person), name: x.person, kind: 'person' }] : [];
  const where = x.destination ?? x.place;
  const title = where ? `${profile.title[lang]} · ${where}` : x.person ? `${profile.title[lang]} · ${x.person}` : profile.title[lang];

  counter += 1;
  return {
    id: opts.id ?? `task-${slug(title)}-${counter}`,
    title,
    goal: text.trim(),
    hardConstraints: hard,
    softPreferences: soft,
    // BM-088: a kind of task only the model found gets no actions until the user confirms it.
    allowedActions: opts.noActions ? [] : [...profile.actions],
    partiesInScope: parties,
    // Nothing is shared until the user allows it on 35 / 38.
    shareableData: [],
    documents: x.intent === 'job' ? [`CV_${x.documentLanguage ?? lang}.pdf`] : [],
    // The parser never gives authority: 0 means "ask before every action" until 35 is saved.
    amountCap: 0,
    validFor: 'task',
    validUntil: addDays(opts.now, 7),
    // The A/B switch (BM-046): a research run sets it, the app runs in B.
    condition: getCondition(),
    requestLanguage: lang,
    documentLanguage: x.documentLanguage ?? lang,
    createdAt: opts.now.toISOString(),
  };
}

function chipFacts(x: Extracted, lang: Lang): UnderstoodFact[] {
  const facts: UnderstoodFact[] = [];
  const when = whenLabel(x.when, lang);
  if (when) facts.push({ kind: 'when', label: when });
  if (x.people !== undefined) facts.push({ kind: 'who', label: peopleLabel(x.people, lang) });
  const place = x.destination ?? x.place;
  if (place) facts.push({ kind: 'place', label: place });
  const budget = x.amounts.find((a) => a.bound === 'max') ?? x.amounts.find((a) => a.bound === 'exact');
  if (budget) facts.push({ kind: 'budget', label: budgetLabel({ ...budget, bound: budget.bound === 'exact' ? 'max' : budget.bound }, lang) });
  return facts;
}

/** Rules only, synchronous: for live chips while the user speaks. */
export function parseRequestSync(text: string, options: ParseOptions, extra: ModelDraft = {}): ParseResult {
  const now = options.now ?? new Date();
  const rules = extract(text);
  // Who decides the kind of task: the rules, then the user's confirmation, then (only proposing) the model.
  const intentFrom: ParseResult['intentFrom'] =
    rules.intent !== 'unknown'
      ? 'rules'
      : options.confirmedIntent && options.confirmedIntent !== 'unknown'
        ? 'user'
        : extra.intent && extra.intent !== 'unknown'
          ? 'model'
          : 'none';
  const intent: Intent = intentFrom === 'rules' ? rules.intent : intentFrom === 'user' ? options.confirmedIntent! : intentFrom === 'model' ? extra.intent! : 'unknown';
  // The model only fills gaps; it never overrides what the rules found.
  const x: Extracted = {
    ...rules,
    intent,
    people: rules.people ?? extra.people,
    place: rules.place ?? extra.place,
    destination: rules.destination ?? extra.destination,
    person: rules.person ?? extra.person,
    documentLanguage: rules.documentLanguage ?? extra.documentLanguage,
    when: whenLabel(rules.when, 'en') ? rules.when : (extra.when ?? rules.when),
    amounts: rules.amounts.length ? rules.amounts : (extra.amounts ?? []),
  };

  const task = buildTask(text, x, { requestLanguage: options.requestLanguage, now, id: options.id, noActions: intentFrom === 'model' });

  // Validation step (BM-004), separate from extraction.
  const validation = validateTaskDefinition(task);
  const errors = validation.ok ? [] : validation.errors;

  const conflicts = findConflicts(x);
  const missing = PROFILES[x.intent].required.filter((fact) => !hasFact(x, fact, text));
  if (errors.some((e) => e.field === 'goal') && !missing.includes('goal')) missing.unshift('goal');

  const question = conflicts.length
    ? conflictQuestion(conflicts[0])
    : intentFrom === 'model'
      ? confirmQuestion(x.intent)
      : missing.length
        ? QUESTIONS[missing[0]]
        : null;

  return {
    status: question ? 'needs_answer' : 'ready',
    intent: x.intent,
    task,
    facts: chipFacts(x, options.appLanguage ?? options.requestLanguage),
    missing,
    conflicts,
    question,
    errors,
    intentFrom,
  };
}

/** BM-088: only the model understood the kind of task, so the user says yes before anything is planned. */
function confirmQuestion(intent: Intent): Bilingual {
  const title = PROFILES[intent].title;
  return { en: `Should I start this: ${title.en}?`, tr: `Bunu başlatayım mı: ${title.tr}?` };
}

/** Full parser: rules, then the model (if any) fills gaps, then validation. Tests pass a fake model. */
export async function parseRequest(text: string, options: ParseOptions, model?: RequestModel): Promise<ParseResult> {
  const first = parseRequestSync(text, options);
  if (!model || (first.missing.length === 0 && first.intent !== 'unknown')) return first;
  const draft = await model(text, options.requestLanguage);
  return parseRequestSync(text, options, draft);
}

/**
 * Same shape as TaskDraft in src/features/assistant/lib/understoodFacts.ts, so 18 Voice assistant
 * can call the parser instead of the stand-in without other changes.
 */
export function toTaskDraft(result: ParseResult, transcript: string, appLanguage: Lang) {
  const pick = (kind: FactKind) => result.facts.find((f) => f.kind === kind)?.label ?? null;
  return {
    goal: result.missing.includes('goal') ? null : result.task.goal,
    when: pick('when'),
    who: pick('who'),
    place: pick('place'),
    budget: pick('budget'),
    facts: result.facts,
    transcript: transcript.trim(),
    language: appLanguage,
  };
}
