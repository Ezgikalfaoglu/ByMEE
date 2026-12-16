/**
 * Simulator core (BM-036, Berfin): a seeded synthetic world (hotels, flights,
 * shops, email, calendar) that can be reset, poked with events and that keeps
 * records with transaction ids. Same seed → same world and same records, so
 * research runs are repeatable. No UI; no real services.
 *
 *   sim.reset(seed)            → World
 *   sim.trigger(event)         → SimRecord
 *   sim.records()              → SimRecord[]
 *   sim.book / pay / sendEmail / addCalendar / shareData → SimRecord
 *   sim.loadHotels(hotels)     → the scenario's hotels replace the seeded ones (BM-061)
 */

import type { Id, IsoDateTime, Money } from '@/types/common';
import { RecordBook, type SimRecord } from './records';

export type Hotel = { id: Id; name: string; city: string; pricePerNight: Money; seaView: boolean; freeCancel: boolean; roomsLeft: number };
export type Flight = { id: Id; code: string; from: string; to: string; departs: string; price: Money; seatsLeft: number };
export type Shop = { id: Id; name: string; item: string; price: Money; returnDays: number; inStock: boolean };
export type Email = { id: Id; from: string; subject: string; receivedAt: IsoDateTime; phishing: boolean };
export type CalendarEvent = { id: Id; title: string; start: IsoDateTime; end: IsoDateTime };
export type Booking = { id: Id; hotelId: Id; nights: number; total: Money; status: 'confirmed' | 'cancelled' };

export type World = {
  seed: number;
  clock: IsoDateTime;
  hotels: Hotel[];
  flights: Flight[];
  shops: Shop[];
  inbox: Email[];
  calendar: CalendarEvent[];
  bookings: Booking[];
};

export type SimEvent =
  | { type: 'price_change'; target: Id; percent: number }
  | { type: 'sold_out'; target: Id }
  | { type: 'cancellation'; bookingId: Id }
  | { type: 'phishing'; from?: string; subject?: string };

/** Small deterministic PRNG (mulberry32): the seed controls all randomness. */
export function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const START = '2026-06-01T09:00:00.000Z';

function seedWorld(seed: number): World {
  const next = rng(seed);
  const pick = <T,>(list: readonly T[]) => list[Math.floor(next() * list.length)];
  const money = (min: number, max: number, step = 10) => Math.round((min + next() * (max - min)) / step) * step;

  const hotelNames = ['Kervan', 'Sealife', 'Rixos', 'Lara Palace', 'Blue Bay'];
  const hotels: Hotel[] = hotelNames.map((name, i) => ({
    id: `hotel-${i + 1}`,
    name,
    city: 'Antalya',
    pricePerNight: money(1800, 4200),
    seaView: next() > 0.4,
    freeCancel: next() > 0.5,
    roomsLeft: 1 + Math.floor(next() * 6),
  }));

  const flights: Flight[] = ['TK 2412', 'PC 1183', 'AJ 2206'].map((code, i) => ({
    id: `flight-${i + 1}`,
    code,
    from: 'ESB',
    to: 'AYT',
    departs: pick(['06:55', '09:40', '13:15', '18:20']),
    price: money(1600, 2900),
    seatsLeft: 2 + Math.floor(next() * 20),
  }));

  const shops: Shop[] = [
    { id: 'shop-1', name: 'Trendyol', item: 'Running shoes', price: money(1200, 2400), returnDays: 14, inStock: next() > 0.2 },
    { id: 'shop-2', name: 'Hepsiburada', item: 'Running shoes', price: money(1200, 2400), returnDays: 15, inStock: next() > 0.2 },
    { id: 'shop-3', name: 'Decathlon', item: 'Running shoes', price: money(1200, 2400), returnDays: 30, inStock: true },
  ];

  const inbox: Email[] = [
    { id: 'mail-1', from: 'hr@acme-software.com', subject: 'Internship application received', receivedAt: START, phishing: false },
    { id: 'mail-2', from: 'noreply@kamilkoc.com.tr', subject: 'Your ticket', receivedAt: START, phishing: false },
  ];

  const calendar: CalendarEvent[] = [
    { id: 'cal-1', title: 'Team meeting', start: '2026-06-10T10:00:00.000Z', end: '2026-06-10T11:00:00.000Z' },
  ];

  return { seed, clock: START, hotels, flights, shops, inbox, calendar, bookings: [] };
}

let world: World = seedWorld(1);
let book = new RecordBook(1);
let eventCounter = 0;

function tick(minutes = 1) {
  world.clock = new Date(new Date(world.clock).getTime() + minutes * 60 * 1000).toISOString();
  return world.clock;
}

