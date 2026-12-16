/**
 * Mock logService for 45 Activity log and 46 Log entry details (BM-070, BM-071, Berfin):
 * list({ filter, cursor }), subscribe(), get(id), undo(id), report(id, text).
 *
 * The list shows two kinds of entries, newest first, grouped by day:
 * - the real entries the executor and the task screens wrote (src/execution/log),
 * - the sample day from frames 45 and 46 (Booked Lara Kervan Otel, the blocked
 *   payment link, …), in English and Turkish, so the screens are never empty in a demo.
 * 20 entries per page. "Cancel booking" is a binding action: it goes to the
 * executor and to 36 like any other. A report creates an issue record.
 */

import { appendLog, proposeNow, readLog, readLogEntry, readProposal } from '@/execution';
import type { ApprovalChannel, LogEntry, LogStatus } from '@/execution/types';
import { STEP_AGENT_LABELS } from '@/features/assistant/data/plan.mock';
import { clone, nextId, nowIso, run, type Result } from '@/services';
import type { Id, IsoDateTime, Lang, Money } from '@/types/common';
import { formatMoney } from '@/utils/formatMoney';
import { bi, localize, textIn, type Bi, type Raw } from '../lib/localize';
import { readAction, registerRequest } from './actions.mock';
import { readRule } from './authority.mock';

export type LogFilter = 'all' | 'approved' | 'blocked' | 'auto';

/** One entry as 45 and 46 show it. */
export type ActivityEntry = {
  id: Id;
  taskId: Id;
  actionId: Id | null;
  at: IsoDateTime;
  status: LogStatus;
  /** "Booked Lara Kervan Otel" */
  title: string;
  /** The second line on 45 after the time: "you approved by voice", "looked like phishing". */
  line: string;
  doneBy: string;
  approvedBy: string;
  amount: Money | null;
  /** Readable names, e.g. ["Name", "Email", "Phone"]. */
  dataShared: string[];
  ruleUsed: string;
  /** Blocked entries: why. */
  reason: string | null;
  /** What the user said when approving by voice, and how long it took. */
  transcript: string | null;
  transcriptSeconds: number | null;
  /** Free cancellation until this time; Cancel booking only before it. */
  undoUntil: IsoDateTime | null;
  /** Which agent did it (for the filter from 23 Agents). */
  agent: string | null;
};

export type LogDay = { key: string; date: IsoDateTime; entries: ActivityEntry[] };
export type LogPage = { days: LogDay[]; todayCount: number; nextCursor: number | null };

export const PAGE_SIZE = 20;

/** "Today at 09:31" on the device clock. */
function todayAt(hours: number, minutes: number, now: Date): IsoDateTime {
  const d = new Date(now);
  d.setHours(hours, minutes, 0, 0);
  return d.toISOString();
}

const daysLater = (days: number, now: Date) => new Date(now.getTime() + days * 24 * 60 * 60 * 1000).toISOString();

const CHANNEL: Record<ApprovalChannel, Bi> = {
  voice: bi('by voice', 'sesle'),
  tap: bi('by tap', 'dokunarak'),
  slide: bi('by slide', 'kaydırarak'),
};

const DATA_NAMES: Record<string, Bi> = {
  name: bi('Name', 'Ad'),
  'Full name': bi('Name', 'Ad'),
  email: bi('Email', 'E-posta'),
  Email: bi('Email', 'E-posta'),
  phone: bi('Phone', 'Telefon'),
  'Phone number': bi('Phone', 'Telefon'),
  address: bi('Home address', 'Ev adresi'),
  'Home address': bi('Home address', 'Ev adresi'),
  id_document: bi('ID document', 'Kimlik belgesi'),
};

const askOver = (limit: Money) => bi(`Ask over ${formatMoney(limit)}`, `${formatMoney(limit)} üstünde sor`);
const AUTOMATIC = bi('automatic', 'otomatik');
const WAITING = bi('waiting for you', 'seni bekliyor');
const READ_ONLY_RULE = bi('Reading and comparing never ask', 'Okumak ve karşılaştırmak hiç sormaz');

