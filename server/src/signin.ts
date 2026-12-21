/**
 * Signing in to Beemy with Google or Apple (22 Dec, Ezgi: "Google ve Apple girişi canlıda kusursuz
 * çalışmalı"). The same session token as the access code (POST /session), so everything behind it
 * (the model, Gmail, the calendar) works the same way.
 *
 *   POST /auth/google/start   { returnTo } → { authUrl }      open
 *   GET  /auth/google/callback  Google sends the user back (the same address as the Gmail connect,
 *                               so nothing new is needed in the Google Cloud console)
 *   POST /auth/apple/start    { returnTo } → { authUrl }      open; 503 until Apple is set up
 *   POST /auth/apple/callback   Apple posts the user back (form_post)
 *   POST /auth/ticket         { ticket } → { token, expiresAt, email, name, provider }   open, once
 *
 * The browser comes back to the app with a one-time ticket in the address, never the session token
 * itself: the app swaps the ticket for the token once, within 5 minutes.
 * Who may sign in: ALLOWED_SIGNIN (comma-separated addresses) when it is set; otherwise anyone the
 * provider lets in (a Google app in Testing mode only lets in its test users).
 */

import type { TokenStore } from './google';
import { createSessionToken, createState, readState } from './session';

type Fetch = (input: string, init?: RequestInit) => Promise<Response>;

export type SignInEnv = {
  SESSION_SECRET: string;
  GOOGLE_CLIENT_ID?: string;
  GOOGLE_CLIENT_SECRET?: string;
  GOOGLE_TOKENS?: TokenStore;
  ALLOWED_ORIGINS?: string;
  /** Comma-separated addresses that may sign in; empty: anyone the provider lets in. */
  ALLOWED_SIGNIN?: string;
  /** Sign in with Apple (all four from Ezgi's Apple Developer account; the key is a Worker secret). */
  APPLE_SERVICES_ID?: string;
  APPLE_TEAM_ID?: string;
  APPLE_KEY_ID?: string;
  APPLE_PRIVATE_KEY?: string;
};

export type Provider = 'google' | 'apple';
export const TICKET_TTL = 300;
export const LOGIN_STATE_TTL = 600;
const GOOGLE_AUTH = 'https://accounts.google.com/o/oauth2/v2/auth';
const GOOGLE_TOKEN = 'https://oauth2.googleapis.com/token';
const APPLE_AUTH = 'https://appleid.apple.com/auth/authorize';
const APPLE_TOKEN = 'https://appleid.apple.com/auth/token';

const enc = new TextEncoder();
const b64url = (bytes: Uint8Array | ArrayBuffer) => {
  const arr = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  let s = '';
  for (const b of arr) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};
const b64urlText = (t: string) => b64url(enc.encode(t));
const fromB64url = (s: string) => {
  const b = s.replace(/-/g, '+').replace(/_/g, '/');
  const bin = atob(b + '='.repeat((4 - (b.length % 4)) % 4));
  return new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)));
};

/**
 * Where the browser may go back to: a listed web origin (the web demo) or the app's own scheme.
 * Anything else is refused, so the sign-in cannot be sent to another site.
 */
export function safeReturn(returnTo: unknown, origins: string[]): string | null {
  if (typeof returnTo !== 'string' || returnTo.length > 300) return null;
  if (/^(bymee|exp|exps):\/\/[^\s]*$/.test(returnTo)) return returnTo;
  try {
    const u = new URL(returnTo);
    return origins.includes(u.origin) ? returnTo : null;
  } catch {
    return null;
  }
}

/** The state carries the provider and the return address, signed, so the callback needs no KV read. */
async function loginState(secret: string, provider: Provider, returnTo: string, now: Date) {
  return createState(secret, `login~${provider}~${b64urlText(returnTo)}`, now, LOGIN_STATE_TTL);
}
export async function readLoginState(state: string, secret: string, now: Date): Promise<{ provider: Provider; returnTo: string } | null> {
  const sid = await readState(state, secret, now);
  const m = sid ? /^login~(google|apple)~([A-Za-z0-9_-]+)$/.exec(sid) : null;
  return m ? { provider: m[1] as Provider, returnTo: fromB64url(m[2]) } : null;
}

export const appleReady = (env: SignInEnv) => !!(env.APPLE_SERVICES_ID && env.APPLE_TEAM_ID && env.APPLE_KEY_ID && env.APPLE_PRIVATE_KEY);
export const googleReady = (env: SignInEnv) => !!(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET && env.GOOGLE_TOKENS);

export async function startUrl(env: SignInEnv, provider: Provider, origin: string, returnTo: string, now: Date): Promise<string> {
  const state = await loginState(env.SESSION_SECRET, provider, returnTo, now);
  if (provider === 'google') {
    return `${GOOGLE_AUTH}?${new URLSearchParams({
      client_id: env.GOOGLE_CLIENT_ID!,
      redirect_uri: `${origin}/auth/google/callback`,
      response_type: 'code',
      scope: 'openid email profile',
      prompt: 'select_account',
      state,
    })}`;
  }
  return `${APPLE_AUTH}?${new URLSearchParams({
    client_id: env.APPLE_SERVICES_ID!,
    redirect_uri: `${origin}/auth/apple/callback`,
    response_type: 'code',
    response_mode: 'form_post',
    scope: 'name email',
    state,
  })}`;
}

