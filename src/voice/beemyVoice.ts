import * as Speech from 'expo-speech';
import { Platform } from 'react-native';
import type { SpeechLanguage } from './types';

/**
 * Beemy's voice (22 Dec: "sesi çok çok kötü"). The app has no cloud voice (no keys in the app), so it
 * makes the most of the phone's own voices: it picks the most natural voice the phone has for the
 * language, says each sentence on its own (long texts sound flat and some browsers cut them off), and
 * rewrites what a speech engine reads badly (the name Beemy, short units, symbols).
 */

export type VoiceInfo = { identifier: string; name: string; language: string; quality?: string };

/** Higher is more natural. Neural / online / enhanced voices first, then the big vendors' voices. */
export function voiceScore(v: VoiceInfo): number {
  const n = `${v.name} ${v.identifier}`.toLowerCase();
  let s = 0;
  if (/natural|neural|wavenet|premium|online/.test(n)) s += 8;
  if (String(v.quality).toLowerCase() === 'enhanced' || /enhanced|premium/.test(n)) s += 6;
  if (/google/.test(n)) s += 4;
  if (/siri/.test(n)) s += 4;
  if (/microsoft|samsung/.test(n)) s += 2;
  // Beemy is small and warm: lean to the lighter voices the phones ship.
  if (/yelda|emel|filiz|seda|female|kadın|samantha|ava|zoe|aria|jenny/.test(n)) s += 1;
  if (/compact|espeak|robot|novelty|eloquence/.test(n)) s -= 10;
  return s;
}

export function pickVoice(voices: VoiceInfo[], language: SpeechLanguage): VoiceInfo | undefined {
  const want = language === 'tr' ? 'tr' : 'en';
  const fits = voices.filter((v) => v.language?.toLowerCase().replace('_', '-').startsWith(want));
  const ranked = fits
    .map((v, i) => ({ v, s: voiceScore(v) + (language === 'en' && /en-us/i.test(v.language) ? 1 : 0), i }))
    .sort((a, b) => b.s - a.s || a.i - b.i);
  return ranked[0]?.v;
}

