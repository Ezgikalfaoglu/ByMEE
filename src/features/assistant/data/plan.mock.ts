/**
 * Mock plan and agents for 22 Live plan and 23 Agents (BM-034, BM-035, Berfin).
 *
 * Same names as the doc's service table: taskService.get(id) + subscribe(id),
 * agentService.plan(id), agentService.getAgents(taskId). The planner and the
 * shared tool interface are BM-033 (Eda); until then the sample plan is the
 * Antalya trip on the Figma frames and `advancePlan()` moves it forward.
 * Goes through `run('tasks', …)` like every mock; subscribe polls every 3 s.
 */

import { isDemo } from '@/edition';
import { readProposal } from '@/execution/executor';
import { readLog } from '@/execution/log';
import type { AgentName } from '@/execution/types';
import { clone, run, type Result } from '@/services';
import type { Id, IsoDateTime, Lang, Money } from '@/types/common';
import { bi, localize, textIn, type Bi, type Raw } from '../../authority/lib/localize';
import { readRule } from '../../authority/data/authority.mock';
import { DEFAULT_LIMIT } from '../../authority/lib/authority';
import { DONE_TASKS } from '../../task-tools/data/doneTasks';
import { setRequestWhat } from '../../authority/data/actions.mock';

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
  /** What the live card says while this step runs, e.g. "Writing 3 versions of the cover letter". */
  nowTitle?: string;
  /** Second line once this step waits for you, e.g. "Pick a letter, then approve". */
  waitDetail?: string;
};

export type PriceChip = { name: string; price: Money | null };

export type NowCard = {
  agentLabel: string;
  title: string;
  prices: PriceChip[];
};

/** What a found option looks like, so the right picture is drawn for it. */
export type OptionKind = 'hotel' | 'home' | 'table' | 'bus' | 'job' | 'letter';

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
  /** Where it is on the drawn map, how far, the traffic and the way there (demo data). */
  place?: OptionPlace;
  /** Key facts, e.g. rooms, m², floor for a flat; room and board for a hotel. */
  facts?: OptionFact[];
  /** Pictures to swipe through: sample photos with a caption, drawn pictures when a photo cannot load. */
  photos?: OptionPhoto[];
  /** The full text, for a written option such as a cover letter. */
  body?: string;
  /** Shown only once this step is done (e.g. the letters appear when the writing step finishes). */
  shownAfter?: Id;
};

export type OptionFact = { label: string; value: string };

/** Icon names the drawn pictures use (Feather). */
export type PhotoIcon = 'home' | 'moon' | 'coffee' | 'droplet' | 'sun' | 'tv' | 'wind' | 'book-open' | 'star' | 'map' | 'file-text';

/**
 * A picture of a found option. `uri`: a real photo (Unsplash, free to use under the Unsplash License),
 * shown as a sample of that kind of place, never as the named place itself; the drawn picture
 * (icon + caption) stays as the fallback when the photo cannot load (offline, blocked).
 */
export type OptionPhoto = { icon: PhotoIcon; caption: string; uri?: string };

/** An Unsplash photo by its id, sized for the phone gallery. */
export const photo = (id: string) => `https://images.unsplash.com/photo-${id}?auto=format&fit=crop&w=900&q=70`;

export type Traffic = 'light' | 'moderate' | 'heavy';

/** A spot on the drawn map: 0 to 100 across (x) and down (y). */
export type MapPoint = { x: number; y: number };

export type OptionPlace = {
  at: MapPoint;
  /** e.g. "1.4 km" / "1,4 km". */
  distance: string;
  walkMin?: number;
  driveMin: number;
  /** Traffic on the drive there now. */
  traffic: Traffic;
  /** The way from you, point by point; each point says the traffic on the stretch that ends there. */
  route: (MapPoint & { traffic: Traffic })[];
  directions: string[];
};

/** The drawn map behind the found options: where you start and where the water is. */
export type PlanMap = {
  area: string;
  /** Where the distances are measured from, e.g. "Kadıköy pier (demo location)". */
  from: string;
  you: MapPoint;
  water?: { x: number; y: number; w: number; h: number }[];
};

