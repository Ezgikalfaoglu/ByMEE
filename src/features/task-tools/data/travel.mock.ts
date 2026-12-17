/**
 * Trip plan for 26 Travel plan (BM-053), Eda.
 *
 * - The sample trip is Elif's Antalya weekend on Figma frame 26: Fri 12 – Mon 15 June 2026, 3 nights,
 *   2 adults, budget ₺12.000 for the hotel and what is booked on the spot. Synthetic data. Times are
 *   ISO in UTC (the scenario rule); the screen shows Istanbul time.
 * - Items with a price add up to the total; booked items are marked done.
 * - "Add to calendar" checks every item against the calendar (BM-052 calendar tool) and proposes ONE
 *   calendar_add with all entries to the executor: allowed → added; needs approval → 36. A clashing
 *   item is never added; the screen names it instead. Nothing is written without the executor.
 */

import { propose } from '@/execution';
import type { ProposedAction } from '@/execution/types';
import { registerRequest, runAfterApproval } from '@/features/authority/data/actions.mock';
import { runApproved } from '@/live/google';
import { ensureGoogleStatus } from '@/live/useGoogle';
import { currentLiveSession } from '@/model';
import { liveErrorText } from './inbox.mock';
import { clone, nowIso, run, ServiceError, type Result } from '@/services';
import { sim, type CalendarEvent } from '@/sim';
import { fromLocal, proposeCalendarAdd, type CalendarEntry } from '@/tools/calendar';
import { AGENT_FOR } from '@/tools/agents';
import type { Id, IsoDateTime, Lang, Money } from '@/types/common';
import type { TaskDefinition } from '@/types/taskDefinition';
import { formatMoney } from '@/utils/formatMoney';

type Bilingual = Record<Lang, string>;

export type TripItem = {
  id: Id;
  start: IsoDateTime;
  end: IsoDateTime;
  title: Bilingual;
  detail: Bilingual;
  /** Booked already (flight, transfer…): marked done on the timeline. */
  booked: boolean;
  /** What it costs for the whole group; not set = no cost in this trip's budget. */
  cost?: Money;
};

export type Trip = {
  id: Id;
  place: string;
  /** Istanbul calendar days, first to last. */
  days: string[];
  nights: number;
  adults: number;
  budget: Money;
  items: TripItem[];
};

export const DEMO_TRIP_ID = 'demo';

const B = (en: string, tr: string): Bilingual => ({ en, tr });
const at = (day: string, from: string, to: string) => ({ start: fromLocal(day, from), end: fromLocal(day, to) });

/** Elif's Antalya weekend (frames 21, 24, 25, 26). */
export function demoTrip(id: Id = DEMO_TRIP_ID): Trip {
  return {
    id,
    place: 'Antalya',
    days: ['2026-06-12', '2026-06-13', '2026-06-14', '2026-06-15'],
    nights: 3,
    adults: 2,
    budget: 12000,
    items: [
      { id: 'i1', ...at('2026-06-12', '08:40', '10:00'), title: B('Flight TK 2412', 'Uçuş TK 2412'), detail: B('Ankara ESB → Antalya AYT · seat 14A', 'Ankara ESB → Antalya AYT · koltuk 14A'), booked: true },
      { id: 'i2', ...at('2026-06-12', '10:30', '11:15'), title: B('Airport transfer', 'Havalimanı transferi'), detail: B('Booked · ₺450', 'Ayrıldı · ₺450'), booked: true, cost: 450 },
      { id: 'i3', ...at('2026-06-12', '14:00', '14:30'), title: B('Check in', 'Otele giriş'), detail: B('Lara Kervan Otel · sea view', 'Lara Kervan Otel · deniz manzarası'), booked: false, cost: 8450 },
      { id: 'i4', ...at('2026-06-12', '19:30', '21:30'), title: B('Dinner', 'Akşam yemeği'), detail: B('Table for 2 at 7 Mehmet', '7 Mehmet’te 2 kişilik masa'), booked: false },
      { id: 'i5', ...at('2026-06-13', '10:00', '13:00'), title: B('Beach', 'Plaj'), detail: B('Lara beach · 2 min from the hotel', 'Lara plajı · otele 2 dk'), booked: false },
      { id: 'i6', ...at('2026-06-13', '15:30', '17:30'), title: B('Antalya Museum', 'Antalya Müzesi'), detail: B('2 tickets · ₺540', '2 bilet · ₺540'), booked: false, cost: 540 },
      { id: 'i7', ...at('2026-06-13', '20:00', '22:00'), title: B('Old town walk', 'Kaleiçi yürüyüşü'), detail: B('Kaleiçi and the harbour', 'Kaleiçi ve liman'), booked: false },
      { id: 'i8', ...at('2026-06-14', '09:30', '16:00'), title: B('Boat trip', 'Tekne turu'), detail: B('Kemer coast · ₺900 for 2', 'Kemer kıyısı · 2 kişi ₺900'), booked: false, cost: 900 },
      { id: 'i9', ...at('2026-06-15', '11:00', '11:30'), title: B('Check out', 'Otelden çıkış'), detail: B('Lara Kervan Otel', 'Lara Kervan Otel'), booked: false },
      { id: 'i10', ...at('2026-06-15', '13:00', '13:45'), title: B('Airport transfer', 'Havalimanı transferi'), detail: B('Booked · ₺450', 'Ayrıldı · ₺450'), booked: true, cost: 450 },
      { id: 'i11', ...at('2026-06-15', '15:20', '16:30'), title: B('Flight TK 2415', 'Uçuş TK 2415'), detail: B('Antalya AYT → Ankara ESB · seat 14A', 'Antalya AYT → Ankara ESB · koltuk 14A'), booked: true },
    ],
  };
}

