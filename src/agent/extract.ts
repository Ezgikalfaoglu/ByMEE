/**
 * BM-027 (Eda): rule-based extraction for the request parser.
 *
 * Finds the facts a request states in English or Turkish: what the task is (intent), amounts and
 * limits, people, time, place, work model, things to avoid and wishes. No model call; parseRequest
 * can merge a model's draft on top of this, but the rules alone already cover the test requests.
 * Everything here is pure and synchronous.
 */

import type { Lang } from '@/types/common';

/** What kind of task the request is. Decides the title, the allowed actions and what must be known. */
export type Intent =
  | 'restaurant'
  | 'hotel'
  | 'flight'
  | 'bus'
  | 'job'
  | 'flat'
  | 'movers'
  | 'email_reply'
  | 'meeting'
  | 'appointment'
  | 'shopping'
  | 'return'
  | 'unknown';

export type AmountLimit = {
  /** In TRY. */
  value: number;
  bound: 'max' | 'min' | 'exact';
  perPerson: boolean;
  /** The words in the request, e.g. "en fazla 650 TL". */
  source: string;
};

export type When = {
  weekday?: number; // 0 = Sunday … 6 = Saturday
  relativeDay?: 'today' | 'tomorrow';
  time?: string; // "20:00"
  dateRange?: { startDay: number; endDay: number; month: number }; // month 1–12
  date?: { day: number; month: number };
  nights?: number;
};

export type Extracted = {
  intent: Intent;
  amounts: AmountLimit[];
  people?: number;
  when: When;
  place?: string;
  /** "to X" for trips. */
  destination?: string;
  workModels: Array<'hybrid' | 'remote' | 'onsite'>;
  /** e.g. no flights before 08:00 → { field: 'departure_time', operator: 'gte', value: '08:00' }. */
  avoid: Array<{ field: string; operator: 'gte' | 'lte' | 'neq'; value: string; label: Record<Lang, string> }>;
  /** Wishes in the order the user said them. `required` when said with "must", "mutlaka", "olmalı". */
  wishes: Array<{ field: string; label: Record<Lang, string>; required: boolean }>;
  /** Document language when the request names one, e.g. "English CV". */
  documentLanguage?: Lang;
  /** Person the message or meeting is for, e.g. "Ayşe", "Dr. Aydın". */
  person?: string;
};

// ---------------------------------------------------------------- helpers

const lower = (text: string) => text.toLocaleLowerCase('tr-TR');
const has = (text: string, ...patterns: RegExp[]) => patterns.some((p) => p.test(text));

const NUMBER_WORDS: Record<string, number> = {
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
  bir: 1, iki: 2, üç: 3, dört: 4, beş: 5, altı: 6, yedi: 7, sekiz: 8, dokuz: 9, on: 10,
};
const toNumber = (word: string): number | undefined => {
  const n = Number(word);
  return Number.isFinite(n) && n > 0 ? n : NUMBER_WORDS[lower(word)];
};

/** "12.000", "12,000", "8.450", "650" → number. A dot or comma before exactly three digits is a thousands mark. */
export function parseMoney(raw: string): number {
  return Number(raw.replace(/[.,](?=\d{3}(?!\d))/g, '').replace(',', '.'));
}

const WEEKDAYS: Record<string, number> = {
  sunday: 0, pazar: 0, monday: 1, pazartesi: 1, tuesday: 2, salı: 2, wednesday: 3, çarşamba: 3,
  thursday: 4, perşembe: 4, friday: 5, cuma: 5, saturday: 6, cumartesi: 6,
};
const MONTHS: Record<string, number> = {
  january: 1, ocak: 1, february: 2, şubat: 2, march: 3, mart: 3, april: 4, nisan: 4, may: 5, mayıs: 5,
  june: 6, haziran: 6, july: 7, temmuz: 7, august: 8, ağustos: 8, september: 9, eylül: 9,
  october: 10, ekim: 10, november: 11, kasım: 11, december: 12, aralık: 12,
};
const DAY_PARTS: Record<string, string> = {
  morning: '09:00', sabah: '09:00', noon: '12:00', öğlen: '12:00', öğle: '12:00',
  afternoon: '15:00', öğleden: '15:00', evening: '20:00', akşam: '20:00', akşamı: '20:00',
  night: '21:00', gece: '21:00',
};

