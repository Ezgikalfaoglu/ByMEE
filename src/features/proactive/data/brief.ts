import { isDemo } from '@/edition';
import { useSyncExternalStore } from 'react';
import type { Ionicons } from '@expo/vector-icons';
import { readMandate, setMandate, subscribeAgent } from './vacation';

/**
 * v2 (21 Dec): Beemy's daily brief and the limits Elif gave it.
 *
 * Why: the proactive agents of 2025–26 (ChatGPT Pulse, Gemini Daily Brief and Gemini agent, Meta Muse,
 * Claude Duet) start from something that happened, do the small things inside limits the person set,
 * and come back with a short brief plus the few decisions that are really theirs. Anything Beemy did on
 * its own can be undone with one tap (the "human on the loop" idea from LangChain's ambient agents).
 *
 * The items are sample data for the demo (the advisor asked for realistic sample data for now).
 */
type Bi = { en: string; tr: string };
const B = (en: string, tr: string): Bi => ({ en, tr });

export type PermId = 'holiday' | 'meetings' | 'subscriptions' | 'deliveries' | 'messages';
export type Perm = { id: PermId; icon: keyof typeof Ionicons.glyphMap; title: Bi; limit: Bi };

export const PERMS: Perm[] = [
  { id: 'holiday', icon: 'airplane-outline', title: B('Book holidays', 'Tatil rezervasyonu'), limit: B('Up to ₺15.000, only with free cancellation', '₺15.000’e kadar, yalnızca ücretsiz iptalliyse') },
  { id: 'meetings', icon: 'calendar-outline', title: B('Move clashing meetings', 'Çakışan toplantıyı kaydırmak'), limit: B('Work meetings only; I tell everyone', 'Yalnızca iş toplantıları; herkese haber veririm') },
  { id: 'subscriptions', icon: 'card-outline', title: B('Cancel unused subscriptions', 'Kullanılmayan aboneliği iptal'), limit: B('Unused for 3 months, ends at the period end', '3 aydır kullanılmayan; dönem sonunda biter') },
  { id: 'deliveries', icon: 'cube-outline', title: B('Chase late deliveries', 'Geciken kargoyu takip'), limit: B('Write to the seller; no refunds or returns', 'Satıcıya yazarım; iade ya da para işi yok') },
  { id: 'messages', icon: 'heart-outline', title: B('Your people’s special days', 'Sevdiklerinin özel günleri'), limit: B('Reminders to you only; I write to no one for you', 'Yalnızca sana hatırlatırım; senin adına kimseye yazmam') },
];

/** What Beemy never does on its own, whatever the limits say. */
export const ALWAYS_ASKS: Bi[] = [
  B('Paying over your limit', 'Sınırını aşan ödemeler'),
  B('Signing anything', 'Bir şey imzalamak'),
  B('Deleting your files or mail', 'Dosya ya da e-posta silmek'),
  B('Sharing your details with someone new', 'Bilgilerini yeni biriyle paylaşmak'),
];

/** Which of Beemy's helpers did it (22 Dec, Ezgi): each part of your life has its own little Beemy and colour. */
export type Helper = 'love' | 'work' | 'personal' | 'shopping' | 'travel';
export const HELPERS: Record<Helper, { name: Bi; color: 'pink' | 'coral' | 'green' | 'violet' | 'blue' }> = {
  love: { name: B('Love Beemy', 'Aşk Beemy’n'), color: 'pink' },
  work: { name: B('Work Beemy', 'İş Beemy’n'), color: 'coral' },
  personal: { name: B('Personal Beemy', 'Kişisel Beemy’n'), color: 'green' },
  shopping: { name: B('Shopping Beemy', 'Alışveriş Beemy’n'), color: 'violet' },
  travel: { name: B('Travel Beemy', 'Tatil Beemy’n'), color: 'blue' },
};

