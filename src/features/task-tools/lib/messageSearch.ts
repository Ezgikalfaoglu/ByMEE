/**
 * 31 Message search (BM-076, Eda): find the e-mails that answer a question, and the answer itself.
 * Pure functions, read only. The screen and the tests use the same rules.
 *
 * - Words of the question are matched in the sender, subject and body; English and Turkish words for the
 *   same thing match each other (interview = mülakat = görüşme), Turkish endings are ignored ("mülakatım").
 * - Filters: last 30 days, Gmail, with files.
 * - A "when" question ("When is my interview?", "Mülakatım ne zaman?") gets an answer only when the best
 *   e-mail names a day and a time; otherwise there is no answer card, only the closest e-mails.
 * - The answer can be added to the calendar; that goes through the calendar tool and the executor.
 */

import type { Mail } from '@/tools/messaging';
import { fromLocal } from '@/tools/calendar';
import type { IsoDateTime, Lang } from '@/types/common';

export type SearchFilter = 'last30' | 'gmail' | 'withFiles';
export const SEARCH_FILTERS: SearchFilter[] = ['last30', 'gmail', 'withFiles'];

/** An e-mail in the search box: the inbox mail plus the account it came from. */
export type SearchMail = Mail & { account?: 'gmail' | 'outlook' };

export type SearchHit = { mail: SearchMail; score: number };

export type SearchAnswer = {
  text: Record<Lang, string>;
  /** Where the answer comes from: the sender and the day the e-mail came. */
  from: string;
  receivedAt: IsoDateTime;
  mailId: string;
  /** What "Add to calendar" adds. */
  event: { title: Record<Lang, string>; start: IsoDateTime; end: IsoDateTime };
};

export type SearchResult = { answer: SearchAnswer | null; emails: SearchHit[]; isQuestion: boolean };

// ---------------------------------------------------------------- words

const STOP = new Set(
  (
    'when what where which who is are was my the a an do does did i me for of to on at in about with and or ' +
    'ne zaman nerede hangi kim benim bir ile için mi mı mu mü ve ya da de da hakkında var kaçta saat'
  ).split(' '),
);

/** The same thing in English and Turkish, with the Turkish possessive the answer uses. */
const TOPICS: Array<{ words: string[]; en: string; tr: string; trPossessive: string }> = [
  { words: ['interview', 'mülakat', 'görüşme'], en: 'interview', tr: 'Mülakat', trPossessive: 'mülakatın' },
  { words: ['appointment', 'randevu'], en: 'appointment', tr: 'Randevu', trPossessive: 'randevun' },
  { words: ['meeting', 'toplantı'], en: 'meeting', tr: 'Toplantı', trPossessive: 'toplantın' },
  { words: ['flight', 'uçuş'], en: 'flight', tr: 'Uçuş', trPossessive: 'uçuşun' },
  { words: ['invoice', 'fatura'], en: 'invoice', tr: 'Fatura', trPossessive: 'faturan' },
  { words: ['report', 'rapor'], en: 'report', tr: 'Rapor', trPossessive: 'raporun' },
  { words: ['application', 'başvuru', 'apply', 'applying'], en: 'application', tr: 'Başvuru', trPossessive: 'başvurun' },
];

const lower = (t: string) => t.replace(/İ/g, 'i').replace(/I/g, 'ı').toLowerCase();

/** Content words of the question, Turkish endings left on (matching uses the start of the word). */
export function queryWords(query: string): string[] {
  return lower(query)
    .split(/[^a-zçğıöşü0-9]+/i)
    .filter((w) => w.length > 1 && !STOP.has(w));
}

/** A word and every word that means the same (from TOPICS); Turkish endings are cut to a stem. */
function variants(word: string): string[] {
  const topic = TOPICS.find((t) => t.words.some((w) => word.startsWith(w) || (w.length > 4 && w.startsWith(word))));
  const stem = word.length > 6 ? word.slice(0, Math.max(5, word.length - 3)) : word;
  return topic ? [...topic.words, stem] : [stem];
}

const isWhenQuestion = (query: string) => /\b(when|what time|which day)\b|ne zaman|kaçta|hangi gün/i.test(lower(query));

// ---------------------------------------------------------------- search

export function applyFilters(mails: SearchMail[], filters: SearchFilter[], now: Date): SearchMail[] {
  const from = now.getTime() - 30 * 24 * 60 * 60 * 1000;
  return mails.filter(
    (m) =>
      (!filters.includes('last30') || Date.parse(m.receivedAt) >= from) &&
      (!filters.includes('gmail') || m.account === 'gmail') &&
      (!filters.includes('withFiles') || (m.attachments?.length ?? 0) > 0),
  );
}

