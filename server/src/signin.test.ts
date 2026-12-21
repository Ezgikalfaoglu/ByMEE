import { handle, type Deps, type Env } from './handler';
import type { TokenStore } from './google';
import { appleClientSecret, safeReturn } from './signin';
import { verifySessionToken } from './session';

/**
 * 22 Dec: signing in to Beemy with Google or Apple. The browser goes to the provider, comes back to
 * the server, and the app gets a one-time ticket that it swaps for a session token. Google and
 * Apple here are fakes; nothing calls the real ones.
 */

declare const Buffer: { from(t: string, enc: string): { toString(enc: string): string } };
const NOW = new Date('2026-12-22T10:00:00Z');
const WEB = 'https://demo.example.dev';
const b64url = (text: string) => Buffer.from(text, 'utf8').toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const idToken = (claims: object) => `${b64url('{"alg":"RS256"}')}.${b64url(JSON.stringify(claims))}.sig`;

function memoryStore() {
  const data = new Map<string, string>();
  const store: TokenStore = { get: async (k) => data.get(k) ?? null, put: async (k, v) => void data.set(k, v), delete: async (k) => void data.delete(k) };
  return { store, data };
}

function setup(extra: Partial<Env> = {}) {
  const { store } = memoryStore();
  const env: Env = {
    ANTHROPIC_API_KEY: 'x',
    SESSION_SECRET: 'session-secret-for-tests',
    ACCESS_CODE: 'bee-2026',
    GOOGLE_CLIENT_ID: 'client-id',
    GOOGLE_CLIENT_SECRET: 'client-secret',
    GOOGLE_TOKENS: store,
    ALLOWED_ORIGINS: WEB,
    ...extra,
  };
  const calls: { url: string; body: string }[] = [];
  const fetch = async (input: string, init: RequestInit = {}) => {
    const body = typeof init.body === 'string' ? init.body : '';
    calls.push({ url: String(input), body });
    const p = new URLSearchParams(body);
    if (String(input).startsWith('https://oauth2.googleapis.com/token')) {
      return p.get('code') === 'good-code'
        ? new Response(JSON.stringify({ access_token: 'a', id_token: idToken({ email: 'Elif@Example.com', email_verified: true, name: 'Elif Yılmaz' }) }))
        : new Response('{"error":"invalid_grant"}', { status: 400 });
    }
    if (String(input).startsWith('https://appleid.apple.com/auth/token')) {
      return new Response(JSON.stringify({ id_token: idToken({ email: 'elif@privaterelay.appleid.com', email_verified: 'true', sub: '001' }) }));
    }
    return new Response('{}', { status: 404 });
  };
  const deps: Deps = { callModel: async () => { throw new Error('no model'); }, now: () => NOW, log: () => undefined, fetch };
  const call = (path: string, init: RequestInit = {}) => handle(new Request(`https://beemy.example${path}`, { ...init, headers: { origin: WEB, ...(init.headers as Record<string, string>) } }), env, deps);
  return { env, call, calls };
}

async function startGoogle(call: ReturnType<typeof setup>['call'], returnTo = `${WEB}/auth/log-in`) {
  const res = await call('/auth/google/start', { method: 'POST', body: JSON.stringify({ returnTo }) });
  return { res, url: res.ok ? new URL(((await res.json()) as { authUrl: string }).authUrl) : null };
}

it('Google: start asks only for name and e-mail and comes back to the server address already set up', async () => {
  const { call } = setup();
  const { res, url } = await startGoogle(call);
  expect(res.status).toBe(200);
  expect(res.headers.get('access-control-allow-origin')).toBe(WEB);
  expect(url!.origin + url!.pathname).toBe('https://accounts.google.com/o/oauth2/v2/auth');
  expect(url!.searchParams.get('scope')).toBe('openid email profile');
  expect(url!.searchParams.get('redirect_uri')).toBe('https://beemy.example/auth/google/callback');
});

it('Google: back from Google → back to the app with a one-time ticket → a working session', async () => {
  const { call, env } = setup();
  const { url } = await startGoogle(call);
  const back = await call(`/auth/google/callback?state=${encodeURIComponent(url!.searchParams.get('state')!)}&code=good-code`);
  expect(back.status).toBe(302);
  const to = new URL(back.headers.get('location')!);
  expect(to.origin + to.pathname).toBe(`${WEB}/auth/log-in`);
  const ticket = to.searchParams.get('beemy_ticket')!;
  expect(ticket).toBeTruthy();
  const got = await call('/auth/ticket', { method: 'POST', body: JSON.stringify({ ticket }) });
  const body = (await got.json()) as { token: string; email: string; name: string; provider: string };
  expect(body).toMatchObject({ email: 'elif@example.com', name: 'Elif Yılmaz', provider: 'google' });
  expect(await verifySessionToken(body.token, env.SESSION_SECRET, NOW)).toBe(true);
  // The ticket works once.
  expect((await call('/auth/ticket', { method: 'POST', body: JSON.stringify({ ticket }) })).status).toBe(404);
  // The same Google link works once too.
  const again = await call(`/auth/google/callback?state=${encodeURIComponent(url!.searchParams.get('state')!)}&code=good-code`);
  expect(new URL(again.headers.get('location')!).searchParams.get('beemy_signin_error')).toBe('expired');
});