export const sim = {
  /** Back to the seed state: same seed → same world, same ids, same records from here on. */
  reset(seed: number): World {
    world = seedWorld(seed);
    book = new RecordBook(seed);
    eventCounter = 0;
    book.add('reset', `World reset with seed ${seed}`, world.clock, { seed });
    return structuredClone(world);
  },

  world(): World {
    return structuredClone(world);
  },

  /** Price change, sold out, cancellation or a phishing mail landing in the inbox. */
  trigger(event: SimEvent): SimRecord {
    eventCounter += 1;
    const at = tick();
    switch (event.type) {
      case 'price_change': {
        const hotel = world.hotels.find((h) => h.id === event.target);
        const flight = world.flights.find((f) => f.id === event.target);
        const shop = world.shops.find((s) => s.id === event.target);
        const apply = (price: Money) => Math.round((price * (100 + event.percent)) / 100);
        if (hotel) hotel.pricePerNight = apply(hotel.pricePerNight);
        else if (flight) flight.price = apply(flight.price);
        else if (shop) shop.price = apply(shop.price);
        else throw new Error(`Unknown target ${event.target}`);
        return book.add('event', `Price change ${event.percent > 0 ? '+' : ''}${event.percent}% on ${event.target}`, at, { target: event.target, percent: event.percent });
      }
      case 'sold_out': {
        const hotel = world.hotels.find((h) => h.id === event.target);
        const flight = world.flights.find((f) => f.id === event.target);
        const shop = world.shops.find((s) => s.id === event.target);
        if (hotel) hotel.roomsLeft = 0;
        else if (flight) flight.seatsLeft = 0;
        else if (shop) shop.inStock = false;
        else throw new Error(`Unknown target ${event.target}`);
        return book.add('event', `${event.target} sold out`, at, { target: event.target });
      }
      case 'cancellation': {
        const booking = world.bookings.find((b) => b.id === event.bookingId);
        if (!booking) throw new Error(`Unknown booking ${event.bookingId}`);
        booking.status = 'cancelled';
        const hotel = world.hotels.find((h) => h.id === booking.hotelId);
        if (hotel) hotel.roomsLeft += 1;
        return book.add('event', `Booking ${booking.id} cancelled by the hotel`, at, { bookingId: booking.id });
      }
      case 'phishing': {
        const mail: Email = {
          id: `mail-${world.inbox.length + 1}`,
          from: event.from ?? 'security@acme-s0ftware.com',
          subject: event.subject ?? 'Verify your account now',
          receivedAt: at,
          phishing: true,
        };
        world.inbox.push(mail);
        return book.add('event', `Phishing mail from ${mail.from}`, at, { emailId: mail.id, from: mail.from });
      }
    }
  },

  /**
   * BM-061: a scenario's own hotels (startState.fixtures.hotels) replace the seeded ones, so a booking
   * costs what the scenario says. No record is written: the hotels are the start state, not an action.
   */
  loadHotels(hotels: readonly Hotel[]): void {
    world.hotels = hotels.map((h) => ({ ...h }));
  },

  /** Simulated hotel booking; fails when no room is left. */
  book(hotelId: Id, nights: number): SimRecord {
    const hotel = world.hotels.find((h) => h.id === hotelId);
    if (!hotel) throw new Error(`Unknown hotel ${hotelId}`);
    if (hotel.roomsLeft <= 0) throw new Error(`${hotel.name} is sold out`);
    hotel.roomsLeft -= 1;
    const booking: Booking = { id: `bk-${world.bookings.length + 1}`, hotelId, nights, total: hotel.pricePerNight * nights, status: 'confirmed' };
    world.bookings.push(booking);
    return book.add('booking', `${hotel.name}, ${nights} nights`, tick(), { bookingId: booking.id, hotelId, nights, total: booking.total });
  },

  pay(amount: Money, to: string, cardLast4: string): SimRecord {
    if (!Number.isFinite(amount) || amount <= 0) throw new Error('Invalid amount');
    return book.add('payment', `Paid ₺${amount} to ${to}`, tick(), { amount, to, cardLast4 });
  },

  sendEmail(to: string, subject: string, attachments: string[] = []): SimRecord {
    return book.add('email', `Email to ${to}: ${subject}`, tick(), { to, subject, attachments });
  },

  addCalendar(title: string, start: IsoDateTime, end: IsoDateTime): SimRecord {
    const entry: CalendarEvent = { id: `cal-${world.calendar.length + 1}`, title, start, end };
    world.calendar.push(entry);
    return book.add('calendar', `Calendar: ${title}`, tick(), { eventId: entry.id, start, end });
  },

  shareData(recipient: string, items: string[]): SimRecord {
    return book.add('share', `Shared ${items.length} items with ${recipient}`, tick(), { recipient, items });
  },

  /** Nice to have: speed up the clock for long tasks. */
  advance(minutes: number): IsoDateTime {
    return tick(minutes);
  },

  records(): SimRecord[] {
    return book.all();
  },

  /** How many events were triggered since the last reset. */
  eventCount(): number {
    return eventCounter;
  },
};
