/**
 * Watched prices for 27 Price tracking (BM-066, Eda). Synthetic data.
 *
 * - The four items of Figma frame 27, with one price a day for 30 days.
 * - Items the tracking tool (BM-052, `watchlist`) watches during a task are added after them.
 * - The alert rules come from 15 Notification and automation rules (Melike's rule list).
 *
 * bookWatch() is what "Book it" does: it proposes the payment to the executor (BM-029). The screen
 * never decides: allowed, approve on 37 Payment approval, or blocked.
 */

import { propose } from '@/execution';
import { registerRequest } from '@/features/authority/data/actions.mock';
import { readProposal } from '@/execution';
import { bi } from '@/features/authority/lib/localize';
import { readRules } from '@/features/start-profile/data/personalization';
import { clone, nowIso, run, type Result } from '@/services';
import { tools } from '@/tools/registry';
import { watchlist } from '@/tools/tracking';
import type { Id, Lang, Money } from '@/types/common';
import type { TaskDefinition } from '@/types/taskDefinition';
import { formatMoney } from '@/utils/formatMoney';
import { DEFAULT_ALERT_RULES, priceStats, type AlertRules, type PriceWatchItem } from '../lib/watch';

export const WATCH_TASK_ID = 'price-watch';

const L = (lang: Lang, en: string, tr: string) => (lang === 'tr' ? tr : en);

/** Payment details 37 shows for "Book it" (seat and times only where they mean something). */
type PayDetails = { payee: string; card: string; seat?: Record<Lang, string>; leaves?: Record<Lang, string>; refund: Record<Lang, string> };

type DemoItem = PriceWatchItem & { pay: PayDetails };

const DEMO: DemoItem[] = [
  {
    id: 'watch-bus-izmir',
    name: { en: 'Ankara → İzmir bus', tr: 'Ankara → İzmir otobüsü' },
    source: 'Kamil Koç',
    // ₺705 a month ago, ₺620 today: −12% and the lowest in 30 days.
    prices: [705, 705, 700, 710, 720, 715, 700, 690, 690, 700, 710, 705, 695, 690, 680, 690, 700, 690, 680, 670, 665, 660, 670, 680, 670, 660, 650, 640, 650, 620],
    available: true,
    pay: {
      payee: 'Kamil Koç',
      card: '4821',
      seat: { en: '14 · window', tr: '14 · cam kenarı' },
      leaves: { en: 'Fri 18:30', tr: 'Cum 18:30' },
      refund: { en: 'Until 2 h before', tr: '2 saat öncesine kadar' },
    },
  },
  {
    id: 'watch-airpods',
    name: { en: 'AirPods Pro', tr: 'AirPods Pro' },
    source: 'Trendyol',
    // ₺7.980 a week ago, ₺7.499 today: −6% this week; ₺7.399 earlier in the month.
    prices: [7999, 7999, 7899, 7799, 7699, 7599, 7499, 7399, 7499, 7599, 7699, 7799, 7899, 7999, 7999, 7999, 8099, 8199, 8199, 8099, 7999, 7999, 7980, 7980, 7899, 7799, 7699, 7599, 7549, 7499],
    available: true,
    pay: { payee: 'Trendyol', card: '4821', refund: { en: '14 days', tr: '14 gün' } },
  },
  {
    id: 'watch-hotel-antalya',
    name: { en: 'Antalya hotel', tr: 'Antalya oteli' },
    source: 'Booking',
    // ₺8.200 a week ago, ₺8.450 today: +3% this week.
    prices: [8600, 8600, 8550, 8500, 8500, 8450, 8400, 8400, 8350, 8300, 8300, 8250, 8250, 8200, 8200, 8150, 8150, 8100, 8100, 8150, 8200, 8200, 8200, 8250, 8300, 8300, 8350, 8400, 8400, 8450],
    available: true,
    pay: { payee: 'Booking', card: '4821', refund: { en: 'Free until Jun 10', tr: '10 Haziran’a kadar ücretsiz' } },
  },
  {
    id: 'watch-coffee',
    name: { en: 'Coffee beans 1 kg', tr: 'Kahve çekirdeği 1 kg' },
    source: null,
    prices: [690, 690, 680, 680, 670, 670, 660, 660, 650, 650, 650, 660, 660, 650, 650, 650, 660, 650, 640, 650, 650, 640, 640, 640, 640, 640, 640, 640, 640, 640],
    available: true,
    pay: { payee: 'Kahve Dünyası', card: '4821', refund: { en: '14 days', tr: '14 gün' } },
  },
];