export type Plan = {
  taskId: Id;
  title: string;
  /** What the person asked, as the first message in the chat view. */
  request?: string;
  /** What the agents found so far (22 shows them as cards with a picture and the source). */
  found?: FoundOption[];
  /** The map the found options sit on (tasks about places). */
  map?: PlanMap;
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
const LETTER_SOURCE = bi('Written by Beemy from your CV · demo data', 'CV’nden Beemy yazdı · demo veri');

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
    {
      id: 'kervan', kind: 'hotel', name: 'Lara Kervan Otel', summary: bi('Sea view · free cancellation · 4.6 ★', 'Deniz manzarası · ücretsiz iptal · 4.6 ★'), price: 8450, priceNote: bi('3 nights', '3 gece'), source: HOTEL_SOURCE, best: true,
      facts: [{ label: bi('Room', 'Oda'), value: bi('Double, sea view', 'Çift kişilik, deniz manzaralı') }, { label: bi('Board', 'Pansiyon'), value: bi('Breakfast', 'Kahvaltı dahil') }, { label: bi('Rating', 'Puan'), value: bi('4.6 ★', '4.6 ★') }, { label: bi('Beach', 'Plaj'), value: bi('Own beach', 'Özel plaj') }],
      photos: [{ icon: 'moon', caption: bi('Room', 'Oda'), uri: photo('1611892440504-42a792e24d32') }, { icon: 'sun', caption: bi('Sea view', 'Deniz manzarası'), uri: photo('1757924382007-7b3228526d09') }, { icon: 'droplet', caption: bi('Pool', 'Havuz'), uri: photo('1551882547-ff40c63fe5fa') }, { icon: 'coffee', caption: bi('Breakfast', 'Kahvaltı'), uri: photo('1525351484163-7529414344d8') }],
      place: {
        at: { x: 70, y: 66 }, distance: bi('9 km', '9 km'), driveMin: 15, traffic: 'light',
        route: [{ x: 84, y: 22, traffic: 'light' }, { x: 80, y: 42, traffic: 'light' }, { x: 74, y: 56, traffic: 'light' }, { x: 70, y: 66, traffic: 'light' }],
        directions: [bi('Leave the airport on the coast road to Lara', 'Havalimanından Lara yönüne sahil yoluna çık'), bi('Go straight for 7 km', '7 km düz devam et'), bi('The hotel is on your left, by the sea', 'Otel solda, deniz kenarında')],
      },
    },
    {
      id: 'sealife', kind: 'hotel', name: 'Sealife Resort', summary: bi('Pool · 4.4 ★ · 86% match', 'Havuz · 4.4 ★ · %86 uyum'), price: 9120, priceNote: bi('3 nights', '3 gece'), source: HOTEL_SOURCE,
      facts: [{ label: bi('Room', 'Oda'), value: bi('Double, pool view', 'Çift kişilik, havuz manzaralı') }, { label: bi('Board', 'Pansiyon'), value: bi('Half board', 'Yarım pansiyon') }, { label: bi('Rating', 'Puan'), value: bi('4.4 ★', '4.4 ★') }, { label: bi('Beach', 'Plaj'), value: bi('Across the road', 'Yolun karşısında') }],
      photos: [{ icon: 'droplet', caption: bi('Pool', 'Havuz'), uri: photo('1623718649591-311775a30c43') }, { icon: 'moon', caption: bi('Room', 'Oda'), uri: photo('1618773928121-c32242e63f39') }, { icon: 'sun', caption: bi('Beach', 'Plaj'), uri: photo('1584132869994-873f9363a562') }, { icon: 'coffee', caption: bi('Restaurant', 'Restoran'), uri: photo('1765360773028-6affda725695') }],
      place: {
        at: { x: 26, y: 66 }, distance: bi('18 km', '18 km'), driveMin: 30, traffic: 'moderate',
        route: [{ x: 84, y: 22, traffic: 'light' }, { x: 62, y: 30, traffic: 'moderate' }, { x: 40, y: 40, traffic: 'heavy' }, { x: 30, y: 54, traffic: 'moderate' }, { x: 26, y: 66, traffic: 'light' }],
        directions: [bi('Take the airport road to the city centre', 'Havalimanı yolundan şehir merkezine git'), bi('Cross the centre towards Konyaaltı', 'Merkezden Konyaaltı yönüne geç'), bi('Turn left to the beach, the resort is on the right', 'Sahile sola dön, otel sağda')],
      },
    },
    {
      id: 'rixos', kind: 'hotel', name: 'Rixos Park', summary: bi('All inclusive · 71% match', 'Her şey dahil · %71 uyum'), price: 9870, priceNote: bi('3 nights', '3 gece'), source: HOTEL_SOURCE,
      facts: [{ label: bi('Room', 'Oda'), value: bi('Double, garden view', 'Çift kişilik, bahçe manzaralı') }, { label: bi('Board', 'Pansiyon'), value: bi('All inclusive', 'Her şey dahil') }, { label: bi('Rating', 'Puan'), value: bi('4.2 ★', '4.2 ★') }, { label: bi('Beach', 'Plaj'), value: bi('Shuttle', 'Servisle') }],
      photos: [{ icon: 'moon', caption: bi('Room', 'Oda'), uri: photo('1759328257280-28bdb3050be3') }, { icon: 'star', caption: bi('Garden', 'Bahçe'), uri: photo('1667687721690-1afc7da46f25') }, { icon: 'droplet', caption: bi('Pool', 'Havuz'), uri: photo('1549294413-26f195200c16') }, { icon: 'coffee', caption: bi('Restaurant', 'Restoran'), uri: photo('1765021097487-6da56c1ce412') }],
      place: {
        at: { x: 50, y: 62 }, distance: bi('12 km', '12 km'), driveMin: 22, traffic: 'heavy',
        route: [{ x: 84, y: 22, traffic: 'light' }, { x: 66, y: 34, traffic: 'heavy' }, { x: 56, y: 48, traffic: 'heavy' }, { x: 50, y: 62, traffic: 'moderate' }],
        directions: [bi('Take the airport road to the city centre', 'Havalimanı yolundan şehir merkezine git'), bi('Turn left at the second junction', 'İkinci kavşaktan sola dön'), bi('The hotel is at the end of the road', 'Otel yolun sonunda')],
      },
    },
  ],
  map: {
    area: 'Antalya',
    from: bi('Antalya Airport (demo location)', 'Antalya Havalimanı (demo konum)'),
    you: { x: 84, y: 22 },
    water: [{ x: 0, y: 76, w: 100, h: 24 }],
  },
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
      { ...planStep('int-4', 4, 'messages', 'next', bi('Ask you to check the application', 'Başvuruyu kontrol etmen istenecek')), actionId: 'send-intern', waitDetail: bi('3 letters are ready · pick one, then approve', '3 ön yazı hazır · birini seç, sonra onayla') },
      { ...planStep('int-5', 5, 'messages', 'next', bi('Send the application to Acme', "Başvuruyu Acme'ye gönder")), nowTitle: bi('Sending the application, CV and letter to Acme HR', 'Başvuru, CV ve ön yazı Acme İK’ya gönderiliyor') },
    ],
    now: { agentLabel: STEP_AGENT_LABELS.messages, title: bi('Writing 3 versions of the cover letter with the CV you chose', 'Seçtiğin CV ile 3 farklı ön yazı yazılıyor'), prices: [] },
    recheckFailed: false,
    noValidOption: false,
    request: bi('Apply to the Acme Software internship before Friday', 'Cuma kapanmadan Acme Software stajına başvur'),
    found: [
      { id: 'acme-intern', kind: 'job', name: bi('Software intern · Acme Software', 'Yazılım stajyeri · Acme Software'), summary: bi('Ankara · hybrid · closes Friday', 'Ankara · hibrit · Cuma kapanıyor'), price: null, source: bi('Job postings · demo data', 'İş ilanları · demo veri'), best: true },
      {
        id: 'letter-project', kind: 'letter', shownAfter: 'int-3', best: true, price: null, source: LETTER_SOURCE,
        name: bi('Cover letter A · project-led', 'Ön yazı A · proje odaklı'),
        summary: bi('Opens with your React project · 180 words', 'React projenle açılıyor · 180 kelime'),
        facts: [{ label: bi('Tone', 'Ton'), value: bi('Confident', 'Kendinden emin') }, { label: bi('Length', 'Uzunluk'), value: bi('180 words', '180 kelime') }, { label: bi('Language', 'Dil'), value: bi('English', 'İngilizce') }, { label: bi('Fits the posting', 'İlana uyum'), value: '92%' }],
        body: bi(
          "Dear Acme Software team,\n\nI am a fourth-year software engineering student and I would like to apply for your software internship in Ankara. This year I led the build of Beemy, a React Native assistant app, from the first screens to a working demo, so I know how it feels to ship a real feature with a team.\n\nYour posting asks for React, teamwork and clear communication. In Beemy I wrote the screens, set up the tests and kept the team's tasks moving each week. I would bring the same care to your products.\n\nI have attached my CV. I would be glad to talk about how I can help your team this summer.\n\nBest regards,\nElif",
          "Sayın Acme Software ekibi,\n\nYazılım mühendisliği son sınıf öğrencisiyim ve Ankara'daki yazılım stajınıza başvurmak istiyorum. Bu yıl React Native ile geliştirilen asistan uygulaması Beemy'nin ilk ekranlarından çalışan demosuna kadar yapımını yürüttüm; bir ekiple gerçek bir özelliği yayına almanın nasıl olduğunu biliyorum.\n\nİlanınızda React, takım çalışması ve açık iletişim isteniyor. Beemy'de ekranları yazdım, testleri kurdum ve ekibin işlerini her hafta takip ettim. Aynı özeni sizin ürünlerinize de getiririm.\n\nCV'm ektedir. Bu yaz ekibinize nasıl katkı sağlayabileceğimi konuşmaktan memnuniyet duyarım.\n\nSaygılarımla,\nElif",
        ),
      },
      {
        id: 'letter-short', kind: 'letter', shownAfter: 'int-3', price: null, source: LETTER_SOURCE,
        name: bi('Cover letter B · short', 'Ön yazı B · kısa'),
        summary: bi('Straight to the point · 95 words', 'Doğrudan konuya giriyor · 95 kelime'),
        facts: [{ label: bi('Tone', 'Ton'), value: bi('Simple', 'Sade') }, { label: bi('Length', 'Uzunluk'), value: bi('95 words', '95 kelime') }, { label: bi('Language', 'Dil'), value: bi('English', 'İngilizce') }, { label: bi('Fits the posting', 'İlana uyum'), value: '81%' }],
        body: bi(
          "Dear Acme Software team,\n\nI would like to apply for your software internship in Ankara. I am a fourth-year software engineering student, I build mobile apps with React Native and I enjoy working in a team.\n\nMy CV is attached. I am free to start in June and can work in the office three days a week.\n\nThank you for your time,\nElif",
          "Sayın Acme Software ekibi,\n\nAnkara'daki yazılım stajınıza başvurmak istiyorum. Yazılım mühendisliği son sınıf öğrencisiyim, React Native ile mobil uygulamalar geliştiriyorum ve ekip içinde çalışmayı seviyorum.\n\nCV'm ektedir. Haziran'da başlayabilirim ve haftada üç gün ofiste çalışabilirim.\n\nZaman ayırdığınız için teşekkürler,\nElif",
        ),
      },
      {
        id: 'letter-team', kind: 'letter', shownAfter: 'int-3', price: null, source: LETTER_SOURCE,
        name: bi('Cover letter C · teamwork', 'Ön yazı C · takım çalışması'),
        summary: bi('Leads with your team and PM role · 160 words', 'Takım ve proje yöneticiliği rolünle açılıyor · 160 kelime'),
        facts: [{ label: bi('Tone', 'Ton'), value: bi('Warm', 'Sıcak') }, { label: bi('Length', 'Uzunluk'), value: bi('160 words', '160 kelime') }, { label: bi('Language', 'Dil'), value: bi('English', 'İngilizce') }, { label: bi('Fits the posting', 'İlana uyum'), value: '86%' }],
        body: bi(
          "Dear Acme Software team,\n\nI am applying for your software internship in Ankara. In my graduation project I work as the project manager of a five-person team: I plan the sprints, review the pull requests and test every release before the demo.\n\nThat taught me to write code others can read and to ask good questions early. I would love to learn from your engineers and help with real work from the first week.\n\nMy CV is attached. Thank you for considering me.\n\nKind regards,\nElif",
          "Sayın Acme Software ekibi,\n\nAnkara'daki yazılım stajınıza başvuruyorum. Bitirme projemde beş kişilik bir ekibin proje yöneticisiyim: sprintleri planlıyor, pull request'leri inceliyor ve her sürümü demodan önce test ediyorum.\n\nBu bana başkalarının okuyabileceği kod yazmayı ve doğru soruları erken sormayı öğretti. Mühendislerinizden öğrenmek ve ilk haftadan gerçek işlere katkı vermek isterim.\n\nCV'm ektedir. Değerlendirmeniz için teşekkür ederim.\n\nSaygılarımla,\nElif",
        ),
      },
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
      { ...planStep('kad-4', 4, 'booking', 'next', bi('Ask you to approve the table', 'Masayı onaylaman istenecek')), actionId: 'book-kadikoy', waitDetail: bi('Moda Teras Mutfak has a table · approve to book', 'Moda Teras Mutfak’ta masa var · ayırtmak için onayla') },
      { ...planStep('kad-5', 5, 'booking', 'next', bi('Book the table', 'Masayı ayırt')), nowTitle: bi('Booking the table for 4 at Moda Teras Mutfak', 'Moda Teras Mutfak’ta 4 kişilik masa ayırtılıyor') },
    ],
    now: { agentLabel: STEP_AGENT_LABELS.booking, title: bi('Checking tables for 4 on Saturday at 20:00', 'Cumartesi 20.00 için 4 kişilik masalar kontrol ediliyor'), prices: [] },
    recheckFailed: false,
    noValidOption: false,
    request: bi('A dinner table in Kadıköy for 4 on Saturday at 20:00, up to ₺3.000', "Kadıköy'de cumartesi 20.00 için 4 kişilik akşam yemeği masası, en fazla ₺3.000"),
    found: [
      {
        id: 'moda', kind: 'table', name: 'Moda Teras Mutfak', summary: bi('Indoor table for 4 · 4.5 ★', 'İç mekânda 4 kişilik masa · 4.5 ★'), price: 2600, priceNote: bi('about, for 4', '4 kişi, yaklaşık'), source: TABLE_SOURCE, best: true,
        facts: [{ label: bi('Table', 'Masa'), value: bi('For 4, indoors', '4 kişilik, iç mekân') }, { label: bi('Time', 'Saat'), value: bi('Saturday 20:00', 'Cumartesi 20.00') }, { label: bi('Rating', 'Puan'), value: bi('4.5 ★', '4.5 ★') }, { label: bi('Kitchen', 'Mutfak'), value: bi('Turkish, meze', 'Türk, meze') }],
        photos: [{ icon: 'home', caption: bi('Inside', 'İç mekân'), uri: photo('1559339352-11d035aa65de') }, { icon: 'coffee', caption: bi('Your table', 'Masanız'), uri: photo('1613274554329-70f997f5789f') }, { icon: 'sun', caption: bi('Terrace', 'Teras'), uri: photo('1679394900352-05fd1ed3ed48') }],
        place: {
          at: { x: 38, y: 82 }, distance: bi('1.4 km', '1,4 km'), walkMin: 18, driveMin: 9, traffic: 'moderate',
          route: [{ x: 30, y: 38, traffic: 'light' }, { x: 34, y: 52, traffic: 'light' }, { x: 36, y: 68, traffic: 'moderate' }, { x: 38, y: 82, traffic: 'moderate' }],
          directions: [bi('From the pier, walk to Moda Street', 'İskeleden Moda Caddesi’ne yürü'), bi('Go south along Moda Street for about 1 km', 'Moda Caddesi boyunca güneye 1 km kadar devam et'), bi('The restaurant is on your left, across from the park', 'Restoran solda, parkın karşısında')],
        },
      },
      {
        id: 'yeldegirmeni', kind: 'table', name: 'Yeldeğirmeni Bistro', summary: bi('Quiet corner table · 4.3 ★', 'Sessiz köşe masası · 4.3 ★'), price: 2200, priceNote: bi('about, for 4', '4 kişi, yaklaşık'), source: TABLE_SOURCE,
        facts: [{ label: bi('Table', 'Masa'), value: bi('For 4, corner', '4 kişilik, köşe') }, { label: bi('Time', 'Saat'), value: bi('Saturday 20:00', 'Cumartesi 20.00') }, { label: bi('Rating', 'Puan'), value: bi('4.3 ★', '4.3 ★') }, { label: bi('Kitchen', 'Mutfak'), value: bi('Bistro', 'Bistro') }],
        photos: [{ icon: 'home', caption: bi('Inside', 'İç mekân'), uri: photo('1517248135467-4c7edcad34c4') }, { icon: 'coffee', caption: bi('Your table', 'Masanız'), uri: photo('1583354608715-177553a4035e') }, { icon: 'book-open', caption: bi('Menu', 'Menü'), uri: photo('1731412235213-678ada5cd36b') }],
        place: {
          at: { x: 46, y: 14 }, distance: bi('0.9 km', '0,9 km'), walkMin: 12, driveMin: 7, traffic: 'light',
          route: [{ x: 30, y: 38, traffic: 'light' }, { x: 36, y: 30, traffic: 'light' }, { x: 42, y: 22, traffic: 'light' }, { x: 46, y: 14, traffic: 'light' }],
          directions: [bi('From the pier, walk north past the station', 'İskeleden istasyonun önünden kuzeye yürü'), bi('Turn right into the Yeldeğirmeni streets', 'Sağa, Yeldeğirmeni sokaklarına dön'), bi('The bistro is on the corner', 'Bistro köşede')],
        },
      },
      {
        id: 'bahariye', kind: 'table', name: 'Bahariye Sofrası', summary: bi('Free at 20:30, not 20:00', "20.00'de değil, 20.30'da boş"), price: 2900, priceNote: bi('about, for 4', '4 kişi, yaklaşık'), source: TABLE_SOURCE,
        facts: [{ label: bi('Table', 'Masa'), value: bi('For 4, by the window', '4 kişilik, cam kenarı') }, { label: bi('Time', 'Saat'), value: bi('Saturday 20:30', 'Cumartesi 20.30') }, { label: bi('Rating', 'Puan'), value: bi('4.1 ★', '4.1 ★') }, { label: bi('Kitchen', 'Mutfak'), value: bi('Home cooking', 'Ev yemekleri') }],
        photos: [{ icon: 'home', caption: bi('Inside', 'İç mekân'), uri: photo('1667388969250-1c7220bf3f37') }, { icon: 'coffee', caption: bi('Your table', 'Masanız'), uri: photo('1786209677036-1580ca1b280d') }, { icon: 'book-open', caption: bi('Menu', 'Menü'), uri: photo('1761515397001-c8e82879c4c0') }],
        place: {
          at: { x: 72, y: 52 }, distance: bi('1.6 km', '1,6 km'), walkMin: 20, driveMin: 14, traffic: 'heavy',
          route: [{ x: 30, y: 38, traffic: 'moderate' }, { x: 42, y: 44, traffic: 'heavy' }, { x: 58, y: 48, traffic: 'heavy' }, { x: 72, y: 52, traffic: 'moderate' }],
          directions: [bi('From the pier, walk up to the bull statue', 'İskeleden boğa heykeline doğru yürü'), bi('Go along Bahariye Street to the east', 'Bahariye Caddesi boyunca doğuya git'), bi('The restaurant is on the right, after the opera house', 'Restoran sağda, operanın biraz ilerisinde')],
        },
      },
    ],
    map: {
      area: 'Kadıköy',
      from: bi('Kadıköy pier (demo location)', 'Kadıköy iskelesi (demo konum)'),
      you: { x: 30, y: 38 },
      water: [{ x: 0, y: 0, w: 20, h: 100 }, { x: 0, y: 90, w: 30, h: 10 }],
    },
  },
  'task-izmir-bus': {
    taskId: 'task-izmir-bus',
    title: bi('Bus to İzmir', 'İzmir otobüsü'),
    status: 'running',
    steps: [
      planStep('izm-1', 1, 'prices', 'running', bi('Searching buses after 17:00 under ₺700', '17.00 sonrası ₺700 altı otobüsler aranıyor'), '', 2),
      { ...planStep('izm-2', 2, 'payments', 'next', bi('Ask you to approve the ticket', 'Bileti onaylaman istenecek')), actionId: 'pay-izmir', waitDetail: bi('Friday 18:30, seat 14 · ₺620 · approve to pay', 'Cuma 18.30, koltuk 14 · ₺620 · ödemek için onayla') },
      { ...planStep('izm-3', 3, 'booking', 'next', bi('Buy the ticket', 'Bileti al')), nowTitle: bi('Buying the Friday 18:30 ticket, seat 14', 'Cuma 18.30 bileti alınıyor, koltuk 14') },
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
      { ...planStep('flat-3', 3, 'messages', 'next', bi('Ask you which flats to view', 'Hangi evleri görmek istediğin sorulacak')), actionId: 'send-flat-viewings', waitDetail: bi('2 flats fit · approve the viewing requests', '2 ev uygun · ziyaret isteklerini onayla') },
      { ...planStep('flat-4', 4, 'messages', 'next', bi('Arrange the viewings', 'Ev ziyaretlerini ayarla'), '', 2), nowTitle: bi('Sending viewing requests for Kızılay and Bahçelievler', 'Kızılay ve Bahçelievler için ziyaret istekleri gönderiliyor') },
      { ...planStep('flat-5', 5, 'calendar', 'next', bi('Add the viewings to your calendar', 'Ziyaretleri takvimine ekle')), nowTitle: bi('Adding Saturday 11:00 and 14:00 to your calendar', 'Cumartesi 11.00 ve 14.00 takvimine ekleniyor') },
    ],
    now: { agentLabel: STEP_AGENT_LABELS.prices, title: bi('Looking at flats up to ₺22.000 near the metro', "Metroya yakın ₺22.000'ye kadar evlere bakılıyor"), prices: [] },
    recheckFailed: false,
    noValidOption: false,
    request: bi('A 2+1 flat in Çankaya near the metro, up to ₺22.000 a month, by February', "Çankaya'da metroya yakın 2+1 ev, aylık en fazla ₺22.000, Şubat'a kadar"),
    found: [
      {
        id: 'flat-kizilay', kind: 'home', name: bi('2+1 near Kızılay, 90 m²', "Kızılay'a yakın 2+1, 90 m²"), summary: bi('3rd floor · heating included', '3. kat · kombili'), price: 21500, priceNote: bi('/ month', '/ ay'), source: FLAT_SOURCE, best: true,
        facts: [{ label: bi('Rooms', 'Oda'), value: bi('2+1', '2+1') }, { label: bi('Size', 'Alan'), value: bi('90 m²', '90 m²') }, { label: bi('Floor', 'Kat'), value: bi('3rd of 5', '3 / 5') }, { label: bi('Heating', 'Isınma'), value: bi('Gas boiler', 'Kombi') }],
        photos: [{ icon: 'tv', caption: bi('Living room', 'Salon'), uri: photo('1583847268964-b28dc8f51f92') }, { icon: 'coffee', caption: bi('Kitchen', 'Mutfak'), uri: photo('1556911220-bff31c812dba') }, { icon: 'moon', caption: bi('Bedroom', 'Yatak odası'), uri: photo('1631049307264-da0ec9d70304') }, { icon: 'droplet', caption: bi('Bathroom', 'Banyo'), uri: photo('1584622650111-993a426fbf0a') }],
        place: {
          at: { x: 56, y: 42 }, distance: bi('0.4 km', '0,4 km'), walkMin: 4, driveMin: 3, traffic: 'moderate',
          route: [{ x: 48, y: 30, traffic: 'moderate' }, { x: 52, y: 36, traffic: 'moderate' }, { x: 56, y: 42, traffic: 'light' }],
          directions: [bi('Leave Kızılay metro by the Güvenpark exit', 'Kızılay metrosundan Güvenpark çıkışından çık'), bi('Walk 300 m along Atatürk Boulevard', 'Atatürk Bulvarı boyunca 300 m yürü'), bi('The building is on the second street to the left', 'Bina soldaki ikinci sokakta')],
        },
      },
      {
        id: 'flat-bahcelievler', kind: 'home', name: bi('2+1 in Bahçelievler, 85 m²', "Bahçelievler'de 2+1, 85 m²"), summary: bi('Balcony · near the metro line', 'Balkonlu · metro hattına yakın'), price: 19800, priceNote: bi('/ month', '/ ay'), source: FLAT_SOURCE,
        facts: [{ label: bi('Rooms', 'Oda'), value: bi('2+1', '2+1') }, { label: bi('Size', 'Alan'), value: bi('85 m²', '85 m²') }, { label: bi('Floor', 'Kat'), value: bi('2nd of 4', '2 / 4') }, { label: bi('Heating', 'Isınma'), value: bi('Central', 'Merkezi') }],
        photos: [{ icon: 'tv', caption: bi('Living room', 'Salon'), uri: photo('1616047006789-b7af5afb8c20') }, { icon: 'sun', caption: bi('Balcony', 'Balkon'), uri: photo('1560448205-d82bf18b9bcf') }, { icon: 'coffee', caption: bi('Kitchen', 'Mutfak'), uri: photo('1600489000022-c2086d79f9d4') }, { icon: 'moon', caption: bi('Bedroom', 'Yatak odası'), uri: photo('1629140727571-9b5c6f6267b4') }],
        place: {
          at: { x: 16, y: 36 }, distance: bi('2.8 km', '2,8 km'), walkMin: 35, driveMin: 12, traffic: 'moderate',
          route: [{ x: 48, y: 30, traffic: 'moderate' }, { x: 36, y: 28, traffic: 'heavy' }, { x: 24, y: 32, traffic: 'moderate' }, { x: 16, y: 36, traffic: 'light' }],
          directions: [bi('Take the metro two stops west, or drive along Gazi Mustafa Kemal Boulevard', 'Metroyla iki durak batıya git ya da Gazi Mustafa Kemal Bulvarı’ndan sür'), bi('Turn left at the 7th Street junction', '7. Cadde kavşağından sola dön'), bi('The flat is in the third building on the right', 'Ev sağdaki üçüncü binada')],
        },
      },
      {
        id: 'flat-ayranci', kind: 'home', name: bi('2+1 in Ayrancı, 100 m²', "Ayrancı'da 2+1, 100 m²"), summary: bi('Quiet street · over your budget', 'Sakin sokak · bütçenin üstünde'), price: 23500, priceNote: bi('/ month', '/ ay'), source: FLAT_SOURCE,
        facts: [{ label: bi('Rooms', 'Oda'), value: bi('2+1', '2+1') }, { label: bi('Size', 'Alan'), value: bi('100 m²', '100 m²') }, { label: bi('Floor', 'Kat'), value: bi('4th of 4', '4 / 4') }, { label: bi('Heating', 'Isınma'), value: bi('Gas boiler', 'Kombi') }],
        photos: [{ icon: 'tv', caption: bi('Living room', 'Salon'), uri: photo('1631679706909-1844bbd07221') }, { icon: 'map', caption: bi('View', 'Manzara'), uri: photo('1776363116182-51694a04a1d5') }, { icon: 'coffee', caption: bi('Kitchen', 'Mutfak'), uri: photo('1484154218962-a197022b5858') }, { icon: 'moon', caption: bi('Bedroom', 'Yatak odası'), uri: photo('1765547090903-348b711f0eee') }],
        place: {
          at: { x: 60, y: 84 }, distance: bi('3.1 km', '3,1 km'), walkMin: 40, driveMin: 15, traffic: 'heavy',
          route: [{ x: 48, y: 30, traffic: 'heavy' }, { x: 52, y: 48, traffic: 'heavy' }, { x: 56, y: 66, traffic: 'moderate' }, { x: 60, y: 84, traffic: 'light' }],
          directions: [bi('Drive south on Atatürk Boulevard', 'Atatürk Bulvarı’ndan güneye sür'), bi('Turn right after Kuğulu Park', 'Kuğulu Park’tan sonra sağa dön'), bi('The flat is up the hill, on the left', 'Ev yokuşun üstünde, solda')],
        },
      },
    ],
    map: {
      area: 'Çankaya',
      from: bi('Kızılay metro (demo location)', 'Kızılay metrosu (demo konum)'),
      you: { x: 48, y: 30 },
    },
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
export type NewTaskFacts = { id: Id; title: string; when: string | null; who: string | null; budget: string | null; goal?: string | null };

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
  // 22 Dec phone test: a new table, flat or bus task stopped at "looking for options" for ever. Until the
  // planner runs it live (BM-033), it plays through with the demo options of the matching sample task
  // (photos, map, directions), shown once the search step is done, and then waits for your pick.
  // The working app (live) never shows the demo's invented places as if Beemy had found them (audit 22 Dec).
  const like = isDemo ? LIKE.find(([re]) => re.test(`${task.title} ${task.goal ?? ''}`))?.[1] : undefined;
  const sample = like ? taskPlansRaw[like] : undefined;
  if (sample?.found?.length) {
    const raw = taskPlansRaw[task.id];
    raw.found = clone(sample.found).map((f) => ({ ...f, shownAfter: `${task.id}-2` }));
    if (sample.map) raw.map = clone(sample.map);
    raw.steps[2] = planStep(`${task.id}-3`, 3, 'booking', 'next', bi('Pick one; I ask before booking', 'Birini seç; ayırtmadan önce sorarım'));
    playable.add(task.id);
  } else playable.delete(task.id);
  plans.delete(task.id);
  lastChange.delete(task.id);
}