/** Mails that match the question, best first (more matching words, then the newest). Phishing is never shown. */
export function matchMails(mails: SearchMail[], query: string): SearchHit[] {
  const words = queryWords(query);
  if (!words.length) return [];
  return mails
    .filter((m) => !m.phishing)
    .map((mail) => {
      const text = lower(`${mail.name ?? ''} ${mail.from} ${mail.subject} ${mail.body ?? ''}`);
      const score = words.filter((w) => variants(w).some((v) => text.includes(v))).length;
      return { mail, score };
    })
    .filter((h) => h.score > 0)
    .sort((a, b) => b.score - a.score || Date.parse(b.mail.receivedAt) - Date.parse(a.mail.receivedAt));
}

// ---------------------------------------------------------------- the answer

const WEEKDAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
const WEEKDAYS_TR = ['pazar', 'pazartesi', 'salı', 'çarşamba', 'perşembe', 'cuma', 'cumartesi'];
const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];

type Found = { weekday: number; day: number; month: number; time: string; online: boolean };

/** "Tuesday 24 November at 10:00 … online" in the body of an e-mail. */
export function findDateTime(text: string): Found | null {
  const t = lower(text);
  const m = t.match(/\b(sunday|monday|tuesday|wednesday|thursday|friday|saturday),? (\d{1,2}) (january|february|march|april|may|june|july|august|september|october|november|december)\b[^.]*?\b([01]?\d|2[0-3]):([0-5]\d)\b/);
  if (!m) return null;
  return {
    weekday: WEEKDAYS.indexOf(m[1]),
    day: Number(m[2]),
    month: MONTHS.indexOf(m[3]) + 1,
    time: `${m[4].padStart(2, '0')}:${m[5]}`,
    online: /\bonline\b|google meet|zoom|teams/.test(t),
  };
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** The answer to a "when" question from the best mail, or null when the mails do not say it clearly. */
export function answerFor(query: string, hits: SearchHit[]): SearchAnswer | null {
  if (!isWhenQuestion(query) || !hits.length) return null;
  const words = queryWords(query);
  const topic = TOPICS.find((t) => words.some((w) => t.words.some((x) => w.startsWith(x))));
  // The best mail must match every content word of the question and name a day and a time.
  const best = hits.find((h) => h.score === words.length && findDateTime(`${h.mail.subject}. ${h.mail.body ?? ''}`));
  if (!best) return null;
  const when = findDateTime(`${best.mail.subject}. ${best.mail.body ?? ''}`)!;
  const year = new Date(best.mail.receivedAt).getUTCFullYear() + (when.month < new Date(best.mail.receivedAt).getUTCMonth() + 1 ? 1 : 0);
  const day = `${year}-${String(when.month).padStart(2, '0')}-${String(when.day).padStart(2, '0')}`;
  const start = fromLocal(day, when.time);
  const name = best.mail.name ?? best.mail.from;
  const what = topic?.en ?? 'event';
  return {
    text: {
      en: `Your ${what} with ${name} is on ${cap(WEEKDAYS[when.weekday])} at ${when.time}${when.online ? ', online' : ''}.`,
      tr: `${name} ile ${topic?.trPossessive ?? 'etkinliğin'} ${WEEKDAYS_TR[when.weekday]} saat ${when.time}${when.online ? ', çevrim içi' : ''}.`,
    },
    from: name,
    receivedAt: best.mail.receivedAt,
    mailId: best.mail.id,
    event: {
      title: { en: `${cap(what)} · ${name}`, tr: `${topic?.tr ?? 'Etkinlik'} · ${name}` },
      start,
      end: new Date(Date.parse(start) + 60 * 60 * 1000).toISOString(),
    },
  };
}

export function searchMails(mails: SearchMail[], query: string, filters: SearchFilter[], now: Date): SearchResult {
  const emails = matchMails(applyFilters(mails, filters, now), query);
  return { answer: answerFor(query, emails), emails, isQuestion: isWhenQuestion(query) };
}

// ---------------------------------------------------------------- display

const MONTH_SHORT: Record<Lang, string[]> = {
  en: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
  tr: ['Oca', 'Şub', 'Mar', 'Nis', 'May', 'Haz', 'Tem', 'Ağu', 'Eyl', 'Eki', 'Kas', 'Ara'],
};

/** "Nov 18" / "18 Kas" in Istanbul time. */
export function shortDate(iso: IsoDateTime, lang: Lang): string {
  const d = new Date(Date.parse(iso) + 3 * 60 * 60 * 1000);
  const month = MONTH_SHORT[lang][d.getUTCMonth()];
  return lang === 'tr' ? `${d.getUTCDate()} ${month}` : `${month} ${d.getUTCDate()}`;
}

/** The row snippet (frame 31): the subject up to its first break, "…" when more follows; at most `max` letters. */
export function snippet(mail: SearchMail, max = 34): string {
  const s = mail.subject.trim();
  const cut = s.search(/[,.;!?](\s|$)/);
  const head = cut > 0 && cut < s.length - 1 ? `${s.slice(0, cut)}…` : s;
  return head.length > max ? `${head.slice(0, max - 1).trimEnd()}…` : head;
}
