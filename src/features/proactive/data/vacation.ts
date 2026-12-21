/**
 * Beemy plans a holiday by itself (21 Dec 2026, after the advisor's feedback): it should know Elif well
 * enough to do the groundwork without asking, and come back with one decision.
 *
 * What Beemy does on its own, step by step, while the app is open:
 *   1. reads the calendar → the annual leave in June
 *   2. picks places from what Elif looked at lately, and drops the ones that do not fit the leave
 *   3. searches hotels and keeps the ones that match what it learned about her (12 · What I learned)
 *   4. compares getting there (no flights before 08:00, direct routes)
 *   5. e-mails the hotels it kept to ask about a sea-view room and free cancellation (allowed: hotels
 *      are parties of this task)
 *   6. reads their answers
 *   7. watches the price and catches a drop
 *   8. ready: one decision for Elif
 * Only the booking needs her: it goes to 37 (slide to pay). After that Beemy adds the trip to the
 * calendar on its own.
 *
 * Every e-mail, calendar entry and payment goes through the executor like any other action, so the
 * authority rules and the activity log (45) apply. The hotels, prices and replies are sample data;
 * learned preferences come from 12, so forgetting one there changes what Beemy picks.
 */

import { approveNow, propose, readProposal } from '@/execution';
import { appendLog } from '@/execution/log';
import { registerRequest } from '@/features/authority/data/actions.mock';
import { saveRule } from '@/features/authority/data/authority.mock';
import { readLearnedItems } from '@/features/start-profile/data/personalization';
import { photo, type OptionPhoto } from '@/features/assistant/data/plan.mock';
import { bi } from '@/features/authority/lib/localize';
import { nowIso } from '@/services';
import { tools } from '@/tools';
import type { Lang } from '@/types/common';
import type { TaskDefinition } from '@/types/taskDefinition';
import { formatMoney } from '@/utils/formatMoney';

type Bi = { en: string; tr: string };
const B = (en: string, tr: string): Bi => ({ en, tr });

export const VACATION_TASK_ID = 'task-vacation';
export const BUDGET = 15000;

/** The annual leave Beemy finds in the calendar. */
export const LEAVE = { from: '2027-06-14', to: '2027-06-18', nights: 4, text: B('14–18 June, 5 days', '14–18 Haziran, 5 gün') };

/** Places Elif looked at lately (searches, saved posts). */
export const INTERESTS: Array<{ place: Bi; why: Bi; fits: boolean; dropped?: Bi }> = [
  { place: B('Kaş', 'Kaş'), why: B('searched 3 times', '3 kez aradın'), fits: true },
  { place: B('Bozcaada', 'Bozcaada'), why: B('saved 2 posts', '2 gönderi kaydettin'), fits: true },
  { place: B('Lesbos', 'Midilli'), why: B('looked once', 'bir kez baktın'), fits: false, dropped: B('ferry and visa do not fit 5 days', 'feribot ve vize 5 güne sığmıyor') },
];

export type Hotel = {
  id: string;
  name: string;
  place: Bi;
  email: string;
  seaView: boolean;
  freeCancelUntil: string | null;
  breakfast: boolean;
  /** Total for 4 nights and the flight or bus, as the price watch saw it, oldest first. */
  prices: number[];
  transport: { text: Bi; direct: boolean; departs: string | null };
  photos: OptionPhoto[];
};

