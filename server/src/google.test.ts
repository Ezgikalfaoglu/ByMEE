import { handle, type Deps, type Env, type LogLine } from './handler';
import { GOOGLE_SCOPES, splitFrom, type TokenStore } from './google';

/**
 * BM-091 on the server: Google sign-in with the smallest scopes, tokens only in KV, inbox, send to
 * the allow-list only, calendar add, a second send of the same action never sends again, and the
 * tokens can be removed. Google here is a fake; nothing calls the real Google.
 */

const NOW = new Date('2026-12-16T10:00:00Z');
const ALLOWED = 'beemy.alici@gmail.com';

function memoryStore() {
  const data = new Map<string, string>();
  const store: TokenStore = {
    get: async (k) => data.get(k) ?? null,
    put: async (k, v) => {
      data.set(k, v);
    },
    delete: async (k) => {
      data.delete(k);
    },
  };
  return { store, data };
}

const b64url = (text: string) => Buffer.from(text, 'utf8').toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
declare const Buffer: { from(t: string, enc: string): { toString(enc: string): string } };

/** A fake Google: token endpoint, Gmail, Calendar and revoke. Records every call. */
function fakeGoogle() {
  const calls: { url: string; method: string; body: string; auth: string | null }[] = [];
  let revoked = false;
  const fetch = async (input: string, init: RequestInit = {}) => {
    const url = String(input);
    const body = typeof init.body === 'string' ? init.body : '';
    const auth = new Headers(init.headers).get('authorization');
    calls.push({ url, method: init.method ?? 'GET', body, auth });
    const ok = (x: unknown) => new Response(JSON.stringify(x), { status: 200, headers: { 'content-type': 'application/json' } });
    if (url.startsWith('https://oauth2.googleapis.com/token')) {
      const p = new URLSearchParams(body);
      if (p.get('grant_type') === 'authorization_code') return p.get('code') === 'good-code' ? ok({ access_token: 'access-1', refresh_token: 'refresh-1', expires_in: 3600 }) : new Response('{"error":"invalid_grant"}', { status: 400 });
      if (revoked) return new Response('{"error":"invalid_grant"}', { status: 400 });
      return ok({ access_token: 'access-2', expires_in: 3600 });
    }
    if (url.startsWith('https://oauth2.googleapis.com/revoke')) {
      revoked = true;
      return ok({});
    }
    if (auth !== 'Bearer access-1' && auth !== 'Bearer access-2') return new Response('{}', { status: 401 });
    if (url.endsWith('/users/me/profile')) return ok({ emailAddress: 'beemy.demo.2027@gmail.com' });
    if (url.includes('/messages?')) return ok({ messages: [{ id: 'm1' }] });
    if (url.includes('/messages/m1?format=full'))
      return ok({
        id: 'm1',
        threadId: 't1',
        snippet: 'Can the report be ready this week?',
        internalDate: String(Date.parse('2026-12-15T08:00:00Z')),
        payload: {
          headers: [
            { name: 'From', value: 'Prof. Hakan <Hakan@Uni.edu.tr>' },
            { name: 'Subject', value: 'Report' },
          ],
          mimeType: 'multipart/alternative',
          parts: [{ mimeType: 'text/plain', body: { data: b64url('Can the report be ready this week?') } }],
        },
      });
    if (url.includes('/messages/m1?format=metadata')) return ok({ id: 'm1', threadId: 't1', payload: { headers: [{ name: 'Message-ID', value: '<abc@mail.gmail.com>' }] } });
    if (url.endsWith('/messages/send')) return ok({ id: 'sent-1', threadId: 't1' });
    if (url.includes('/calendar/v3/calendars/primary/events')) return ok({ id: 'ev-1', htmlLink: 'https://calendar.google.com/event?eid=ev-1' });
    return new Response('{}', { status: 404 });
  };
  return { fetch, calls, isRevoked: () => revoked };
}

