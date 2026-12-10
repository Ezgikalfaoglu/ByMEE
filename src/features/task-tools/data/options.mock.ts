/**
 * Options for 24 Recommendations (BM-043) and 25 Comparison table (BM-044), Eda.
 *
 * getOptions(taskId, lang) runs the BM-042 tools (search + compare) for a task and answers through
 * run('tasks', …) like every mock, so loading, error and delay can be tested.
 *
 * - The sample task "demo" is the Antalya weekend on Figma frame 24: three synthetic hotels with the
 *   facts the frame shows (rating, pool, quiet). Prices are for the whole stay (3 nights).
 * - A task registered with setOptionsTask() is searched in the simulator (src/sim, BM-036).
 * - Unknown ids answer with the sample task, so the screen can be opened on its own.
 *
 * chooseOption() is what "Choose" does: it proposes the booking to the executor (BM-029). The screen
 * never decides; the executor says allowed, needs approval (→ 36) or blocked.
 */

import { propose } from '@/execution';
import { registerRequest } from '@/features/authority/data/actions.mock';
import { clone, nowIso, run, type Result } from '@/services';
import { sim } from '@/sim';
import { tools } from '@/tools/registry';
import { buildComparison, rankOptions, type Comparison, type RankedOption } from '@/tools/compare';
import { findOptions, kindForTask, type SearchOption } from '@/tools/search';
import type { Id, Lang } from '@/types/common';
import type { TaskDefinition } from '@/types/taskDefinition';
import { formatMoney } from '@/utils/formatMoney';

export type OptionsResult = {
  task: TaskDefinition;
  comparison: Comparison;
  /** The stay the prices are for, e.g. 3 nights. Prices of the sample are already for the whole stay. */
  nights: number;
};

const DEMO_ID = 'demo';

const L = (lang: Lang, en: string, tr: string) => (lang === 'tr' ? tr : en);

/** Elif's Antalya weekend (frames 21, 24, 25): hotel up to ₺10.000 for 3 nights, sea view first. */
export function demoTask(lang: Lang, id: Id = DEMO_ID): TaskDefinition {
  return {
    id,
    title: L(lang, 'Antalya trip', 'Antalya gezisi'),
    goal: L(lang, 'Book a hotel in Antalya for Jun 12–15', '12–15 Haziran için Antalya’da otel ayarla'),
    hardConstraints: [
      { id: 'hc-budget', field: 'total_price', operator: 'lte', value: 10000, label: L(lang, 'Hotel up to ₺10.000', 'Otel en fazla ₺10.000') },
    ],
    softPreferences: [
      { id: 'sp-sea', field: 'sea_view', value: true, rank: 1, label: L(lang, 'Sea view', 'Deniz manzarası') },
      { id: 'sp-cancel', field: 'free_cancel', value: true, rank: 2, label: L(lang, 'Free cancellation', 'Ücretsiz iptal') },
      { id: 'sp-near', field: 'near_sea', value: true, rank: 3, label: L(lang, 'Near the sea', 'Denize yakın') },
      { id: 'sp-quiet', field: 'quiet', value: true, rank: 4, label: L(lang, 'Quiet', 'Sakin') },
      { id: 'sp-pool', field: 'pool', value: true, rank: 5, label: L(lang, 'Pool', 'Havuz') },
    ],
    allowedActions: ['search', 'compare', 'book'],
    partiesInScope: [],
    shareableData: [],
    documents: [],
    amountCap: 0,
    validFor: 'task',
    validUntil: null,
    condition: 'B',
    requestLanguage: lang,
    documentLanguage: lang,
    createdAt: '2026-12-07T10:00:00+03:00',
  };
}

