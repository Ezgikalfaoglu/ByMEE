/**
 * Mock plan and agents for 22 Live plan and 23 Agents (BM-034, BM-035, Berfin).
 *
 * Same names as the doc's service table: taskService.get(id) + subscribe(id),
 * agentService.plan(id), agentService.getAgents(taskId). The planner and the
 * shared tool interface are BM-033 (Eda); until then the sample plan is the
 * Antalya trip on the Figma frames and `advancePlan()` moves it forward.
 * Goes through `run('tasks', …)` like every mock; subscribe polls every 3 s.
 */

import { readProposal } from '@/execution/executor';
import { readLog } from '@/execution/log';
import type { AgentName } from '@/execution/types';
import { clone, run, type Result } from '@/services';
import type { Id, IsoDateTime, Lang, Money } from '@/types/common';
import { bi, localize, textIn, type Bi, type Raw } from '../../authority/lib/localize';
import { readRule } from '../../authority/data/authority.mock';
import { DEFAULT_LIMIT } from '../../authority/lib/authority';
import { DONE_TASKS } from '../../task-tools/data/doneTasks';

export type StepStatus = 'done' | 'running' | 'waiting' | 'next' | 'blocked';

export type Step = {
  id: Id;
  order: number;
  title: string;
  agent: AgentName;
  status: StepStatus;
  /** Second line, e.g. "Calendar agent · 09:12" or "Over your ₺5.000 limit". */
  detail: string;
  at: IsoDateTime | null;
  /** Minutes this step is expected to take; time left sums the unfinished ones. */
  estimateMin: number;
  /** Waiting steps point at the approval (36/37/38); done steps at their log entry (46). */
  actionId?: Id;
  logEntryId?: Id;
};

export type PriceChip = { name: string; price: Money | null };

export type NowCard = {
  agentLabel: string;
  title: string;
  prices: PriceChip[];
};

/** What a found option looks like, so the right picture is drawn for it. */
export type OptionKind = 'hotel' | 'home' | 'table' | 'bus' | 'job';

/**
 * Something an agent found (a flat, a table, a bus), shown as a card with a
 * picture, a short summary and where it was found. Demo data only: the names
 * are invented and the source says it is a demo listing.
 */
export type FoundOption = {
  id: Id;
  kind: OptionKind;
  name: string;
  summary: string;
  price: Money | null;
  /** e.g. "/ month" next to a rent. */
  priceNote?: string;
  /** Where the agent found it, e.g. "Flat listings · demo data". */
  source: string;
  /** The option Beemy would pick first. */
  best?: boolean;
};

export type Plan = {
  taskId: Id;
  title: string;
  /** What the person asked, as the first message in the chat view. */
  request?: string;
  /** What the agents found so far (22 shows them as cards with a picture and the source). */
  found?: FoundOption[];
  /** 'paused' after 40 Emergency stop; 'stopped' after 42 or a cancelled step. */
  status: 'running' | 'waiting' | 'done' | 'changed' | 'stopped' | 'paused';
  steps: Step[];
  now: NowCard | null;
  /** Set by the re-check (BM-045) when the plan no longer holds → 41 Plan changed. */
  recheckFailed: boolean;
  /** Nothing fits the constraints → 42 No valid option (BM-048). Optional: the planner (BM-033) does not set it. */
  noValidOption?: boolean;
};

export type AgentStatus = 'done' | 'working' | 'needs_you' | 'blocked';

export type Agent = {
  name: AgentName;
  label: string;
  status: AgentStatus;
  lastAction: string;
};

export type AgentLimits = { booking: Money; messages: 'drafts_only'; payments: 'always_asks' };

/** "Price agent · 09:18" style labels on the timeline. */
export const STEP_AGENT_LABELS: Record<AgentName, Bi> = {
  calendar: bi('Calendar agent', 'Takvim ajanı'),
  flights: bi('Flight agent', 'Uçuş ajanı'),
  prices: bi('Price agent', 'Fiyat ajanı'),
  booking: bi('Booking agent', 'Rezervasyon ajanı'),
  messages: bi('Messages agent', 'Mesaj ajanı'),
  payments: bi('Payments agent', 'Ödeme ajanı'),
};

