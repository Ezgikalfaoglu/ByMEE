import { useSyncExternalStore } from 'react';
import { speak, stopSpeaking } from '@/voice/speak';
import { hotelById, LEAVE, priceNow, ranking, type AgentState } from './data/vacation';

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
  if (agent.phase === 'booked') return tr ? `Rezerve ettim, takvimine ekledim. ${LEAVE.text.tr}.` : `Booked and added to your calendar. ${LEAVE.text.en}.`;
  if (agent.phase === 'working') return tr ? (agent.current?.tr ?? 'Çalışıyorum…') : (agent.current?.en ?? 'Working…');
  const h = hotelById(agent.pickId) ?? ranking().pick;
  return tr ? `${h.name}, ${h.place.tr}. Sana uygun, fiyatı da düştü.` : `${h.name}, ${h.place.en}. It fits you, and the price dropped.`;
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

/** Says it; never throws (a browser may refuse sound until the user taps once). */
export async function say(text: string, tr: boolean) {
  try {
    await stopSpeaking();
    set(true, text);
    await speak(text, { language: tr ? 'tr' : 'en', rate: 1.02 });
  } catch {
    // No sound: the caption is on screen anyway.
  } finally {
    set(false);
  }
}

export async function quiet() {
  try {
    await stopSpeaking();
  } finally {
    set(false);
  }
}
