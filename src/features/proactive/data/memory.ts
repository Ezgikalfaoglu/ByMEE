import { isDemo } from '@/edition';
import { useSyncExternalStore } from 'react';
import { loadSetting, saveSetting } from '@/storage/settings';

/**
 * v5.3 (22 Dec, Ezgi): "What I know about you". Beemy's memory as a brain: each part of your life is
 * a region with its own colour (a rainbow), and each thing Beemy knows is a small Beemy in that
 * region. You can tap one to see where Beemy learned it, correct it, or make Beemy forget it, and
 * you can teach it something new. Sample data for the demo; what you change is saved on the phone.
 */
type Bi = { en: string; tr: string };
const B = (en: string, tr: string): Bi => ({ en, tr });

export type Region = 'self' | 'body' | 'habits' | 'likes' | 'people' | 'work' | 'travel' | 'money';
export type Rainbow = 'violet' | 'red' | 'orange' | 'gold' | 'green' | 'teal' | 'blue' | 'indigo';

export const REGIONS: Record<Region, { name: Bi; color: Rainbow; main: string; soft: string }> = {
  self: { name: B('You', 'Sen'), color: 'violet', main: '#8A4FE0', soft: '#F0E8FD' },
  body: { name: B('Body', 'Beden'), color: 'red', main: '#D6404B', soft: '#FCE6E8' },
  habits: { name: B('Habits', 'Alışkanlıklar'), color: 'orange', main: '#DD6A24', soft: '#FDEBDF' },
  likes: { name: B('Likes', 'Sevdiklerin'), color: 'gold', main: '#B7860B', soft: '#FBF1D9' },
  people: { name: B('People', 'İnsanların'), color: 'green', main: '#23894F', soft: '#E1F4EA' },
  work: { name: B('School & work', 'Okul ve iş'), color: 'teal', main: '#13878A', soft: '#DFF3F3' },
  travel: { name: B('Travel', 'Seyahat'), color: 'blue', main: '#2E7FC0', soft: '#E3F0FB' },
  money: { name: B('Money', 'Para'), color: 'indigo', main: '#4B4FD1', soft: '#E7E8FB' },
};
export const REGION_ORDER: Region[] = ['body', 'habits', 'likes', 'people', 'work', 'travel', 'money'];

export type Fact = { id: string; region: Region; label: Bi; value: Bi; source: Bi; mine?: boolean };

const SEED: Fact[] = [
  { id: 'age', region: 'body', label: B('Age', 'Yaş'), value: B('23', '23'), source: B('Your profile', 'Profilinden') },
  { id: 'height', region: 'body', label: B('Height', 'Boy'), value: B('168 cm', '168 cm'), source: B('You told me', 'Sen söyledin') },
  { id: 'weight', region: 'body', label: B('Weight', 'Kilo'), value: B('58 kg', '58 kg'), source: B('You told me', 'Sen söyledin') },
  { id: 'coffee', region: 'habits', label: B('Coffee', 'Kahve'), value: B('A latte every morning', 'Her sabah sütlü kahve'), source: B('Your orders', 'Siparişlerinden') },
  { id: 'sleep', region: 'habits', label: B('Sleep', 'Uyku'), value: B('Goes to bed around 23:30', '23:30 gibi yatarsın'), source: B('Your phone’s bedtime', 'Telefonunun uyku saatinden') },
  { id: 'sport', region: 'habits', label: B('Sport', 'Spor'), value: B('Pilates 3 days a week', 'Haftada 3 gün pilates'), source: B('Your calendar', 'Takviminden') },
  { id: 'food', region: 'likes', label: B('Food', 'Yemek'), value: B('Favourite: mantı', 'En sevdiğin: mantı'), source: B('You told me', 'Sen söyledin') },
  { id: 'series', region: 'likes', label: B('Series', 'Dizi'), value: B('Science fiction', 'Bilim kurgu'), source: B('What you watch', 'İzlediklerinden') },
  { id: 'love', region: 'people', label: B('Love', 'Sevgilin'), value: B('Can; anniversary on Saturday', 'Can; yıldönümü cumartesi'), source: B('Your messages', 'Mesajlarından') },
  { id: 'mum', region: 'people', label: B('Mum', 'Annen'), value: B('Ayşe; birthday 12 March', 'Ayşe; doğum günü 12 Mart'), source: B('Your contacts', 'Rehberinden') },
  { id: 'school', region: 'work', label: B('School', 'Okul'), value: B('Computer engineering, final year', 'Bilgisayar mühendisliği, 4. sınıf'), source: B('Your profile', 'Profilinden') },
  { id: 'classes', region: 'work', label: B('Classes', 'Dersler'), value: B('Tuesday and Thursday', 'Salı ve Perşembe'), source: B('Your calendar', 'Takviminden') },
  { id: 'sea', region: 'travel', label: B('Sea view', 'Deniz'), value: B('Likes a sea view', 'Deniz manzarası seversin'), source: B('Your past bookings', 'Eski rezervasyonlarından') },
  { id: 'flight', region: 'travel', label: B('Flights', 'Uçuş'), value: B('Direct flights only', 'Yalnızca direkt uçuş'), source: B('You told me', 'Sen söyledin') },
  { id: 'budget', region: 'money', label: B('Holiday', 'Tatil'), value: B('Budget ₺15.000', 'Bütçe ₺15.000'), source: B('Your limits', 'Yetkilerinden') },
  { id: 'subs', region: 'money', label: B('Plans', 'Abonelik'), value: B('At most ₺300 a month', 'Ayda en çok ₺300'), source: B('You told me', 'Sen söyledin') },
];

