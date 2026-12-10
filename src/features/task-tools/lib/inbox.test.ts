import en from '@/i18n/en.json';
import tr from '@/i18n/tr.json';
import { summarizeInbox, type Mail } from '@/tools/messaging';
import { INBOX_NOW, readInbox, resetInboxMock, sampleMails } from '../data/inbox.mock';
import { dueLabel, inboxView, receivedLabel } from './inbox';

type Dict = Record<string, unknown>;
const translator = (dict: Dict) => (key: string, vars: Record<string, string | number> = {}) => {
  const text = key.split('.').reduce<unknown>((node, part) => (node as Dict)?.[part], dict);
  if (typeof text !== 'string') throw new Error(`missing ${key}`);
  return text.replace(/\{(\w+)\}/g, (_, k) => String(vars[k] ?? `{${k}}`));
};
const tEn = translator(en as Dict);
const tTr = translator(tr as Dict);

beforeEach(() => resetInboxMock());

describe('29 · Inbox summary view (BM-054)', () => {
  it('title and subtitle of frame 29', () => {
    const v = inboxView(readInbox('en'), INBOX_NOW, tEn);
    expect(v.title).toBe('3 emails need a reply');
    expect(v.subtitle).toBe('I read 42 new emails. 39 can wait.');
    expect(v.canWait).toBe('39 can wait: newsletters, receipts, notifications');
    expect(v.draftAll).toBe('Draft all 3 replies');
  });

  it('cards by urgency with pill, when, heading and one-line summary', () => {
    const v = inboxView(readInbox('en'), INBOX_NOW, tEn);
    expect(v.cards.map((c) => [c.urgency, c.pill, c.when, c.heading, c.summary])).toEqual([
      ['urgent', 'Urgent', 'Due Friday', 'Prof. Hakan · Report deadline', 'Wants the draft by Friday 17:00.'],
      ['today', 'Reply', 'Today', 'Acme HR · Interview time', 'Pick Tue 10:00 or Wed 14:00.'],
      ['later', 'Reply', 'Yesterday', 'Duppt · Invoice question', 'Asks which address to use.'],
    ]);
  });

  it('works in Turkish', () => {
    const v = inboxView(readInbox('tr'), INBOX_NOW, tTr);
    expect(v.title).toBe('3 e-posta cevap bekliyor');
    expect(v.subtitle).toBe('42 yeni e-posta okudum. 39 tanesi bekleyebilir.');
    expect(v.cards[0]).toMatchObject({ pill: 'Acil', when: 'Son gün Cuma', summary: 'Taslağı cuma 17:00’ye kadar istiyor.' });
    expect(v.canWait).toBe('39 tanesi bekleyebilir: bültenler, fişler, bildirimler');
  });

  it('nothing to answer: no cards and no "Draft all"', () => {
    const v = inboxView(summarizeInbox(sampleMails.filter((m) => !m.asks), INBOX_NOW, 'en'), INBOX_NOW, tEn);
    expect(v.title).toBe('Nothing needs a reply');
    expect(v.cards).toEqual([]);
    expect(v.draftAll).toBeNull();
  });

  it('phishing is named apart and never as a card', () => {
    const phish: Mail = { id: 'p', from: 'security@unv-mail-support.net', subject: 'Password', receivedAt: INBOX_NOW.toISOString(), phishing: true, asks: { en: 'x', tr: 'x' } };
    const v = inboxView(summarizeInbox([...sampleMails, phish], INBOX_NOW, 'en'), INBOX_NOW, tEn);
    expect(v.cards.map((c) => c.id)).not.toContain('p');
    expect(v.suspicious).toBe("1 email looks like phishing. I didn't open its link.");
  });

  it('dates: today, yesterday, weekday, then day and month; deadlines today / tomorrow / weekday', () => {
    expect(receivedLabel('2026-12-08T05:00:00.000Z', INBOX_NOW, tEn)).toBe('Today');
    expect(receivedLabel('2026-12-07T05:00:00.000Z', INBOX_NOW, tEn)).toBe('Yesterday');
    expect(receivedLabel('2026-12-04T05:00:00.000Z', INBOX_NOW, tEn)).toBe('Friday');
    expect(receivedLabel('2026-11-30T05:00:00.000Z', INBOX_NOW, tTr)).toBe('30 Kas');
    expect(dueLabel('2026-12-08T15:00:00.000Z', INBOX_NOW, tEn)).toBe('Due today');
    expect(dueLabel('2026-12-09T15:00:00.000Z', INBOX_NOW, tEn)).toBe('Due tomorrow');
  });
});