/** "Price agent · 09:18" / "Fiyat ajanı · 09:18" */
const atTime = (label: Bi, time: string | Bi): Bi => {
  const tEn = typeof time === 'string' ? time : time.en;
  const tTr = typeof time === 'string' ? time : time.tr;
  return bi(`${label.en} · ${tEn}`, `${label.tr} · ${tTr}`);
};
const NOW_WORD = bi('now', 'şimdi');

export const AGENT_LABELS: Record<AgentName, Bi> = {
  calendar: bi('Calendar', 'Takvim'),
  flights: bi('Flights', 'Uçuşlar'),
  prices: bi('Prices', 'Fiyatlar'),
  booking: bi('Booking', 'Rezervasyon'),
  messages: bi('Messages', 'Mesajlar'),
  payments: bi('Payments', 'Ödemeler'),
};

/** Where the demo options come from. Invented demo sources, never real listings. */
const HOTEL_SOURCE = bi('Hotel price comparison · demo data', 'Otel fiyat karşılaştırma · demo veri');
const TABLE_SOURCE = bi('Restaurant booking listings · demo data', 'Restoran rezervasyon ilanları · demo veri');
const BUS_SOURCE = bi('Bus ticket search · demo data', 'Otobüs bileti arama · demo veri');
const FLAT_SOURCE = bi('Rental flat listings · demo data', 'Kiralık ev ilanları · demo veri');

/** The Antalya trip at "3/5": frames "22 · BM-034 · Live plan" and "23 · BM-035 · Agents". */
export const samplePlanRaw: Raw<Plan> = {
  taskId: 'demo',
  title: bi('Antalya trip', 'Antalya gezisi'),
  status: 'running',
  steps: [
    { id: 's1', order: 1, title: bi('Understood dates and budget', 'Tarihler ve bütçe anlaşıldı'), agent: 'calendar', status: 'done', detail: atTime(STEP_AGENT_LABELS.calendar, '09:12'), at: '2026-06-01T09:12:00.000Z', estimateMin: 1, logEntryId: 'sample-plan-1' },
    { id: 's2', order: 2, title: bi('Found a flight · ₺2.340', 'Uçuş bulundu · ₺2.340'), agent: 'flights', status: 'done', detail: atTime(STEP_AGENT_LABELS.flights, '09:14'), at: '2026-06-01T09:14:00.000Z', estimateMin: 2, logEntryId: 'sample-plan-2' },
    { id: 's3', order: 3, title: bi('Comparing hotels', 'Oteller karşılaştırılıyor'), agent: 'prices', status: 'running', detail: atTime(STEP_AGENT_LABELS.prices, NOW_WORD), at: null, estimateMin: 2 },
    { id: 's4', order: 4, title: bi('Ask you to approve the hotel', 'Oteli onaylaman istenecek'), agent: 'booking', status: 'waiting', detail: bi('Over your ₺5.000 limit', '₺5.000 limitinin üstünde'), at: null, estimateMin: 1, actionId: 'book-demo' },
    { id: 's5', order: 5, title: bi('Complete the booking', 'Rezervasyonu tamamla'), agent: 'booking', status: 'next', detail: '', at: null, estimateMin: 1 },
  ],
  now: {
    agentLabel: STEP_AGENT_LABELS.prices,
    title: bi('Comparing the latest prices of 3 hotels', '3 otelin güncel fiyatları karşılaştırılıyor'),
    prices: [
      { name: 'Kervan', price: 8450 },
      { name: 'Sealife', price: 9120 },
      { name: 'Rixos', price: null },
    ],
  },
  recheckFailed: false,
  noValidOption: false,
  request: bi('Weekend in Antalya, June 12 to 15, 2 adults, up to ₺12.000, sea view', "Antalya'da hafta sonu, 12-15 Haziran, 2 yetişkin, en fazla ₺12.000, deniz manzaralı"),
  found: [
    { id: 'kervan', kind: 'hotel', name: 'Lara Kervan Otel', summary: bi('Sea view · free cancellation · 4.6 ★', 'Deniz manzarası · ücretsiz iptal · 4.6 ★'), price: 8450, priceNote: bi('3 nights', '3 gece'), source: HOTEL_SOURCE, best: true },
    { id: 'sealife', kind: 'hotel', name: 'Sealife Resort', summary: bi('Pool · 4.4 ★ · 86% match', 'Havuz · 4.4 ★ · %86 uyum'), price: 9120, priceNote: bi('3 nights', '3 gece'), source: HOTEL_SOURCE },
    { id: 'rixos', kind: 'hotel', name: 'Rixos Park', summary: bi('All inclusive · 71% match', 'Her şey dahil · %71 uyum'), price: 9870, priceNote: bi('3 nights', '3 gece'), source: HOTEL_SOURCE },
  ],
};