function setup() {
  const { store, data } = memoryStore();
  const google = fakeGoogle();
  const env: Env = {
    ANTHROPIC_API_KEY: 'test-key-not-real',
    SESSION_SECRET: 'session-secret-for-tests',
    ACCESS_CODE: 'bee-2026',
    GOOGLE_CLIENT_ID: 'client-id.apps.googleusercontent.com',
    GOOGLE_CLIENT_SECRET: 'client-secret-for-tests',
    ALLOWED_RECIPIENTS: ` ${ALLOWED} , second@example.com`,
    GOOGLE_TOKENS: store,
  };
  const lines: LogLine[] = [];
  const deps: Deps = { callModel: jest.fn(), now: () => NOW, log: (l) => lines.push(l), fetch: google.fetch };
  const call = (path: string, init: RequestInit & { token?: string } = {}) => {
    const headers = new Headers(init.headers);
    if (init.token) headers.set('authorization', `Bearer ${init.token}`);
    return handle(new Request(`https://beemy.example${path}`, { ...init, headers }), env, deps);
  };
  return { env, data, google, lines, call };
}

async function sessionOf(s: ReturnType<typeof setup>) {
  const res = await s.call('/session', { method: 'POST', body: JSON.stringify({ accessCode: 'bee-2026' }) });
  return ((await res.json()) as { token: string }).token;
}

/** Connect: ask for the link, follow it, Google calls back with a code. */
async function connect(s: ReturnType<typeof setup>, token: string) {
  const res = await s.call('/google/connect', { method: 'POST', token });
  const { authUrl } = (await res.json()) as { authUrl: string };
  const state = new URL(authUrl).searchParams.get('state')!;
  const back = await s.call(`/auth/google/callback?state=${state}&code=good-code`);
  return { authUrl, state, back };
}

describe('sign-in', () => {
  it('the link asks only for read mail, send mail and calendar events, offline, to our callback', async () => {
    const s = setup();
    const { authUrl } = await connect(s, await sessionOf(s));
    const q = new URL(authUrl).searchParams;
    expect(q.get('scope')!.split(' ')).toEqual([...GOOGLE_SCOPES]);
    expect(GOOGLE_SCOPES).toEqual([
      'https://www.googleapis.com/auth/gmail.readonly',
      'https://www.googleapis.com/auth/gmail.send',
      'https://www.googleapis.com/auth/calendar.events',
    ]);
    expect(q.get('redirect_uri')).toBe('https://beemy.example/auth/google/callback');
    expect(q.get('access_type')).toBe('offline');
    expect(q.get('client_id')).toBe('client-id.apps.googleusercontent.com');
  });

  it('after the callback the tokens are in KV only; the app never receives them', async () => {
    const s = setup();
    const token = await sessionOf(s);
    const { back } = await connect(s, token);
    expect(back.status).toBe(200);
    const pageText = await back.text();
    expect(pageText).toContain('connected');
    expect(pageText).not.toContain('refresh-1');
    expect([...s.data.values()]).toContain('refresh-1');
    const status = await (await s.call('/google/status', { token })).json();
    expect(status).toEqual({ connected: true, email: 'beemy.demo.2027@gmail.com', allowList: [ALLOWED, 'second@example.com'] });
    expect(JSON.stringify(status)).not.toMatch(/access-|refresh-/);
  });

  it('the state works once and only for the session that asked; a made-up state is refused', async () => {
    const s = setup();
    const token = await sessionOf(s);
    const { state } = await connect(s, token);
    expect((await s.call(`/auth/google/callback?state=${state}&code=good-code`)).status).toBe(400);
    expect((await s.call('/auth/google/callback?state=made-up&code=good-code')).status).toBe(400);
  });

  it('a changed or expired state is refused (it is signed, no KV read needed)', async () => {
    const s = setup();
    const token = await sessionOf(s);
    const res = await s.call('/google/connect', { method: 'POST', token });
    const state = new URL(((await res.json()) as { authUrl: string }).authUrl).searchParams.get('state')!;
    const [expires, , random, sig] = state.split('.');
    expect((await s.call(`/auth/google/callback?state=${expires}.other-session.${random}.${sig}&code=good-code`)).status).toBe(400);
    expect((await s.call(`/auth/google/callback?state=${Number(expires) - 11 * 60 * 1000}.x.${random}.${sig}&code=good-code`)).status).toBe(400);
    expect([...s.data.keys()].some((k) => k.startsWith('refresh:'))).toBe(false);
  });

  it('another session does not see this Google account', async () => {
    const s = setup();
    await connect(s, await sessionOf(s));
    const other = await sessionOf(s);
    expect(await (await s.call('/google/status', { token: other })).json()).toMatchObject({ connected: false });
    expect((await s.call('/google/inbox', { token: other })).status).toBe(409);
  });

  it('a failed code exchange shows a page, nothing is stored', async () => {
    const s = setup();
    const token = await sessionOf(s);
    const res = await s.call('/google/connect', { method: 'POST', token });
    const state = new URL(((await res.json()) as { authUrl: string }).authUrl).searchParams.get('state')!;
    const back = await s.call(`/auth/google/callback?state=${state}&code=bad-code`);
    expect(back.status).toBe(502);
    expect(await back.text()).toContain('(invalid_grant)');
    expect([...s.data.keys()].some((k) => k.startsWith('refresh:'))).toBe(false);
  });

  it('every Google endpoint needs the session token', async () => {
    const s = setup();
    for (const [method, path] of [['POST', '/google/connect'], ['GET', '/google/status'], ['DELETE', '/google'], ['GET', '/google/inbox'], ['POST', '/google/send'], ['POST', '/google/calendar']]) {
      expect((await s.call(path, { method })).status).toBe(401);
    }
  });
});