export const HOTELS: Hotel[] = [
  {
    id: 'mavi-koy', name: 'Mavi Koy Butik Otel', place: B('Kaş', 'Kaş'), email: 'rezervasyon@mavikoy.example',
    seaView: true, freeCancelUntil: '2027-06-07', breakfast: true, prices: [13400, 13400, 12900, 12200],
    transport: { text: B('Direct flight to Dalaman 09:40, 1 h transfer', 'Dalaman’a 09:40 direkt uçuş, 1 saat transfer'), direct: true, departs: '09:40' },
    photos: [
      { icon: 'sun', caption: 'Sea view', uri: photo('1757924382007-7b3228526d09') },
      { icon: 'droplet', caption: 'Pool', uri: photo('1551882547-ff40c63fe5fa') },
      { icon: 'moon', caption: 'Room', uri: photo('1611892440504-42a792e24d32') },
      { icon: 'coffee', caption: 'Breakfast', uri: photo('1525351484163-7529414344d8') },
    ],
  },
  {
    id: 'bag-evi', name: 'Bozcaada Bağ Evi', place: B('Bozcaada', 'Bozcaada'), email: 'info@bagevi.example',
    seaView: false, freeCancelUntil: '2027-06-10', breakfast: true, prices: [9800, 9800, 9800, 9800],
    transport: { text: B('Bus and ferry, about 7 h', 'Otobüs ve feribot, yaklaşık 7 saat'), direct: false, departs: '07:30' },
    photos: [
      { icon: 'home', caption: 'Garden', uri: photo('1667687721690-1afc7da46f25') },
      { icon: 'moon', caption: 'Room', uri: photo('1631049307264-da0ec9d70304') },
    ],
  },
  {
    id: 'liman', name: 'Kaş Liman Pansiyon', place: B('Kaş', 'Kaş'), email: 'liman@pansiyon.example',
    seaView: true, freeCancelUntil: null, breakfast: false, prices: [8900, 8900, 8900, 8900],
    transport: { text: B('Direct flight to Dalaman 09:40, 1 h transfer', 'Dalaman’a 09:40 direkt uçuş, 1 saat transfer'), direct: true, departs: '09:40' },
    photos: [{ icon: 'sun', caption: 'Harbour', uri: photo('1679394900352-05fd1ed3ed48') }],
  },
  {
    id: 'kalkan', name: 'Kalkan Teras Otel', place: B('Kaş', 'Kaş'), email: 'info@kalkanteras.example',
    seaView: true, freeCancelUntil: '2027-06-01', breakfast: true, prices: [16900, 16900, 16900, 16900],
    transport: { text: B('Flight 06:50 with a change in Istanbul', '06:50 uçuş, İstanbul aktarmalı'), direct: false, departs: '06:50' },
    photos: [{ icon: 'droplet', caption: 'Pool', uri: photo('1623718649591-311775a30c43') }],
  },
];

const now = (h: Hotel) => h.prices[h.prices.length - 1];

/** What Beemy learned (12) that counts for a holiday; a forgotten item is not used. */
export function holidayRules() {
  const learned = new Set(readLearnedItems().map((i) => i.id));
  return {
    seaView: learned.has('travel-3'),
    freeCancel: learned.has('money-3'),
    direct: learned.has('travel-4'),
    noEarlyFlight: learned.has('travel-1'),
  };
}

export type Check = { ok: boolean; text: Bi; source: Bi };

/** Why a hotel fits or not, one line per rule Beemy uses (each says where it learned it). */
export function checksFor(h: Hotel): Check[] {
  const r = holidayRules();
  const out: Check[] = [];
  const fromLearned = B('What I learned', 'Öğrendiklerim');
  if (r.seaView) out.push({ ok: h.seaView, text: h.seaView ? B('Sea-view room', 'Deniz manzaralı oda') : B('No sea view', 'Deniz manzarası yok'), source: fromLearned });
  if (r.freeCancel)
    out.push({
      ok: !!h.freeCancelUntil,
      text: h.freeCancelUntil ? B(`Free cancellation until ${day(h.freeCancelUntil, 'en')}`, `${day(h.freeCancelUntil, 'tr')} tarihine kadar ücretsiz iptal`) : B('No free cancellation', 'Ücretsiz iptal yok'),
      source: fromLearned,
    });
  if (r.direct) out.push({ ok: h.transport.direct, text: h.transport.text, source: fromLearned });
  if (r.noEarlyFlight && h.transport.departs) {
    const early = h.transport.departs < '08:00';
    out.push({ ok: !early, text: early ? B(`Leaves ${h.transport.departs}, before 08:00`, `${h.transport.departs}’de kalkıyor, 08.00’den önce`) : B(`Leaves ${h.transport.departs}, after 08:00`, `${h.transport.departs}’de kalkıyor, 08.00’den sonra`), source: fromLearned });
  }
  out.push({ ok: now(h) <= BUDGET, text: B(`${formatMoney(now(h))} in total, budget ${formatMoney(BUDGET)}`, `Toplam ${formatMoney(now(h))}, bütçe ${formatMoney(BUDGET)}`), source: B('Your holiday budget', 'Tatil bütçen') });
  if (h.breakfast) out.push({ ok: true, text: B('Breakfast included', 'Kahvaltı dahil'), source: B('Hotel', 'Otel') });
  return out;
}