export type BriefItem = {
  id: string;
  helper: Helper;
  perm: Exclude<PermId, 'holiday'>;
  icon: keyof typeof Ionicons.glyphMap;
  /** One short line on Home once it is done. */
  done: Bi;
  /** Two or three words for the chip under Beemy on Home. */
  chip: Bi;
  /** The same thing as a question, when the limit is off. */
  ask: Bi;
  /** What Beemy says about it. */
  said: Bi;
  minutes: number;
};

const SAMPLE_ITEMS: BriefItem[] = [
  {
    id: 'love',
    helper: 'love',
    perm: 'messages',
    icon: 'heart-outline',
    // 22 Dec audit: Beemy sends no personal note in your name; it reminds you of your people's days.
    done: B('Your anniversary is Saturday; it is on your calendar', 'Yıldönümünüz cumartesi; takvimine ekledim'),
    chip: B('Anniversary added', 'Yıldönümü eklendi'),
    ask: B('Add your anniversary on Saturday to your calendar?', 'Cumartesi yıldönümünüzü takvimine ekleyeyim mi?'),
    said: B('put your anniversary on Saturday on your calendar', 'cumartesi yıldönümünüzü takvimine ekledim'),
    minutes: 2,
  },
  {
    id: 'meeting',
    helper: 'work',
    perm: 'meetings',
    icon: 'calendar-outline',
    done: B('Moved Tuesday’s team meeting to 11:30', 'Salı toplantını 11:30’a aldım'),
    chip: B('Meeting moved', 'Toplantı kaydı'),
    ask: B('Move Tuesday’s team meeting to 11:30? It clashes with your class.', 'Salı toplantısı dersinle çakışıyor. 11:30’a alayım mı?'),
    said: B('moved Tuesday’s team meeting to half past eleven, because it clashed with your class', 'Salı toplantın dersinle çakışıyordu, on bir buçuğa aldım ve ekibe haber verdim'),
    minutes: 15,
  },
  {
    id: 'subscription',
    helper: 'personal',
    perm: 'subscriptions',
    icon: 'card-outline',
    done: B('Cancelled a music plan you have not used in 3 months', '3 aydır açmadığın müzik aboneliğini iptal ettim'),
    chip: B('Plan cancelled', 'Abonelik kapandı'),
    ask: B('Cancel the music plan you have not used in 3 months? ₺59,99 a month.', '3 aydır açmadığın müzik aboneliğini iptal edeyim mi? Ayda ₺59,99.'),
    said: B('cancelled the music plan you had not opened in three months', 'üç aydır açmadığın müzik aboneliğini iptal ettim'),
    minutes: 10,
  },
  {
    id: 'delivery',
    helper: 'shopping',
    perm: 'deliveries',
    icon: 'cube-outline',
    done: B('Your parcel was late; it comes on Thursday now', 'Kargon gecikmişti; satıcıya yazdım, Perşembe geliyor'),
    chip: B('Parcel Thursday', 'Kargo Perşembe'),
    ask: B('Your parcel is 3 days late. Write to the seller?', 'Kargon 3 gün gecikti. Satıcıya yazayım mı?'),
    said: B('wrote to the seller about your late parcel; it now arrives on Thursday', 'geciken kargon için satıcıya yazdım, Perşembe geliyor'),
    minutes: 20,
  },
];
/** What the helpers did or ask about. The live app (main) starts with none: only real work shows. */
export const ITEMS: BriefItem[] = isDemo ? SAMPLE_ITEMS : [];

export type ItemStatus = 'done' | 'asks' | 'undone' | 'skipped';
type Store = { perms: Record<Exclude<PermId, 'holiday'>, boolean>; undone: string[]; approved: string[]; skipped: string[]; tasks: string[] };
const fresh = (): Store => ({ perms: { meetings: true, subscriptions: true, deliveries: true, messages: true }, undone: [], approved: [], skipped: [], tasks: [] });
let store: Store = fresh();
let snapshot = { ...store, holiday: readMandate().on };
const listeners = new Set<() => void>();
const emit = () => {
  snapshot = { ...store, holiday: readMandate().on };
  listeners.forEach((l) => l());
};
subscribeAgent(() => {
  if (snapshot.holiday !== readMandate().on) emit();
});

