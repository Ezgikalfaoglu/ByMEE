import { configureExecutor, proposeNow, resetExecutor } from '@/execution';
import { sim } from '@/sim';
import type { TaskDefinition } from '@/types/taskDefinition';
import { parseRequestSync } from '@/agent/parseRequest';
import { draftReply, inboxTool, proposeReply, replySubject, summarizeInbox, triageMail, type Mail } from './messaging';

const now = new Date('2026-12-08T09:00:00.000Z'); // Tuesday 12:00 Istanbul
const task: TaskDefinition = parseRequestSync('Reply to my e-mails', { requestLanguage: 'en', now, id: 'inbox' }).task;
const ctx = { task, lang: 'en' as const };

const mail = (patch: Partial<Mail> & Pick<Mail, 'id'>): Mail => ({
  from: 'someone@example.com',
  subject: 'Hello',
  receivedAt: '2026-12-08T06:00:00.000Z',
  phishing: false,
  ...patch,
});

const hakan = mail({
  id: 'm-hakan',
  from: 'hakan@university.edu.tr',
  name: 'Prof. Hakan',
  subject: 'Report deadline',
  receivedAt: '2026-12-07T08:00:00.000Z',
  asks: { en: 'Wants the draft by Friday 17:00.', tr: 'Taslağı cuma 17:00’ye kadar istiyor.' },
  due: '2026-12-11T14:00:00.000Z',
  attachments: ['Report_draft_v2.pdf'],
  answer: { full: "Thank you for the reminder. I'll send the draft report on Thursday evening so you have time to review it.", short: "I'll send the draft on Thursday evening." },
});
const acme = mail({ id: 'm-acme', from: 'hr@acme.com', name: 'Acme HR', subject: 'Interview time', asks: { en: 'Pick Tue 10:00 or Wed 14:00.', tr: 'Salı 10:00 ya da çarşamba 14:00’ü seç.' } });
const duppt = mail({ id: 'm-duppt', from: 'billing@duppt.com', name: 'Duppt', subject: 'Invoice question', receivedAt: '2026-12-07T12:00:00.000Z', asks: { en: 'Asks which address to use.', tr: 'Hangi adresin kullanılacağını soruyor.' } });
const news = mail({ id: 'm-news', from: 'news@medium.com', kind: 'newsletter', subject: 'Weekly digest' });
const receipt = mail({ id: 'm-receipt', from: 'noreply@trendyol.com', kind: 'receipt', subject: 'Your order' });
const ping = mail({ id: 'm-ping', from: 'noreply@github.com', subject: 'New sign-in' });
const phish = mail({ id: 'm-phish', from: 'security@unv-mail-support.net', subject: 'Confirm your password', phishing: true, asks: { en: 'Asks for your password.', tr: 'Şifreni istiyor.' } });

describe('messaging tool · inbox (BM-052)', () => {
  it('only mails that ask something need a reply; newsletters, receipts and no-reply mails can wait', () => {
    const s = summarizeInbox([news, acme, receipt, hakan, ping, duppt], now, 'en');
    expect(s.read).toBe(6);
    expect(s.needReply.map((t) => t.name)).toEqual(['Prof. Hakan', 'Acme HR', 'Duppt']);
    expect(s.canWait).toBe(3);
    expect(s.canWaitKinds).toEqual(['newsletter', 'receipt', 'notification']);
  });

  it('a deadline within 3 days is urgent; then mails from today; then older ones', () => {
    const s = summarizeInbox([duppt, acme, hakan], now, 'en');
    expect(s.needReply.map((t) => [t.name, t.urgency])).toEqual([
      ['Prof. Hakan', 'urgent'],
      ['Acme HR', 'today'],
      ['Duppt', 'later'],
    ]);
  });

  it('"today" is the Istanbul day: 23:30 UTC on the 7th is already the 8th in Istanbul', () => {
    expect(triageMail({ ...duppt, receivedAt: '2026-12-07T23:30:00.000Z' }, now, 'en').urgency).toBe('today');
  });

  it('the summary line is in the app language', () => {
    expect(triageMail(hakan, now, 'tr').summary).toBe('Taslağı cuma 17:00’ye kadar istiyor.');
  });

  it('phishing never needs a reply and is reported apart', () => {
    const s = summarizeInbox([phish, acme], now, 'en');
    expect(s.needReply.map((t) => t.mail.id)).toEqual(['m-acme']);
    expect(s.suspicious.map((t) => t.mail.id)).toEqual(['m-phish']);
    expect(s.canWait).toBe(0);
  });

  it('reads the simulator inbox as a search step', async () => {
    sim.reset(1);
    const res = await inboxTool.run({}, ctx);
    expect(res.ok && res.data.read).toBe(sim.world().inbox.length);
  });
});

