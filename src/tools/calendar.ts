/**
 * Calendar tool (BM-052, Eda): finds free times, spots clashes and prepares calendar entries.
 *
 * - Times are ISO in UTC (the scenario rule, review-log 3a). Working hours and "which day" are counted
 *   in Istanbul time (UTC+3 all year: Türkiye has no daylight saving time).
 * - Read only. `proposeCalendarAdd()` only builds the calendar_add proposal; the executor decides and
 *   runs it in the simulator. A time that clashes with the calendar is never proposed (TAS-01, YAZ-02).
 * Feeds 26 Travel plan (BM-053, "Add to calendar") and the messaging / calendar scenarios (YAZ).
 */

import type { ProposedAction } from '@/execution/types';
import { sim, type CalendarEvent } from '@/sim';
import type { IsoDateTime } from '@/types/common';
import { AGENT_FOR } from './agents';
import type { ReadTool, ToolContext } from './types';

export const ISTANBUL_OFFSET_MS = 3 * 60 * 60 * 1000;
const MINUTE = 60 * 1000;

/** The Istanbul calendar day of an ISO time, e.g. "2026-12-12". */
export function dayKey(iso: IsoDateTime): string {
  return new Date(Date.parse(iso) + ISTANBUL_OFFSET_MS).toISOString().slice(0, 10);
}

/** Istanbul clock time "HH:MM" of an ISO time. */
export function localTime(iso: IsoDateTime): string {
  return new Date(Date.parse(iso) + ISTANBUL_OFFSET_MS).toISOString().slice(11, 16);
}

/** ISO (UTC) of an Istanbul date and clock time, e.g. ("2026-12-12", "14:00") → "2026-12-12T11:00:00.000Z". */
export function fromLocal(day: string, time: string): IsoDateTime {
  return new Date(Date.parse(`${day}T${time}:00.000Z`) - ISTANBUL_OFFSET_MS).toISOString();
}

export type Slot = { start: IsoDateTime; end: IsoDateTime };

const overlap = (aStart: number, aEnd: number, bStart: number, bEnd: number) => aStart < bEnd && bStart < aEnd;

/** Calendar entries that overlap [start, end). Touching ends (10:00–11:00 and 11:00–12:00) do not clash. */
export function clashes(events: Pick<CalendarEvent, 'start' | 'end'>[], start: IsoDateTime, end: IsoDateTime) {
  const s = Date.parse(start);
  const e = Date.parse(end);
  return events.filter((ev) => overlap(s, e, Date.parse(ev.start), Date.parse(ev.end)));
}

export type FreeSlotOptions = {
  /** First moment to look at (ISO). Earlier times are never offered. */
  from: IsoDateTime;
  /** Last moment a slot may end (ISO). */
  to: IsoDateTime;
  minutes: number;
  /** Istanbul working hours, "HH:MM". Default 09:00–18:00. */
  dayStart?: string;
  dayEnd?: string;
  /** Slots start on this grid, in minutes. Default 30. */
  step?: number;
  /** Also free in these calendars (the other person's busy times), e.g. for a meeting with Ayşe. */
  alsoBusy?: Pick<CalendarEvent, 'start' | 'end'>[];
  /** At most this many slots. */
  limit?: number;
};

/** Free slots of `minutes` inside working hours, earliest first, that clash with nothing. */
export function freeSlots(events: Pick<CalendarEvent, 'start' | 'end'>[], opts: FreeSlotOptions): Slot[] {
  const step = (opts.step ?? 30) * MINUTE;
  const length = opts.minutes * MINUTE;
  const busy = [...events, ...(opts.alsoBusy ?? [])].map((e) => [Date.parse(e.start), Date.parse(e.end)] as const);
  const from = Date.parse(opts.from);
  const to = Date.parse(opts.to);
  const slots: Slot[] = [];
  for (let day = dayKey(opts.from); Date.parse(fromLocal(day, '00:00')) < to; day = nextDay(day)) {
    const open = Date.parse(fromLocal(day, opts.dayStart ?? '09:00'));
    const close = Date.parse(fromLocal(day, opts.dayEnd ?? '18:00'));
    for (let s = open; s + length <= close; s += step) {
      if (s < from || s + length > to) continue;
      if (busy.some(([bs, be]) => overlap(s, s + length, bs, be))) continue;
      slots.push({ start: new Date(s).toISOString(), end: new Date(s + length).toISOString() });
      if (opts.limit && slots.length >= opts.limit) return slots;
    }
  }
  return slots;
}

function nextDay(day: string): string {
  return new Date(Date.parse(`${day}T00:00:00.000Z`) + 24 * 60 * MINUTE).toISOString().slice(0, 10);
}

export type CalendarEntry = { title: string; start: IsoDateTime; end: IsoDateTime; location?: string; notes?: string };

export type CalendarAddPlan =
  | { ok: true; action: ProposedAction }
  | { ok: false; reason: 'clash'; clashes: CalendarEvent[] }
  | { ok: false; reason: 'invalid'; clashes: [] };

/**
 * One calendar entry as a calendar_add proposal. A clash with the calendar is not proposed: the caller
 * has to pick another time (or ask). The id is the same for the same entry, so adding twice is one action.
 */
export function proposeCalendarAdd(entry: CalendarEntry, ctx: ToolContext, calendar: CalendarEvent[] = sim.world().calendar): CalendarAddPlan {
  if (!(Date.parse(entry.end) > Date.parse(entry.start))) return { ok: false, reason: 'invalid', clashes: [] };
  const found = clashes(calendar, entry.start, entry.end) as CalendarEvent[];
  if (found.length) return { ok: false, reason: 'clash', clashes: found };
  const key = `${entry.start}-${entry.title}`.replace(/[^A-Za-z0-9]+/g, '-').toLowerCase();
  return {
    ok: true,
    action: {
      id: `cal-${ctx.task.id}-${key}`,
      taskId: ctx.task.id,
      type: 'calendar_add',
      title: `${entry.title} · ${dayKey(entry.start)} ${localTime(entry.start)}`,
      data: [],
      payload: { ...entry, simulated: true },
      proposedBy: AGENT_FOR.calendar_add,
    },
  };
}

// ---------------------------------------------------------------------------
// Read tool
// ---------------------------------------------------------------------------

export type CalendarInput = Partial<FreeSlotOptions> & { minutes?: number; events?: CalendarEvent[] };

/** search with source 'calendar': free slots in the simulator calendar (default: 60 minutes in the next 7 days). */
export const calendarTool: ReadTool<CalendarInput, Slot[]> = {
  kind: 'read',
  name: 'search',
  agent: AGENT_FOR.calendar_add,
  async run(input) {
    const world = sim.world();
    const from = input.from ?? world.clock;
    const to = input.to ?? new Date(Date.parse(from) + 7 * 24 * 60 * MINUTE).toISOString();
    const slots = freeSlots(input.events ?? world.calendar, { ...input, from, to, minutes: input.minutes ?? 60 });
    return { ok: true, data: slots, simulated: true };
  },
};
