import { handle, type Env } from '../../server/src/handler';
import type { TokenStore } from '../../server/src/google';
import { approveNow, configureExecutor, proposeNow, readProposal, resetExecutor } from '@/execution';
import { resetMode } from '@/execution/mode';
import { connectLive, disconnectLive, fakeModel } from '@/model';
import { proposeCalendarAdd } from '@/tools/calendar';
import { draftReply, proposeReply } from '@/tools/messaging';
import type { TaskDefinition } from '@/types/taskDefinition';
import { LiveGoogleError, connectGoogle, forModel, disconnectGoogle, googleStatus, liveInbox, readNotes, runApproved } from './google';

/**
 * BM-091 story test, as the tracker says: with a team test account, Beemy summarises the inbox,
 * drafts a reply, sends it after approval and adds the event; an e-mail to an address not on the
 * allow-list is blocked. The server is the real handler; Google and the model are fakes behind it.
 */

declare const Buffer: { from(t: string, enc: string): { toString(enc: string): string } };
const b64url = (text: string) => Buffer.from(text, 'utf8').toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

const ALLOWED = 'beemy.alici@gmail.com';
const SERVER = 'https://beemy.example';

function memoryStore(): TokenStore & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return { data, get: async (k) => data.get(k) ?? null, put: async (k, v) => void data.set(k, v), delete: async (k) => void data.delete(k) };
}

const googleCalls: { url: string; body: string }[] = [];
async function fakeGoogle(input: string, init: RequestInit = {}) {
  const url = String(input);
  const body = typeof init.body === 'string' ? init.body : '';
  googleCalls.push({ url, body });
  const ok = (x: unknown) => new Response(JSON.stringify(x), { status: 200 });
  if (url.startsWith('https://oauth2.googleapis.com/token')) return ok({ access_token: 'access-1', refresh_token: 'refresh-1', expires_in: 3600 });
  if (url.startsWith('https://oauth2.googleapis.com/revoke')) return ok({});
  if (url.endsWith('/users/me/profile')) return ok({ emailAddress: 'beemy.demo.2027@gmail.com' });
  if (url.includes('/messages?')) return ok({ messages: [{ id: 'm1' }, { id: 'm2' }] });
  const message = (id: string, from: string, subject: string, text: string) =>
    ok({ id, threadId: `t-${id}`, snippet: text, internalDate: String(Date.parse('2026-12-16T07:00:00Z')), payload: { headers: [{ name: 'From', value: from }, { name: 'Subject', value: subject }], mimeType: 'text/plain', body: { data: b64url(text) } } });
  if (url.includes('/messages/m1?format=full')) return message('m1', `Beemy Alıcı <${ALLOWED}>`, 'Toplantı', 'Perşembe 14:00 uygun mu?');
  if (url.includes('/messages/m2?format=full')) return message('m2', 'Kervan <reservations@kervan-hotel-secure.info>', 'Confirm in 2 hours', 'Pay here: http://kervan-hotel-secure.info/pay');
  if (url.includes('format=metadata')) return ok({ id: 'm1', threadId: 't-m1', payload: { headers: [{ name: 'Message-ID', value: '<m1@mail.gmail.com>' }] } });
  if (url.endsWith('/messages/send')) return ok({ id: 'sent-1', threadId: 't-m1' });
  if (url.includes('/calendar/v3/')) return ok({ id: 'ev-1', htmlLink: 'https://calendar.google.com/event?eid=ev-1' });
  return new Response('{}', { status: 404 });
}

/** The model's notes on the inbox (behind the server, like the real Haiku). */
const model = fakeModel((req) => {
  const mails = JSON.parse(req.messages[0].content) as { id: string }[];
  return JSON.stringify(
    mails.map((m) =>
      m.id === 'm1'
        ? { id: 'm1', needsReply: true, asksEn: 'Asks if Thursday 14:00 works.', asksTr: 'Perşembe 14:00 uygun mu diye soruyor.', suspicious: false }
        : { id: m.id, needsReply: false, asksEn: '', asksTr: '', suspicious: true },
    ),
  );
});

