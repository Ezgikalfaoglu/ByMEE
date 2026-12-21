import { isDemo } from '@/edition';
import { appendLog } from '@/execution';
import { readLearned, removeLearned } from '@/features/authority/data/learned.mock';

export type FactCategory = 'travel' | 'food' | 'money';
export type LearnedItem = { id: string; category: FactCategory; text: string; confidence: number; source: string };
export type SourceItem = { id: string; name: string; detail: string; connected: boolean; icon: string; lastSync?: string };
export type RuleItem = { id: string; condition: string; action: string; enabled: boolean; urgentOnly?: boolean };
export type InsightItem = { id: string; kind: 'save' | 'price' | 'routine'; title: string; detail: string; action: string; secondary: string; amount?: string };

const factSeed: LearnedItem[] = [
  { id: 'travel-1', category: 'travel', text: 'No flights before 08:00', confidence: 95, source: 'From 6 bookings' },
  { id: 'travel-2', category: 'travel', text: 'Window seat', confidence: 88, source: 'You picked it 7 of 8 times' },
  { id: 'travel-3', category: 'travel', text: 'Hotels near the sea', confidence: 80, source: 'You said it twice' },
  { id: 'travel-4', category: 'travel', text: 'Prefer direct routes', confidence: 82, source: 'From 4 trips' },
  { id: 'food-1', category: 'food', text: 'Vegetarian on weekdays', confidence: 91, source: 'From 10 orders' },
  { id: 'food-2', category: 'food', text: 'Mild spice, please', confidence: 86, source: 'You changed 5 orders' },
  { id: 'food-3', category: 'food', text: 'Dinner around 18:45', confidence: 84, source: 'Your usual time' },
  { id: 'food-4', category: 'food', text: 'Choose local restaurants', confidence: 79, source: 'From 6 saved places' },
  { id: 'money-1', category: 'money', text: 'Compare before buying', confidence: 94, source: 'From 12 purchases' },
  { id: 'money-2', category: 'money', text: 'Ask me above ₺200', confidence: 90, source: 'Your spending rule' },
  { id: 'money-3', category: 'money', text: 'Prefer free cancellation', confidence: 83, source: 'From 3 bookings' },
  { id: 'money-4', category: 'money', text: 'Track recurring subscriptions', confidence: 78, source: 'You asked me to check' },
];
const sourceSeed: SourceItem[] = [
  { id: 'gmail', name: 'Gmail', detail: 'Read only · synced 2 min ago', connected: true, icon: 'mail-outline', lastSync: '2 min ago' },
  { id: 'calendar', name: 'Google Calendar', detail: 'Read and add events', connected: true, icon: 'calendar-outline' },
  { id: 'drive', name: 'iCloud Drive', detail: 'Documents for applications', connected: true, icon: 'document-outline' },
  { id: 'orders', name: 'Trendyol orders', detail: 'Prices and order history', connected: true, icon: 'card-outline' },
  { id: 'outlook', name: 'Outlook', detail: 'School email', connected: false, icon: 'mail-outline' },
  { id: 'bank', name: 'Bank (read only)', detail: 'Spending insights', connected: false, icon: 'key-outline' },
];
const ruleSeed: RuleItem[] = [
  { id: 'price', condition: 'When a price drops 10% or more', action: 'Tell me right away', enabled: true },
  { id: 'quiet', condition: 'Quiet hours 23:00 to 08:00', action: 'Only urgent approvals get through', enabled: true, urgentOnly: true },
  { id: 'small-buy', condition: 'Under ₺200 from trusted sellers', action: 'Buy without asking', enabled: false },
  { id: 'school-mail', condition: 'New email from my professor', action: 'Summarize it and pin it', enabled: true },
];
const insightSeed: InsightItem[] = [
  { id: 'save', kind: 'save', amount: 'Save ₺89 a month', title: 'Spotify and iCloud renew on the same day', detail: 'You barely used iCloud last month.', action: 'Review', secondary: 'Not now' },
  { id: 'price', kind: 'price', title: 'Ankara → İzmir bus is 18% cheaper on Friday', detail: 'Your usual seat is still free.', action: 'Book it', secondary: 'Keep watching' },
  { id: 'routine', kind: 'routine', title: 'You order dinner most Fridays', detail: 'Want me to suggest it at 18:45?', action: 'Set reminder', secondary: 'Not now' },
];