export const tripTotal = (trip: Trip): Money => trip.items.reduce((sum, i) => sum + (i.cost ?? 0), 0);

const trips = new Map<Id, Trip>();
const added = new Set<Id>();

export function setTrip(trip: Trip) {
  trips.set(trip.id, clone(trip));
}

export function resetTravelMock() {
  trips.clear();
  added.clear();
}

/** Unknown ids answer with the sample trip, so the screen can be opened on its own. */
export function readTrip(id: Id): Trip {
  return clone(trips.get(id) ?? demoTrip(id));
}

export function getTrip(id: Id): Promise<Result<Trip>> {
  return run('tasks', () => readTrip(id));
}

const L = (lang: Lang, en: string, tr: string) => (lang === 'tr' ? tr : en);

export function tripTask(trip: Trip, lang: Lang): TaskDefinition {
  return {
    id: trip.id,
    title: L(lang, `${trip.place} trip`, `${trip.place} gezisi`),
    goal: L(lang, `Plan the ${trip.place} trip`, `${trip.place} gezisini planla`),
    hardConstraints: [{ id: 'hc-budget', field: 'total_price', operator: 'lte', value: trip.budget, label: L(lang, `Up to ${formatMoney(trip.budget)}`, `En fazla ${formatMoney(trip.budget)}`) }],
    softPreferences: [],
    allowedActions: ['search', 'compare', 'book', 'calendar_add'],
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

export type CalendarOutcome = {
  kind: 'added' | 'approve' | 'blocked' | 'nothing';
  actionId: Id | null;
  /** Entries in the proposal. */
  count: number;
  /** Items that clash with the calendar: never added. */
  clashes: Array<{ item: TripItem; with: CalendarEvent[] }>;
  reason?: string;
};

/**
 * "Add to calendar": one calendar_add with every item that does not clash. Same trip, same action id,
 * so pressing twice never adds twice.
 */
export async function addTripToCalendar(tripId: Id, lang: Lang, calendar: CalendarEvent[] = sim.world().calendar): Promise<Result<CalendarOutcome>> {
  const trip = readTrip(tripId);
  const task = tripTask(trip, lang);
  const ctx = { task, lang };
  const entries: CalendarEntry[] = [];
  const clashes: CalendarOutcome['clashes'] = [];
  for (const item of trip.items) {
    const entry: CalendarEntry = { title: item.title[lang], start: item.start, end: item.end, notes: item.detail[lang] };
    const plan = proposeCalendarAdd(entry, ctx, calendar);
    if (plan.ok) entries.push(entry);
    else if (plan.reason === 'clash') clashes.push({ item, with: plan.clashes });
  }
  const id = `cal-${trip.id}-trip`;
  if (!entries.length) return { data: { kind: 'nothing', actionId: null, count: 0, clashes }, simulated: true };

  const action: ProposedAction = {
    id,
    taskId: task.id,
    type: 'calendar_add',
    title: L(lang, `${entries.length} trip events to the calendar`, `${entries.length} gezi etkinliği takvime`),
    data: [],
    payload: { entries, simulated: true },
    proposedBy: AGENT_FOR.calendar_add,
  };
  // Live with Google connected: the events really go into the connected Google Calendar, after the executor.
  const live = currentLiveSession() ? (await ensureGoogleStatus().catch(() => null))?.connected === true : false;
  if (live) action.payload = { ...action.payload, simulated: false };
  const { data: decision } = await propose(action);
  if (decision.result === 'needs_approval') {
    if (live)
      runAfterApproval(id, async () => {
        try {
          await runApproved(id);
          added.add(trip.id);
        } catch (error) {
          throw new ServiceError(liveErrorText(error, lang), 'execution');
        }
      });
    registerRequest(
      {
        id,
        taskId: task.id,
        taskTitle: task.title,
        step: { index: 5, total: 5 },
        kind: 'add',
        summary: action.title,
        what: entries.map((e) => e.title).join(', '),
        to: L(lang, 'Your calendar', 'Takvimin'),
        file: null,
        lastCheckAt: nowIso(),
        lastCheckNote: L(lang, 'no clash with your calendar', 'takviminle çakışma yok'),
        lastCheckOk: clashes.length === 0,
        status: 'proposed',
      },
      action,
    );
    return { data: { kind: 'approve', actionId: id, count: entries.length, clashes }, simulated: true };
  }
  if (decision.result === 'blocked') return { data: { kind: 'blocked', actionId: id, count: entries.length, clashes, reason: decision.reason }, simulated: true };
  if (live) {
    try {
      await runApproved(id);
    } catch (error) {
      return { data: { kind: 'blocked', actionId: id, count: entries.length, clashes, reason: liveErrorText(error, lang) }, simulated: false };
    }
  }
  added.add(trip.id);
  return { data: { kind: 'added', actionId: id, count: entries.length, clashes }, simulated: !live };
}

export const isTripInCalendar = (tripId: Id) => added.has(tripId);
