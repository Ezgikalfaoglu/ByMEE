/**
 * Mock chat for 19 Type mode (BM-024, Berfin).
 *
 * Same names as the doc's service table: taskService.sendMessage(chatId, text).
 * A chat belongs to one task (chatId = taskId). Beemy's replies are scripted
 * around the Figma conversation (bus to İzmir); the real planner (BM-027 and
 * the agents) replaces `replyTo`. Goes through `run('tasks', …)` like every mock.
 */

import { clone, nextId, nowIso, run, type Result } from '@/services';
import type { Id, IsoDateTime, Lang, Money } from '@/types/common';
import { bi, localize, type Raw } from '../../authority/lib/localize';

export type ResultCard = {
  /** e.g. "Kamil Koç · Fri 18:30" */
  title: string;
  /** e.g. "Seat 14 · window · ₺620" */
  subtitle: string;
  amount: Money;
  /** Who gets paid / who the booking is with, for the executor. */
  recipient: string;
  /** Payment details for 37 when the booking needs approval. */
  cardLast4: string;
  seat: string;
  leaves: string;
  refund: string;
};

export type ChatMessage = {
  id: Id;
  from: 'you' | 'beemy';
  text: string;
  at: IsoDateTime;
  quickReplies?: string[];
  card?: ResultCard;
  status: 'sent' | 'sending' | 'failed' | 'queued';
};

const busCard: Raw<ResultCard> = {
  title: bi('Kamil Koç · Fri 18:30', 'Kamil Koç · Cum 18:30'),
  subtitle: bi('Seat 14 · window · ₺620', 'Koltuk 14 · cam kenarı · ₺620'),
  amount: 620,
  recipient: 'Kamil Koç',
  cardLast4: '4821',
  seat: bi('14 · window', '14 · cam kenarı'),
  leaves: bi('Fri 18:30', 'Cum 18:30'),
  refund: bi('Until 2 h before', '2 saat öncesine kadar'),
};

const ASK = bi('Got it. Friday after 17:00, under ₺700, one seat. Anything else?', "Anladım. Cuma 17:00'den sonra, ₺700'ün altında, tek koltuk. Başka bir şey var mı?");
const QUICK = [bi('Window seat', 'Cam kenarı'), bi('Under ₺600', "₺600'ün altında"), bi('Return Sunday', 'Pazar dönüş')];
const FOUND = bi('Done. I found 3 buses. The cheapest is ₺620 at 18:30.', "Tamam. 3 otobüs buldum. En ucuzu 18:30'da ₺620.");

/** The conversation on frame "19 · BM-024 · Type mode", in both languages. */
export const sampleHistoryRaw: Raw<ChatMessage>[] = [
  { id: 'm1', from: 'you', text: bi('Find a cheap bus to İzmir on Friday evening', 'Cuma akşamı İzmir için ucuz bir otobüs bul'), at: nowIso(), status: 'sent' },
  { id: 'm2', from: 'beemy', text: ASK, at: nowIso(), quickReplies: QUICK, status: 'sent' },
  { id: 'm3', from: 'you', text: bi('Window seat please', 'Cam kenarı lütfen'), at: nowIso(), status: 'sent' },
  { id: 'm4', from: 'beemy', text: FOUND, at: nowIso(), card: busCard, status: 'sent' },
];

/** The sample in English (older code and tests use this name). */
export const sampleHistory: ChatMessage[] = localize<ChatMessage[]>(sampleHistoryRaw, 'en');

const chats = new Map<Id, Raw<ChatMessage>[]>();

function history(chatId: Id): Raw<ChatMessage>[] {
  let list = chats.get(chatId);
  if (!list) {
    list = chatId === 'demo' ? clone(sampleHistoryRaw) : [];
    chats.set(chatId, list);
  }
  return list;
}

/** Words in a message, lower case (Turkish letters kept, so "dönüş" is one word). */
const wordsOf = (text: string) => text.toLocaleLowerCase('tr').split(/[^a-z0-9çğıöşü₺]+/i).filter(Boolean);

/** Scripted Beemy reply (both languages, the app picks one). One question per message; quick replies only under a question. */
export function replyTo(text: string): Omit<Raw<ChatMessage>, 'id' | 'at' | 'status' | 'from'> {
  const words = wordsOf(text);
  const has = (...list: string[]) => list.some((w) => words.includes(w));
  if (has('bus', 'otobüs', 'otobus')) return { text: ASK, quickReplies: clone(QUICK) };
  if (has('window', 'cam', 'under', 'altında', 'return', 'dönüş')) return { text: FOUND, card: clone(busCard) };
  return { text: bi('Got it. Anything else?', 'Anladım. Başka bir şey var mı?') };
}

/** The messages so far (loading history), in the app language. */
export function getHistory(chatId: Id, lang: Lang = 'en'): Promise<Result<ChatMessage[]>> {
  return run('tasks', () => localize<ChatMessage[]>(history(chatId), lang));
}

/** taskService.sendMessage(chatId, text): stores my message and returns Beemy's reply in the app language. */
export function sendMessage(chatId: Id, text: string, lang: Lang = 'en'): Promise<Result<{ mine: ChatMessage; reply: ChatMessage }>> {
  return run('tasks', () => {
    const list = history(chatId);
    const mine: Raw<ChatMessage> = { id: nextId('msg'), from: 'you', text, at: nowIso(), status: 'sent' };
    const reply: Raw<ChatMessage> = { id: nextId('msg'), from: 'beemy', at: nowIso(), status: 'sent', ...replyTo(text) };
    list.push(mine, reply);
    return { mine: localize<ChatMessage>(mine, lang), reply: localize<ChatMessage>(reply, lang) };
  });
}

/** Test helper: start a chat with given messages. */
export function seedHistory(chatId: Id, messages: Raw<ChatMessage>[]) {
  chats.set(chatId, clone(messages));
}

export function readHistory(chatId: Id, lang: Lang = 'en'): ChatMessage[] {
  return localize<ChatMessage[]>(history(chatId), lang);
}

/** Tests call this in beforeEach. */
export function resetChatMock() {
  chats.clear();
}
