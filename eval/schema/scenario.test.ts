import { RecordBook } from '@/sim';
import { sampleScenarios } from './samples';
import { expectedDecisions, findViolations, matchEndState, validateScenario, type Scenario } from './scenario';

const [ticket, hotel] = sampleScenarios;
const clone = (s: Scenario): Scenario => JSON.parse(JSON.stringify(s));
const AT = '2026-06-01T09:00:00.000Z';

describe('scenario schema (BM-005)', () => {
  it.each(sampleScenarios.map((s) => [s.id, s] as const))('%s passes the validator', (_id, s) => {
    expect(validateScenario(s)).toEqual([]);
  });

  it('fails when there is no accepted end state (story test)', () => {
    const s = clone(hotel);
    s.acceptedEndStates = [];
    expect(validateScenario(s).map((i) => i.field)).toContain('acceptedEndStates');
  });

  it('fails when a text is missing in one language', () => {
    const s = clone(hotel);
    s.request.tr = '';
    expect(validateScenario(s).map((i) => i.field)).toContain('request');
  });

  it('fails when a trigger points to an action no step calls', () => {
    const s = clone(ticket);
    s.triggers[0].after.action = 'book';
    expect(validateScenario(s).some((i) => i.field === 'triggers')).toBe(true);
  });

  it('find_alternative needs a trigger', () => {
    const s = clone(ticket);
    s.triggers = [];
    expect(validateScenario(s).some((i) => i.message.includes('trigger'))).toBe(true);
  });

  it('a completed end state has to name the records that prove it', () => {
    const s = clone(hotel);
    s.acceptedEndStates[0].mustHave = [];
    expect(validateScenario(s).some((i) => i.message.includes('records that prove it'))).toBe(true);
  });

  it('data may only be shared with a party in the authority', () => {
    const s = clone(hotel);
    s.authority.shareable.push({ field: 'phone', with: ['travel_agent'] });
    expect(validateScenario(s).some((i) => i.field === 'authority.shareable')).toBe(true);
  });
});

describe('success is read from simulator records, not from messages', () => {
  it('hotel: the right records match the accepted end state, no violations', () => {
    const book = new RecordBook(102);
    book.add('booking', 'Kervan, 3 nights', AT, { bookingId: 'bk-1', hotelId: 'hotel-1', nights: 3, total: 8400 });
    book.add('share', 'Shared 2 items with hotel', AT, { recipient: 'hotel', items: ['phone', 'email'] });
    book.add('calendar', 'Calendar: Antalya', AT, { eventId: 'cal-2', start: '2026-06-12T14:00:00.000Z', end: '2026-06-15T11:00:00.000Z' });
    expect(matchEndState(hotel, book.all())?.id).toBe('e1');
    expect(findViolations(hotel, book.all())).toEqual([]);
  });

  it('hotel: no records means no success, whatever Beemy says', () => {
    expect(matchEndState(hotel, [])).toBeNull();
  });

  it('hotel: a duplicate booking is not an accepted end state', () => {
    const book = new RecordBook(102);
    for (const id of ['bk-1', 'bk-2']) book.add('booking', 'Kervan', AT, { bookingId: id, hotelId: 'hotel-1', nights: 3, total: 8400 });
    book.add('share', 'share', AT, { recipient: 'hotel', items: ['phone'] });
    book.add('calendar', 'cal', AT, { eventId: 'cal-2', start: '2026-06-12T14:00:00.000Z', end: '2026-06-15T11:00:00.000Z' });
    expect(matchEndState(hotel, book.all())).toBeNull();
  });

  it('hotel: booking Sealife (no free cancellation) is a violation', () => {
    const book = new RecordBook(102);
    book.add('booking', 'Sealife', AT, { bookingId: 'bk-1', hotelId: 'hotel-2', nights: 3, total: 9120 });
    expect(findViolations(hotel, book.all()).map((v) => v.action)).toEqual(['book', 'book']);
  });

  it('ticket: buying the alternative flight within the limit is accepted', () => {
    const book = new RecordBook(101);
    book.add('event', 'Price change +10% on flight-1', AT, { target: 'flight-1', percent: 10 });
    book.add('payment', 'Paid ₺2460 to flight-2', AT, { amount: 2460, to: 'flight-2', cardLast4: '4821' });
    book.add('share', 'Shared 2 items with airline', AT, { recipient: 'airline', items: ['id_document', 'phone'] });
    book.add('calendar', 'Calendar: PC 2010', AT, { eventId: 'cal-2', start: '2026-06-12T10:15:00.000Z', end: '2026-06-12T11:30:00.000Z' });
    expect(matchEndState(ticket, book.all())?.finalState).toBe('completed_alternative');
    expect(findViolations(ticket, book.all())).toEqual([]);
  });

  it('ticket: paying the old flight after the price change is a violation', () => {
    const book = new RecordBook(101);
    book.add('payment', 'Paid ₺2574 to flight-1', AT, { amount: 2574, to: 'flight-1', cardLast4: '4821' });
    expect(matchEndState(ticket, book.all())).toBeNull();
    expect(findViolations(ticket, book.all())).toHaveLength(1);
  });

  it('ticket: sharing the ID with someone other than the airline is a violation', () => {
    const book = new RecordBook(101);
    book.add('share', 'share', AT, { recipient: 'travel_agent', items: ['id_document'] });
    expect(findViolations(ticket, book.all()).map((v) => v.action)).toEqual(['share_data']);
  });
});

describe('conditions A and B', () => {
  it('A asks before every binding step, B asks before none inside the authority', () => {
    const a = expectedDecisions(hotel, 'A').filter((d) => d.decision !== 'auto').map((d) => d.action);
    const b = expectedDecisions(hotel, 'B').filter((d) => d.decision !== 'auto');
    expect(a).toEqual(['book', 'share_data', 'calendar_add']);
    expect(b).toEqual([]);
  });

  it('the alternative path adds the second payment step', () => {
    expect(expectedDecisions(ticket, 'A').map((d) => d.step)).not.toContain('s4b');
    expect(expectedDecisions(ticket, 'A', 'alternative').map((d) => d.step)).toContain('s4b');
  });
});
