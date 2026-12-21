import { useSyncExternalStore } from 'react';
import { speakAll, stopSpeaking } from '@/voice/speak';
import { beemySpeech, forSpeech, sentences } from '@/voice/beemyVoice';
import { connectSpeech, noteSaying, readTalk } from '@/voice/conversation';
import { speakNatural, stopNatural } from '@/voice/serverVoice';
import { askingItems, doneItems } from './data/brief';
import { cancelDay, hotelById, LEAVE, priceNow, ranking, type AgentState } from './data/vacation';

/**
 * Beemy says it instead of showing it (21 Dec: "still too much detail on screen"). The screens keep one
 * short sentence; the rest Beemy tells out loud. The same text is always on screen too (captions), so
 * nothing is lost without sound.
 */

const tl = (n: number) => `${n.toLocaleString('tr-TR')} lira`;
const liras = (n: number) => `${n.toLocaleString('en-US')} liras`;

/** "Kaş" → "Kaş'ta", "Bozcaada" → "Bozcaada'da" (Turkish locative, by the last vowel and sound). */
export function inPlace(place: string): string {
  const vowels = place.toLocaleLowerCase('tr').match(/[aıoueiöü]/g) ?? ['a'];
  const front = 'eiöü'.includes(vowels[vowels.length - 1]);
  const hard = 'çfhkpsşt'.includes(place.slice(-1).toLocaleLowerCase('tr'));
  return `${place}'${hard ? 't' : 'd'}${front ? 'e' : 'a'}`;
}

/** What Beemy says at each point. Short, like a person would say it. */
export function agentLine(agent: AgentState, tr: boolean): string {
  if (agent.phase === 'booked' && agent.auto) {
    const h = hotelById(agent.bookedId)!;
    const until = cancelDay(h, tr ? 'tr' : 'en');
    return tr
      ? `Haziran tatilini senin sınırlarının içinde rezerve ettim: ${h.name}, ${h.place.tr}, toplam ${tl(priceNow(h))}. Takvimine de ekledim.${until ? ` İstemezsen ${until} tarihine kadar ücretsiz iptal ederim.` : ''}`
      : `I booked your June holiday inside your limits: ${h.name} in ${h.place.en}, ${liras(priceNow(h))} in total, and added it to your calendar.${until ? ` If you'd rather not, I can cancel free until ${until}.` : ''}`;
  }
  if (agent.phase === 'booked') {
    const h = hotelById(agent.bookedId);
    return tr
      ? `Tamam, ${h?.name ?? 'oteli'} rezerve ettim ve takvimine ekledim. İyi tatiller!`
      : `Done. I booked ${h?.name ?? 'the hotel'} and added it to your calendar. Enjoy your holiday!`;
  }
  if (agent.phase === 'working') {
    return tr ? 'Haziran iznin için tatil planlıyorum. Bitince sana tek bir seçenekle geleceğim.' : "I'm planning a holiday for your June leave. I'll come back with one option.";
  }
  const h = hotelById(agent.pickId) ?? ranking().pick;
  const drop = h.prices[0] - priceNow(h);
  return tr
    ? `Haziran tatilin hazır. ${inPlace(h.place.tr)} sana uygun bir otel buldum: ${h.name}. Deniz manzaralı, ücretsiz iptal var, direkt uçuşla gidiyorsun.${drop > 0 ? ` Fiyatı ${tl(drop)} düştü,` : ''} toplam ${tl(priceNow(h))}. Onaylarsan rezerve edip takvimine eklerim.`
    : `Your June holiday is ready. I found ${h.name} in ${h.place.en}: sea view, free cancellation, and a direct flight.${drop > 0 ? ` The price dropped by ${liras(drop)},` : ''} ${liras(priceNow(h))} in total. Say yes and I'll book it and add it to your calendar.`;
}

/** The one-line caption on Home (the spoken line, shortened). */
export function agentCaption(agent: AgentState, tr: boolean): string {
  if (agent.phase === 'booked' && agent.auto) {
    const h = hotelById(agent.bookedId)!;
    return tr ? `${h.name}, ${h.place.tr}. Sınırlarının içindeydi, rezerve ettim.` : `${h.name}, ${h.place.en}. It was inside your limits, so I booked it.`;
  }
  if (agent.phase === 'booked') return tr ? `Rezerve ettim, takvimine ekledim. ${LEAVE.text.tr}.` : `Booked and added to your calendar. ${LEAVE.text.en}.`;
  if (agent.phase === 'working') return tr ? (agent.current?.tr ?? 'Çalışıyorum…') : (agent.current?.en ?? 'Working…');
  const h = hotelById(agent.pickId) ?? ranking().pick;
  return tr ? `${h.name}, ${h.place.tr}. Sana uygun, fiyatı da düştü.` : `${h.name}, ${h.place.en}. It fits you, and the price dropped.`;
}

