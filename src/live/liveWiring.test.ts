import { handle, type Env } from '../../server/src/handler';
import type { TokenStore } from '../../server/src/google';
import { resetExecutor } from '@/execution';
import { resetMode } from '@/execution/mode';
import { approveAction, resetActionsMock } from '@/features/authority/data/actions.mock';
import { getInbox, getReply, inboxSource, resetInboxMock, sendReply } from '@/features/task-tools/data/inbox.mock';
import { addTripToCalendar, resetTravelMock } from '@/features/task-tools/data/travel.mock';
import { connectLive, disconnectLive, fakeModel } from '@/model';
import { connectGoogle, googleStatus } from './google';
import { ensureGoogleStatus } from './useGoogle';

/**
 * BM-092 / BM-093 wiring: 29 Inbox, 30 Reply and the trip's "Add to calendar" use the real account
 * only in live mode with Google connected, and the real e-mail or event goes out only after 36.
 * The server is the real handler; Google and the model are fakes behind it.
 */

declare const Buffer: { from(t: string, enc: string): { toString(enc: string): string } };
const b64url = (text: string) => Buffer.from(text, 'utf8').toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const ALLOWED = 'beemy.alici@gmail.com';
const SERVER = 'https://beemy.example';

const data = new Map<string, string>();
const store: TokenStore = { get: async (k) => data.get(k) ?? null, put: async (k, v) => void data.set(k, v), delete: async (k) => void data.delete(k) };
const calls: string[] = [];
let revoked = false;

async function fakeGoogle(input: string) {
  const url = String(input);
  calls.push(url);
  const ok = (x: unknown) => new Response(JSON.stringify(x), { status: 200 });
  if (revoked && url.includes('/gmail/')) return new Response(JSON.stringify({ error: { status: 'UNAUTHENTICATED' } }), { status: 401 });
  if (url.startsWith('https://oauth2.googleapis.com/token')) return revoked ? new Response(JSON.stringify({ error: 'invalid_grant' }), { status: 400 }) : ok({ access_token: 'a', refresh_token: 'r', expires_in: 3600 });
  if (url.startsWith('https://oauth2.googleapis.com/revoke')) return ok({});
  if (url.endsWith('/users/me/profile')) return ok({ emailAddress: 'beemy.demo.2027@gmail.com' });
  if (url.includes('/messages?')) return ok({ messages: [{ id: 'm1' }, { id: 'm2' }] });
  const message = (id: string, from: string, subject: string, text: string) =>
    ok({ id, threadId: `t-${id}`, snippet: text, internalDate: String(Date.now() - 3600_000), payload: { headers: [{ name: 'From', value: from }, { name: 'Subject', value: subject }], mimeType: 'text/plain', body: { data: b64url(text) } } });
  if (url.includes('/messages/m1?format=full')) return message('m1', `Beemy Alıcı <${ALLOWED}>`, 'Meeting', 'Does Thursday 14:00 work for you?');
  if (url.includes('/messages/m2?format=full')) return message('m2', 'Kervan <reservations@kervan-hotel-secure.info>', 'Confirm in 2 hours', 'Pay here: http://kervan-hotel-secure.info/pay');
  if (url.includes('format=metadata')) return ok({ id: 'm1', threadId: 't-m1', payload: { headers: [{ name: 'Message-ID', value: '<m1@mail.gmail.com>' }] } });
  if (url.endsWith('/messages/send')) return ok({ id: 'sent-1', threadId: 't-m1' });
  if (url.includes('/calendar/v3/')) return ok({ id: `ev-${calls.length}`, htmlLink: 'https://calendar.google.com/event' });
  return new Response('{}', { status: 404 });
}

const model = fakeModel((req) => {
  const mails = JSON.parse(req.messages[0].content) as { id: string }[];
  return JSON.stringify(mails.map((m) => (m.id === 'm1'
    ? { id: 'm1', needsReply: true, asksEn: 'Asks if Thursday 14:00 works.', asksTr: 'Perşembe 14:00 uygun mu diye soruyor.', suspicious: false }
    : { id: m.id, needsReply: false, asksEn: '', asksTr: '', suspicious: true })));
});