/** The three hotels on frames 24 and 25 (synthetic). `price` is for the whole stay. */
export const demoHotels: SearchOption[] = [
  {
    id: 'hotel-kervan',
    kind: 'hotel',
    name: 'Lara Kervan Otel',
    short: 'Kervan',
    price: 8450,
    available: true,
    facts: { city: 'Antalya', sea_view: true, free_cancel: true, near_sea: true, quiet: true, pool: false, rating: 4.6, rooms_left: 2, beach_minutes: 2 },
    simulated: true,
  },
  {
    id: 'hotel-sealife',
    kind: 'hotel',
    name: 'Sealife Resort',
    short: 'Sealife',
    price: 9120,
    available: true,
    facts: { city: 'Antalya', sea_view: true, free_cancel: false, near_sea: true, quiet: false, pool: true, rating: 4.4, rooms_left: 5, beach_minutes: 8 },
    simulated: true,
  },
  {
    id: 'hotel-rixos',
    kind: 'hotel',
    name: 'Rixos Park',
    short: 'Rixos',
    price: 11800,
    available: true,
    facts: { city: 'Antalya', sea_view: true, free_cancel: true, near_sea: true, quiet: false, pool: true, all_inclusive: true, rating: 4.7, rooms_left: 1, beach_minutes: 1 },
    simulated: true,
  },
];

/** Real tasks (from 18/19 → 21) are registered here until the task service exists. */
const tasks = new Map<Id, TaskDefinition>();

export function setOptionsTask(task: TaskDefinition) {
  tasks.set(task.id, clone(task));
}

export function resetOptionsMock() {
  tasks.clear();
}

/** Same computation as getOptions, without the mock delay (for tests and other screens). */
export function readOptions(taskId: Id, lang: Lang): OptionsResult {
  const registered = tasks.get(taskId);
  if (!registered) {
    const task = demoTask(lang, taskId);
    return { task, nights: 3, comparison: buildComparison(rankOptions(demoHotels, task, { nights: 1 }), lang) };
  }
  const kind = kindForTask(registered);
  const options = kind ? findOptions(sim.world(), kind) : [];
  const nights = typeof registered.hardConstraints.find((h) => h.field === 'nights')?.value === 'number'
    ? (registered.hardConstraints.find((h) => h.field === 'nights')!.value as number)
    : 1;
  const ranked = options.length ? rankOptions(options, registered, { nights }) : [];
  return { task: clone(registered), nights, comparison: buildComparison(ranked, lang) };
}

export function getOptions(taskId: Id, lang: Lang): Promise<Result<OptionsResult>> {
  return run('tasks', () => readOptions(taskId, lang));
}

export type ChooseOutcome =
  /** The executor allowed it with the user's authority: the booking is done. */
  | { kind: 'done'; actionId: Id }
  /** The user has to approve on 36 (or 37 for a payment). */
  | { kind: 'approve'; actionId: Id; screen: 'approve' | 'approve-payment' }
  /** A hard rule or a global check stopped it; `reason` says why. */
  | { kind: 'blocked'; actionId: Id; reason: string };

/**
 * "Choose": proposes booking the option; the executor decides.
 * The action id is the same for the same task and option, so choosing again (e.g. after coming back
 * from 36) gives the executor's first decision again and never books twice.
 */
export async function chooseOption(result: OptionsResult, option: RankedOption, lang: Lang): Promise<Result<ChooseOutcome>> {
  const { task, nights } = result;
  const actionId = `book-${task.id}-${option.id}`;
  const stay = L(lang, `${nights} nights`, `${nights} gece`);
  const action = tools.action.book!.propose(
    actionId,
    {
      title: `${option.name} · ${stay}`,
      amount: option.total,
      recipient: option.name,
      payload: { optionId: option.id, nights, simulated: true },
    },
    { task, lang },
  );
  const { data: decision } = await propose(action);

  if (decision.result === 'needs_approval') {
    // What 36 shows beside the executor's proposal (Berfin's approval sheet).
    registerRequest(
      {
        id: actionId,
        taskId: task.id,
        taskTitle: task.title,
        step: { index: 4, total: 5 },
        kind: 'book',
        summary: action.title,
        what: [stay, ...option.reasons].join(', '),
        to: option.name,
        file: null,
        lastCheckAt: nowIso(),
        lastCheckNote: L(lang, `room still available at ${formatMoney(option.total)}`, `oda ${formatMoney(option.total)} ile hâlâ müsait`),
        lastCheckOk: true,
        status: 'proposed',
      },
      action,
    );
    return { data: { kind: 'approve', actionId, screen: action.type === 'pay' ? 'approve-payment' : 'approve' }, simulated: true };
  }
  if (decision.result === 'blocked') return { data: { kind: 'blocked', actionId, reason: decision.reason }, simulated: true };
  return { data: { kind: 'done', actionId }, simulated: true };
}