/**
 * Plans for the other cards on 20 · My tasks, so each task opens its own plan
 * (phone test, 17 Dec: the internship card opened the Antalya trip). Progress
 * matches the card ("Step 3 of 4" → 3/4). These do not move by themselves:
 * until the planner (BM-033) runs them, the card and the plan stay in step.
 * Any other task id still gets the Antalya sample.
 */
const planStep = (id: Id, order: number, agent: AgentName, status: StepStatus, title: Bi, time = '', estimateMin = 1): Raw<Step> => ({
  id,
  order,
  title,
  agent,
  status,
  detail: status === 'done' ? atTime(STEP_AGENT_LABELS[agent], time) : status === 'running' ? atTime(STEP_AGENT_LABELS[agent], NOW_WORD) : '',
  at: status === 'done' ? `2026-06-01T${time}:00.000Z` : null,
  estimateMin,
});

export const taskPlansRaw: Record<Id, Raw<Plan>> = {
  'task-internship': {
    taskId: 'task-internship',
    title: bi('Internship application', 'Staj başvurusu'),
    status: 'running',
    steps: [
      planStep('int-1', 1, 'messages', 'done', bi('Read the internship posting', 'Staj ilanı okundu'), '10:02'),
      planStep('int-2', 2, 'messages', 'done', bi('You chose the CV', "CV'yi seçtin"), '10:20'),
      planStep('int-3', 3, 'messages', 'running', bi('Writing the cover letter', 'Ön yazı hazırlanıyor'), '', 3),
      planStep('int-4', 4, 'messages', 'next', bi('Ask you to check the application', 'Başvuruyu kontrol etmen istenecek')),
    ],
    now: { agentLabel: STEP_AGENT_LABELS.messages, title: bi('Drafting the cover letter with the CV you chose', 'Seçtiğin CV ile ön yazı taslağı hazırlanıyor'), prices: [] },
    recheckFailed: false,
    noValidOption: false,
    request: bi('Apply to the Acme Software internship before Friday', 'Cuma kapanmadan Acme Software stajına başvur'),
    found: [
      { id: 'acme-intern', kind: 'job', name: bi('Software intern · Acme Software', 'Yazılım stajyeri · Acme Software'), summary: bi('Ankara · hybrid · closes Friday', 'Ankara · hibrit · Cuma kapanıyor'), price: null, source: bi('Job postings · demo data', 'İş ilanları · demo veri'), best: true },
    ],
  },
  'task-kadikoy': {
    taskId: 'task-kadikoy',
    title: bi('Table in Kadıköy', "Kadıköy'de masa"),
    status: 'running',
    steps: [
      planStep('kad-1', 1, 'calendar', 'done', bi('Saturday 20:00 is free', 'Cumartesi 20.00 boş'), '11:05'),
      planStep('kad-2', 2, 'prices', 'done', bi('Found 3 places for 4 people', '4 kişilik 3 yer bulundu'), '11:09', 2),
      planStep('kad-3', 3, 'booking', 'running', bi('Checking free tables', 'Boş masalar kontrol ediliyor'), '', 2),
      planStep('kad-4', 4, 'booking', 'next', bi('Ask you to approve the table', 'Masayı onaylaman istenecek')),
    ],
    now: { agentLabel: STEP_AGENT_LABELS.booking, title: bi('Checking tables for 4 on Saturday at 20:00', 'Cumartesi 20.00 için 4 kişilik masalar kontrol ediliyor'), prices: [] },
    recheckFailed: false,
    noValidOption: false,
    request: bi('A dinner table in Kadıköy for 4 on Saturday at 20:00, up to ₺3.000', "Kadıköy'de cumartesi 20.00 için 4 kişilik akşam yemeği masası, en fazla ₺3.000"),
    found: [
      { id: 'moda', kind: 'table', name: 'Moda Teras Mutfak', summary: bi('Indoor table for 4 · 6 min walk from the pier · 4.5 ★', 'İç mekânda 4 kişilik masa · iskeleye 6 dk · 4.5 ★'), price: 2600, priceNote: bi('about, for 4', '4 kişi, yaklaşık'), source: TABLE_SOURCE, best: true },
      { id: 'yeldegirmeni', kind: 'table', name: 'Yeldeğirmeni Bistro', summary: bi('Quiet corner table · 4.3 ★', 'Sessiz köşe masası · 4.3 ★'), price: 2200, priceNote: bi('about, for 4', '4 kişi, yaklaşık'), source: TABLE_SOURCE },
      { id: 'bahariye', kind: 'table', name: 'Bahariye Sofrası', summary: bi('Free at 20:30, not 20:00', "20.00'de değil, 20.30'da boş"), price: 2900, priceNote: bi('about, for 4', '4 kişi, yaklaşık'), source: TABLE_SOURCE },
    ],
  },
  'task-izmir-bus': {
    taskId: 'task-izmir-bus',
    title: bi('Bus to İzmir', 'İzmir otobüsü'),
    status: 'running',
    steps: [
      planStep('izm-1', 1, 'prices', 'running', bi('Searching buses after 17:00 under ₺700', '17.00 sonrası ₺700 altı otobüsler aranıyor'), '', 2),
      planStep('izm-2', 2, 'booking', 'next', bi('Ask you to approve the ticket', 'Bileti onaylaman istenecek')),
      planStep('izm-3', 3, 'booking', 'next', bi('Buy the ticket', 'Bileti al')),
    ],
    now: { agentLabel: STEP_AGENT_LABELS.prices, title: bi('Comparing Friday evening buses to İzmir', 'Cuma akşamı İzmir otobüsleri karşılaştırılıyor'), prices: [] },
    recheckFailed: false,
    noValidOption: false,
    request: bi('A bus to İzmir on Friday after 17:00, under ₺700, window seat', 'Cuma 17.00 sonrası İzmir otobüsü, ₺700 altı, cam kenarı'),
    found: [
      { id: 'bus-1830', kind: 'bus', name: bi('Friday 18:30 · seat 14', 'Cuma 18.30 · koltuk 14'), summary: bi('Window seat · 8 h 10 min', 'Cam kenarı · 8 sa 10 dk'), price: 620, source: BUS_SOURCE, best: true },
      { id: 'bus-2100', kind: 'bus', name: bi('Friday 21:00 · seat 3', 'Cuma 21.00 · koltuk 3'), summary: bi('Window seat · overnight', 'Cam kenarı · gece yolculuğu'), price: 680, source: BUS_SOURCE },
    ],
  },
  'task-flat': {
    taskId: 'task-flat',
    title: bi('2+1 flat in Çankaya', "Çankaya'da 2+1 ev"),
    status: 'running',
    steps: [
      planStep('flat-1', 1, 'calendar', 'done', bi('Understood budget and area', 'Bütçe ve bölge anlaşıldı'), '08:40'),
      planStep('flat-2', 2, 'prices', 'running', bi('Searching 2+1 flats near the metro', 'Metroya yakın 2+1 evler aranıyor'), '', 3),
      planStep('flat-3', 3, 'messages', 'next', bi('Ask you which flats to view', 'Hangi evleri görmek istediğin sorulacak')),
      planStep('flat-4', 4, 'messages', 'next', bi('Arrange the viewings', 'Ev ziyaretlerini ayarla'), '', 2),
      planStep('flat-5', 5, 'calendar', 'next', bi('Add the viewings to your calendar', 'Ziyaretleri takvimine ekle')),
    ],
    now: { agentLabel: STEP_AGENT_LABELS.prices, title: bi('Looking at flats up to ₺22.000 near the metro', "Metroya yakın ₺22.000'ye kadar evlere bakılıyor"), prices: [] },
    recheckFailed: false,
    noValidOption: false,
    request: bi('A 2+1 flat in Çankaya near the metro, up to ₺22.000 a month, by February', "Çankaya'da metroya yakın 2+1 ev, aylık en fazla ₺22.000, Şubat'a kadar"),
    found: [
      { id: 'flat-kizilay', kind: 'home', name: bi('2+1 near Kızılay, 90 m²', "Kızılay'a yakın 2+1, 90 m²"), summary: bi('4 min to the metro · 3rd floor · heating included', 'Metroya 4 dk · 3. kat · kombili'), price: 21500, priceNote: bi('/ month', '/ ay'), source: FLAT_SOURCE, best: true },
      { id: 'flat-bahcelievler', kind: 'home', name: bi('2+1 in Bahçelievler, 85 m²', "Bahçelievler'de 2+1, 85 m²"), summary: bi('8 min to the metro · balcony', 'Metroya 8 dk · balkonlu'), price: 19800, priceNote: bi('/ month', '/ ay'), source: FLAT_SOURCE },
      { id: 'flat-ayranci', kind: 'home', name: bi('2+1 in Ayrancı, 100 m²', "Ayrancı'da 2+1, 100 m²"), summary: bi('15 min to the metro · over your budget', 'Metroya 15 dk · bütçenin üstünde'), price: 23500, priceNote: bi('/ month', '/ ay'), source: FLAT_SOURCE },
    ],
  },
};