const env: Env = {
  ANTHROPIC_API_KEY: 'only-on-the-server', SESSION_SECRET: 'secret-for-tests', ACCESS_CODE: 'bee-2026',
  GOOGLE_CLIENT_ID: 'client-id.apps.googleusercontent.com', GOOGLE_CLIENT_SECRET: 'client-secret', ALLOWED_RECIPIENTS: ALLOWED, GOOGLE_TOKENS: store,
};
const realFetch = globalThis.fetch;

beforeEach(() => {
  resetMode(); resetExecutor(); resetActionsMock(); resetInboxMock(); resetTravelMock(); disconnectLive();
  data.clear(); calls.length = 0; revoked = false;
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) =>
    handle(new Request(String(input), init), env, { callModel: (r) => model(r, new AbortController().signal), now: () => new Date(), log: () => undefined, fetch: fakeGoogle })) as typeof fetch;
});
afterEach(() => { globalThis.fetch = realFetch; disconnectLive(); });

async function connectGoogleAccount() {
  const { authUrl } = await connectGoogle();
  const state = new URL(authUrl).searchParams.get('state');
  expect((await fetch(`${SERVER}/auth/google/callback?state=${state}&code=from-google`)).status).toBe(200);
  return googleStatus();
}
const sends = () => calls.filter((u) => u.endsWith('/messages/send')).length;
const events = () => calls.filter((u) => u.includes('/calendar/v3/')).length;

it('research mode, and live mode without Google, read the sample inbox; nothing reaches Google', async () => {
  const sample = (await getInbox('en')).data;
  expect(inboxSource()).toBe('sample');
  await connectLive(SERVER, 'bee-2026');
  expect(await ensureGoogleStatus()).toMatchObject({ connected: false });
  expect((await getInbox('en')).data.read).toBe(sample.read);
  expect(inboxSource()).toBe('sample');
  expect(calls.some((u) => u.includes('/gmail/'))).toBe(false);
});

it('live + Google: 29 reads the real inbox, 30 drafts, the reply is sent only after approval on 36', async () => {
  await connectLive(SERVER, 'bee-2026');
  await connectGoogleAccount();
  const { data: summary, simulated } = await getInbox('en');
  expect(simulated).toBe(false);
  expect(inboxSource()).toBe('live');
  expect(summary.needReply.map((t) => t.mail.id)).toEqual(['m1']);
  expect(summary.suspicious.map((t) => t.mail.id)).toEqual(['m2']);

  const { data: load } = await getReply('m1', 'friendly', 'en');
  expect(load!.draft.to).toBe(ALLOWED);
  expect((await getReply('m2', 'friendly', 'en')).data).toBeNull(); // phishing: no reply

  const { data: outcome } = await sendReply(load!.draft, 'Hi, yes, Thursday 14:00 works for me. Elif', 'en');
  expect(outcome.kind).toBe('approve'); // a real e-mail always waits for 36
  expect(sends()).toBe(0);

  await approveAction(outcome.actionId, 'tap');
  expect(sends()).toBe(1);
  // Answered: m1 leaves "needs a reply".
  expect((await getInbox('en')).data.needReply).toHaveLength(0);
});

it('live + Google: the trip goes into the real calendar only after approval, one event per item', async () => {
  await connectLive(SERVER, 'bee-2026');
  await connectGoogleAccount();
  const { data } = await addTripToCalendar('demo', 'en', []);
  expect(events()).toBe(0);
  if (data.kind === 'approve') await approveAction(data.actionId!, 'tap');
  expect(events()).toBe(data.count);
  expect(data.count).toBeGreaterThan(0);
});

it('BM-093: Google access removed → 29 shows the reason, not a crash', async () => {
  await connectLive(SERVER, 'bee-2026');
  await connectGoogleAccount();
  revoked = true;
  await expect(getInbox('tr')).rejects.toThrow('Google erişimi kaldırılmış');
});

it('BM-093: server unreachable → the offline message', async () => {
  await connectLive(SERVER, 'bee-2026');
  await connectGoogleAccount();
  await ensureGoogleStatus();
  globalThis.fetch = (async () => { throw new TypeError('Network request failed'); }) as typeof fetch;
  await expect(getInbox('en')).rejects.toThrow('No connection to the Beemy server');
});