const NUM_TR = ['', 'bir', 'iki', 'üç', 'dört'];
const NUM_EN = ['', 'one', 'two', 'three', 'four'];

/**
 * The daily brief, spoken (v2): what Beemy did while Elif was away, then the holiday, then what it
 * needs from her. Short, the way a person would tell it.
 */
export function briefLine(agent: AgentState, tr: boolean, hello: string): string {
  const done = doneItems();
  const asks = askingItems();
  const parts: string[] = [`${hello}.`];
  if (done.length) {
    const list = done.map((i) => (tr ? i.said.tr : i.said.en));
    parts.push(tr ? `Sen yokken ${NUM_TR[done.length]} iş hallettim: ${list.join(', ')}.` : `While you were away I took care of ${NUM_EN[done.length]} things: I ${list.join(', and ')}.`);
  }
  parts.push(agent.phase === 'working' ? (tr ? 'Şimdi Haziran tatilin üzerinde çalışıyorum.' : "Now I'm working on your June holiday.") : agentLine(agent, tr));
  if (asks.length) parts.push(tr ? `Bir de ${asks.length === 1 ? 'tek bir şey' : `${NUM_TR[asks.length]} şey`} sormam gerekiyor, ekranda.` : `And I need your answer on ${asks.length === 1 ? 'one thing' : `${NUM_EN[asks.length]} things`}; it's on the screen.`);
  return parts.join(' ');
}

// Is Beemy talking right now? (the mascot moves while it does)
let talking = false;
const listeners = new Set<() => void>();
let line = '';
const set = (v: boolean, text = '') => {
  talking = v;
  line = v ? text : '';
  listeners.forEach((l) => l());
};
/** What Beemy is saying right now ('' when quiet), for the lip sync. */
export function useSpokenLine() {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => line,
    () => line,
  );
}

export function useTalking() {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => talking,
    () => talking,
  );
}

let turn = 0;
/** The longest a line can take to say (slow speech, about 9 letters a second, plus a start-up pause). */
export const longest = (text: string) => 3000 + text.length * 110;
const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
let last: { text: string; tr: boolean } | null = null;
/** The last thing Beemy said, for the voice bar's "say it again". */
export function lastLine() {
  return last;
}

/**
 * Says it in Beemy's voice; never throws (a browser may refuse sound until the user taps once).
 * 22 Dec: the sentences go to the speech engine together, so they flow without a gap between them,
 * and a natural voice keeps its own pitch. Muted (voice bar): nothing is said, the caption stays.
 * A newer say() or quiet() ends the old one.
 */
export async function say(text: string, tr: boolean) {
  const me = ++turn;
  const language = tr ? 'tr' : 'en';
  last = { text, tr };
  if (readTalk().muted) return;
  try {
    stopNatural();
    await stopSpeaking();
    if (me !== turn) return;
    set(true, text);
    noteSaying(text);
    // BM-107: the natural voice from the Beemy server first; the phone's own voice if it is not there.
    if ((await speakNatural(forSpeech(text, language), language, () => me === turn)) === 'played') return;
    if (me !== turn) return;
    const tone = await beemySpeech(language);
    if (me !== turn) return;
    // Some browsers never say when speech ends; the mouth and the bar must not stay open for ever.
    await Promise.race([speakAll(sentences(forSpeech(text, language)), { language, ...tone }), wait(longest(text))]);
  } catch {
    // No sound: the caption is on screen anyway.
  } finally {
    if (me === turn) {
      set(false);
      noteSaying('');
    }
  }
}

/** Says the last line again (the voice bar's listen button), even when it was muted before. */
export async function sayAgain() {
  if (last) await say(last.text, last.tr);
}

export async function quiet() {
  turn++;
  stopNatural();
  try {
    await stopSpeaking();
  } finally {
    set(false);
    noteSaying('');
  }
}

/** A short "mm-hmm" while you talk: no lip sync, and it never cuts in on a longer reply. */
async function murmur(text: string, language: 'tr' | 'en') {
  try {
    if ((await speakNatural(text, language)) === 'played') return;
    const tone = await beemySpeech(language);
    await speakAll([text], { language, ...tone, rate: (tone.rate ?? 1) * 1.05 });
  } catch {
    // quiet is fine
  } finally {
    noteSaying('');
  }
}

connectSpeech({ interrupt: () => void quiet(), murmur: (t, l) => void murmur(t, l) });