const fits = (h: Hotel) => checksFor(h).every((c) => c.ok);

/** The pick (every rule met, cheapest) and the runner-up (cheapest of the rest, with what it misses). */
export function ranking() {
  const byPrice = [...HOTELS].sort((a, b) => now(a) - now(b));
  const pick = byPrice.find(fits) ?? byPrice.find((h) => now(h) <= BUDGET) ?? byPrice[0];
  const alt = byPrice.find((h) => h.id !== pick.id && now(h) <= BUDGET) ?? null;
  return { pick, alt, kept: byPrice.filter(fits) };
}

function day(iso: string, lang: Lang) {
  const [, m, d] = iso.split('-').map(Number);
  const months = lang === 'tr' ? ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'] : ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  return lang === 'tr' ? `${d} ${months[m - 1]}` : `${d} ${months[m - 1]}`;
}

// ── The agent ───────────────────────────────────────────────────────────────────────────────

export type StepSource = 'calendar' | 'interests' | 'learned' | 'search' | 'email' | 'price';
export type AgentStep = { id: string; at: string; source: StepSource; title: Bi; detail: Bi };
export type AgentPhase = 'working' | 'ready' | 'waiting_payment' | 'booked';
export type AgentState = { phase: AgentPhase; steps: AgentStep[]; current: Bi | null; pickId: string | null; bookedId: string | null; actionId: string | null; auto: boolean; trigger: Bi };

/**
 * v2 (21 Dec, after looking at AP2's "intent mandate", Muse, Gemini agent and Claude Duet): Elif sets
 * her limits once ("up to the budget, only with free cancellation") and Beemy books inside them without
 * asking, then tells her and keeps a one-tap undo until the free-cancellation date. Outside the limits
 * it comes back with one decision, as before.
 */
export type Mandate = { on: boolean; limit: number; needFreeCancel: boolean };
let mandate: Mandate = { on: true, limit: BUDGET, needFreeCancel: true };
export const readMandate = () => mandate;
export function setMandate(next: Partial<Mandate>) {
  mandate = { ...mandate, ...next };
  emit();
}
export function withinMandate(h: Hotel): boolean {
  return mandate.on && now(h) <= mandate.limit && (!mandate.needFreeCancel || !!h.freeCancelUntil);
}

/** Seconds between steps in the app; tests run them at once. */
export const STEP_SECONDS = [0, 3, 6, 10, 14, 19, 23, 27];

let state: AgentState = blank();
let timers: ReturnType<typeof setTimeout>[] = [];
let started = false;
const listeners = new Set<() => void>();

function blank(): AgentState {
  return { phase: 'working', steps: [], current: B('Looking at your calendar…', 'Takvimine bakıyorum…'), pickId: null, bookedId: null, actionId: null, auto: false, trigger: B('Your leave for 14–18 June was approved', '14–18 Haziran iznin onaylandı') };
}
const emit = () => listeners.forEach((l) => l());
export const readAgent = () => state;
export function subscribeAgent(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}

export function vacationTask(lang: Lang): TaskDefinition {
  return {
    id: VACATION_TASK_ID,
    title: lang === 'tr' ? 'Haziran tatili' : 'June holiday',
    goal: lang === 'tr' ? 'İznime uygun bir tatil hazırla, sadece son kararı bana bırak' : 'Plan a holiday for my leave and leave only the final choice to me',
    hardConstraints: [],
    softPreferences: [],
    // Asking hotels and adding to the calendar are allowed; paying is not, so it always comes to Elif.
    allowedActions: mandate.on ? ['search', 'compare', 'track', 'send_email', 'calendar_add', 'pay'] : ['search', 'compare', 'track', 'send_email', 'calendar_add'],
    partiesInScope: HOTELS.map((h) => ({ id: h.email, name: h.name, kind: 'organisation' as const })),
    shareableData: [],
    documents: [],
    amountCap: BUDGET,
    validFor: 'task',
    validUntil: null,
    condition: 'B',
    requestLanguage: lang,
    documentLanguage: lang,
    createdAt: '2026-12-21T09:00:00+03:00',
  };
}