let facts = factSeed.map((x) => ({ ...x }));
// The working app (main) lists no sample sources; the real Google account is the live card above the list.
let sources = (isDemo ? sourceSeed : []).map((x) => ({ ...x }));
let rules = ruleSeed.map((x) => ({ ...x }));
let insights = insightSeed.map((x) => ({ ...x }));
let decisionValues = [35, 60, 25];
let insightDismissals: Record<string, number> = {};
let factCorrections: Record<string, string> = {};
let voicePreference = 0;
let wakePreference = false;

export const readLearnedItems = () => [
  ...facts.map((x) => ({ ...x })),
  ...readLearned().map((fact) => ({ id: fact.id, category: /food|meal|restaurant|diet/i.test(fact.text) ? 'food' as const : /money|price|budget|pay/i.test(fact.text) ? 'money' as const : 'travel' as const, text: factCorrections[fact.id] ?? fact.text, confidence: 85, source: fact.source })),
];
export function displayLearnedItem(item: LearnedItem, tr: boolean): LearnedItem {
  if (!tr) return item;
  const translations: Record<string, [string, string, string]> = {
    'travel-1': ['No flights before 08:00', '08.00’den önce uçuş olmasın', '6 rezervasyondan'], 'travel-2': ['Window seat', 'Koridor koltuğu', '8 seçimin 7’sinde'],
    'travel-3': ['Hotels near the sea', 'Denize yakın oteller', 'İki kez söylediniz'], 'travel-4': ['Prefer direct routes', 'Aktarmasız rotaları tercih edin', '4 seyahatten'],
    'food-1': ['Vegetarian on weekdays', 'Hafta içi vejetaryen besleniyorum', '10 siparişten'], 'food-2': ['Mild spice, please', 'Az acılı olsun', '5 siparişi değiştirdiniz'],
    'food-3': ['Dinner around 18:45', 'Akşam yemeği 18.45 civarı', 'Alışılmış saatiniz'], 'food-4': ['Choose local restaurants', 'Yerel restoranları seçin', '6 kayıtlı mekândan'],
    'money-1': ['Compare before buying', 'Almadan önce karşılaştırın', '12 alışverişten'], 'money-2': ['Ask me above ₺200', '200 ₺ üzeri için bana sorun', 'Harcama kuralınız'],
    'money-3': ['Prefer free cancellation', 'Ücretsiz iptali tercih edin', '3 rezervasyondan'], 'money-4': ['Track recurring subscriptions', 'Tekrarlayan abonelikleri takip edin', 'Kontrol etmemi istediniz'],
  };
  const translated = translations[item.id];
  return translated ? { ...item, text: item.text === translated[0] ? translated[1] : item.text, source: translated[2] } : item;
}
export function correctLearnedItem(id: string, text: string) {
  const item = facts.find((x) => x.id === id);
  if (!text.trim()) return false;
  if (!item && !readLearned().some((fact) => fact.id === id)) return false;
  if (!item) { factCorrections[id] = text.trim(); return true; }
  item.text = text.trim();
  return true;
}
export function forgetLearnedItem(id: string) {
  const item = readLearnedItems().find((x) => x.id === id);
  if (!item) return false;
  facts = facts.filter((x) => x.id !== id);
  removeLearned(id);
  delete factCorrections[id];
  appendLog({ taskId: 'profile', title: `Forgot learned preference · ${item.text}`, actor: 'beemy', status: 'auto', dataShared: [], result: 'Learned preference removed from the profile.' });
  return true;
}
export const readSourceItems = () => sources.map((x) => ({ ...x }));
export function displaySourceItem(item: SourceItem, tr: boolean): SourceItem {
  if (!tr) return item;
  const details: Record<string, string> = { gmail: 'Salt okunur · 2 dk önce eşitlendi', calendar: 'Oku ve etkinlik ekle', drive: 'Başvurular için belgeler', orders: 'Fiyatlar ve sipariş geçmişi', outlook: 'Okul e-postası', bank: 'Harcama analizleri' };
  // 22 Dec audit: the names were left in English on the Turkish screen.
  const names: Record<string, string> = { orders: 'Trendyol siparişleri', bank: 'Banka (salt okunur)' };
  return { ...item, name: names[item.id] ?? item.name, detail: details[item.id] ?? item.detail, lastSync: item.lastSync ? '2 dk önce' : undefined };
}
export function setSourceConnection(id: string, connected: boolean) {
  const item = sources.find((x) => x.id === id);
  if (!item) return false;
  item.connected = connected;
  return true;
}
export const readRules = () => rules.map((x) => ({ ...x }));
export function displayRule(item: RuleItem, tr: boolean): RuleItem {
  if (!tr) return item;
  const translations: Record<string, [string, string]> = {
    price: ['Fiyat %10 veya daha fazla düşünce', 'Hemen haber ver'], quiet: ['Sessiz saatler 23.00–08.00', 'Yalnızca acil onaylar ulaşır'],
    'small-buy': ['Güvenilir satıcılardan 200 ₺ altı', 'Sormadan satın al'], 'school-mail': ['Hocamdan yeni e-posta gelince', 'Özetle ve sabitle'],
  };
  const translated = translations[item.id];
  return translated ? { ...item, condition: translated[0], action: translated[1] } : item;
}
export function setRuleEnabled(id: string, enabled: boolean) {
  const item = rules.find((x) => x.id === id);
  if (!item) return false;
  item.enabled = enabled;
  return true;
}
export function addRule(condition: string, action: string) {
  const item: RuleItem = { id: `custom-${Date.now()}`, condition, action, enabled: true };
  rules = [...rules, item];
  return { ...item };
}
export const readInsights = (now = Date.now()) => insights.filter((x) => (insightDismissals[x.id] ?? 0) <= now).map((x) => ({ ...x }));
export function displayInsight(item: InsightItem, tr: boolean): InsightItem {
  if (!tr) return item;
  const translations: Record<string, [string, string, string, string, string]> = {
    save: ['Ayda 89 ₺ tasarruf edin', 'Spotify ve iCloud aynı gün yenileniyor', 'Geçen ay iCloud’u pek kullanmadınız.', 'İncele', 'Şimdi değil'],
    price: ['', 'Cuma günü Ankara → İzmir otobüsü %18 daha ucuz', 'Alıştığınız koltuk hâlâ boş.', 'Rezerve et', 'Takipte kal'],
    routine: ['', 'Çoğu cuma akşam yemeği sipariş ediyorsunuz', '18.45’te önermenizi ister misiniz?', 'Hatırlatıcı kur', 'Şimdi değil'],
  };
  const translated = translations[item.id];
  return translated ? { ...item, amount: item.amount ? translated[0] : undefined, title: translated[1], detail: translated[2], action: translated[3], secondary: translated[4] } : item;
}
export function dismissInsight(id: string) {
  insightDismissals[id] = Date.now() + 7 * 24 * 60 * 60 * 1000;
}
export const readDecisionValues = () => [...decisionValues] as [number, number, number];
export function saveDecisionValue(index: number, value: number) {
  if (index < 0 || index > 2 || !Number.isFinite(value)) return;
  decisionValues[index] = Math.max(0, Math.min(100, Math.round(value)));
}
export const readVoicePreference = () => voicePreference;
export function saveVoicePreference(index: number) { voicePreference = Math.max(0, Math.min(2, Math.round(index))); }
export const readWakePreference = () => wakePreference;
export function saveWakePreference(enabled: boolean) { wakePreference = enabled; }
const optionScores = [
  { id: 'budget', price: 96, comfort: 42, speed: 58, savings: 92, risk: 60 },
  { id: 'direct', price: 64, comfort: 90, speed: 94, savings: 54, risk: 12 },
  { id: 'flexible', price: 38, comfort: 78, speed: 64, savings: 35, risk: 22 },
];
/** Stable local ranking preview; ready for the recommendations feature to consume through a shared integration. */
export function rankOptions(values = readDecisionValues()) {
  const [comfortWeight, savingsWeight, askWeight] = values;
  const askLevel = 100 - askWeight;
  return optionScores.map((option) => ({ ...option, score: Math.round(
    ((100 - comfortWeight) * option.price + comfortWeight * option.comfort) * 0.45 / 100 +
    ((100 - savingsWeight) * option.speed + savingsWeight * option.savings) * 0.45 / 100 +
    - askLevel * option.risk * 0.25 / 100,
  ) })).sort((a, b) => b.score - a.score);
}
export function resetPersonalization() {
  facts = factSeed.map((x) => ({ ...x }));
  sources = (isDemo ? sourceSeed : []).map((x) => ({ ...x }));
  rules = ruleSeed.map((x) => ({ ...x }));
  insights = insightSeed.map((x) => ({ ...x }));
  decisionValues = [35, 60, 25];
  insightDismissals = {};
  factCorrections = {};
  voicePreference = 0;
  wakePreference = false;
}
