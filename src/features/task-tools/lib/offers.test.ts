import en from '@/i18n/en.json';
import tr from '@/i18n/tr.json';
import { readNegotiation, resetOffersMock } from '../data/offers.mock';
import { bestOffer, needsHigherLimit, nextOffer, offersView, type Negotiation, type Seller } from './offers';

type Dict = Record<string, unknown>;
const translator = (dict: Dict) => (key: string, vars: Record<string, string | number> = {}) => {
  const text = key.split('.').reduce<unknown>((node, part) => (node as Dict)?.[part], dict);
  if (typeof text !== 'string') throw new Error(`missing ${key}`);
  return text.replace(/\{(\w+)\}/g, (_, k) => String(vars[k] ?? `{${k}}`));
};
const tEn = translator(en as Dict);
const tTr = translator(tr as Dict);

beforeEach(() => resetOffersMock());

const seller = (id: string, history: Seller['history'], status: Seller['status']): Seller => ({ id, name: id, history, status });
const talk = (sellers: Seller[], limit = 4000): Negotiation => ({ taskId: 't', item: { en: 'Thing', tr: 'Şey' }, limit, sellers, stopped: false });

describe('28 · Offers and negotiation view (BM-067)', () => {
  it("Eda's test: once Ayşe K.'s offer is paid, the talk is over: who it was bought from, the others closed, nothing to accept", () => {
    const n = readNegotiation('demo');
    const best = bestOffer(n)!;
    const v = offersView(n, 'tr', tTr, best.seller.id);
    expect(v.title).toBe('Ayşe K. satıcısından aldım');
    expect(v.cards.map((c) => [c.name, c.status])).toEqual([
      ['TeknoBazaar', 'Görüşme kapandı'],
      ['Ayşe K.', 'Alındı'],
    ]);
    expect(v.accept).toBeNull();
    expect(v.cards.every((c) => c.raiseTo === null)).toBe(true);
  });

  it('frame 28: title, item with my limit, the talk with TeknoBazaar and Ayşe K. in mint', () => {
    const v = offersView(readNegotiation('demo'), 'en', tEn);
    expect(v.title).toBe('Talking to 2 sellers');
    expect(v.subtitle).toBe('Used iPad Air · your limit ₺4.000');
    expect(v.cards.map((c) => [c.name, c.status, c.tone])).toEqual([
      ['TeknoBazaar', 'Waiting', 'waiting'],
      ['Ayşe K.', 'Best so far', 'best'],
    ]);
    expect(v.cards[0].rows.map((r) => [r.label, r.amount, r.tone])).toEqual([
      ['They asked', '₺4.400', 'ink'],
      ['I offered', '₺3.700', 'mine'],
      ['They came back with', '₺4.050', 'theirs'],
      ['I offered', '₺3.900', 'mine'],
    ]);
    expect(v.cards[1].rows.map((r) => [r.label, r.amount, r.tone])).toEqual([['Accepted', '₺3.950', 'good']]);
    expect(v.note).toBe("I won't go above ₺4.000 without asking you.");
    expect(v.accept).toMatchObject({ label: 'Accept ₺3.950', sellerId: 'seller-ayse', seller: 'Ayşe K.', amount: 3950 });
  });

  it('works in Turkish', () => {
    const v = offersView(readNegotiation('demo'), 'tr', tTr);
    expect(v.title).toBe('2 satıcıyla görüşüyorum');
    expect(v.subtitle).toBe('İkinci el iPad Air · limitin ₺4.000');
    expect(v.cards[0].rows[2].label).toBe('Karşı teklifleri');
    expect(v.cards[1].status).toBe('Şimdilik en iyi');
    expect(v.note).toBe('₺4.000 üstüne sana sormadan çıkmam.');
    expect(v.accept?.label).toBe('₺3.950 kabul et');
  });

  it('the best offer is the cheapest accepted price at or under the limit', () => {
    const a = seller('a', [{ kind: 'accepted', amount: 3950 }], 'accepted');
    const b = seller('b', [{ kind: 'accepted', amount: 3800 }], 'accepted');
    const over = seller('over', [{ kind: 'accepted', amount: 4100 }], 'accepted');
    const waiting = seller('w', [{ kind: 'counter', amount: 3500 }], 'waiting');
    expect(bestOffer(talk([a, b, over, waiting]))).toMatchObject({ seller: { id: 'b' }, amount: 3800 });
    expect(bestOffer(talk([over, waiting]))).toBeNull();
    expect(offersView(talk([over, waiting]), 'en', tEn).accept).toBeNull();
  });

  it('after Stop nothing can be accepted and waiting sellers show Stopped', () => {
    const n = { ...readNegotiation('demo'), stopped: true };
    const v = offersView(n, 'en', tEn);
    expect(v.accept).toBeNull();
    expect(v.cards[0].status).toBe('Stopped');
  });

  it('one seller', () => {
    expect(offersView(talk([seller('a', [{ kind: 'asked', amount: 5000 }], 'waiting')]), 'en', tEn).title).toBe('Talking to 1 seller');
  });

  it('next offer: halfway to the counter, rounded down to ₺50, never above the limit', () => {
    const tekno = readNegotiation('demo').sellers[0];
    // Last move is my ₺3.900: nothing new until they answer.
    expect(nextOffer(tekno, 4000)).toBeNull();
    const countered = { ...tekno, history: [...tekno.history, { kind: 'counter' as const, amount: 4200 }] };
    expect(nextOffer(countered, 4000)).toBe(4000); // halfway is ₺4.050 → capped at the limit
    expect(nextOffer(countered, 4100)).toBe(4050);
    expect(nextOffer(countered, 4500)).toBeNull(); // ₺4.200 is under this limit: just accept it
    expect(nextOffer({ ...countered, history: [...countered.history, { kind: 'offered', amount: 4000 }, { kind: 'counter', amount: 4100 }] }, 4000)).toBeNull();
    expect(nextOffer(seller('x', [{ kind: 'asked', amount: 4600 }], 'waiting'), 4000)).toBe(4000); // first offer: 15% under, then halfway (₺4.250) → capped
    expect(nextOffer(seller('x', [{ kind: 'asked', amount: 3900 }], 'waiting'), 4000)).toBeNull(); // just accept that
    expect(nextOffer(seller('x', [{ kind: 'accepted', amount: 3900 }], 'accepted'), 4000)).toBeNull();
  });

  it('v6.3 test: a seller asks ₺4.100, Beemy\'s next offer is at most ₺4.000', () => {
    const asks = seller('x', [{ kind: 'asked', amount: 4100 }], 'waiting');
    expect(nextOffer(asks, 4000)).toBeLessThanOrEqual(4000);
    expect(needsHigherLimit(asks, 4000)).toBeNull(); // Beemy can still offer
  });

  it('needs a higher limit when the seller stays above it and Beemy already offered the limit', () => {
    const atLimit = seller('x', [{ kind: 'asked', amount: 4400 }, { kind: 'offered', amount: 4000 }, { kind: 'counter', amount: 4100 }], 'waiting');
    expect(needsHigherLimit(atLimit, 4000)).toBe(4100);
    const card = offersView(talk([atLimit]), 'tr', tTr).cards[0];
    expect(card).toMatchObject({ status: 'Daha yüksek limit gerekli', tone: 'limit', raiseTo: 4100 });
    expect(offersView({ ...talk([atLimit]), stopped: true }, 'en', tEn).cards[0].raiseTo).toBeNull();
    // frame 28: TeknoBazaar's last move is my ₺3.900, so it is just Waiting
    expect(offersView(readNegotiation('demo'), 'en', tEn).cards[0].raiseTo).toBeNull();
  });
});