const UNITS_TR: [RegExp, string][] = [
  [/\bBeemy[’']?(n|m|nin|nın|ye|ya|yi|yı|de|da)?\b/g, 'Bimi$1'],
  [/(\d)\s?dk\b/g, '$1 dakika'],
  [/(\d)\s?sa\b/g, '$1 saat'],
  [/(\d)\s?sn\b/g, '$1 saniye'],
  [/(\d)\s?km\b/g, '$1 kilometre'],
  [/(\d)\s?cm\b/g, '$1 santim'],
  [/(\d)\s?kg\b/g, '$1 kilo'],
  [/₺\s?([\d.]+)/g, '$1 lira'],
  [/([\d.]+)\s?(₺|TL)\b/g, '$1 lira'],
  [/~\s?/g, 'yaklaşık '],
  [/%\s?(\d+)/g, 'yüzde $1'],
];
const UNITS_EN: [RegExp, string][] = [
  [/(\d)\s?min\b/g, '$1 minutes'],
  [/(\d)\s?h\b/g, '$1 hours'],
  [/₺\s?([\d,]+)/g, '$1 liras'],
  [/~\s?/g, 'about '],
];

/** What the speech engine should read: same meaning, fewer stumbles. */
export function forSpeech(text: string, language: SpeechLanguage): string {
  let t = text
    .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}]/gu, '')
    .replace(/[“”«»"]/g, '')
    .replace(/\s*[·•|]\s*/g, ', ')
    .replace(/\s*[–—]\s*/g, ', ')
    .replace(/…/g, '.');
  for (const [re, to] of language === 'tr' ? UNITS_TR : UNITS_EN) t = t.replace(re, to);
  return t.replace(/\s{2,}/g, ' ').trim();
}

/** Sentence by sentence; very long sentences are split at a comma so the voice can breathe. */
export function sentences(text: string): string[] {
  const out: string[] = [];
  for (const s of text.match(/[^.!?]+[.!?]*/g) ?? []) {
    const t = s.trim();
    if (!t) continue;
    if (t.length <= 160) {
      out.push(t);
      continue;
    }
    let cur = '';
    const parts = t.split(/,\s+/).map((p, i, all) => (i < all.length - 1 ? `${p},` : p));
    for (const part of parts) {
      if (cur && (cur + ' ' + part).length > 140) {
        out.push(cur);
        cur = part;
      } else cur = cur ? `${cur} ${part}` : part;
    }
    if (cur) out.push(cur);
  }
  return out;
}

/** The phone's voices; on the web they may arrive a moment after the page loads. */
async function voices(): Promise<VoiceInfo[]> {
  let list = ((await Speech.getAvailableVoicesAsync?.()) ?? []) as VoiceInfo[];
  if (!list.length && Platform.OS === 'web' && typeof window !== 'undefined' && 'speechSynthesis' in window) {
    await new Promise<void>((done) => {
      const t = setTimeout(done, 1200);
      window.speechSynthesis.addEventListener?.('voiceschanged', () => {
        clearTimeout(t);
        done();
      }, { once: true });
    });
    list = ((await Speech.getAvailableVoicesAsync?.()) ?? []) as VoiceInfo[];
  }
  return list;
}

/** The best voices the phone has for a language, most natural first (Settings lets you pick one). */
export function rankVoices(list: VoiceInfo[], language: SpeechLanguage): VoiceInfo[] {
  const want = language === 'tr' ? 'tr' : 'en';
  return list
    .filter((v) => v.language?.toLowerCase().replace('_', '-').startsWith(want))
    .map((v, i) => ({ v, s: voiceScore(v) + (language === 'en' && /en-us/i.test(v.language) ? 1 : 0), i }))
    .filter((x) => x.s > -5)
    .sort((a, b) => b.s - a.s || a.i - b.i)
    .map((x) => x.v);
}

/** "Microsoft Emel Online (Natural) - Turkish (Turkey)" → "Emel". */
export function voiceLabel(v: Pick<VoiceInfo, 'name'> | undefined): string {
  if (!v?.name) return '';
  const name = v.name.replace(/^(Microsoft|Google|Apple)\s+/i, '').replace(/\s*[-–(].*$/, '').replace(/\s+(Online|Natural|Enhanced|Premium)\b.*$/i, '').trim();
  return name || v.name;
}

let choice = 0;
const chosen: Partial<Record<SpeechLanguage, Promise<VoiceInfo | undefined>>> = {};
function chosenVoice(language: SpeechLanguage): Promise<VoiceInfo | undefined> {
  chosen[language] ??= voices()
    .then((list) => {
      const ranked = rankVoices(list, language).slice(0, 3);
      return ranked[Math.min(choice, ranked.length - 1)] ?? pickVoice(list, language);
    })
    .catch(() => undefined);
  return chosen[language]!;
}

/** Up to three voices to choose from in Settings, best first. */
export async function voiceChoices(language: SpeechLanguage): Promise<VoiceInfo[]> {
  return rankVoices(await voices().catch(() => []), language).slice(0, 3);
}

/** Settings → Beemy's voice: which of the voiceChoices() Beemy uses (0 = the most natural). */
export function setVoiceChoice(index: number) {
  choice = Math.max(0, Math.round(index));
  delete chosen.tr;
  delete chosen.en;
}

/** The voice Beemy speaks with now, for the Settings row. */
export function currentVoice(language: SpeechLanguage): Promise<VoiceInfo | undefined> {
  return chosenVoice(language);
}

/** The voice Beemy uses for a language (looked up once). */
export async function beemyVoice(language: SpeechLanguage): Promise<string | undefined> {
  return (await chosenVoice(language))?.identifier;
}

/** A neural / online voice already sounds like a person: changing its pitch or speed makes it sound off. */
export function isNaturalVoice(v: Pick<VoiceInfo, 'name' | 'identifier' | 'quality'> | undefined): boolean {
  if (!v) return false;
  const n = `${v.name} ${v.identifier}`.toLowerCase();
  return /natural|neural|wavenet|online|premium/.test(n) || String(v.quality).toLowerCase() === 'enhanced';
}

/** Beemy's tone: a touch brighter and a touch slower than the phone's default. */
export const BEEMY_TONE: Record<SpeechLanguage, { rate: number; pitch: number }> = {
  tr: { rate: 0.96, pitch: 1.12 },
  en: { rate: 0.98, pitch: 1.1 },
};

/**
 * The voice and tone for one reply (22 Dec, "ses tonu akıcı değil"): a natural voice is used as it
 * is (rate 1, pitch 1), only the phone's plain voices get Beemy's brighter tone.
 */
export async function beemySpeech(language: SpeechLanguage): Promise<{ voice?: string; rate: number; pitch: number }> {
  const v = await chosenVoice(language);
  return isNaturalVoice(v) ? { voice: v?.identifier, rate: 1, pitch: 1 } : { voice: v?.identifier, ...BEEMY_TONE[language] };
}