/** The finished tasks under "Done" end on their own last step, not on the Antalya booking. */
for (const task of DONE_TASKS) {
  taskPlansRaw[task.id] = {
    taskId: task.id,
    title: task.title,
    status: 'done',
    steps: [
      planStep(`${task.id}-1`, 1, 'calendar', 'done', bi('Understood what you asked', 'Ne istediğin anlaşıldı'), '09:00'),
      planStep(`${task.id}-2`, 2, 'messages', 'done', task.ending, '09:30'),
    ],
    now: null,
    recheckFailed: false,
    noValidOption: false,
  };
}

/**
 * A task made on 18 or in the chat ("Kadıköy'de cumartesi 4 kişilik masa") gets its own
 * plan built from what Beemy understood, so it never opens the Antalya trip
 * (phone test, 17 Dec). It waits at "looking for options" until the planner (BM-033) runs it.
 */
export type NewTaskFacts = { id: Id; title: string; when: string | null; who: string | null; budget: string | null };

const clock = (d: Date) => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;

export function registerTaskPlan(task: NewTaskFacts, now: Date = new Date()): void {
  const facts = [task.when, task.who, task.budget].filter((f): f is string => !!f).join(' · ');
  taskPlansRaw[task.id] = {
    taskId: task.id,
    title: task.title,
    status: 'running',
    steps: [
      {
        id: `${task.id}-1`,
        order: 1,
        title: bi('Understood what you asked', 'Ne istediğin anlaşıldı'),
        agent: 'calendar',
        status: 'done',
        detail: atTime(STEP_AGENT_LABELS.calendar, clock(now)),
        at: now.toISOString(),
        estimateMin: 1,
      },
      planStep(`${task.id}-2`, 2, 'prices', 'running', bi('Looking for options that fit', 'Uygun seçenekler aranıyor'), '', 3),
      planStep(`${task.id}-3`, 3, 'booking', 'next', bi('Ask you before anything is booked', 'Bir şey ayırtılmadan önce sana sorulacak')),
    ],
    now: {
      agentLabel: STEP_AGENT_LABELS.prices,
      title: facts ? bi(`Looking for: ${task.title} · ${facts}`, `Aranıyor: ${task.title} · ${facts}`) : bi(`Looking for: ${task.title}`, `Aranıyor: ${task.title}`),
      prices: [],
    },
    recheckFailed: false,
    noValidOption: false,
  };
  plans.delete(task.id);
  lastChange.delete(task.id);
}

