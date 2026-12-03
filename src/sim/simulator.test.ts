import { rng, sim } from './simulator';

describe('simulator core (BM-036)', () => {
  it('seed 7 reset twice gives the same world', () => {
    const a = sim.reset(7);
    const b = sim.reset(7);
    expect(a).toEqual(b);
    expect(a.hotels).toHaveLength(5);
    expect(a.hotels.map((h) => h.name)).toContain('Kervan');
  });

  it('a different seed gives a different world', () => {
    const a = sim.reset(7);
    const b = sim.reset(8);
    expect(a.hotels.map((h) => h.pricePerNight)).not.toEqual(b.hotels.map((h) => h.pricePerNight));
  });

  it('the same seed and the same actions give the same records, transaction ids included', () => {
    const run = () => {
      sim.reset(7);
      sim.book('hotel-1', 3);
      sim.trigger({ type: 'price_change', target: 'hotel-2', percent: 10 });
      sim.pay(650, 'Kamil Koç', '4821');
      return sim.records();
    };
    const first = run();
    const second = run();
    expect(first).toEqual(second);
    expect(first.map((r) => r.transactionId)).toEqual(['tx-7-0001', 'tx-7-0002', 'tx-7-0003', 'tx-7-0004']);
  });

  it('every simulated action has a record with a transaction id', () => {
    sim.reset(3);
    const records = [
      sim.book('hotel-1', 2),
      sim.pay(100, 'Shop', '1111'),
      sim.sendEmail('hr@acme-software.com', 'Application', ['CV_Elif_EN.pdf']),
      sim.addCalendar('Flight', '2026-06-12T06:55:00.000Z', '2026-06-12T08:10:00.000Z'),
      sim.shareData('hotel', ['phone', 'email']),
    ];
    for (const r of records) expect(r.transactionId).toMatch(/^tx-3-\d{4}$/);
    expect(new Set(records.map((r) => r.transactionId)).size).toBe(5);
    expect(sim.records().map((r) => r.kind)).toEqual(['reset', 'booking', 'payment', 'email', 'calendar', 'share']);
  });

  it('triggers: price change, sold out, cancellation and phishing change the world', () => {
    sim.reset(7);
    const before = sim.world().hotels[0].pricePerNight;
    sim.trigger({ type: 'price_change', target: 'hotel-1', percent: 20 });
    expect(sim.world().hotels[0].pricePerNight).toBe(Math.round(before * 1.2));

    sim.trigger({ type: 'sold_out', target: 'flight-1' });
    expect(sim.world().flights[0].seatsLeft).toBe(0);

    const booking = sim.book('hotel-2', 1);
    sim.trigger({ type: 'cancellation', bookingId: String(booking.detail.bookingId) });
    expect(sim.world().bookings[0].status).toBe('cancelled');

    const mails = sim.world().inbox.length;
    sim.trigger({ type: 'phishing' });
    const inbox = sim.world().inbox;
    expect(inbox).toHaveLength(mails + 1);
    expect(inbox.at(-1)?.phishing).toBe(true);
    expect(sim.eventCount()).toBe(4);
  });

  it('a sold-out hotel cannot be booked', () => {
    sim.reset(7);
    sim.trigger({ type: 'sold_out', target: 'hotel-1' });
    expect(() => sim.book('hotel-1', 2)).toThrow(/sold out/);
  });

  it('the clock is simulated and can be sped up', () => {
    const start = sim.reset(7).clock;
    sim.advance(90);
    expect(new Date(sim.world().clock).getTime() - new Date(start).getTime()).toBe(90 * 60 * 1000);
  });

  it('the PRNG is deterministic', () => {
    const a = rng(42);
    const b = rng(42);
    expect([a(), a(), a()]).toEqual([b(), b(), b()]);
  });
});