/** Which demo sample a new task borrows its options from, by its words. */
const LIKE: [RegExp, Id][] = [
  [/masa|restoran|yemek|kahvaltı|meyhane|table|restaurant|dinner|lunch|brunch/i, 'task-kadikoy'],
  [/(^|\s)ev(\s|$|i\b|e\b)|daire|kiralık|flat|apartment|\brent\b/i, 'task-flat'],
  [/otobüs|bus\b|coach/i, 'task-izmir-bus'],
];
const playable = new Set<Id>();

/** The demo tasks on 20 · My tasks that play through to their own ending (17 Dec: they stopped halfway). */
export const PLAYING_TASKS: Id[] = ['task-internship', 'task-kadikoy', 'task-izmir-bus', 'task-flat'];
const moves = (taskId: Id): boolean =>
  isSample(taskId) || PLAYING_TASKS.includes(taskId) || (playable.has(taskId) && stored(taskId).steps.find((s) => s.status === 'running')?.order === 2);

/** The task's own plan, or the Antalya sample for any other id. */
const isSample = (taskId: Id): boolean => !Object.prototype.hasOwnProperty.call(taskPlansRaw, taskId);
const baseFor = (taskId: Id): Raw<Plan> => (isSample(taskId) ? samplePlanRaw : taskPlansRaw[taskId]);

