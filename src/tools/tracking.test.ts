import { parseRequestSync } from '@/agent/parseRequest';
import { sim, type World } from '@/sim';
import { findOptions } from './search';
import { Watchlist, trackTool, watchlist } from './tracking';

const now = new Date('2026-12-07T10:00:00+03:00');
const ctx = { task: parseRequestSync('Watch hotel prices in Antalya', { requestLanguage: 'en', now, id: 't' }).task, lang: 'en' as const };

const world = (prices: number[], rooms = [2, 2]): World => ({
  ...sim.reset(1),
  hotels: [
    { id: 'h1', name: 'Kervan', city: 'Antalya', pricePerNight: prices[0], seaView: true, freeCancel: true, roomsLeft: rooms[0] },
    { id: 'h2', name: 'Sealife', city: 'Antalya', pricePerNight: prices[1], seaView: true, freeCancel: false, roomsLeft: rooms[1] },
  ],
});

describe('tracking tool (BM-052)', () => {
  beforeEach(() => watchlist.clear());

  it('notes price drops and rises in % and marks the lowest price seen', () => {
    const list = new Watchlist();
    list.watch(findOptions(world([3000, 2500]), 'hotel'), '2026-12-07T07:00:00.000Z');
    const changes = list.check(world([2700, 2600]), '2026-12-08T07:00:00.000Z');
    expect(changes.map((c) => [c.name, c.direction, c.changePct, c.lowest])).toEqual([
      ['Kervan', 'down', -10, true],
      ['Sealife', 'up', 4, false],
    ]);
    expect(list.list()[0]).toMatchObject({ first: 3000, lowest: 2700 });
    expect(list.list()[0].history).toHaveLength(2);
  });

  it('notices sold out and back in stock', () => {
    const list = new Watchlist();
    list.watch(findOptions(world([3000, 2500]), 'hotel'), 'a');
    expect(list.check(world([3000, 2500], [0, 2]), 'b')[0]).toMatchObject({ soldOut: true, backInStock: false, direction: 'same' });
    expect(list.check(world([3000, 2500], [1, 2]), 'c')[0]).toMatchObject({ soldOut: false, backInStock: true });
  });

  it('watching again keeps the history', () => {
    const list = new Watchlist();
    const opts = findOptions(world([3000, 2500]), 'hotel');
    list.watch(opts, 'a');
    list.check(world([2900, 2500]), 'b');
    list.watch(opts, 'c');
    expect(list.list()[0].history.map((p) => p.price)).toEqual([3000, 2900]);
    list.unwatch('h1');
    expect(list.list().map((w) => w.id)).toEqual(['h2']);
  });

  it("as the track step: watches the previous step's options and returns the changes", async () => {
    const before = world([3000, 2500]);
    await trackTool.run({ previous: findOptions(before, 'hotel'), world: before }, ctx);
    const res = await trackTool.run({ world: world([2400, 2500]) }, ctx);
    expect(res.ok && res.data.find((c) => c.id === 'h1')).toMatchObject({ before: 3000, after: 2400, changePct: -20 });
  });
});