/** The task's own plan, or the Antalya sample for any other id. */
const isSample = (taskId: Id): boolean => !Object.prototype.hasOwnProperty.call(taskPlansRaw, taskId);
const baseFor = (taskId: Id): Raw<Plan> => (isSample(taskId) ? samplePlanRaw : taskPlansRaw[taskId]);

/** The sample in English (older code and tests use this name). */
export const samplePlan: Plan = localize<Plan>(samplePlanRaw, 'en');

/** What the screens and tests get: the stored plan in one language. */
const out = (plan: Raw<Plan>, lang: Lang = 'en'): Plan => localize<Plan>(plan, lang);

const plans = new Map<Id, Raw<Plan>>();
const lastChange = new Map<Id, number>();

/** In the app the sample plan moves by itself every few seconds; tests turn this off. */
export const AUTO_ADVANCE_MS = 4000;
let autoAdvance = true;
export function setPlanAutoAdvance(on: boolean) {
  autoAdvance = on;
}

function stored(taskId: Id): Raw<Plan> {
  let plan = plans.get(taskId);
  if (!plan) {
    plan = { ...clone(baseFor(taskId)), taskId };
    plans.set(taskId, plan);
    lastChange.set(taskId, Date.now());
  }
  return plan;
}

/** Live demo: one tick every AUTO_ADVANCE_MS while something can still move. */
function autoTick(taskId: Id) {
  if (!autoAdvance || !isSample(taskId)) return;
  const since = Date.now() - (lastChange.get(taskId) ?? Date.now());
  if (since < AUTO_ADVANCE_MS) return;
  const before = JSON.stringify(stored(taskId));
  advancePlan(taskId);
  if (JSON.stringify(stored(taskId)) !== before) lastChange.set(taskId, Date.now());
}