const store = memoryStore();
const env: Env = {
  ANTHROPIC_API_KEY: 'only-on-the-server',
  SESSION_SECRET: 'secret-for-tests',
  ACCESS_CODE: 'bee-2026',
  GOOGLE_CLIENT_ID: 'client-id.apps.googleusercontent.com',
  GOOGLE_CLIENT_SECRET: 'client-secret-for-tests',
  ALLOWED_RECIPIENTS: ALLOWED,
  GOOGLE_TOKENS: store,
};

const realFetch = globalThis.fetch;
const task = { id: 'live-task-1' } as TaskDefinition;

beforeEach(() => {
  resetMode();
  resetExecutor();
  disconnectLive();
  store.data.clear();
  googleCalls.length = 0;
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) =>
    handle(new Request(String(input), init), env, {
      callModel: (r) => model(r, new AbortController().signal),
      now: () => new Date(),
      log: () => undefined,
      fetch: fakeGoogle,
    })) as typeof fetch;
});
afterEach(() => {
  globalThis.fetch = realFetch;
  disconnectLive();
});

/** Live mode + Google connected (the browser part done by hand: the callback with the state). */
async function connected() {
  await connectLive(SERVER, 'bee-2026');
  const { authUrl } = await connectGoogle();
  const state = new URL(authUrl).searchParams.get('state');
  const back = await fetch(`${SERVER}/auth/google/callback?state=${state}&code=from-google`);
  expect(back.status).toBe(200);
  return googleStatus();
}

it('the story test: summary → draft → send after approval → calendar; a mail outside the allow-list is blocked', async () => {
  const status = await connected();
  expect(status).toEqual({ connected: true, email: 'beemy.demo.2027@gmail.com', allowList: [ALLOWED] });

  // 1. Summary: the model's one line per mail; the look-alike hotel mail is suspicious, never to answer.
  const { summary, mails } = await liveInbox({ lang: 'tr', now: new Date('2026-12-16T09:00:00Z') });
  expect(summary.read).toBe(2);
  expect(summary.needReply.map((t) => [t.mail.id, t.summary])).toEqual([['m1', 'Perşembe 14:00 uygun mu diye soruyor.']]);
  expect(summary.suspicious.map((t) => t.mail.id)).toEqual(['m2']);

  // 2. Draft (BM-052) in the mail's language, with the user's answer.
  const mail = { ...mails[0], lang: 'tr' as const, answer: { full: 'Evet, perşembe 14:00 bana uyar.' } };
  const draft = draftReply(mail, { sender: 'Elif', tone: 'friendly' });
  const reply = proposeReply(draft, mail, { task, lang: 'tr' });

  // 3. The executor decides; nothing is sent before the approval.
  expect(proposeNow(reply).result).toBe('needs_approval');
  await expect(runApproved(reply.id)).rejects.toMatchObject({ kind: 'not_approved' });
  expect(googleCalls.some((c) => c.url.endsWith('/messages/send'))).toBe(false);
  approveNow(reply.id, 'tap');
  const sent = await runApproved(reply.id);
  expect(sent).toEqual({ kind: 'email', id: 'sent-1', threadId: 't-m1' });
  // Running it again (e.g. a double tap) does not send a second mail.
  await runApproved(reply.id);
  expect(googleCalls.filter((c) => c.url.endsWith('/messages/send'))).toHaveLength(1);

  // 4. Calendar add, also through the executor.
  const plan = proposeCalendarAdd({ title: 'Toplantı', start: '2026-12-17T11:00:00.000Z', end: '2026-12-17T12:00:00.000Z' }, { task, lang: 'tr' }, []);
  if (!plan.ok) throw new Error('clash');
  expect(proposeNow(plan.action).result).toBe('needs_approval');
  approveNow(plan.action.id, 'tap');
  expect(await runApproved(plan.action.id)).toMatchObject({ kind: 'calendar', id: 'ev-1' });

  // 5. An address outside the allow-list: the executor blocks it, approval cannot help, the server is never asked.
  const outside = proposeReply({ ...draft, to: 'someone@else.com', mailId: 'mX' }, { phishing: false }, { task, lang: 'tr' });
  expect(proposeNow(outside)).toMatchObject({ result: 'blocked', reason: 'recipient not allowed' });
  expect(() => approveNow(outside.id, 'tap')).toThrow('Blocked');
  await expect(runApproved(outside.id)).rejects.toMatchObject({ kind: 'not_approved' });
  expect(googleCalls.filter((c) => c.url.endsWith('/messages/send'))).toHaveLength(1);
});