/** The sample in English (older code and tests use this name). */
export const samplePlan: Plan = localize<Plan>(samplePlanRaw, 'en');

/** What the screens and tests get: the stored plan in one language. */
const out = (plan: Raw<Plan>, lang: Lang = 'en'): Plan => {
  if (!plan.found?.some((f) => f.shownAfter)) return localize<Plan>(plan, lang);
  const doneIds = new Set(plan.steps.filter((s) => s.status === 'done').map((s) => s.id));
  const found = plan.found.filter((f) => !f.shownAfter || doneIds.has(f.shownAfter));
  return localize<Plan>({ ...plan, found }, lang);
};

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
  if (!autoAdvance || !moves(taskId)) return;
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
    if (isSample(taskId)) {
      running.detail = atTime(STEP_AGENT_LABELS[running.agent], running.order === 5 ? '09:31' : '09:18');
      running.at = running.order === 5 ? '2026-06-01T09:31:00.000Z' : '2026-06-01T09:18:00.000Z';
    } else {
      const now = new Date();
      running.detail = atTime(STEP_AGENT_LABELS[running.agent], clock(now));
      running.at = now.toISOString();
    }
    running.logEntryId = `sample-plan-${running.order}`;
    plan.now = null;
    if (!isSample(taskId)) startNext(plan);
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
        plan.now = isSample(taskId)
          ? { agentLabel: STEP_AGENT_LABELS[next.agent], title: bi('Completing the booking at Kervan', "Kervan'da rezervasyon tamamlanıyor"), prices: [] }
          : { agentLabel: STEP_AGENT_LABELS[next.agent], title: next.nowTitle ?? next.title, prices: [] };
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