it('a refused or cancelled sign-in goes back to the app with a short reason, never a session', async () => {
  const { call } = setup();
  const { url } = await startGoogle(call);
  const res = await call(`/auth/google/callback?state=${encodeURIComponent(url!.searchParams.get('state')!)}&error=access_denied`);
  expect(new URL(res.headers.get('location')!).searchParams.get('beemy_signin_error')).toBe('cancelled');
  const { url: u2 } = await startGoogle(call);
  const bad = await call(`/auth/google/callback?state=${encodeURIComponent(u2!.searchParams.get('state')!)}&code=bad-code`);
  expect(new URL(bad.headers.get('location')!).searchParams.get('beemy_signin_error')).toBe('invalid_grant');
});

it('only listed people get in when ALLOWED_SIGNIN is set', async () => {
  const { call } = setup({ ALLOWED_SIGNIN: 'someone@else.com' });
  const { url } = await startGoogle(call);
  const res = await call(`/auth/google/callback?state=${encodeURIComponent(url!.searchParams.get('state')!)}&code=good-code`);
  expect(new URL(res.headers.get('location')!).searchParams.get('beemy_signin_error')).toBe('not_allowed');
});

it('the browser can only be sent back to the web demo or the app itself', async () => {
  expect(safeReturn('https://evil.example/x', [WEB])).toBeNull();
  expect(safeReturn(`${WEB}/auth/log-in`, [WEB])).toBe(`${WEB}/auth/log-in`);
  expect(safeReturn('bymee://auth/log-in', [WEB])).toBe('bymee://auth/log-in');
  const { call } = setup();
  const { res } = await startGoogle(call, 'https://evil.example/');
  expect(res.status).toBe(400);
});

it('Apple: says it is not set up until the four Apple values are on the server', async () => {
  const { call } = setup();
  const res = await call('/auth/apple/start', { method: 'POST', body: JSON.stringify({ returnTo: WEB }) });
  expect(res.status).toBe(503);
  expect(await res.json()).toEqual({ error: 'apple_not_set_up' });
});

it('Apple: with a key it signs in through form_post and comes back with a ticket', async () => {
  const pair = (await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify'])) as CryptoKeyPair;
  const pkcs8 = new Uint8Array(await crypto.subtle.exportKey('pkcs8', pair.privateKey));
  let bin = '';
  for (const b of pkcs8) bin += String.fromCharCode(b);
  const pem = `-----BEGIN PRIVATE KEY-----\n${btoa(bin)}\n-----END PRIVATE KEY-----`;
  const apple = { APPLE_SERVICES_ID: 'com.beemy.web', APPLE_TEAM_ID: 'TEAM123456', APPLE_KEY_ID: 'KEY1234567', APPLE_PRIVATE_KEY: pem };
  const { call, calls } = setup(apple);
  const start = await call('/auth/apple/start', { method: 'POST', body: JSON.stringify({ returnTo: WEB }) });
  const url = new URL(((await start.json()) as { authUrl: string }).authUrl);
  expect(url.searchParams.get('response_mode')).toBe('form_post');
  const form = new URLSearchParams({ state: url.searchParams.get('state')!, code: 'apple-code', user: JSON.stringify({ name: { firstName: 'Elif', lastName: 'Yılmaz' } }) });
  const back = await call('/auth/apple/callback', { method: 'POST', body: form.toString(), headers: { 'content-type': 'application/x-www-form-urlencoded' } });
  expect(back.status).toBe(303);
  const ticket = new URL(back.headers.get('location')!).searchParams.get('beemy_ticket');
  const got = (await (await call('/auth/ticket', { method: 'POST', body: JSON.stringify({ ticket }) })).json()) as { name: string; provider: string };
  expect(got).toMatchObject({ name: 'Elif Yılmaz', provider: 'apple' });
  // The client secret is a JWT signed with the Apple key.
  const secret = new URLSearchParams(calls.find((c) => c.url.includes('appleid'))!.body).get('client_secret')!;
  const [h, p, s] = secret.split('.');
  const ok = await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, pair.publicKey, Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (s.length % 4)) % 4)), (c) => c.charCodeAt(0)), new TextEncoder().encode(`${h}.${p}`));
  expect(ok).toBe(true);
  expect(await appleClientSecret({ ...apple, SESSION_SECRET: 'x' }, NOW)).toContain('.');
});