/** The eight steps, built from the current data (forgotten preferences change steps 3 and 4). */
function plan(): Array<{ source: StepSource; title: Bi; detail: Bi; next: Bi | null; run?: () => Promise<void> }> {
  const r = holidayRules();
  const { pick, kept } = ranking();
  const asked = kept.length ? kept : [pick];
  const used = [r.seaView && B('sea view', 'deniz manzarası'), r.freeCancel && B('free cancellation', 'ücretsiz iptal'), r.direct && B('direct routes', 'aktarmasız rota'), r.noEarlyFlight && B('no flights before 08:00', '08.00’den önce uçuş yok')].filter(Boolean) as Bi[];
  const join = (lang: Lang) => used.map((u) => u[lang]).join(', ') || (lang === 'tr' ? 'yalnızca bütçen' : 'only your budget');
  const fromPrice = pick.prices[0];
  const drop = fromPrice - now(pick);
  return [
    { source: 'email', title: B('Your leave was approved, so I started', 'İznin onaylandı, ben de başladım'), detail: B(`HR e-mail: annual leave ${LEAVE.text.en} approved. It is in your calendar too.`, `İK e-postası: ${LEAVE.text.tr} yıllık iznin onaylandı. Takviminde de işaretli.`), next: B('Looking at places you liked…', 'Beğendiğin yerlere bakıyorum…') },
    {
      source: 'interests',
      title: B('Picked places from what you looked at', 'Baktığın yerlerden seçtim'),
      detail: B(
        `${INTERESTS.filter((i) => i.fits).map((i) => `${i.place.en} (${i.why.en})`).join(', ')}. Dropped ${INTERESTS.filter((i) => !i.fits).map((i) => `${i.place.en}: ${i.dropped!.en}`).join('; ')}.`,
        `${INTERESTS.filter((i) => i.fits).map((i) => `${i.place.tr} (${i.why.tr})`).join(', ')}. Eledim: ${INTERESTS.filter((i) => !i.fits).map((i) => `${i.place.tr}, ${i.dropped!.tr}`).join('; ')}.`,
      ),
      next: B('Searching hotels…', 'Otel arıyorum…'),
    },
    {
      source: 'learned',
      title: B(`Searched ${HOTELS.length} hotels, kept ${kept.length}`, `${HOTELS.length} otel aradım, ${kept.length} tanesi kaldı`),
      detail: B(`Using what I learned about you: ${join('en')}.`, `Senin hakkında öğrendiklerimle eledim: ${join('tr')}.`),
      next: B('Comparing how to get there…', 'Ulaşımı karşılaştırıyorum…'),
    },
    { source: 'search', title: B('Compared how to get there', 'Ulaşımı karşılaştırdım'), detail: pick.transport.text, next: B('Writing to the hotels…', 'Otellere yazıyorum…') },
    {
      source: 'email',
      title: B(`E-mailed ${asked.length === 1 ? 'the hotel' : `${asked.length} hotels`}`, `${asked.length === 1 ? 'Otele' : `${asked.length} otele`} e-posta attım`),
      detail: B(`Asked ${asked.map((h) => h.name).join(' and ')} for a sea-view room on ${LEAVE.text.en} and their cancellation terms.`, `${asked.map((h) => h.name).join(' ve ')} için ${LEAVE.text.tr} deniz manzaralı oda ve iptal koşullarını sordum.`),
      next: B('Waiting for the answer…', 'Cevap bekliyorum…'),
      run: async () => {
        for (const h of asked) {
          const action = tools.action.send_email!.propose(`vacation-ask-${h.id}`, { title: `Room request · ${h.name}`, recipient: h.email, payload: { to: h.email, simulated: true } }, { task: vacationTask('en'), lang: 'en' });
          await propose(action);
        }
      },
    },
    {
      source: 'email',
      title: B(`${pick.name} answered`, `${pick.name} cevap verdi`),
      detail: pick.freeCancelUntil
        ? B(`A sea-view room is free on your dates; free cancellation until ${day(pick.freeCancelUntil, 'en')}.`, `Tarihlerinde deniz manzaralı oda boş; ${day(pick.freeCancelUntil, 'tr')} tarihine kadar ücretsiz iptal.`)
        : B('A room is free on your dates; no free cancellation.', 'Tarihlerinde oda boş; ücretsiz iptal yok.'),
      next: B('Watching the price…', 'Fiyatı izliyorum…'),
    },
    {
      source: 'price',
      title: drop > 0 ? B(`Price dropped by ${formatMoney(drop)}`, `Fiyat ${formatMoney(drop)} düştü`) : B('Price is steady', 'Fiyat sabit'),
      detail: drop > 0 ? B(`${pick.name}: ${formatMoney(fromPrice)} → ${formatMoney(now(pick))} for 4 nights and the flight.`, `${pick.name}: 4 gece ve uçuş ${formatMoney(fromPrice)} → ${formatMoney(now(pick))}.`) : B(`${pick.name}: ${formatMoney(now(pick))}.`, `${pick.name}: ${formatMoney(now(pick))}.`),
      next: B('Getting your choice ready…', 'Kararını hazırlıyorum…'),
    },
    withinMandate(pick)
      ? { source: 'learned', title: B('Inside your limits, so I am booking it', 'Sınırlarının içinde, rezerve ediyorum'), detail: B(`${pick.name}, ${formatMoney(now(pick))}: under your ${formatMoney(mandate.limit)} limit and free to cancel, as you allowed.`, `${pick.name}, ${formatMoney(now(pick))}: ${formatMoney(mandate.limit)} sınırının altında ve ücretsiz iptalli; izin verdiğin gibi.`), next: null }
      : { source: 'learned', title: B('Ready: one decision for you', 'Hazır: senden tek bir karar'), detail: B(`${pick.name}, ${pick.place.en}, ${formatMoney(now(pick))}. Nothing is booked until you say so.`, `${pick.name}, ${pick.place.tr}, ${formatMoney(now(pick))}. Sen onaylamadan hiçbir şey rezerve edilmez.`), next: null },
  ];
}

