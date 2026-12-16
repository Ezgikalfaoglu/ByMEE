/**
 * Session tokens (BM-089). The app gets one from POST /session with the demo
 * access code and sends it as "Authorization: Bearer <token>" on every other
 * call. A token is "<expires-ms>.<random>.<signature>"; the signature is an
 * HMAC-SHA256 over the first two parts with SESSION_SECRET (a server secret),
 * so the server can check it without storing anything.
 */

const DAY_MS = 24 * 60 * 60 * 1000;
export const SESSION_DAYS = 30;

const encoder = new TextEncoder();

function base64url(bytes: ArrayBuffer | Uint8Array): string {
  const arr = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  let text = '';
  for (const b of arr) text += String.fromCharCode(b);
  return btoa(text).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

async function sign(payload: string, secret: string): Promise<string> {
  const key = await crypto.subtle.importKey('raw', encoder.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return base64url(await crypto.subtle.sign('HMAC', key, encoder.encode(payload)));
}

/** Compares two strings in time that does not depend on where they differ. */
export function sameText(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export async function createSessionToken(secret: string, now: Date, days = SESSION_DAYS): Promise<{ token: string; expiresAt: string }> {
  const expires = now.getTime() + days * DAY_MS;
  const random = base64url(crypto.getRandomValues(new Uint8Array(16)));
  const payload = `${expires}.${random}`;
  return { token: `${payload}.${await sign(payload, secret)}`, expiresAt: new Date(expires).toISOString() };
}

/** True only for a token this server signed that has not expired. */
export async function verifySessionToken(token: string | null, secret: string, now: Date): Promise<boolean> {
  if (!token || !secret) return false;
  const parts = token.split('.');
  if (parts.length !== 3) return false;
  const [expires, random, signature] = parts;
  if (!/^\d+$/.test(expires) || Number(expires) <= now.getTime()) return false;
  return sameText(signature, await sign(`${expires}.${random}`, secret));
}

/** The random part of a token: the key the server keeps a session's Google tokens under (BM-091). Call after verifying. */
export const sessionIdOf = (token: string) => token.split('.')[1];