export function permOn(id: PermId): boolean {
  return id === 'holiday' ? readMandate().on : store.perms[id];
}
export function setPerm(id: PermId, on: boolean) {
  if (id === 'holiday') setMandate({ on });
  else store = { ...store, perms: { ...store.perms, [id]: on } };
  emit();
}

export function itemStatus(item: BriefItem): ItemStatus {
  if (store.undone.includes(item.id)) return 'undone';
  if (store.skipped.includes(item.id)) return 'skipped';
  return store.perms[item.perm] || store.approved.includes(item.id) ? 'done' : 'asks';
}
/** Undo something Beemy did on its own. */
export function undoItem(id: string) {
  store = { ...store, undone: [...store.undone, id] };
  emit();
}
/** "Yes, do it" for something Beemy asked because the limit was off. */
export function approveItem(id: string) {
  store = { ...store, approved: [...store.approved, id] };
  emit();
}
export function skipItem(id: string) {
  store = { ...store, skipped: [...store.skipped, id] };
  emit();
}
/** A job Elif hands over by typing or speaking ("Beemy'ye bir iş ver"). Beemy takes it on; no chat. */
export function addTask(text: string) {
  const t = text.trim();
  if (!t) return;
  store = { ...store, tasks: [...store.tasks, t] };
  emit();
}
export const readTasks = () => store.tasks;
/** 22 Dec phone test: a job handed over on Tasks also becomes a real task, so its row opens it. */
const links = new Map<string, string>();
export const linkTask = (text: string, taskId: string) => void links.set(text.trim(), taskId);
export const taskIdFor = (text: string) => links.get(text.trim()) ?? null;
/** 22 Dec: a job Beemy took back with Undo on its done screen. Its row shows it as undone. */
const undoneJobs = new Set<string>();
export function markJobUndone(taskId: string) {
  undoneJobs.add(taskId);
  emit();
}
export const jobUndone = (taskId: string | null) => !!taskId && undoneJobs.has(taskId);

const HELPER_HINTS: [Helper, RegExp][] = [
  ['travel', /^(tatil|holiday):|tatil|otel|uçak|uçuş|bilet|seyahat|holiday|hotel|flight|trip|travel/i],
  ['love', /sevgil|aşk|can'?[ıa]|günaydın|iyi geceler|yıldönüm|hediye|çiçek|love|partner|boyfriend|girlfriend|anniversary|flowers?/i],
  ['work', /toplantı|(^|\s)işe?(\s|$)|rapor|sunum|e-?posta|mail|ders|ödev|proje|hoca|meeting|report|slides|email|class|project|deadline/i],
  ['shopping', /al\b|satın|sipariş|kargo|market|indirim|iade|buy|order|parcel|delivery|shop|return/i],
];
/** Which helper Beemy gives a new job to (by its words; anything else is personal). */
export function guessHelper(text: string): Helper {
  for (const [h, re] of HELPER_HINTS) if (re.test(text)) return h;
  return 'personal';
}

export function resetBrief() {
  links.clear();
  undoneJobs.clear();
  store = fresh();
  emit();
}

export const doneItems = () => ITEMS.filter((i) => itemStatus(i) === 'done');
export const askingItems = () => ITEMS.filter((i) => itemStatus(i) === 'asks');
/** Minutes Beemy saved: the things it did, plus about 90 for planning a holiday. */
export const minutesSaved = (holidayDone: boolean) => doneItems().reduce((n, i) => n + i.minutes, 0) + (holidayDone ? 90 : 0);

export function useBrief() {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => snapshot,
    () => snapshot,
  );
}