/** The payload of an ID token that came straight from the provider's token endpoint (over HTTPS). */
export function idClaims(idToken: unknown): { sub?: string; email?: string; email_verified?: boolean | string; name?: string; aud?: string } | null {
  if (typeof idToken !== 'string') return null;
  const part = idToken.split('.')[1];
  if (!part) return null;
  try {
    return JSON.parse(fromB64url(part));
  } catch {
    return null;
  }
}

/** Apple's client secret: a short JWT signed with the Sign in with Apple key (ES256). */
export async function appleClientSecret(env: SignInEnv, now: Date): Promise<string> {
  const pem = env.APPLE_PRIVATE_KEY!.replace(/\\n/g, '\n').replace(/-----[^-]+-----/g, '').replace(/\s+/g, '');
  const der = Uint8Array.from(atob(pem), (c) => c.charCodeAt(0));
  const key = await crypto.subtle.importKey('pkcs8', der, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  const iat = Math.floor(now.getTime() / 1000);
  const head = b64urlText(JSON.stringify({ alg: 'ES256', kid: env.APPLE_KEY_ID }));
  const body = b64urlText(JSON.stringify({ iss: env.APPLE_TEAM_ID, iat, exp: iat + 300, aud: 'https://appleid.apple.com', sub: env.APPLE_SERVICES_ID }));
  const sig = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, enc.encode(`${head}.${body}`));
  return `${head}.${body}.${b64url(sig)}`;
}

export type SignedIn = { email: string; name: string; provider: Provider };

/** Swaps the provider's code for who the person is. */
export async function whoIs(env: SignInEnv, provider: Provider, origin: string, code: string, fetch: Fetch, now: Date, appleUser?: string): Promise<SignedIn | string> {
  const params =
    provider === 'google'
      ? { code, client_id: env.GOOGLE_CLIENT_ID!, client_secret: env.GOOGLE_CLIENT_SECRET!, redirect_uri: `${origin}/auth/google/callback`, grant_type: 'authorization_code' }
      : { code, client_id: env.APPLE_SERVICES_ID!, client_secret: await appleClientSecret(env, now), redirect_uri: `${origin}/auth/apple/callback`, grant_type: 'authorization_code' };
  const res = await fetch(provider === 'google' ? GOOGLE_TOKEN : APPLE_TOKEN, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams(params).toString(),
  });
  const t = (await res.json().catch(() => ({}))) as { id_token?: string; error?: string };
  const claims = idClaims(t.id_token);
  if (!claims?.email) return typeof t.error === 'string' && /^[a-z_]{3,40}$/.test(t.error) ? t.error : `no_id_token_${res.status}`;
  if (claims.email_verified === false || claims.email_verified === 'false') return 'email_not_verified';
  // Apple sends the name only the first time, as a form field next to the code.
  let name = claims.name ?? '';
  if (!name && appleUser) {
    try {
      const u = JSON.parse(appleUser) as { name?: { firstName?: string; lastName?: string } };
      name = [u.name?.firstName, u.name?.lastName].filter(Boolean).join(' ');
    } catch {
      // no name
    }
  }
  return { email: claims.email.toLowerCase(), name, provider };
}

export function mayEnter(env: SignInEnv, email: string): boolean {
  const list = (env.ALLOWED_SIGNIN ?? '').split(',').map((a) => a.trim().toLowerCase()).filter(Boolean);
  return !list.length || list.includes(email.toLowerCase());
}

/** A session for the person, kept under a one-time ticket the app picks up. */
export async function issueTicket(env: SignInEnv, store: TokenStore, who: SignedIn, now: Date): Promise<string> {
  const session = await createSessionToken(env.SESSION_SECRET, now);
  const ticket = b64url(crypto.getRandomValues(new Uint8Array(18)));
  await store.put(`ticket:${ticket}`, JSON.stringify({ ...session, ...who }), { expirationTtl: TICKET_TTL });
  return ticket;
}

export async function redeemTicket(store: TokenStore, ticket: unknown): Promise<(SignedIn & { token: string; expiresAt: string }) | null> {
  if (typeof ticket !== 'string' || !/^[A-Za-z0-9_-]{20,40}$/.test(ticket)) return null;
  const raw = await store.get(`ticket:${ticket}`);
  if (!raw) return null;
  await store.delete(`ticket:${ticket}`);
  return JSON.parse(raw);
}

/** Back to the app, with the ticket or a short error word. */
export function backTo(returnTo: string, field: 'beemy_ticket' | 'beemy_signin_error', value: string, status = 302): Response {
  const sep = returnTo.includes('?') ? '&' : '?';
  return new Response(null, { status, headers: { location: `${returnTo}${sep}${field}=${encodeURIComponent(value)}`, 'cache-control': 'no-store' } });
}
