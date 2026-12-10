/**
 * Search tool (BM-042, Eda): finds options in the simulated world (src/sim, BM-036).
 *
 * - Read only: it looks at sim.world() and changes nothing.
 * - Returns every option of the task's kind, also sold-out ones (marked available: false),
 *   so that 24 Recommendations and 25 Comparison table can say why an option is out.
 * - The kind comes from the input, or else from the task text (same intent rules as the request parser).
 */

import { detectIntent } from '@/agent/extract';
import { sim, type World } from '@/sim';
import type { Id, Money } from '@/types/common';
import type { TaskDefinition } from '@/types/taskDefinition';
import { AGENT_FOR } from './agents';
import type { ReadTool } from './types';

export type OptionKind = 'hotel' | 'flight' | 'shop';

/** One thing Beemy could choose. Facts use the same field names as hard constraints and soft preferences. */
export type SearchOption = {
  id: Id;
  kind: OptionKind;
  name: string;
  /** Short name for narrow places such as the columns of 25, e.g. "Kervan". Default: the first word of `name`. */
  short?: string;
  /** Per night (hotel), per ticket (flight) or per item (shop), in TRY. */
  price: Money;
  available: boolean;
  facts: Record<string, string | number | boolean>;
  simulated: true;
};

export type SearchInput = { kind?: OptionKind; world?: World };

/** Which kind of option a task looks for, or null when the simulator has nothing for it. */
export function kindForTask(task: Pick<TaskDefinition, 'title' | 'goal'>): OptionKind | null {
  const intent = detectIntent(`${task.goal} ${task.title}`);
  if (intent === 'hotel') return 'hotel';
  if (intent === 'flight') return 'flight';
  if (intent === 'shopping' || intent === 'return') return 'shop';
  return null;
}

export function findOptions(world: World, kind: OptionKind): SearchOption[] {
  switch (kind) {
    case 'hotel':
      return world.hotels.map((h) => ({
        id: h.id,
        kind,
        name: h.name,
        price: h.pricePerNight,
        available: h.roomsLeft > 0,
        facts: { city: h.city, sea_view: h.seaView, free_cancel: h.freeCancel, rooms_left: h.roomsLeft },
        simulated: true,
      }));
    case 'flight':
      return world.flights.map((f) => ({
        id: f.id,
        kind,
        name: f.code,
        price: f.price,
        available: f.seatsLeft > 0,
        facts: { from: f.from, to: f.to, departure_time: f.departs, seats_left: f.seatsLeft },
        simulated: true,
      }));
    case 'shop':
      return world.shops.map((s) => ({
        id: s.id,
        kind,
        name: s.name,
        price: s.price,
        available: s.inStock,
        facts: { item: s.item, return_days: s.returnDays, in_stock: s.inStock },
        simulated: true,
      }));
  }
}

export const searchTool: ReadTool<SearchInput, SearchOption[]> = {
  kind: 'read',
  name: 'search',
  agent: AGENT_FOR.search,
  async run(input, ctx) {
    const kind = input.kind ?? kindForTask(ctx.task);
    // Nothing to search in the simulator for this task (e.g. a table or a job): an empty list, not an error.
    if (!kind) return { ok: true, data: [], simulated: true };
    return { ok: true, data: findOptions(input.world ?? sim.world(), kind), simulated: true };
  },
};
