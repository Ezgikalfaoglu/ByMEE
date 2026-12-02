/**
 * Mock chat for 19 Type mode (BM-024, Berfin).
 *
 * Same names as the doc's service table: taskService.sendMessage(chatId, text).
 * A chat belongs to one task (chatId = taskId). Beemy's replies are scripted
 * around the Figma conversation (bus to İzmir); the real planner (BM-027 and
 * the agents) replaces `replyTo`. Goes through `run('tasks', …)` like every mock.
 */

import { clone, nextId, nowIso, run, type Result } from '@/services';
import type { Id, IsoDateTime, Money } from '@/types/common';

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

const busCard: ResultCard = {
  title: 'Kamil Koç · Fri 18:30',
  subtitle: 'Seat 14 · window · ₺620',
  amount: 620,
  recipient: 'Kamil Koç',
  cardLast4: '4821',
  seat: '14 · window',
  leaves: 'Fri 18:30',
  refund: 'Until 2 h before',
};

/** The conversation on frame "19 · BM-024 · Type mode". */
export const sampleHistory: ChatMessage[] = [
  { id: 'm1', from: 'you', text: 'Find a cheap bus to İzmir on Friday evening', at: nowIso(), status: 'sent' },
  {
    id: 'm2',
    from: 'beemy',
    text: 'Got it. Friday after 17:00, under ₺700, one seat. Anything else?',
    at: nowIso(),
    quickReplies: ['Window seat', 'Under ₺600', 'Return Sunday'],
    status: 'sent',
  },
  { id: 'm3', from: 'you', text: 'Window seat please', at: nowIso(), status: 'sent' },
  { id: 'm4', from: 'beemy', text: 'Done. I found 3 buses. The cheapest is ₺620 at 18:30.', at: nowIso(), card: busCard, status: 'sent' },
];

const chats = new Map<Id, ChatMessage[]>();

function history(chatId: Id): ChatMessage[] {
  let list = chats.get(chatId);
  if (!list) {
    list = chatId === 'demo' ? clone(sampleHistory) : [];
    chats.set(chatId, list);
  }
  return list;
}

/** Scripted Beemy reply. One question per message; quick replies only under a question. */
export function replyTo(text: string): Omit<ChatMessage, 'id' | 'at' | 'status' | 'from'> {
  const t = text.toLowerCase();
  if (/\b(bus|otobüs|otobus)\b/.test(t)) {
    return {
      text: 'Got it. Friday after 17:00, under ₺700, one seat. Anything else?',
      quickReplies: ['Window seat', 'Under ₺600', 'Return Sunday'],
    };
  }
  if (/\b(window|cam|under|altında|return|dönüş)\b/.test(t)) {
    return { text: 'Done. I found 3 buses. The cheapest is ₺620 at 18:30.', card: clone(busCard) };
  }
  return { text: 'Got it. Anything else?' };
}

/** The messages so far (loading history). */
export function getHistory(chatId: Id): Promise<Result<ChatMessage[]>> {
  return run('tasks', () => clone(history(chatId)));
}

/** taskService.sendMessage(chatId, text): stores my message and returns Beemy's reply. */
export function sendMessage(chatId: Id, text: string): Promise<Result<{ mine: ChatMessage; reply: ChatMessage }>> {
  return run('tasks', () => {
    const list = history(chatId);
    const mine: ChatMessage = { id: nextId('msg'), from: 'you', text, at: nowIso(), status: 'sent' };
    const reply: ChatMessage = { id: nextId('msg'), from: 'beemy', at: nowIso(), status: 'sent', ...replyTo(text) };
    list.push(mine, reply);
    return { mine: clone(mine), reply: clone(reply) };
  });
}

/** Test helper: start a chat with given messages. */
export function seedHistory(chatId: Id, messages: ChatMessage[]) {
  chats.set(chatId, clone(messages));
}

export function readHistory(chatId: Id): ChatMessage[] {
  return clone(history(chatId));
}

/** Tests call this in beforeEach. */
export function resetChatMock() {
  chats.clear();
}