type Store = { facts: Fact[] };
const KEY = 'beemy.memory.v1';
// The live app (main) knows nothing until you teach it or it learns from your accounts.
let store: Store = { facts: isDemo ? SEED : [] };
const listeners = new Set<() => void>();
const emit = (persist = true) => {
  store = { ...store };
  listeners.forEach((l) => l());
  if (persist) void saveSetting(KEY, JSON.stringify(store.facts));
};

let loaded = false;
/** Reads what was saved on the phone (once). */
export async function loadMemory() {
  if (loaded) return;
  loaded = true;
  const raw = await loadSetting(KEY);
  if (!raw) return;
  try {
    const facts = JSON.parse(raw) as Fact[];
    if (Array.isArray(facts)) {
      store = { facts };
      emit(false);
    }
  } catch {
    // A broken save is ignored; the sample memory stays.
  }
}

export const readFacts = () => store.facts;
export function factsIn(region: Region) {
  return store.facts.filter((f) => f.region === region);
}

/** Correct something Beemy knows. */
export function editFact(id: string, value: string) {
  const v = value.trim();
  if (!v) return;
  store.facts = store.facts.map((f) => (f.id === id ? { ...f, value: { en: v, tr: v }, source: B('You corrected it', 'Sen düzelttin') } : f));
  emit();
}
/** Make Beemy forget something. */
export function forgetFact(id: string) {
  store.facts = store.facts.filter((f) => f.id !== id);
  emit();
}
/** Guesses where a new thing belongs from its words, so teaching Beemy is just typing a sentence. */
const HINTS: Array<[Region, RegExp]> = [
  ['body', /\b(yaş|yaşında|boy|kilo|cm|kg|alerji|age|height|weight|tall)/i],
  ['people', /(annem|babam|kardeş|sevgilim|eşim|arkadaş|teyze|dayı|amca|mom|mum|dad|sister|brother|friend|partner)/i],
  ['money', /(₺|\btl\b|lira|bütçe|para|maaş|abonelik|budget|money|salary|\$|€)/i],
  ['travel', /(tatil|uçuş|uçak|otel|seyahat|gezi|deniz|holiday|flight|hotel|travel|trip)/i],
  ['work', /(okul|ders|toplantı|proje|sınav|staj|\biş\b|school|class|meeting|exam|work|job)/i],
  ['habits', /(her sabah|her gün|sabahları|akşamları|uyu|kalk|spor|koş|kahve|çay|içerim|yaparım|every day|morning|sleep|coffee|tea|run|gym)/i],
  ['likes', /(sever|seviyorum|bayılırım|favori|en sevdiğim|dizi|film|müzik|yemek|kitap|love|like|favourite|favorite|music|movie|book|food)/i],
];
export function guessRegion(text: string): Region {
  return HINTS.find(([, re]) => re.test(text))?.[0] ?? 'likes';
}

/** Teach Beemy something new: one sentence. It goes to the region its words suggest; the node's name is its first words. */
export function teachFact(text: string, region: Region = guessRegion(text)): Fact | null {
  const t = text.trim();
  if (!t) return null;
  const words = t.split(/\s+/);
  const short = words.slice(0, 2).join(' ');
  const label = short.length > 12 ? `${short.slice(0, 11)}…` : short;
  const fact: Fact = { id: `mine-${Date.now()}-${store.facts.length}`, region, label: { en: label, tr: label }, value: { en: t, tr: t }, source: B('You taught me', 'Sen öğrettin'), mine: true };
  store.facts = [...store.facts, fact];
  emit();
  return fact;
}

export function resetMemory() {
  store = { facts: isDemo ? SEED : [] };
  loaded = false;
  emit(false);
}

export function useMemory() {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => store,
    () => store,
  );
}