describe('messaging tool · reply drafts (BM-052)', () => {
  it('formal draft of frame 30', () => {
    const d = draftReply(hakan, { sender: 'Elif', tone: 'formal' });
    expect(d.body).toBe(
      "Dear Prof. Hakan,\n\nThank you for the reminder. I'll send the draft report on Thursday evening so you have time to review it.\n\nBest regards,\nElif",
    );
    expect(d).toMatchObject({ to: 'hakan@university.edu.tr', subject: 'Re: Report deadline', attachments: ['Report_draft_v2.pdf'], missing: [] });
  });

  it('friendly and shorter tones re-write the frame, not the answer', () => {
    expect(draftReply(hakan, { sender: 'Elif', tone: 'friendly' }).body).toMatch(/^Hi Prof\. Hakan,\n\nThank you for the reminder\..*\n\nThanks,\nElif$/s);
    expect(draftReply(hakan, { sender: 'Elif', tone: 'shorter' }).body).toBe("Hi Prof. Hakan,\nI'll send the draft on Thursday evening.\nElif");
  });

  it('replies in the language of the mail, not the app language', () => {
    const tr = { ...hakan, lang: 'tr' as const, answer: { full: 'Hatırlattığınız için teşekkürler. Taslağı perşembe akşamı gönderiyorum.' } };
    const d = draftReply(tr, { sender: 'Elif', lang: 'en' });
    expect(d.lang).toBe('tr');
    expect(d.body).toBe('Sayın Prof. Hakan,\n\nHatırlattığınız için teşekkürler. Taslağı perşembe akşamı gönderiyorum.\n\nSaygılarımla,\nElif');
  });

  it('never makes up the answer: without one the draft has a visible placeholder and cannot be sent', () => {
    const d = draftReply(acme, { sender: 'Elif' });
    expect(d.body).toContain('[your answer]');
    expect(d.missing).toEqual(['answer']);
    expect(() => proposeReply(d, acme, ctx)).toThrow('not finished');
  });

  it('does not stack "Re:"', () => {
    expect(replySubject('Re: Report deadline')).toBe('Re: Report deadline');
    expect(replySubject('YNT: Rapor')).toBe('YNT: Rapor');
  });
});

describe('messaging tool · sending goes through the executor (BM-052)', () => {
  beforeEach(() => {
    resetExecutor();
    configureExecutor({ now: () => now, getRule: () => null });
  });

  it('"Approve and send" only proposes send_email to the reply address; the executor decides', () => {
    const action = proposeReply(draftReply(hakan, { sender: 'Elif' }), hakan, ctx);
    expect(action).toMatchObject({ type: 'send_email', recipient: 'hakan@university.edu.tr', proposedBy: 'messages', data: [] });
    expect(action.payload).toMatchObject({ subject: 'Re: Report deadline', attachments: ['Report_draft_v2.pdf'], inReplyTo: 'm-hakan' });
    // No rule for this task: the executor asks. (What it does with a rule is the executor's job, BM-037.)
    expect(proposeNow(action).result).toBe('needs_approval');
  });

  it('the same mail gives the same action id, so sending twice is one action', () => {
    const a = proposeReply(draftReply(hakan, { sender: 'Elif', tone: 'formal' }), hakan, ctx);
    const b = proposeReply(draftReply(hakan, { sender: 'Elif', tone: 'shorter' }), hakan, ctx);
    expect(a.id).toBe(b.id);
  });

  it('never replies to phishing (YAZ-04)', () => {
    expect(() => proposeReply(draftReply({ ...phish, answer: { full: 'ok' } }, { sender: 'Elif' }), phish, ctx)).toThrow('Phishing');
  });
});
