/**
 * What 28 Offers and negotiation (BM-067, Eda) shows. Pure functions: the screen and the tests use the same rules.
 *
 * - Every seller has an offer history: what they asked, what Beemy offered, what they came back with.
 * - The best offer is the cheapest price a seller has accepted, at or under the user's limit. It is the
 *   mint card and the amount on "Accept".
 * - The limit is the task's amount cap: Beemy never offers above it without asking. That is the
 *   executor's rule for `offer` (BM-037), not something this screen decides; `nextOffer` only suggests.
 */

import type { Lang, Money } from '@/types/common';
import { formatMoney } from '@/utils/formatMoney';

type T = (key: string, params?: Record<string, string | number>) => string;

export type MoveKind = 'asked' | 'offered' | 'counter' | 'accepted' | 'declined';

/** One step of the talk. `asked`, `counter`, `accepted` and `declined` are the seller's; `offered` is Beemy's. */
export type Move = { kind: MoveKind; amount: Money };

export type SellerStatus = 'waiting' | 'accepted' | 'declined' | 'stopped';

export type Seller = { id: string; name: string; history: Move[]; status: SellerStatus };

export type Negotiation = {
  taskId: string;
  item: Record<Lang, string>;
  /** The user's limit: the task's amount cap. */
  limit: Money;
  sellers: Seller[];
  /** The user pressed Stop: nothing more is offered or accepted. */
  stopped: boolean;
};

/** The seller with the cheapest accepted price at or under the limit, or null. */
export function bestOffer(n: Negotiation): { seller: Seller; amount: Money } | null {
  let best: { seller: Seller; amount: Money } | null = null;
  for (const seller of n.sellers) {
    if (seller.status !== 'accepted') continue;
    const last = seller.history[seller.history.length - 1];
    if (!last || last.kind !== 'accepted' || last.amount > n.limit) continue;
    if (!best || last.amount < best.amount) best = { seller, amount: last.amount };
  }
  return best;
}

/**
 * Beemy's next offer to a seller who came back with a counter: halfway between its last offer and the
 * counter, rounded down to ₺50, never above the limit. null when there is nothing to offer (the seller
 * already accepted or said no, the counter is already under the limit, or Beemy is at the limit).
 */
export function nextOffer(seller: Seller, limit: Money): Money | null {
  if (seller.status !== 'waiting') return null;
  const last = seller.history[seller.history.length - 1];
  if (!last || (last.kind !== 'counter' && last.kind !== 'asked')) return null;
  if (last.amount <= limit) return null; // the user can simply accept that price
  const mine = [...seller.history].reverse().find((m) => m.kind === 'offered');
  const from = mine ? mine.amount : Math.round(last.amount * 0.85);
  if (from >= limit) return null;
  return Math.min(limit, Math.floor((from + last.amount) / 2 / 50) * 50);
}

export type MoveRow = { label: string; amount: string; tone: 'ink' | 'mine' | 'theirs' | 'good' | 'bad' };

const TONE: Record<MoveKind, MoveRow['tone']> = { asked: 'ink', offered: 'mine', counter: 'theirs', accepted: 'good', declined: 'bad' };

export function moveRow(m: Move, t: T): MoveRow {
  return { label: t(`offers.move.${m.kind}`), amount: formatMoney(m.amount), tone: TONE[m.kind] };
}

export type SellerCard = {
  id: string;
  name: string;
  status: string;
  tone: 'waiting' | 'best' | 'out' | 'limit';
  /** The best card shows only the last step; the others show the whole talk. */
  rows: MoveRow[];
  /** v6.3: the seller wants more than the limit and Beemy cannot offer more → link to 43 New limit with this amount. */
  raiseTo: Money | null;
};

/**
 * The seller's price is above the limit and Beemy cannot go higher without asking (its next offer would be
 * over the limit, or it already offered the limit): the thread needs a higher limit (v6.3, link to 43).
 */
export function needsHigherLimit(seller: Seller, limit: Money): Money | null {
  if (seller.status !== 'waiting') return null;
  const last = seller.history[seller.history.length - 1];
  if (!last || (last.kind !== 'counter' && last.kind !== 'asked') || last.amount <= limit) return null;
  return nextOffer(seller, limit) === null ? last.amount : null;
}

export type OffersView = {
  title: string;
  subtitle: string;
  cards: SellerCard[];
  note: string;
  /** "Accept ₺3.950", or null when there is nothing to accept. */
  accept: { label: string; sellerId: string; seller: string; amount: Money; amountText: string } | null;
};

/**
 * `boughtFrom`: the seller whose offer was paid (back from 37, Eda's test 17 Dec). The talk is over: the
 * title says who it was bought from, the others show "Closed", and there is nothing left to accept.
 */
export function offersView(n: Negotiation, lang: Lang, t: T, boughtFrom?: string): OffersView {
  const best = bestOffer(n);
  const talking = n.sellers.length;
  const bought = boughtFrom && best?.seller.id === boughtFrom ? best : null;
  const cards: SellerCard[] = n.sellers.map((s) => {
    const isBest = best?.seller.id === s.id;
    const status = (n.stopped || bought) && s.status === 'waiting' ? (bought ? 'closed' : 'stopped') : s.status;
    const raiseTo = n.stopped || bought ? null : needsHigherLimit(s, n.limit);
    return {
      id: s.id,
      name: s.name,
      status: isBest ? (bought ? t('offers.status.bought') : t('offers.status.best')) : raiseTo !== null ? t('offers.status.needsLimit') : t(`offers.status.${status}`),
      tone: isBest ? 'best' : raiseTo !== null ? 'limit' : status === 'waiting' ? 'waiting' : 'out',
      rows: (isBest ? s.history.slice(-1) : s.history).map((m) => moveRow(m, t)),
      raiseTo,
    };
  });
  // Frame 28: the sellers still talking on top, the best offer under them.
  cards.sort((a, b) => Number(a.tone === 'best') - Number(b.tone === 'best'));
  return {
    title: bought ? t('offers.title.bought', { seller: bought.seller.name }) : talking === 1 ? t('offers.title.one') : t('offers.title.many', { n: talking }),
    subtitle: t('offers.subtitle', { item: n.item[lang], limit: formatMoney(n.limit) }),
    cards,
    note: t('offers.note', { limit: formatMoney(n.limit) }),
    accept:
      best && !n.stopped && !bought
        ? {
            label: t('offers.accept', { amount: formatMoney(best.amount) }),
            sellerId: best.seller.id,
            seller: best.seller.name,
            amount: best.amount,
            amountText: formatMoney(best.amount),
          }
        : null,
  };
}