/** The sample day of frames 45 and 46, relative to today. */
export function sampleEntriesRaw(now: Date = new Date()): Raw<ActivityEntry>[] {
  const base = { taskId: 'demo', actionId: null, amount: null, dataShared: [], reason: null, transcript: null, transcriptSeconds: null, undoUntil: null };
  const auto = { status: 'auto' as const, line: AUTOMATIC, approvedBy: bi('Automatic · your rule', 'Otomatik · kuralın'), ruleUsed: READ_ONLY_RULE };
  return [
    {
      ...base,
      id: 'sample-booked',
      at: todayAt(9, 31, now),
      status: 'approved',
      title: bi('Booked Lara Kervan Otel', 'Lara Kervan Otel ayırtıldı'),
      line: bi('you approved by voice', 'sesle onayladın'),
      doneBy: STEP_AGENT_LABELS.booking,
      approvedBy: bi('You · by voice', 'Sen · sesle'),
      amount: 8450,
      dataShared: [DATA_NAMES.name, DATA_NAMES.email, DATA_NAMES.phone],
      ruleUsed: askOver(5000),
      transcript: bi('Yes, book the one by the sea.', 'Evet, deniz kenarındakini ayırt.'),
      transcriptSeconds: 3,
      undoUntil: daysLater(5, now),
      agent: 'booking',
    },
    { ...base, ...auto, id: 'sample-plan-5', at: todayAt(9, 30, now), title: bi('Completed the booking', 'Rezervasyon tamamlandı'), doneBy: STEP_AGENT_LABELS.booking, agent: 'booking' },
    { ...base, ...auto, id: 'sample-plan-3', at: todayAt(9, 18, now), title: bi('Compared 3 hotels', '3 otel karşılaştırıldı'), doneBy: STEP_AGENT_LABELS.prices, agent: 'prices' },
    { ...base, ...auto, id: 'sample-plan-2', at: todayAt(9, 14, now), title: bi('Found a flight · ₺2.340', 'Uçuş bulundu · ₺2.340'), doneBy: STEP_AGENT_LABELS.flights, amount: 2340, agent: 'flights' },
    {
      ...base,
      id: 'sample-phishing',
      at: todayAt(9, 13, now),
      status: 'blocked',
      title: bi('Blocked a payment link', 'Bir ödeme bağlantısını engelledim'),
      line: bi('looked like phishing', 'oltalamaya benziyordu'),
      doneBy: STEP_AGENT_LABELS.payments,
      approvedBy: bi('Nobody · blocked', 'Kimse · engellendi'),
      amount: 8450,
      ruleUsed: bi('Phishing links are always blocked', 'Oltalama bağlantıları her zaman engellenir'),
      reason: bi("The link went to kervan-hotel-secure.info, not the hotel's own site.", 'Bağlantı otelin kendi sitesine değil, kervan-hotel-secure.info adresine gidiyordu.'),
      agent: 'payments',
    },
    { ...base, ...auto, id: 'sample-plan-1', at: todayAt(9, 12, now), title: bi('Understood dates and budget', 'Tarihler ve bütçe anlaşıldı'), doneBy: STEP_AGENT_LABELS.calendar, agent: 'calendar' },
    {
      ...base,
      ...auto,
      id: 'sample-calendar',
      at: todayAt(9, 5, now),
      title: bi('Added Jun 12–15 to calendar', '12–15 Haz takvime eklendi'),
      doneBy: STEP_AGENT_LABELS.calendar,
      ruleUsed: bi('Your calendar, no one else', 'Sadece senin takvimin'),
      agent: 'calendar',
    },
    {
      ...base,
      id: 'sample-seat',
      at: todayAt(8, 50, now),
      status: 'waiting',
      title: bi('Asked about your seat', 'Koltuğunu sordum'),
      line: WAITING,
      doneBy: bi('Beemy', 'Beemy'),
      approvedBy: bi('Waiting for you', 'Seni bekliyor'),
      ruleUsed: bi('Ask when something is missing', 'Eksik bir şey varsa sor'),
      agent: null,
    },
    { ...base, ...auto, id: 'sample-emails', at: todayAt(8, 30, now), title: bi('Summarized 42 emails', '42 e-postayı özetledim'), doneBy: STEP_AGENT_LABELS.messages, agent: 'messages' },
  ];
}

/** Strips the executor's result word from a title: "Kervan Hotel · Jun 12–15 · approved by tap" → "Kervan Hotel · Jun 12–15". */
const plainTitle = (title: string) => title.replace(/ · (allowed|blocked|needs your approval|approved by \w+|cancelled|changed before running)$/, '');