// ---------------------------------------------------------------- intent

// Turkish words ending in ş, ç, ğ… have no \b after them in JS regexes, so Turkish patterns avoid a trailing \b.
// Order matters: the first rule that matches wins (BM-061 checked every scenario request in both languages).
const INTENT_RULES: Array<[Intent, RegExp[]]> = [
  [
    'email_reply',
    [
      /\b(reply|answer|respond)\b.*\b(e-?mail|mail|message)\b/,
      /\b(send|write)\b.*\b(reply|answer|response)\b/,
      /\breply to\b/,
      /\b(e-?mail|mail|mesaj)\w*\b.*\b(cevap|yanıt)/,
      /\b(cevap|yanıt)\w* (yaz|gönder|ver)/,
    ],
  ],
  // A flat viewing before jobs: "L-301 ilanındaki ev için … ziyaret" is about a flat, not a job ad.
  ['flat', [/\bviewing\b/, /\b(ev|daire)\b.*ziyaret/]],
  ['job', [/\b(job|internship|position|apply|application)\b/, /\b(ilan|staj|iş başvuru|başvur)\w*/]],
  ['movers', [/\b(movers?|moving company|moving day)\b/, /\bnakliye\w*/, /taşımacılık|taşınma gün/]],
  ['flat', [/\b(flat|apartment|rent|viewing)\b/, /\b(kiralık|daire|ev ziyaret|ev bul|ev tut|\d\+1)\w*/]],
  ['restaurant', [/\b(table|restaurant|dinner|lunch)\b/, /\b(masa|restoran|akşam yemeği)\w*/]],
  ['hotel', [/\b(hotel|room|stay)\b/, /\b(otel|konaklama|oda)\w*/]],
  ['flight', [/\b(flight|fly|plane)\b/, /\b(uçuş|uçak|uçak bileti)\w*/]],
  ['bus', [/\b(bus|coach)\b/, /\b(otobüs)\w*/]],
  ['meeting', [/\b(meeting|call|meet)\b/, /\b(toplantı|görüşme|buluşma)\w*/]],
  ['appointment', [/\b(appointment|dentist|doctor|haircut|check-up|car service)\b/, /\b(randevu|diş hekimi|doktor|berber|kuaför)\w*/, /diş kontrol|saç kesim|servisini ayarla|imaging|\bmr[iı']/]],
  // "Order … from a store with free returns" is shopping; a return asks to send something back.
  ['shopping', [/\border\b/, /sipariş/]],
  ['return', [/\b(return|refund)\b/, /\b(iade)\w*/]],
  ['shopping', [/\b(buy|shoes|purchase)\b/, /satın al|ayakkabı|\bal\b|\bal\./]],
];

export function detectIntent(text: string): Intent {
  const t = lower(text);
  for (const [intent, patterns] of INTENT_RULES) if (has(t, ...patterns)) return intent;
  return 'unknown';
}

// ---------------------------------------------------------------- amounts

const AMOUNT = String.raw`(\d{1,3}(?:[.,]\d{3})+|\d+)`;
const CURRENCY = String.raw`(?:tl|lira|try|₺)`;
/** Each pattern: [regex, bound]. Group 1 is the number. Order matters: the first match wins for a span. */
const AMOUNT_PATTERNS: Array<[RegExp, AmountLimit['bound']]> = [
  [new RegExp(String.raw`(?:en fazla|en çok|maksimum|max\.?|up to|at most|no more than|under|below|less than|≤)\s*₺?\s*${AMOUNT}\s*${CURRENCY}?`, 'giu'), 'max'],
  [new RegExp(String.raw`₺?\s*${AMOUNT}\s*${CURRENCY}\s*(?:'?(?:ye|ya|e|a|y[ae])?\s*kadar|altı|altında|'?(?:den|dan|ten|tan) az)`, 'giu'), 'max'],
  [new RegExp(String.raw`(?:en az|minimum|min\.?|at least|no less than)\s*₺?\s*${AMOUNT}\s*${CURRENCY}?`, 'giu'), 'min'],
  [new RegExp(String.raw`₺?\s*${AMOUNT}\s*${CURRENCY}\s*(?:'?(?:den|dan|ten|tan) (?:fazla|yüksek)|ve üzeri)`, 'giu'), 'min'],
  [new RegExp(String.raw`₺\s*${AMOUNT}`, 'giu'), 'exact'],
  [new RegExp(String.raw`\b${AMOUNT}\s*${CURRENCY}`, 'giu'), 'exact'],
];

export function findAmounts(text: string): AmountLimit[] {
  const t = lower(text);
  const taken: Array<[number, number]> = [];
  const found: Array<AmountLimit & { at: number }> = [];
  for (const [re, bound] of AMOUNT_PATTERNS) {
    re.lastIndex = 0;
    for (const m of t.matchAll(re)) {
      const start = m.index ?? 0;
      const end = start + m[0].length;
      if (taken.some(([a, b]) => start < b && end > a)) continue;
      taken.push([start, end]);
      const after = t.slice(end, end + 25);
      const before = t.slice(Math.max(0, start - 25), start);
      const perPerson = /(kişi başı|kişi başına|per person|\/ ?person|a head|each)/.test(after + ' ' + before);
      found.push({ value: parseMoney(m[1]), bound, perPerson, source: text.slice(start, end).trim(), at: start });
    }
  }
  return found.sort((a, b) => a.at - b.at).map(({ at: _at, ...rest }) => rest);
}

// ---------------------------------------------------------------- people, time, place

const MONTH_WORDS = 'january|february|march|april|may|june|july|august|september|october|november|december';

export function findPeople(text: string): number | undefined {
  const t = lower(text);
  // "4 kişilik", "2 adults" — skip "kişi başı" / "per person", which are about price.
  for (const m of t.matchAll(/\b(\d+|\p{L}+)\s*(?:people|persons?|guests|adults|kişi(?:lik)?|yetişkin)(?!\s*başı)/gu)) {
    const n = toNumber(m[1]);
    if (n) return n;
  }
  const forN = t.match(
    new RegExp(String.raw`\bfor\s+(\d+|one|two|three|four|five|six|seven|eight|nine|ten)\b(?!\s*(?:nights?|days?|tl|lira|₺|${MONTH_WORDS}))`, 'u'),
  );
  return forN ? toNumber(forN[1]) : undefined;
}

export function findWhen(text: string): When {
  const t = lower(text);
  const tokens = t.split(/[^\p{L}\p{N}:.]+/u).filter(Boolean);
  const when: When = {};

  const weekday = tokens.map((w) => WEEKDAYS[w.replace(/(?:ı|i|u|ü|ya|ye|da|de)$/u, '')] ?? WEEKDAYS[w]).find((d) => d !== undefined);
  if (weekday !== undefined) when.weekday = weekday;
  if (/\b(today|bugün)/u.test(t)) when.relativeDay = 'today';
  if (/\b(tonight|bu akşam|bu gece)/u.test(t)) {
    when.relativeDay = 'today';
    when.time = '20:00';
  }
  if (/\b(tomorrow|yarın)/u.test(t)) when.relativeDay = 'tomorrow';

  const clock = t.match(/\b(\d{1,2})[:.](\d{2})\b(?!\d)/) ?? t.match(/\bsaat\s+(\d{1,2})\b/) ?? t.match(/\bat\s+(\d{1,2})\s*(am|pm)\b/);
  if (clock && !/before|önce/.test(t.slice(clock.index ?? 0, (clock.index ?? 0) + clock[0].length + 12))) {
    let h = Number(clock[1]);
    if (clock[2] === 'pm' && h < 12) h += 12;
    const mm = clock[2] && /^\d{2}$/.test(clock[2]) ? clock[2] : '00';
    when.time = `${String(h).padStart(2, '0')}:${mm}`;
  } else if (!when.time) {
    const part = tokens.map((w) => DAY_PARTS[w]).find(Boolean);
    if (part) when.time = part;
  }

  const range =
    t.match(/\b(\d{1,2})\s*(?:-|–|to|ile)\s*(\d{1,2})\s+(\p{L}+)/u) ??
    t.match(/\b(\p{L}+)\s+(\d{1,2})\s*(?:-|–|to)\s*(\d{1,2})\b/u);
  if (range) {
    const [a, b, c] = range.slice(1);
    const month = MONTHS[c] ?? MONTHS[a];
    const [startDay, endDay] = MONTHS[c] ? [Number(a), Number(b)] : [Number(b), Number(c)];
    if (month && startDay && endDay) when.dateRange = { startDay, endDay, month };
  }
  if (!when.dateRange) {
    const date = t.match(/\b(\d{1,2})\s+(\p{L}+)/u);
    if (date && MONTHS[date[2]]) when.date = { day: Number(date[1]), month: MONTHS[date[2]] };
  }

  const nights = t.match(/\b(\d+|\p{L}+)\s+(?:nights?|gece(?:lik)?)\b/u);
  if (nights) {
    const n = toNumber(nights[1]);
    if (n) when.nights = n;
  }
  if (!when.nights && when.dateRange) when.nights = Math.max(0, when.dateRange.endDay - when.dateRange.startDay);
  return when;
}

const NOT_PLACES = new Set([...Object.keys(WEEKDAYS), ...Object.keys(MONTHS), 'english', 'turkish', 'i', 'cv', 'dr', 'prof']);

export function findPlace(text: string): { place?: string; destination?: string } {
  const result: { place?: string; destination?: string } = {};
  const fromTo = text.match(/\bfrom\s+([A-ZÇĞİÖŞÜ][\p{L}]+)\s+to\s+([A-ZÇĞİÖŞÜ][\p{L}]+)/u);
  if (fromTo) return { place: fromTo[1], destination: fromTo[2] };
  const trTo = text.match(/([A-ZÇĞİÖŞÜ][\p{L}]+)'(?:dan|den|tan|ten)\s+([A-ZÇĞİÖŞÜ][\p{L}]+)'(?:a|e|ya|ye)\b/u);
  if (trTo) return { place: trTo[1], destination: trTo[2] };

  const en = [...text.matchAll(/\b(?:in|at|near)\s+([A-ZÇĞİÖŞÜ][\p{L}]+)/gu)].map((m) => m[1]);
  const to = text.match(/\bto\s+([A-ZÇĞİÖŞÜ][\p{L}]+)/u);
  const tr = [...text.matchAll(/([A-ZÇĞİÖŞÜ][\p{L}]+)'(?:de|da|te|ta|deki|daki)\b/gu)].map((m) => m[1]);
  const trDest = text.match(/([A-ZÇĞİÖŞÜ][\p{L}]+)'(?:a|e|ya|ye)\b/u);
  const place = [...en, ...tr].find((p) => !NOT_PLACES.has(lower(p)));
  if (place) result.place = place;
  const dest = to?.[1] ?? trDest?.[1];
  if (dest && !NOT_PLACES.has(lower(dest)) && dest !== place) result.destination = dest;
  return result;
}

export function findWorkModels(text: string): Extracted['workModels'] {
  const t = lower(text);
  const out: Extracted['workModels'] = [];
  if (/\b(hybrid|hibrit)/.test(t)) out.push('hybrid');
  if (/\b(remote|uzaktan)/.test(t)) out.push('remote');
  if (/\b(on-?site|in the office|ofisten|yerinde)/.test(t)) out.push('onsite');
  return out;
}

export function findAvoid(text: string): Extracted['avoid'] {
  const t = lower(text);
  const out: Extracted['avoid'] = [];
  const before =
    t.match(/\bno\s+\p{L}+\s+before\s+(\d{1,2})(?:[:.](\d{2}))?/u) ??
    t.match(/(\d{1,2})(?:[:.](\d{2}))?\s*'?(?:den|dan|ten|tan)?\s+önce\s+(?:\p{L}+\s+)?(?:olmasın|istemiyorum|yok)/u);
  if (before) {
    const hh = before[1].padStart(2, '0');
    const value = `${hh}:${before[2] ?? '00'}`;
    out.push({ field: 'departure_time', operator: 'gte', value, label: { en: `Nothing before ${value}`, tr: `${value}'den önce olmasın` } });
  }
  return out;
}

const WISHES: Array<{ field: string; re: RegExp; label: Record<Lang, string> }> = [
  { field: 'sea_view', re: /(sea view|deniz manzara)/, label: { en: 'Sea view', tr: 'Deniz manzarası' } },
  { field: 'free_cancel', re: /(free cancel|ücretsiz iptal)/, label: { en: 'Free cancellation', tr: 'Ücretsiz iptal' } },
  { field: 'breakfast', re: /(breakfast|kahvaltı)/, label: { en: 'Breakfast included', tr: 'Kahvaltı dahil' } },
  { field: 'window_seat', re: /(window seat|cam kenarı)/, label: { en: 'Window seat', tr: 'Cam kenarı' } },
  { field: 'near_metro', re: /(near (?:the )?metro|metroya yakın)/, label: { en: 'Near the metro', tr: 'Metroya yakın' } },
  { field: 'pets_allowed', re: /(with my cat|with my dog|pets? allowed|kedimle|köpeğimle|evcil)/, label: { en: 'Pets allowed', tr: 'Evcil hayvan kabul' } },
  { field: 'insurance', re: /(insurance|insured|sigorta)/, label: { en: 'Insurance', tr: 'Sigortalı' } },
];

export function findWishes(text: string): Extracted['wishes'] {
  const t = lower(text);
  return WISHES.map((w) => ({ w, at: t.search(w.re) }))
    .filter(({ at }) => at >= 0)
    .sort((a, b) => a.at - b.at)
    .map(({ w, at }) => {
      const near = t.slice(Math.max(0, at - 20), at + 40);
      const required = /(must|mutlaka|olmalı|olsun|şart|required|needs? to)/.test(near) || w.field === 'pets_allowed' || w.field === 'insurance';
      return { field: w.field, label: w.label, required };
    });
}

export function findDocumentLanguage(text: string): Lang | undefined {
  const t = lower(text);
  if (/(english cv|cv in english|ingilizce cv|ingilizce özgeçmiş|in english)/.test(t)) return 'en';
  if (/(turkish cv|cv in turkish|türkçe cv|türkçe özgeçmiş|in turkish)/.test(t)) return 'tr';
  return undefined;
}

export function findPerson(text: string): string | undefined {
  const m =
    text.match(/\b(?:to|with|reply to)\s+((?:Dr\.|Prof\.)\s*)?([A-ZÇĞİÖŞÜ][\p{L}]+)(?:'s)?/u) ??
    text.match(/((?:Dr\.|Prof\.)\s*)?([A-ZÇĞİÖŞÜ][\p{L}]+)\s+ile\b/u) ??
    text.match(/((?:Dr\.|Prof\.)\s*)?([A-ZÇĞİÖŞÜ][\p{L}]+)'(?:a|e|ya|ye|ın|in|un|ün|nın|nin)\b/u);
  if (!m) return undefined;
  const name = `${m[1] ?? ''}${m[2]}`.trim();
  return NOT_PLACES.has(lower(m[2])) ? undefined : name;
}

export function extract(text: string): Extracted {
  const intent = detectIntent(text);
  const needsPerson = intent === 'email_reply' || intent === 'meeting';
  // For messages and meetings "to X" is a person, not a place.
  const { place, destination } = needsPerson ? {} : findPlace(text);
  return {
    intent,
    amounts: findAmounts(text),
    people: findPeople(text),
    when: findWhen(text),
    place,
    destination,
    workModels: findWorkModels(text),
    avoid: findAvoid(text),
    wishes: findWishes(text),
    documentLanguage: findDocumentLanguage(text),
    person: needsPerson ? findPerson(text) : undefined,
  };
}
