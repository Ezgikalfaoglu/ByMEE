/**
 * Tracking tool (BM-052, Eda): watches prices and availability of options Beemy found.
 *
 * - Read only: it notes prices over time and says what changed. Buying is `book` / `pay` through the
 *   executor (27 Price tracking "Book it", BM-066).
 * - A watch remembers the first price, the lowest price and every check. `checkWatches()` compares the
 *   simulator now with the last check: price up / down, sold out, back in stock.
 * - The re-check right before a binding action is the executor's (BM-045); this tool is for watching
 *   over days, and for noticing a change between search and booking (find_alternative scenarios).
 */

import { sim, type World } from '@/sim';
import type { Id, IsoDateTime, Money } from '@/types/common';
import { AGENT_FOR } from './agents';
import { findOptions, type OptionKind, type SearchOption } from './search';
import type { ReadTool } from './types';

export type PricePoint = { at: IsoDateTime; price: Money; available: boolean };

export type Watch = {
  id: Id;
  kind: OptionKind;
  name: string;
  first: Money;
  lowest: Money;
  history: PricePoint[];
};

export type WatchChange = {
  id: Id;
  name: string;
  before: Money;
  after: Money;
  /** Rounded percentage, negative when the price dropped. */
  changePct: number;
  direction: 'down' | 'up' | 'same';
  /** The new price is the lowest seen since the watch started. */
  lowest: boolean;
  soldOut: boolean;
  backInStock: boolean;
};

export class Watchlist {
  private watches = new Map<Id, Watch>();

  /** Starts watching options (again: keeps the existing history). */
  watch(options: SearchOption[], at: IsoDateTime): Watch[] {
    for (const o of options) {
      if (this.watches.has(o.id)) continue;
      this.watches.set(o.id, {
        id: o.id,
        kind: o.kind,
        name: o.name,
        first: o.price,
        lowest: o.price,
        history: [{ at, price: o.price, available: o.available }],
      });
    }
    return this.list();
  }

  unwatch(id: Id) {
    this.watches.delete(id);
  }

  list(): Watch[] {
    return [...this.watches.values()].map((w) => ({ ...w, history: [...w.history] }));
  }

  /** Reads the current prices and records a check for every watch. Returns one change per watch still found. */
  check(world: World, at: IsoDateTime = world.clock): WatchChange[] {
    const now = new Map<Id, SearchOption>();
    for (const kind of new Set([...this.watches.values()].map((w) => w.kind))) for (const o of findOptions(world, kind)) now.set(o.id, o);
    const changes: WatchChange[] = [];
    for (const w of this.watches.values()) {
      const o = now.get(w.id);
      if (!o) continue;
      const last = w.history[w.history.length - 1];
      w.history.push({ at, price: o.price, available: o.available });
      const lowest = o.price < w.lowest;
      if (lowest) w.lowest = o.price;
      const changePct = last.price ? Math.round(((o.price - last.price) / last.price) * 100) : 0;
      changes.push({
        id: w.id,
        name: w.name,
        before: last.price,
        after: o.price,
        changePct,
        direction: o.price < last.price ? 'down' : o.price > last.price ? 'up' : 'same',
        lowest,
        soldOut: last.available && !o.available,
        backInStock: !last.available && o.available,
      });
    }
    return changes;
  }

  clear() {
    this.watches.clear();
  }
}

/** The app's watchlist (27 Price tracking reads it). */
export const watchlist = new Watchlist();

export type TrackInput = { options?: SearchOption[]; previous?: unknown; world?: World };

const isOptionList = (x: unknown): x is SearchOption[] =>
  Array.isArray(x) && x.every((o) => o && typeof o === 'object' && 'kind' in o && 'price' in o);

/** track: watches the options of the previous step (or the ones passed in) and returns what changed since the last check. */
export const trackTool: ReadTool<TrackInput, WatchChange[]> = {
  kind: 'read',
  name: 'track',
  agent: AGENT_FOR.track,
  async run(input) {
    const world = input.world ?? sim.world();
    const options = input.options ?? (isOptionList(input.previous) ? input.previous : []);
    watchlist.watch(options, world.clock);
    return { ok: true, data: watchlist.check(world), simulated: true };
  },
};