/** A real executor entry, made readable in both languages. */
function fromLog(entry: LogEntry): Raw<ActivityEntry> {
  const request = entry.actionId ? readAction(entry.actionId, 'en') : null;
  const title: string | Bi = request && entry.actionId ? bi(request.summary, readAction(entry.actionId, 'tr')!.summary) : plainTitle(entry.title);
  const channel = CHANNEL[entry.channel ?? 'tap'];
  const reasonText = entry.result?.replace(/^(blocked|cancelled|plan changed|needs_approval) · /, '') ?? null;
  const agent = entry.actor !== 'beemy' ? entry.actor : null;
  const rule = readRule(entry.taskId);
  const proposal = entry.actionId ? readProposal(entry.actionId) : null;
  const isBooking = proposal?.action.type === 'book' && (entry.status === 'approved' || entry.status === 'auto') && !!entry.transactionId;

  const line: string | Bi =
    entry.status === 'approved'
      ? bi(`you approved ${channel.en}`, `${channel.tr} onayladın`)
      : entry.status === 'auto'
        ? AUTOMATIC
        : entry.status === 'waiting'
          ? WAITING
          : reasonText ?? bi('blocked', 'engellendi');

  return {
    id: entry.id,
    taskId: entry.taskId,
    actionId: entry.actionId ?? null,
    at: entry.at,
    status: entry.status,
    title,
    line,
    doneBy: agent ? STEP_AGENT_LABELS[agent] : bi('Beemy', 'Beemy'),
    approvedBy:
      entry.status === 'approved'
        ? bi(`You · ${channel.en}`, `Sen · ${channel.tr}`)
        : entry.status === 'auto'
          ? bi('Automatic · your rule', 'Otomatik · kuralın')
          : entry.status === 'waiting'
            ? bi('Waiting for you', 'Seni bekliyor')
            : bi('Nobody · blocked', 'Kimse · engellendi'),
    amount: entry.amount ?? null,
    dataShared: entry.dataShared.map((item) => DATA_NAMES[item] ?? item),
    ruleUsed: entry.ruleId && rule ? askOver(rule.limitPerAction) : bi('No saved rule', 'Kayıtlı kural yok'),
    reason: entry.status === 'blocked' ? reasonText : null,
    transcript: entry.transcript ?? null,
    transcriptSeconds: entry.transcript ? Math.max(1, Math.round(entry.transcript.split(/\s+/).length / 2.5)) : null,
    // Bookings can be cancelled for free for 3 days in the simulator.
    undoUntil: isBooking ? daysLater(3, new Date(entry.at)) : null,
    agent,
  };
}

const sampleIds = new Set<Id>();
/** The sample day is fixed the first time the log is read (like entries written at that time). */
let sampleBase: Date | null = null;

/** Every entry, newest first. */
function allEntries(now: Date): Raw<ActivityEntry>[] {
  sampleBase = sampleBase ?? new Date(now);
  const samples = sampleEntriesRaw(sampleBase);
  samples.forEach((s) => sampleIds.add(textIn(s.id, 'en')));
  const real = readLog().map(fromLog);
  return [...real, ...samples].sort((a, b) => new Date(textIn(b.at, 'en')).getTime() - new Date(textIn(a.at, 'en')).getTime());
}