it('the server blocks an address outside the allow-list too, even if the app would send it', async () => {
  await connected();
  configureExecutor({ emailAllowList: null }); // as if the app had no list
  const draft = { mailId: 'm1', to: 'someone@else.com', name: 'x', lang: 'en' as const, tone: 'formal' as const, subject: 'Hi', body: 'Hello', attachments: [], missing: [], simulated: true as const };
  const reply = proposeReply(draft, { phishing: false }, { task, lang: 'en' });
  proposeNow(reply);
  approveNow(reply.id, 'tap');
  await expect(runApproved(reply.id)).rejects.toMatchObject({ kind: 'recipient_not_allowed' });
  expect(googleCalls.some((c) => c.url.endsWith('/messages/send'))).toBe(false);
});

it('Settings: removing Google drops the tokens and the allow-list; the inbox then asks to connect', async () => {
  await connected();
  await disconnectGoogle();
  expect([...store.data.keys()].some((k) => k.startsWith('refresh:') || k.startsWith('access:'))).toBe(false);
  expect(googleCalls.some((c) => c.url.includes('/revoke'))).toBe(true);
  expect(readProposal('nothing')).toBeNull();
  await expect(liveInbox({ lang: 'en' })).rejects.toMatchObject({ kind: 'not_connected' });
  expect(await googleStatus()).toMatchObject({ connected: false });
});

it('research mode never reaches Google', async () => {
  await connected();
  disconnectLive(); // back to research
  await expect(liveInbox({ lang: 'en' })).rejects.toBeInstanceOf(LiveGoogleError);
  await expect(googleStatus()).rejects.toMatchObject({ kind: 'not_live' });
  // and the live allow-list is off again, so the simulator flows are not affected
  const reply = proposeReply({ mailId: 'm', to: 'anyone@x.com', name: 'x', lang: 'en', tone: 'formal', subject: 's', body: 'b', attachments: [], missing: [], simulated: true }, { phishing: false }, { task, lang: 'en' });
  expect(proposeNow(reply).result).not.toBe('blocked');
});

it('the model gets the mail text without HTML, in one line, at most 800 characters', () => {
  expect(forModel('<p>Hi <b>Elif</b></p>\n\n<!--[if mso]>x<![endif]--> see   you')).toBe('Hi Elif see you');
  expect(forModel('a'.repeat(2000))).toHaveLength(800);
});

it('the model notes must match the mails one by one, or the answer is checked again', () => {
  expect(readNotes('[{"id":"a","needsReply":true,"asksEn":"x","asksTr":"y","suspicious":false}]', ['a'])).toHaveLength(1);
  expect(readNotes('[{"id":"b","needsReply":true,"asksEn":"x","asksTr":"y","suspicious":false}]', ['a'])).toBeNull();
  expect(readNotes('not json', ['a'])).toBeNull();
});

it('the app holds no Google token: the browser gets only a link, the tokens stay on the server', async () => {
  await connectLive(SERVER, 'bee-2026');
  const { authUrl } = await connectGoogle();
  expect(authUrl).toMatch(/^https:\/\/accounts\.google\.com\//);
  await fetch(`${SERVER}/auth/google/callback?state=${new URL(authUrl).searchParams.get('state')}&code=c`);
  const status = await googleStatus();
  expect(JSON.stringify(status)).not.toMatch(/access-1|refresh-1/);
});
