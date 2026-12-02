import type { SpeechLanguage } from '@/voice';

/**
 * Understood facts for the chips on 18 Voice assistant (BM-016).
 *
 * This is a small stand-in for the request parser (BM-027, Eda, Sprint 4):
 * it finds when, who, place and budget in English and Turkish sentences and
 * labels them in the app language. When parseRequest(text, lang) lands, the
 * screen calls it instead and this file goes away. The draft shape follows
 * the TaskDefinition fields named in the story: goal, when, who, place, budget.
 */
export type FactKind = 'when' | 'who' | 'place' | 'budget';

export type UnderstoodFact = { kind: FactKind; label: string };

export type TaskDraft = {
  goal: string | null;
  when: string | null;
  who: string | null;
  place: string | null;
  budget: string | null;
  facts: UnderstoodFact[];
  transcript: string;
  language: SpeechLanguage;
};

const WEEKDAYS: Record<string, { en: string; tr: string }> = {
  monday: { en: 'Mon', tr: 'Pzt' }, pazartesi: { en: 'Mon', tr: 'Pzt' },
  tuesday: { en: 'Tue', tr: 'Sal' }, salı: { en: 'Tue', tr: 'Sal' },
  wednesday: { en: 'Wed', tr: 'Çar' }, çarşamba: { en: 'Wed', tr: 'Çar' },
  thursday: { en: 'Thu', tr: 'Per' }, perşembe: { en: 'Thu', tr: 'Per' },
  friday: { en: 'Fri', tr: 'Cum' }, cuma: { en: 'Fri', tr: 'Cum' },
  saturday: { en: 'Sat', tr: 'Cmt' }, cumartesi: { en: 'Sat', tr: 'Cmt' },
  sunday: { en: 'Sun', tr: 'Paz' }, pazar: { en: 'Sun', tr: 'Paz' },
};

const DAY_PARTS: Record<string, string> = {
  morning: '09:00', sabah: '09:00',
  noon: '12:00', öğle: '12:00', öğlen: '12:00',
  afternoon: '15:00', öğleden: '15:00',
  evening: '20:00', akşam: '20:00', akşamı: '20:00',
  night: '21:00', gece: '21:00',
};

const RELATIVE_DAYS: Record<string, { en: string; tr: string }> = {
  today: { en: 'Today', tr: 'Bugün' }, bugün: { en: 'Today', tr: 'Bugün' },
  tomorrow: { en: 'Tomorrow', tr: 'Yarın' }, yarın: { en: 'Tomorrow', tr: 'Yarın' },
};

const MONTHS: Record<string, string> = {
  january: 'Jan', ocak: 'Oca', february: 'Feb', şubat: 'Şub', march: 'Mar', mart: 'Mar',
  april: 'Apr', nisan: 'Nis', may: 'May', mayıs: 'May', june: 'Jun', haziran: 'Haz',
  july: 'Jul', temmuz: 'Tem', august: 'Aug', ağustos: 'Ağu', september: 'Sep', eylül: 'Eyl',
  october: 'Oct', ekim: 'Eki', november: 'Nov', kasım: 'Kas', december: 'Dec', aralık: 'Ara',
};

const NUMBER_WORDS: Record<string, number> = {
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
  bir: 1, iki: 2, üç: 3, dört: 4, beş: 5, altı: 6, yedi: 7, sekiz: 8, dokuz: 9, on: 10,
};

const words = (text: string) => text.toLowerCase().split(/[^\p{L}\p{N}:]+/u).filter(Boolean);

function findWhen(text: string, lang: SpeechLanguage): string | null {
  const w = words(text);
  const day = w.map((x) => WEEKDAYS[x]).find(Boolean);
  const relative = w.map((x) => RELATIVE_DAYS[x]).find(Boolean);
  const explicit = text.match(/\b(\d{1,2})[:.](\d{2})\b/);
  const part = w.map((x) => DAY_PARTS[x]).find(Boolean);
  const time = explicit ? `${explicit[1].padStart(2, '0')}:${explicit[2]}` : part;

  const range = text.match(/\b(\d{1,2})\s*(?:to|-|–|ile)\s*(\d{1,2})\s+(\p{L}+)/iu);
  if (range && MONTHS[range[3].toLowerCase()]) {
    return `${range[1]}–${range[2]} ${MONTHS[range[3].toLowerCase()]}`;
  }

  const dayLabel = day?.[lang] ?? relative?.[lang] ?? null;
  if (dayLabel && time) return `${dayLabel} ${time}`;
  if (dayLabel) return dayLabel;
  if (time) return time;

  const nights = text.match(/\b(\d+|\p{L}+)\s+(nights?|gece)\b/iu);
  if (nights) {
    const n = Number(nights[1]) || NUMBER_WORDS[nights[1].toLowerCase()];
    if (n) return lang === 'tr' ? `${n} gece` : `${n} night${n === 1 ? '' : 's'}`;
  }
  return null;
}