const dayKey = (iso: string) => {
  const d = new Date(iso);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

export type ListOptions = { filter?: LogFilter; cursor?: number; taskId?: Id | null; agent?: string | null; lang?: Lang; now?: Date };

/** The page of entries for 45: filtered, grouped by day, 20 per page. */
export function listNow({ filter = 'all', cursor = 0, taskId = null, agent = null, lang = 'en', now = new Date() }: ListOptions = {}): LogPage {
  const entries = localize<ActivityEntry[]>(allEntries(now), lang);
  const today = dayKey(now.toISOString());
  const todayCount = entries.filter((e) => dayKey(e.at) === today).length;
  const matching = entries.filter(
    (e) => (filter === 'all' || e.status === filter) && (!taskId || e.taskId === taskId) && (!agent || e.agent === agent),
  );
  const page = matching.slice(cursor, cursor + PAGE_SIZE);
  const days: LogDay[] = [];
  for (const entry of page) {
    const key = dayKey(entry.at);
    const day = days.find((d) => d.key === key);
    if (day) day.entries.push(entry);
    else days.push({ key, date: entry.at, entries: [entry] });
  }
  return { days, todayCount, nextCursor: cursor + PAGE_SIZE < matching.length ? cursor + PAGE_SIZE : null };
}

/** logService.list({ filter, cursor }) */
export function listLog(options: ListOptions = {}): Promise<Result<LogPage>> {
  return run('execution', () => listNow(options));
}

/** Live updates for 45: polls every `intervalMs` (3 s); returns the unsubscribe function. */
export function subscribeLog(options: ListOptions, onUpdate: (page: LogPage) => void, onError: (e: unknown) => void, intervalMs = 3000): () => void {
  const timer = setInterval(() => {
    listLog({ ...options, cursor: 0 }).then(({ data }) => onUpdate(data), onError);
  }, intervalMs);
  return () => clearInterval(timer);
}

/** logService.get(id) for 46. */
export function getLogEntry(id: Id, lang: Lang = 'en', now: Date = new Date()): Promise<Result<ActivityEntry>> {
  return run('execution', () => {
    const found = allEntries(now).find((e) => textIn(e.id, 'en') === id);
    if (!found) throw new Error(lang === 'tr' ? 'Bu kayıt bulunamadı.' : "Couldn't find this entry.");
    return localize<ActivityEntry>(found, lang);
  });
}

/**
 * logService.undo(id): "Cancel booking". Only while the undo window is open.
 * The cancellation is a binding action, so it goes to the executor and asks on 36.
 * Returns the action id the route opens 36 with.
 */
export function cancelBooking(id: Id, now: Date = new Date()): Promise<Result<{ actionId: Id; taskId: Id }>> {
  return run('execution', () => {
    const raw = allEntries(now).find((e) => textIn(e.id, 'en') === id);
    if (!raw) throw new Error("Couldn't find this entry.");
    const entry = localize<ActivityEntry>(raw, 'en');
    if (!entry.undoUntil || new Date(entry.undoUntil).getTime() <= now.getTime()) throw new Error('The free cancellation window has closed.');
    const actionId = `cancel-${id}`;
    if (!readProposal(actionId)) {
      const tr = localize<ActivityEntry>(raw, 'tr');
      registerRequest(
        {
          id: actionId,
          taskId: entry.taskId,
          taskTitle: bi(entry.title, tr.title),
          step: { index: 1, total: 1 },
          kind: 'cancel',
          summary: bi(`Cancel: ${entry.title}`, `İptal: ${tr.title}`),
          what: bi('Free cancellation', 'Ücretsiz iptal'),
          to: entry.doneBy,
          file: null,
          lastCheckAt: nowIso(),
          lastCheckNote: bi('still free to cancel', 'hâlâ ücretsiz iptal edilebilir'),
          lastCheckOk: true,
          status: 'proposed',
        },
        {
          id: actionId,
          taskId: entry.taskId,
          type: 'delete',
          title: `Cancel ${entry.title}`,
          amount: undefined,
          recipient: undefined,
          data: [],
          payload: { logEntryId: id },
          proposedBy: 'booking',
        },
      );
    }
    return { actionId, taskId: entry.taskId };
  });
}

export type ProblemReport = { id: Id; entryId: Id; text: string; at: IsoDateTime };
const reports: ProblemReport[] = [];

/** logService.report(id, text): "Report a problem" creates an issue record. */
export function reportProblem(entryId: Id, text: string): Promise<Result<ProblemReport>> {
  return run('execution', () => {
    const trimmed = text.trim();
    if (!trimmed) throw new Error('Write what went wrong first.');
    const report: ProblemReport = { id: nextId('report'), entryId, text: trimmed, at: nowIso() };
    reports.push(report);
    appendLog({ taskId: readLogEntry(entryId)?.taskId ?? 'demo', title: 'Problem reported', actor: 'beemy', status: 'auto', dataShared: [], result: `report · ${report.id} · entry ${entryId}` });
    return clone(report);
  });
}

export function readReports(): ProblemReport[] {
  return clone(reports);
}

/** Tests call this in beforeEach. */
export function resetLogMock() {
  reports.length = 0;
  sampleIds.clear();
  sampleBase = null;
}