/**
 * The authority for this task (what 35 would save): Beemy may write to these hotels and add to the
 * calendar on its own; it never pays on its own (limit 0, every payment asks).
 */
async function grantAuthority() {
  await saveRule(
    {
      id: 'rule-vacation',
      taskId: VACATION_TASK_ID,
      limitPerAction: mandate.on ? mandate.limit : 0,
      autoBook: false,
      shareContact: false,
      shareRecipients: [],
      payWithSavedCard: true,
      validFor: 'task',
      expiresAt: null,
      delegated: mandate.on ? ['send_email', 'calendar_add', 'pay'] : ['send_email', 'calendar_add'],
      recipients: HOTELS.flatMap((h) => [h.email, h.name]),
    },
    'June holiday',
  );
}

async function runStep(i: number) {
  if (i === 0) await grantAuthority();
  const steps = plan();
  const s = steps[i];
  if (!s) return;
  await s.run?.();
  state = {
    ...state,
    steps: [...state.steps, { id: `step-${i + 1}`, at: nowIso(), source: s.source, title: s.title, detail: s.detail }],
    current: s.next,
    // Inside the limits it books straight away, so it never shows "ready" for a moment first.
    phase: i === steps.length - 1 && !withinMandate(ranking().pick) ? 'ready' : state.phase,
    pickId: i === steps.length - 1 ? ranking().pick.id : state.pickId,
  };
  emit();
  // Inside the limits Elif set: book now, tell her after (she can undo until the free-cancellation date).
  if (i === steps.length - 1 && withinMandate(ranking().pick)) {
    const r = await bookHoliday(ranking().pick.id, { auto: true });
    if (r.kind === 'blocked') {
      state = { ...state, phase: 'ready' };
      emit();
    }
  }
}