/** Steps done, counting the running one as progress (the counter on 22). */
export function progressOf(plan: Plan): { done: number; total: number; minutesLeft: number } {
  const done = plan.steps.filter((s) => s.status === 'done').length;
  const running = plan.steps.some((s) => s.status === 'running') ? 1 : 0;
  const minutesLeft = plan.steps.filter((s) => s.status !== 'done').reduce((sum, s) => sum + s.estimateMin, 0);
  return { done: done + running, total: plan.steps.length, minutesLeft };
}

/** taskService.get(id) + agentService.plan(id) */
export function getPlan(taskId: Id, lang: Lang = 'en'): Promise<Result<Plan>> {
  return run('tasks', () => {
    autoTick(taskId);
    return out(stored(taskId), lang);
  });
}

/** taskService.subscribe(id): polls every `intervalMs` (3 s); returns the unsubscribe function. */
export function subscribePlan(taskId: Id, onUpdate: (plan: Plan) => void, onError: (e: unknown) => void, intervalMs = 3000, lang: Lang = 'en'): () => void {
  const timer = setInterval(() => {
    getPlan(taskId, lang).then(({ data }) => onUpdate(data), onError);
  }, intervalMs);
  return () => clearInterval(timer);
}

/** agentService.getAgents(taskId): one card per agent in the plan, status from its steps. */
export function getAgents(taskId: Id, lang: Lang = 'en'): Promise<Result<{ agents: Agent[]; limits: AgentLimits; title: string }>> {
  return run('tasks', () => {
    const plan = stored(taskId);
    const names = [...new Set(plan.steps.map((s) => s.agent))];
    const agents: Raw<Agent>[] = names.map((name) => {
      const steps = plan.steps.filter((s) => s.agent === name);
      const status: AgentStatus = steps.some((s) => s.status === 'blocked')
        ? 'blocked'
        : steps.some((s) => s.status === 'waiting')
          ? 'needs_you'
          : steps.some((s) => s.status === 'running' || s.status === 'next')
            ? 'working'
            : 'done';
      return { name, label: AGENT_LABELS[name], status, lastAction: lastActionOf(name, steps, status, isSample(taskId)) };
    });
    return localize<{ agents: Agent[]; limits: AgentLimits; title: string }>({ agents, limits: limitsFor(taskId), title: plan.title }, lang);
  });
}

