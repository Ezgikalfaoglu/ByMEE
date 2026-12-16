import { SEARCH_MAILS, SEARCH_NOW } from '../data/messageSearch.mock';
import { answerFor, applyFilters, findDateTime, matchMails, queryWords, searchMails, shortDate, snippet } from './messageSearch';

const ids = (r: { emails: Array<{ mail: { id: string } }> }) => r.emails.map((h) => h.mail.id);

describe('31 · Message search (BM-076)', () => {
  it('frame 31: "When is my interview?" → the answer and 3 matching emails, newest first', () => {
    const r = searchMails(SEARCH_MAILS, 'When is my interview?', [], SEARCH_NOW);
    expect(ids(r)).toEqual(['mail-acme-confirmed', 'mail-acme-thanks', 'mail-linkedin']);
    expect(r.answer?.text.en).toBe('Your interview with Acme HR is on Tuesday at 10:00, online.');
    expect(r.answer?.text.tr).toBe('Acme HR ile mülakatın salı saat 10:00, çevrim içi.');
    expect([r.answer?.from, shortDate(r.answer!.receivedAt, 'en')]).toEqual(['Acme HR', 'Nov 18']);
    // Tuesday 15 December 10:00 Istanbul, one hour
    expect(r.answer?.event).toMatchObject({ title: { en: 'Interview · Acme HR', tr: 'Mülakat · Acme HR' }, start: '2026-12-15T07:00:00.000Z', end: '2026-12-15T08:00:00.000Z' });
  });

  it('a Turkish question finds the English e-mails (mülakat = interview, endings ignored)', () => {
    const r = searchMails(SEARCH_MAILS, 'Mülakatım ne zaman?', [], SEARCH_NOW);
    expect(ids(r)).toEqual(['mail-acme-confirmed', 'mail-acme-thanks', 'mail-linkedin']);
    expect(r.answer?.mailId).toBe('mail-acme-confirmed');
  });

  it('rows: sender, snippet and date as in the frame', () => {
    const rows = searchMails(SEARCH_MAILS, 'When is my interview?', [], SEARCH_NOW).emails.map(({ mail }) => [mail.name, snippet(mail), shortDate(mail.receivedAt, 'en')]);
    expect(rows).toEqual([
      ['Acme HR', 'Interview confirmed: Tue 10:00…', 'Nov 18'],
      ['Acme HR', 'Thanks for your application…', 'Nov 12'],
      ['LinkedIn', 'Acme Software is hiring…', 'Nov 2'],
    ]);
    expect(shortDate('2026-11-18T08:30:00.000Z', 'tr')).toBe('18 Kas');
  });

  it('filters: last 30 days, Gmail, with files', () => {
    const q = 'When is my interview?';
    expect(ids(searchMails(SEARCH_MAILS, q, ['last30'], SEARCH_NOW))).toEqual(['mail-acme-confirmed', 'mail-acme-thanks']);
    expect(ids(searchMails(SEARCH_MAILS, q, ['gmail'], SEARCH_NOW))).toEqual(['mail-acme-confirmed', 'mail-acme-thanks']);
    expect(ids(searchMails(SEARCH_MAILS, q, ['withFiles'], SEARCH_NOW))).toEqual(['mail-acme-confirmed']);
    expect(applyFilters(SEARCH_MAILS, ['last30', 'gmail', 'withFiles'], SEARCH_NOW).map((m) => m.id)).toEqual(['mail-acme-confirmed']);
  });

  it('a phishing e-mail is never shown or used for the answer', () => {
    expect(matchMails(SEARCH_MAILS, 'confirm interview password').map((h) => h.mail.id)).not.toContain('mail-phish');
  });

  it('no clear answer: the closest e-mails without an answer card', () => {
    // a "when" question where the best mail has no day and time
    const r = searchMails(SEARCH_MAILS, 'When is my application?', [], SEARCH_NOW);
    expect(r.answer).toBeNull();
    expect(r.emails.length).toBeGreaterThan(0);
    // not a question: a list, no answer
    expect(searchMails(SEARCH_MAILS, 'invoice', [], SEARCH_NOW)).toMatchObject({ answer: null, isQuestion: false });
  });

  it('nothing matches', () => {
    expect(searchMails(SEARCH_MAILS, 'When is my flight to Paris?', [], SEARCH_NOW).emails).toEqual([]);
    expect(searchMails(SEARCH_MAILS, 'when is', [], SEARCH_NOW).emails).toEqual([]);
  });

  it('question words and dates', () => {
    expect(queryWords('When is my interview?')).toEqual(['interview']);
    expect(queryWords('Mülakatım ne zaman?')).toEqual(['mülakatım']);
    expect(findDateTime('confirmed for Tuesday 15 December at 10:00. It will be online')).toEqual({ weekday: 2, day: 15, month: 12, time: '10:00', online: true });
    expect(findDateTime('Could you send the draft report by Friday 17:00?')).toBeNull();
    expect(answerFor('interview', matchMails(SEARCH_MAILS, 'interview'))).toBeNull();
  });
});