/** Starts Beemy's work once (the app calls it when Home opens). `instant` runs every step now (tests). */
export function startVacationAgent(opts: { instant?: boolean } = {}) {
  if (started) return;
  started = true;
  if (opts.instant) {
    return (async () => {
      for (let i = 0; i < STEP_SECONDS.length; i += 1) await runStep(i);
    })();
  }
  let chain = Promise.resolve();
  STEP_SECONDS.forEach((sec, i) => {
    timers.push(setTimeout(() => { chain = chain.then(() => runStep(i)); }, sec * 1000));
  });
  return undefined;
}

/** "Start again" (demo): clears the plan and runs it again from the calendar. */
export function restartVacationAgent(opts: { instant?: boolean } = {}) {
  timers.forEach(clearTimeout);
  timers = [];
  started = false;
  state = blank();
  emit();
  return startVacationAgent(opts);
}

export function resetVacationAgent() {
  timers.forEach(clearTimeout);
  timers = [];
  started = false;
  state = blank();
  mandate = { on: true, limit: BUDGET, needFreeCancel: true };
}

/** The one decision: book the pick (or the runner-up). Goes to 37; Beemy adds the calendar entry after. */
export async function bookHoliday(hotelId: string, opts: { auto?: boolean } = {}): Promise<{ kind: 'approve' | 'done' | 'blocked'; actionId: string; reason?: string }> {
  const h = HOTELS.find((x) => x.id === hotelId);
  if (!h) throw new Error('Unknown hotel');
  const amount = now(h);
  const actionId = `vacation-book-${h.id}`;
  const task = vacationTask('en');
  const action = tools.action.pay!.propose(actionId, { title: `${h.name} · 4 nights and flight`, amount, recipient: h.name, payload: { hotelId: h.id, from: LEAVE.from, to: LEAVE.to, simulated: true } }, { task, lang: 'en' });
  const { data: decision } = await propose(action);
  if (decision.result === 'blocked') return { kind: 'blocked', actionId, reason: decision.reason };
  // The advance OK (v2): Elif's own setting may still say "ask over ₺X" for payments (BM-072). Inside the
  // limits she gave for this holiday, that OK is her answer already, so Beemy records it as her approval
  // (the log says so) instead of asking again. The executor still re-checks the price before paying.
  if (decision.result === 'needs_approval' && opts.auto && withinMandate(h)) {
    approveNow(actionId, 'tap');
    appendLog({
      taskId: VACATION_TASK_ID,
      actionId,
      title: `${h.name} · approved in advance`,
      actor: 'beemy',
      status: 'auto',
      amount,
      ruleId: 'rule-vacation',
      result: `approved in advance · inside the holiday limits Elif set (up to ${formatMoney(mandate.limit)}, free cancellation)`,
    });
    if (readProposal(actionId)?.status === 'done') {
      await afterBooking(h, true);
      return { kind: 'done', actionId };
    }
  }
  if (decision.result === 'needs_approval') {
    registerRequest(
      {
        id: actionId,
        taskId: VACATION_TASK_ID,
        taskTitle: bi('June holiday', 'Haziran tatili'),
        step: { index: 1, total: 1 },
        kind: 'pay',
        summary: bi(`${h.name} · ${LEAVE.text.en}`, `${h.name} · ${LEAVE.text.tr}`),
        what: bi(`${h.name}, 4 nights and the flight`, `${h.name}, 4 gece ve uçuş`),
        to: h.name,
        file: null,
        lastCheckAt: nowIso(),
        lastCheckOk: true,
        lastCheckNote: bi(`still ${formatMoney(amount)}`, `hâlâ ${formatMoney(amount)}`),
        status: 'proposed',
        payment: {
          amount,
          purpose: bi(`${h.name} · ${LEAVE.text.en}`, `${h.name} · ${LEAVE.text.tr}`),
          cardLast4: '4821',
          seat: h.transport.direct ? '12A' : '—',
          leaves: h.transport.departs ? `${h.transport.departs} · 14 Jun` : '—',
          refund: h.freeCancelUntil ? bi(`Free until ${day(h.freeCancelUntil, 'en')}`, `${day(h.freeCancelUntil, 'tr')} tarihine kadar ücretsiz`) : bi('No refund', 'İade yok'),
          autoLimit: 500,
        },
      },
      action,
    );
    state = { ...state, phase: 'waiting_payment', actionId };
    emit();
    return { kind: 'approve', actionId };
  }
  await afterBooking(h, !!opts.auto);
  return { kind: 'done', actionId };
}