/**
 * A demo task's own plan, after a step finished with nothing waiting: the next step starts.
 * A step with an approval waits for you (it opens that task's own request, not the Antalya hotel);
 * any other step runs and finishes on the next tick.
 */
function startNext(plan: Raw<Plan>) {
  if (plan.steps.some((s) => s.status === 'waiting' || s.status === 'running')) return;
  const next = plan.steps.find((s) => s.status === 'next');
  if (!next) {
    plan.status = plan.steps.every((s) => s.status === 'done') ? 'done' : plan.status;
    return;
  }
  if (next.actionId) {
    next.status = 'waiting';
    next.detail = next.waitDetail ?? bi('Waiting for your approval', 'Onayını bekliyor');
    plan.status = 'waiting';
    plan.now = null;
  } else {
    next.status = 'running';
    next.detail = atTime(STEP_AGENT_LABELS[next.agent], NOW_WORD);
    plan.now = { agentLabel: STEP_AGENT_LABELS[next.agent], title: next.nowTitle ?? next.title, prices: [] };
    plan.status = 'running';
  }
}

/**
 * "Use this letter": the option becomes the one Beemy goes with, among options of its kind.
 * For a cover letter the approval sheet then names the letter that will really be sent.
 */
export function chooseOption(taskId: Id, optionId: Id, lang: Lang = 'en'): Promise<Result<Plan>> {
  return run('tasks', () => {
    const plan = stored(taskId);
    const chosen = plan.found?.find((f) => f.id === optionId);
    if (!chosen) return out(plan, lang);
    for (const option of plan.found ?? []) if (option.kind === chosen.kind) option.best = option.id === optionId;
    const sendStep = plan.steps.find((s) => s.actionId && s.status !== 'done');
    if (chosen.kind === 'letter' && sendStep?.actionId) {
      const name = typeof chosen.name === 'string' ? bi(chosen.name, chosen.name) : chosen.name;
      setRequestWhat(textIn(sendStep.actionId, 'en'), bi(`Application, CV and ${name.en}`, `Başvuru, CV ve ${name.tr}`));
    }
    return out(plan, lang);
  });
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

/**
 * 22 Dec (Ezgi, Hakan Hoca: "direkt sonuç, yaptım ettim gibi konuşsun; istersek düzenleriz"): a new job
 * does not stop to ask. Beemy goes with its best option at once and the job is done; you can still
 * change the facts, take another option or undo it. Returns the option it went with (null when the
 * job found none).
 */
export function finishTask(taskId: Id, lang: Lang = 'en'): { plan: Plan; pick: FoundOption | null } {
  const plan = stored(taskId);
  plan.found?.forEach((f) => delete f.shownAfter);
  if (plan.found?.length && !plan.found.some((f) => f.best)) plan.found[0].best = true;
  plan.steps.forEach((s) => {
    s.status = 'done';
  });
  plan.now = null;
  plan.status = 'done';
  playable.delete(taskId);
  lastChange.set(taskId, Date.now());
  const shown = out(plan, lang);
  return { plan: shown, pick: shown.found?.find((f) => f.best) ?? shown.found?.[0] ?? null };
}

/** "Take this one instead" on the done screen: another found option becomes the one Beemy went with. */
export function switchPick(taskId: Id, optionId: Id, lang: Lang = 'en'): FoundOption | null {
  const plan = stored(taskId);
  if (!plan.found?.some((f) => f.id === optionId)) return null;
  plan.found.forEach((f) => {
    f.best = f.id === optionId;
  });
  return out(plan, lang).found?.find((f) => f.best) ?? null;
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
