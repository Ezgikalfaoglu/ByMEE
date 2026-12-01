import type { SpeechLanguage } from './types';

/**
 * Guesses whether a transcript is English or Turkish.
 *
 * Mixed sentences (“Book a table Kadıköy'de cumartesi”) are allowed by the
 * story; the dominant language wins. Turkish-only letters count double because
 * they are a strong signal. A tie goes to `fallback` (the app language).
 */
const TURKISH_LETTERS = /[çğıöşüÇĞİÖŞÜ]/g;

const TURKISH_WORDS = new Set([
  'bir', 've', 'için', 'ile', 'bana', 'bul', 'ayarla', 'lira', 'gece', 'kişi', 'akşam', 'sabah',
  'yarın', 'bugün', 'cumartesi', 'pazar', 'otel', 'masa', 'uçak', 'bilet', 'bütçe', 'altında',
  'mi', 'mı', 'mu', 'mü', 'da', 'de', 'çok', 'var', 'yok', 'evet', 'hayır', 'lütfen', 'istiyorum',
]);

const ENGLISH_WORDS = new Set([
  'the', 'a', 'an', 'for', 'in', 'on', 'at', 'to', 'me', 'my', 'and', 'under', 'with', 'book',
  'find', 'table', 'hotel', 'flight', 'nights', 'night', 'people', 'person', 'per', 'budget',
  'saturday', 'sunday', 'evening', 'morning', 'tomorrow', 'today', 'yes', 'no', 'please',
]);

export function detectLanguage(text: string, fallback: SpeechLanguage = 'en'): SpeechLanguage {
  const letters = text.match(TURKISH_LETTERS)?.length ?? 0;
  let tr = letters * 2;
  let en = 0;

  for (const raw of text.toLowerCase().split(/[^\p{L}']+/u)) {
    const word = raw.replace(/'.*$/, ''); // Kadıköy'de → kadıköy
    if (!word) continue;
    if (TURKISH_WORDS.has(word)) tr += 1;
    if (ENGLISH_WORDS.has(word)) en += 1;
  }

  if (tr === en) return fallback;
  return tr > en ? 'tr' : 'en';
}

/** BCP-47 tag for the speech synthesiser. */
export function speechLocale(language: SpeechLanguage): string {
  return language === 'tr' ? 'tr-TR' : 'en-US';
}