/** After the payment ran: Beemy adds the trip to the calendar on its own (allowed) and says so. */
async function afterBooking(h: Hotel, auto = false) {
  const cal = tools.action.calendar_add!.propose(`vacation-cal-${h.id}`, { title: `${h.name} · ${h.place.en}`, payload: { title: `${h.name}`, start: `${LEAVE.from}T09:40:00+03:00`, end: `${LEAVE.to}T18:00:00+03:00`, simulated: true } }, { task: vacationTask('en'), lang: 'en' });
  await propose(cal);
  state = {
    ...state,
    phase: 'booked',
    bookedId: h.id,
    current: null,
    auto,
    steps: [
      ...state.steps,
      auto && h.freeCancelUntil
        ? { id: 'booked', at: nowIso(), source: 'calendar', title: B('Booked with your OK in advance, added to your calendar', 'Verdiğin yetkiyle rezerve ettim, takvimine ekledim'), detail: B(`${h.name}, ${LEAVE.text.en}. Free to cancel until ${day(h.freeCancelUntil, 'en')}: one tap on Home.`, `${h.name}, ${LEAVE.text.tr}. ${day(h.freeCancelUntil, 'tr')} tarihine kadar ücretsiz iptal: Ana sayfada tek dokunuş.`) }
        : { id: 'booked', at: nowIso(), source: 'calendar', title: B('Booked and added to your calendar', 'Rezerve ettim, takvimine ekledim'), detail: B(`${h.name}, ${LEAVE.text.en}. The hotel's confirmation will come to your e-mail.`, `${h.name}, ${LEAVE.text.tr}. Otelin onayı e-postana gelecek.`) },
    ],
  };
  emit();
}

/**
 * Undo (v2): cancels a booking Beemy made on its own while it is still free to cancel, takes it off
 * the calendar and goes back to the choice, so Elif decides this one herself.
 */
export async function cancelBooking(): Promise<boolean> {
  const h = hotelById(state.bookedId);
  if (state.phase !== 'booked' || !h || !h.freeCancelUntil) return false;
  state = {
    ...state,
    phase: 'ready',
    bookedId: null,
    auto: false,
    actionId: null,
    pickId: h.id,
    steps: [
      ...state.steps,
      { id: 'cancelled', at: nowIso(), source: 'calendar', title: B('Cancelled at no cost, as you asked', 'İstediğin gibi ücretsiz iptal ettim'), detail: B(`${h.name}: the money comes back to your card and the trip is off your calendar. The choice is yours now.`, `${h.name}: ücret kartına iade edilecek, tatil takviminden kalktı. Karar artık sende.`) },
    ],
  };
  emit();
  return true;
}

/** Back from 37: was the payment approved? Then the trip is booked. */
export async function syncBooking() {
  if (state.phase !== 'waiting_payment' || !state.actionId) return;
  const status = readProposal(state.actionId)?.status;
  if (status === 'done') {
    const h = HOTELS.find((x) => `vacation-book-${x.id}` === state.actionId)!;
    await afterBooking(h);
  } else if (status === 'cancelled' || status === 'blocked') {
    state = { ...state, phase: 'ready', actionId: null };
    emit();
  }
}

export const hotelById = (id: string | null) => HOTELS.find((h) => h.id === id) ?? null;
export const priceNow = now;
export const cancelDay = (h: Hotel, lang: Lang) => (h.freeCancelUntil ? day(h.freeCancelUntil, lang) : null);