function lastActionOf(name: AgentName, steps: Raw<Step>[], status: AgentStatus, sample = true): string | Bi {
  if (status === 'needs_you') return bi('Waiting for you', 'Seni bekliyor');
  const running = steps.find((s) => s.status === 'running');
  if (running) return sample && running.id === 's3' ? bi('Comparing 3 hotels', '3 otel karşılaştırılıyor') : running.title;
  const done = [...steps].reverse().find((s) => s.status === 'done');
  if (done) {
    // The Antalya sample's texts from frame 23; other plans show their own step.
    if (sample && name === 'calendar') return bi('Jun 12–15 is free', '12–15 Haz boş');
    if (sample && name === 'flights') return 'TK 2412 · ₺2.340';
    return done.title;
  }
  return steps[0]?.title ?? '';
}

/** Limits come from the task's AuthorityRule (35), default ₺5.000. */
export function limitsFor(taskId: Id): AgentLimits {
  return { booking: readRule(taskId)?.limitPerAction ?? DEFAULT_LIMIT, messages: 'drafts_only', payments: 'always_asks' };
}

/**
 * Moves the sample plan one tick: prices arrive, the running step completes,
 * a waiting step follows the executor (approved on 36 → done, next step runs;
 * cancelled → blocked), and the last step finishes → every step done (44).
 */
export function advancePlan(taskId: Id): Plan {
  const plan = stored(taskId);
  if (plan.status === 'paused' || plan.status === 'stopped' || plan.noValidOption || plan.recheckFailed) return out(plan);
  const pending = plan.now?.prices.find((p) => p.price === null);
  if (pending) {
    pending.price = 9870;
    return out(plan);
  }
  const running = plan.steps.find((s) => s.status === 'running');
  if (running) {
    running.status = 'done';
    running.detail = atTime(STEP_AGENT_LABELS[running.agent], running.order === 5 ? '09:31' : '09:18');
    running.at = running.order === 5 ? '2026-06-01T09:31:00.000Z' : '2026-06-01T09:18:00.000Z';
    running.logEntryId = `sample-plan-${running.order}`;
    plan.now = null;
    plan.status = plan.steps.some((s) => s.status === 'waiting') ? 'waiting' : plan.steps.every((s) => s.status === 'done') ? 'done' : 'running';
    return out(plan);
  }
  const waiting = plan.steps.find((s) => s.status === 'waiting');
  if (waiting?.actionId) {
    const proposal = readProposal(textIn(waiting.actionId, 'en'));
    if (proposal?.recheck?.changed) {
      // BM-045: the re-check right before running found a change → 41 Plan changed.
      const fields = proposal.recheck.diff.map((d) => d.field);
      const trField = { amount: 'fiyat', available: 'müsaitlik', terms: 'koşullar' } as const;
      waiting.detail = bi(`Changed: ${fields.join(', ')}`, `Değişti: ${fields.map((f) => trField[f]).join(', ')}`);
      plan.recheckFailed = true;
      plan.status = 'changed';
    } else if (proposal?.status === 'done') {
      waiting.status = 'done';
      waiting.detail = bi(`You approved · ${STEP_AGENT_LABELS[waiting.agent].en}`, `Onayladın · ${STEP_AGENT_LABELS[waiting.agent].tr}`);
      waiting.at = '2026-06-01T09:25:00.000Z';
      // The real approval entry the executor wrote (opens 46 with who approved and how).
      waiting.logEntryId = readLog().find((e) => e.actionId === waiting.actionId && e.status === 'approved')?.id ?? 'sample-booked';
      const next = plan.steps.find((s) => s.status === 'next');
      if (next) {
        next.status = 'running';
        next.detail = atTime(STEP_AGENT_LABELS[next.agent], NOW_WORD);
        plan.now = { agentLabel: STEP_AGENT_LABELS[next.agent], title: bi('Completing the booking at Kervan', "Kervan'da rezervasyon tamamlanıyor"), prices: [] };
        plan.status = 'running';
      } else {
        plan.status = 'done';
      }
    } else if (proposal?.status === 'cancelled' || proposal?.status === 'blocked') {
      waiting.status = 'blocked';
      waiting.detail = proposal.status === 'cancelled' ? bi('You cancelled this.', 'Bunu iptal ettin.') : proposal.decision.reason;
      plan.status = 'stopped';
    }
    return out(plan);
  }
  return out(plan);
}