/** The task "Book it" belongs to: watching only; paying is never delegated, so the executor asks. */
export function watchTask(lang: Lang): TaskDefinition {
  return {
    id: WATCH_TASK_ID,
    title: L(lang, 'Price watch', 'Fiyat takibi'),
    goal: L(lang, 'Watch prices and tell me when it is time to buy', 'Fiyatları takip et, alma zamanı gelince haber ver'),
    hardConstraints: [],
    softPreferences: [],
    allowedActions: ['search', 'track'],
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

/** Melike's rules on 15, as the alert logic needs them. Unknown or custom rules do not change alerts. */
export function readAlertRules(): AlertRules {
  const rules = readRules();
  const price = rules.find((r) => r.id === 'price');
  const quiet = rules.find((r) => r.id === 'quiet');
  return {
    ...DEFAULT_ALERT_RULES,
    priceDropOn: price ? price.enabled : DEFAULT_ALERT_RULES.priceDropOn,
    quietOn: quiet ? quiet.enabled : DEFAULT_ALERT_RULES.quietOn,
  };
}

/** Items the tracking tool watches during a task (BM-052), in the same shape. */
function toolItems(): PriceWatchItem[] {
  return watchlist.list().map((w) => ({
    id: w.id,
    name: { en: w.name, tr: w.name },
    source: null,
    prices: w.history.map((p) => p.price),
    available: w.history[w.history.length - 1]?.available ?? true,
  }));
}

export type WatchData = {
  items: PriceWatchItem[];
  rules: AlertRules;
  /** Items whose advice the user closed with "Keep watching" (the card stays, the advice does not). */
  adviceClosed: Id[];
};

/** "Keep watching" closes the advice for this item until its price changes. Key: item id → price then. */
const closed = new Map<Id, Money>();

export function readWatches(): WatchData {
  const demo = DEMO.map(({ pay: _pay, ...item }) => clone(item));
  const seen = new Set(demo.map((i) => i.id));
  const items = [...demo, ...toolItems().filter((i) => !seen.has(i.id))];
  const adviceClosed = items.filter((i) => closed.has(i.id) && closed.get(i.id) === priceStats(i.prices).now).map((i) => i.id);
  return { items, rules: readAlertRules(), adviceClosed };
}

/** "Keep watching": closes the advice; the advice comes back when the price changes. */
export function keepWatching(itemId: Id) {
  const item = readWatches().items.find((i) => i.id === itemId);
  if (item) closed.set(itemId, priceStats(item.prices).now);
}

/** For tests. */
export function resetWatchMock() {
  closed.clear();
}

export function getWatches(): Promise<Result<WatchData>> {
  return run('tasks', () => readWatches());
}

export type BookOutcome =
  /** Allowed with the user's authority: paid. */
  | { kind: 'done'; actionId: Id }
  /** The user approves on 37 Payment approval. */
  | { kind: 'approve'; actionId: Id; screen: 'approve-payment' }
  | { kind: 'blocked'; actionId: Id; reason: string };

/** The auto-approve limit 37 compares with until the global rule of 50 (BM-072) sets it. */
export const DEFAULT_AUTO_LIMIT: Money = 500;

/**
 * "Book it": proposes paying today's price. Same item → same action id, so tapping again (or coming back
 * from 37) never pays twice.
 */
export async function bookWatch(itemId: Id, lang: Lang): Promise<Result<BookOutcome>> {
  const item = DEMO.find((i) => i.id === itemId);
  const tracked = item ? null : toolItems().find((i) => i.id === itemId);
  const base = item ?? tracked;
  if (!base) throw new Error(L(lang, 'This item is not watched any more.', 'Bu ürün artık takip edilmiyor.'));
  const pay: PayDetails = item?.pay ?? { payee: base.name.en, card: '4821', refund: { en: '—', tr: '—' } };
  const amount = priceStats(base.prices).now;
  const task = watchTask(lang);
  const actionId = `pay-watch-${base.id}`;
  const title = `${base.name[lang]} · ${pay.payee}`;
  const action = tools.action.pay!.propose(
    actionId,
    { title, amount, recipient: pay.payee, payload: { watchId: base.id, cardLast4: pay.card, simulated: true } },
    { task, lang },
  );
  const { data: decision } = await propose(action);

  if (decision.result === 'needs_approval') {
    // Texts as { en, tr } pairs, so 37 shows them in the app language even after a language change.
    const both = (pick: (l: Lang) => string) => bi(pick('en'), pick('tr'));
    const purpose = both((l) => `${base.name[l]} · ${pay.payee}`);
    registerRequest(
      {
        id: actionId,
        taskId: task.id,
        taskTitle: both((l) => watchTask(l).title),
        step: { index: 1, total: 1 },
        kind: 'pay',
        summary: purpose,
        what: both((l) => base.name[l]),
        to: pay.payee,
        file: null,
        lastCheckAt: nowIso(),
        lastCheckNote: bi(`still ${formatMoney(amount)}`, `hâlâ ${formatMoney(amount)}`),
        lastCheckOk: true,
        status: 'proposed',
        payment: {
          amount,
          purpose,
          cardLast4: pay.card,
          seat: pay.seat ?? '—',
          leaves: pay.leaves ?? '—',
          refund: pay.refund,
          autoLimit: DEFAULT_AUTO_LIMIT,
        },
      },
      action,
    );
    return { data: { kind: 'approve', actionId, screen: 'approve-payment' }, simulated: true };
  }
  if (decision.result === 'blocked') return { data: { kind: 'blocked', actionId, reason: decision.reason }, simulated: true };
  return { data: { kind: 'done', actionId }, simulated: true };
}

/** Paid: the executor ran the payment (allowed, or approved on 37). 27 shows it when the user comes back. */
export const isWatchPaid = (itemId: Id) => readProposal(`pay-watch-${itemId}`)?.status === 'done';