function findWho(text: string, lang: SpeechLanguage): string | null {
  const m =
    text.match(/\bfor\s+(\d+|\p{L}+)\s*(?:people|persons?|guests)?\b/iu) ??
    text.match(/\b(\d+|\p{L}+)\s+(?:people|persons?|guests|kişi|kişilik)\b/iu);
  if (!m) return null;
  const n = Number(m[1]) || NUMBER_WORDS[m[1].toLowerCase()];
  if (!n) return null;
  return lang === 'tr' ? `${n} kişi` : `${n} people`;
}

function findPlace(text: string): string | null {
  const en = text.match(/\b(?:in|at|to)\s+([A-ZÇĞİÖŞÜ][\p{L}]+(?:\s[A-ZÇĞİÖŞÜ][\p{L}]+)?)/u);
  if (en && !WEEKDAYS[en[1].toLowerCase()] && !MONTHS[en[1].toLowerCase()]) return en[1];
  const tr = text.match(/([A-ZÇĞİÖŞÜ][\p{L}]+)'(?:de|da|te|ta|ye|ya|e|a)\b/u);
  return tr ? tr[1] : null;
}

function findBudget(text: string, lang: SpeechLanguage): string | null {
  // The number next to the currency marker: "₺600", "8,450 lira", "600 TL".
  const amount =
    text.match(/₺\s*(\d{1,3}(?:[.,]\d{3})*|\d+)/) ??
    text.match(/(\d{1,3}(?:[.,]\d{3})*|\d+)\s*(?:₺|tl|lira)\b/i);
  if (!amount) return null;

  const perPerson = /per person|\/ ?person|kişi başı|kişi başına/i.test(text);
  const isLimit = /\b(under|below|max|up to|altında|altinda|en fazla)\b|≤/i.test(text);
  const value = amount[1].replace(/,/g, '.');
  const base = `${isLimit ? '≤ ' : ''}₺${value}`;
  if (!perPerson) return base;
  return lang === 'tr' ? `${base} / kişi` : `${base} / person`;
}

/** Facts in the order they are found, duplicates merged. */
export function understoodFacts(text: string, lang: SpeechLanguage): UnderstoodFact[] {
  const found: Array<[FactKind, string | null, number]> = [
    ['when', findWhen(text, lang), indexOfWhen(text)],
    ['who', findWho(text, lang), indexOfWho(text)],
    ['place', findPlace(text), indexOfPlace(text)],
    ['budget', findBudget(text, lang), indexOfBudget(text)],
  ];
  return found
    .filter((f): f is [FactKind, string, number] => Boolean(f[1]))
    .sort((a, b) => a[2] - b[2])
    .map(([kind, label]) => ({ kind, label }));
}

const indexOrEnd = (text: string, re: RegExp) => {
  const i = text.search(re);
  return i < 0 ? Number.MAX_SAFE_INTEGER : i;
};
const indexOfWhen = (t: string) =>
  indexOrEnd(t, /\b(monday|tuesday|wednesday|thursday|friday|saturday|sunday|pazartesi|salı|çarşamba|perşembe|cuma|cumartesi|pazar|today|tomorrow|bugün|yarın|\d{1,2}[:.]\d{2}|nights?|gece)\b/iu);
const indexOfWho = (t: string) => indexOrEnd(t, /\bfor\s+(\d+|\p{L}+)\b|\b(\d+|\p{L}+)\s+(people|persons?|guests|kişi|kişilik)\b/iu);
const indexOfPlace = (t: string) => indexOrEnd(t, /\b(in|at|to)\s+[A-ZÇĞİÖŞÜ]|[A-ZÇĞİÖŞÜ][\p{L}]+'(de|da|te|ta|ye|ya|e|a)\b/u);
const indexOfBudget = (t: string) => indexOrEnd(t, /₺|\btl\b|\blira\b/i);

/** Draft task from a transcript. goal is null when there is too little to go on. */
export function draftTaskDefinition(transcript: string, language: SpeechLanguage): TaskDraft {
  const text = transcript.trim();
  const facts = understoodFacts(text, language);
  const pick = (kind: FactKind) => facts.find((f) => f.kind === kind)?.label ?? null;
  const hasGoal = words(text).length >= 3;
  return {
    goal: hasGoal ? text : null,
    when: pick('when'),
    who: pick('who'),
    place: pick('place'),
    budget: pick('budget'),
    facts,
    transcript: text,
    language,
  };
}