describe('inbox, send and calendar', () => {
  it('reads the inbox: sender, subject, time and the plain-text body', async () => {
    const s = setup();
    const token = await sessionOf(s);
    await connect(s, token);
    const { mails } = (await (await s.call('/google/inbox', { token })).json()) as { mails: unknown[] };
    expect(mails).toEqual([
      { id: 'm1', threadId: 't1', from: 'hakan@uni.edu.tr', name: 'Prof. Hakan', subject: 'Report', receivedAt: '2026-12-15T08:00:00.000Z', snippet: 'Can the report be ready this week?', body: 'Can the report be ready this week?' },
    ]);
  });

  it('sends a reply in the same thread to an allowed address; the same action never sends twice', async () => {
    const s = setup();
    const token = await sessionOf(s);
    await connect(s, token);
    const body = JSON.stringify({ actionId: 'reply-task-1-m1', to: 'Beemy.Alici@gmail.com', subject: 'Re: Rapor · teşekkürler', body: 'Merhaba, cuma günü gönderiyorum.', inReplyTo: 'm1' });
    const first = await s.call('/google/send', { method: 'POST', token, body });
    expect(first.status).toBe(200);
    expect(await first.json()).toEqual({ id: 'sent-1', threadId: 't1' });
    const send = s.google.calls.filter((c) => c.url.endsWith('/messages/send'));
    expect(send).toHaveLength(1);
    const sent = JSON.parse(send[0].body) as { raw: string; threadId: string };
    expect(sent.threadId).toBe('t1');
    const mime = Buffer.from(sent.raw.replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8');
    expect(mime).toContain(`To: ${ALLOWED}`);
    expect(mime).toContain('In-Reply-To: <abc@mail.gmail.com>');
    expect(mime).toMatch(/Subject: =\?UTF-8\?B\?/);
    expect(mime).toContain('Merhaba, cuma günü gönderiyorum.');

    const again = await s.call('/google/send', { method: 'POST', token, body });
    expect(await again.json()).toMatchObject({ id: 'sent-1', repeated: true });
    expect(s.google.calls.filter((c) => c.url.endsWith('/messages/send'))).toHaveLength(1);
  });

  it('an e-mail to an address not on the allow-list is blocked; Google is never asked', async () => {
    const s = setup();
    const token = await sessionOf(s);
    await connect(s, token);
    const res = await s.call('/google/send', { method: 'POST', token, body: JSON.stringify({ actionId: 'a1', to: 'someone@else.com', subject: 'Hi', body: 'Hello' }) });
    expect(res.status).toBe(403);
    expect(await res.json()).toEqual({ error: 'recipient_not_allowed' });
    expect(s.google.calls.some((c) => c.url.endsWith('/messages/send'))).toBe(false);
  });

  it.each([
    [{ to: ALLOWED, subject: 'Hi', body: 'x' }, 'actionId'],
    [{ actionId: 'a', to: 'two@x.com, three@y.com', subject: 'Hi', body: 'x' }, 'to must be'],
    [{ actionId: 'a', to: ALLOWED, subject: 'Hi\r\nBcc: evil@x.com', body: 'x' }, 'subject'],
    [{ actionId: 'a', to: ALLOWED, subject: 'Hi', body: '  ' }, 'body'],
  ])('a send without a clean request is refused (%#)', async (payload, message) => {
    const s = setup();
    const token = await sessionOf(s);
    await connect(s, token);
    const res = await s.call('/google/send', { method: 'POST', token, body: JSON.stringify(payload) });
    expect(res.status).toBe(400);
    expect(((await res.json()) as { message: string }).message).toContain(message);
  });

  it('adds a calendar event once per action', async () => {
    const s = setup();
    const token = await sessionOf(s);
    await connect(s, token);
    const body = JSON.stringify({ actionId: 'cal-1', title: 'Submit the report', start: '2026-12-18T06:00:00.000Z', end: '2026-12-18T06:15:00.000Z' });
    expect(await (await s.call('/google/calendar', { method: 'POST', token, body })).json()).toEqual({ id: 'ev-1', htmlLink: 'https://calendar.google.com/event?eid=ev-1' });
    await s.call('/google/calendar', { method: 'POST', token, body });
    const inserts = s.google.calls.filter((c) => c.url.includes('/calendar/v3/') && c.method === 'POST');
    expect(inserts).toHaveLength(1);
    expect(JSON.parse(inserts[0].body)).toEqual({ summary: 'Submit the report', start: { dateTime: '2026-12-18T06:00:00.000Z' }, end: { dateTime: '2026-12-18T06:15:00.000Z' } });
  });

  it('an expired access token is renewed with the refresh token', async () => {
    const s = setup();
    const token = await sessionOf(s);
    await connect(s, token);
    for (const k of [...s.data.keys()]) if (k.startsWith('access:')) s.data.delete(k);
    expect((await s.call('/google/inbox', { token })).status).toBe(200);
    expect(s.google.calls.some((c) => c.url.includes('/token') && c.body.includes('grant_type=refresh_token'))).toBe(true);
  });
});

describe('removing the tokens (Settings)', () => {
  it('DELETE /google revokes at Google and removes the tokens; then nothing works until connected again', async () => {
    const s = setup();
    const token = await sessionOf(s);
    await connect(s, token);
    const res = await s.call('/google', { method: 'DELETE', token });
    expect(await res.json()).toEqual({ connected: false });
    expect(s.google.isRevoked()).toBe(true);
    expect([...s.data.keys()].filter((k) => k.startsWith('refresh:') || k.startsWith('access:'))).toEqual([]);
    expect((await s.call('/google/inbox', { token })).status).toBe(409);
  });

  it('access removed in the Google account → 401 revoked, the dead token is dropped', async () => {
    const s = setup();
    const token = await sessionOf(s);
    await connect(s, token);
    for (const k of [...s.data.keys()]) if (k.startsWith('access:')) s.data.delete(k);
    await s.call('/google', { method: 'DELETE', token }); // revokes at the fake Google
    await connect(s, token);
    for (const k of [...s.data.keys()]) if (k.startsWith('access:')) s.data.delete(k);
    const res = await s.call('/google/inbox', { token });
    expect(res.status).toBe(401);
    expect(await res.json()).toMatchObject({ error: 'revoked' });
    expect([...s.data.keys()].some((k) => k.startsWith('refresh:'))).toBe(false);
  });
});

it('the logs have no codes, tokens, addresses or mail text', async () => {
  const s = setup();
  const token = await sessionOf(s);
  await connect(s, token);
  await s.call('/google/inbox', { token });
  await s.call('/google/send', { method: 'POST', token, body: JSON.stringify({ actionId: 'a1', to: ALLOWED, subject: 'Hi', body: 'Secret text' }) });
  const text = JSON.stringify(s.lines);
  for (const leak of ['good-code', 'access-', 'refresh-', ALLOWED, 'Secret text', 'hakan', token]) expect(text).not.toContain(leak);
});

it('splitFrom reads "Name <address>" and a bare address', () => {
  expect(splitFrom('"Dr. Aydın" <aydin@university.edu.tr>')).toEqual({ name: 'Dr. Aydın', address: 'aydin@university.edu.tr' });
  expect(splitFrom('noreply@x.com')).toEqual({ name: 'noreply', address: 'noreply@x.com' });
});