/** Test helper: every step done → the screen replaces itself with 44. */
export function completePlan(taskId: Id): Plan {
  const plan = stored(taskId);
  plan.steps.forEach((s) => {
    s.status = 'done';
    s.logEntryId = s.logEntryId ?? `sample-plan-${s.order}`;
  });
  plan.now = null;
  plan.status = 'done';
  return out(plan);
}

/** Test and demo helper: nothing fits the constraints → the screen opens 42 No valid option (BM-048). */
export function failOptions(taskId: Id): Plan {
  const plan = stored(taskId);
  plan.noValidOption = true;
  plan.status = 'stopped';
  plan.now = null;
  return out(plan);
}

/** 40 Emergency stop: every running or waiting plan pauses. Returns the ids that changed. */
export function pausePlans(): Id[] {
  const paused: Id[] = [];
  for (const plan of plans.values()) {
    if (plan.status === 'running' || plan.status === 'waiting') {
      plan.status = 'paused';
      paused.push(textIn(plan.taskId, 'en'));
    }
  }
  return paused;
}

/** "Resume all" after an emergency stop: paused plans run again (waiting if a step still waits). */
export function resumePlans(): Id[] {
  const resumed: Id[] = [];
  for (const plan of plans.values()) {
    if (plan.status !== 'paused') continue;
    plan.status = plan.steps.some((s) => s.status === 'waiting') ? 'waiting' : 'running';
    lastChange.set(textIn(plan.taskId, 'en'), Date.now());
    resumed.push(textIn(plan.taskId, 'en'));
  }
  return resumed;
}

/** 42 "Stop this task": the task ends with status stopped. */
export function stopPlan(taskId: Id): Plan {
  const plan = stored(taskId);
  plan.status = 'stopped';
  plan.now = null;
  return out(plan);
}

/** 42 "Try with these changes": the plan starts over with the new definition. */
export function restartPlan(taskId: Id): Plan {
  const fresh: Raw<Plan> = { ...clone(baseFor(taskId)), taskId, title: stored(taskId).title };
  plans.set(taskId, fresh);
  lastChange.set(taskId, Date.now());
  return out(fresh);
}

/** 41 "Accept the new plan" within the limit: the plan runs again (BM-056). */
export function acceptChangedPlan(taskId: Id): Plan {
  const plan = stored(taskId);
  plan.recheckFailed = false;
  plan.status = plan.steps.some((s) => s.status === 'waiting') ? 'waiting' : 'running';
  lastChange.set(taskId, Date.now());
  return out(plan);
}

/** Test helper: the re-check (BM-045) failed → 41 Plan changed. */
export function failRecheck(taskId: Id): Plan {
  const plan = stored(taskId);
  plan.recheckFailed = true;
  plan.status = 'changed';
  return out(plan);
}

export function readPlan(taskId: Id, lang: Lang = 'en'): Plan | null {
  const plan = plans.get(taskId);
  return plan ? out(plan, lang) : null;
}

/** Tests call this in beforeEach. */
export function resetPlanMock() {
  plans.clear();
  lastChange.clear();
  autoAdvance = false; // tests move the plan with advancePlan()
}
