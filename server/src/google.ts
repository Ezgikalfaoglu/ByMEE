/**
 * Google on the server (BM-091, Berfin): sign-in (OAuth), the inbox, sending and the calendar.
 *
 * - Smallest scopes: read mail (gmail.readonly), send mail (gmail.send), add calendar events
 *   (calendar.events). Drafts are written in the app (BM-052), so no draft scope.
 * - The refresh token stays in KV (GOOGLE_TOKENS) under the app session; it never goes to the app.
 * - Every Google call goes through `deps.fetch`, so the tests use a fake Google.
 */

export const GOOGLE_SCOPES = [
  'https://www.googleapis.com/auth/gmail.readonly',
  'https://www.googleapis.com/auth/gmail.send',
  'https://www.googleapis.com/auth/calendar.events',
] as const;

const AUTH_URL = 'https://accounts.google.com/o/oauth2/v2/auth';
const TOKEN_URL = 'https://oauth2.googleapis.com/token';
const REVOKE_URL = 'https://oauth2.googleapis.com/revoke';
const GMAIL = 'https://gmail.googleapis.com/gmail/v1/users/me';
const CALENDAR = 'https://www.googleapis.com/calendar/v3/calendars/primary/events';

/** What KV must offer (Cloudflare KV has it); a Map-backed fake in the tests. */
export type TokenStore = {
  get(key: string): Promise<string | null>;
  put(key: string, value: string, options?: { expirationTtl?: number }): Promise<void>;
  delete(key: string): Promise<void>;
};

export type GoogleConfig = { clientId: string; clientSecret: string; redirectUri: string };

/** A Google call that failed; `status` is what our server answers. */
export class GoogleError extends Error {
  constructor(
    readonly kind: 'not_connected' | 'revoked' | 'google_error',
    readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = 'GoogleError';
  }
}

type Fetch = (input: string, init?: RequestInit) => Promise<Response>;

// ---------------------------------------------------------------------------- sign-in

export function authUrl(config: GoogleConfig, state: string): string {
  const q = new URLSearchParams({
    client_id: config.clientId,
    redirect_uri: config.redirectUri,
    response_type: 'code',
    scope: GOOGLE_SCOPES.join(' '),
    access_type: 'offline', // a refresh token
    prompt: 'consent', // also on a second connect, so the refresh token comes again
    state,
  });
  return `${AUTH_URL}?${q.toString()}`;
}

/** Google's error code ("invalid_client", "invalid_grant", …): a fixed word, safe to show and log. */
export const googleCode = (x: unknown) => (typeof x === 'string' && /^[a-z_]{3,40}$/.test(x) ? x : null);

type TokenAnswer = { access_token?: string; refresh_token?: string; expires_in?: number; error?: string };

async function tokenCall(fetch: Fetch, params: Record<string, string>): Promise<TokenAnswer & { status: number }> {
  const res = await fetch(TOKEN_URL, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams(params).toString(),
  });
  const body = (await res.json().catch(() => ({}))) as TokenAnswer;
  return { ...body, status: res.status };
}

/** The code from the callback → the refresh token (and a first access token). */
export async function exchangeCode(fetch: Fetch, config: GoogleConfig, code: string) {
  const t = await tokenCall(fetch, {
    code,
    client_id: config.clientId,
    client_secret: config.clientSecret,
    redirect_uri: config.redirectUri,
    grant_type: 'authorization_code',
  });
  if (!t.refresh_token || !t.access_token) throw new GoogleError('google_error', 502, `Google did not give a token (${googleCode(t.error) ?? t.status})`);
  return { refreshToken: t.refresh_token, accessToken: t.access_token, expiresIn: t.expires_in ?? 3600 };
}

export async function refreshAccess(fetch: Fetch, config: GoogleConfig, refreshToken: string) {
  const t = await tokenCall(fetch, {
    refresh_token: refreshToken,
    client_id: config.clientId,
    client_secret: config.clientSecret,
    grant_type: 'refresh_token',
  });
  // invalid_grant: the user removed Beemy in their Google account, or the token expired.
  if (t.error === 'invalid_grant') throw new GoogleError('revoked', 401, 'Google access was removed; connect again.');
  if (!t.access_token) throw new GoogleError('google_error', 502, `Google refresh failed (${t.error ?? t.status})`);
  return { accessToken: t.access_token, expiresIn: t.expires_in ?? 3600 };
}

export async function revoke(fetch: Fetch, token: string): Promise<void> {
  await fetch(`${REVOKE_URL}?token=${encodeURIComponent(token)}`, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' } }).catch(() => undefined);
}

// ---------------------------------------------------------------------------- calls with an access token

async function api<T>(fetch: Fetch, accessToken: string, url: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(url, { ...init, headers: { ...(init.headers as Record<string, string>), authorization: `Bearer ${accessToken}` } });
  if (res.status === 401) throw new GoogleError('revoked', 401, 'Google access was removed; connect again.');
  if (!res.ok) throw new GoogleError('google_error', 502, `Google answered ${res.status}`);
  return (await res.json()) as T;
}

export async function profileEmail(fetch: Fetch, accessToken: string): Promise<string> {
  const p = await api<{ emailAddress: string }>(fetch, accessToken, `${GMAIL}/profile`);
  return p.emailAddress;
}

/** One inbox mail as the app's messaging tool (BM-052) reads it. */
export type InboxMail = { id: string; threadId: string; from: string; name: string; subject: string; receivedAt: string; snippet: string; body: string };

type Part = { mimeType?: string; body?: { data?: string }; parts?: Part[] };
type GmailMessage = { id: string; threadId: string; snippet?: string; internalDate?: string; payload?: Part & { headers?: { name: string; value: string }[] } };

const header = (m: GmailMessage, name: string) => m.payload?.headers?.find((h) => h.name.toLowerCase() === name.toLowerCase())?.value ?? '';

function fromBase64url(data: string): string {
  const b64 = data.replace(/-/g, '+').replace(/_/g, '/');
  const bin = atob(b64 + '='.repeat((4 - (b64.length % 4)) % 4));
  return new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)));
}

function toBase64(text: string): string {
  let bin = '';
  for (const b of new TextEncoder().encode(text)) bin += String.fromCharCode(b);
  return btoa(bin);
}

const toBase64url = (text: string) => toBase64(text).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

/** The first text/plain part (the mail body), at most 4000 characters. */
function plainText(part: Part | undefined): string {
  if (!part) return '';
  if (part.mimeType === 'text/plain' && part.body?.data) return fromBase64url(part.body.data).slice(0, 4000);
  for (const p of part.parts ?? []) {
    const t = plainText(p);
    if (t) return t;
  }
  return '';
}

/** "Prof. Hakan <hakan@uni.edu>" → name and address. */
export function splitFrom(from: string): { name: string; address: string } {
  const m = /^\s*"?([^"<]*?)"?\s*<([^>]+)>\s*$/.exec(from);
  if (m) return { name: m[1].trim() || m[2].split('@')[0], address: m[2].trim().toLowerCase() };
  const address = from.trim().toLowerCase();
  return { name: address.split('@')[0], address };
}

export async function listInbox(fetch: Fetch, accessToken: string, max = 10): Promise<InboxMail[]> {
  const list = await api<{ messages?: { id: string }[] }>(fetch, accessToken, `${GMAIL}/messages?maxResults=${max}&labelIds=INBOX`);
  const mails: InboxMail[] = [];
  for (const { id } of list.messages ?? []) {
    const m = await api<GmailMessage>(fetch, accessToken, `${GMAIL}/messages/${id}?format=full`);
    const { name, address } = splitFrom(header(m, 'From'));
    mails.push({
      id: m.id,
      threadId: m.threadId,
      from: address,
      name,
      subject: header(m, 'Subject'),
      receivedAt: new Date(Number(m.internalDate ?? 0)).toISOString(),
      snippet: m.snippet ?? '',
      body: plainText(m.payload),
    });
  }
  return mails;
}

/** A subject with non-ASCII letters (Turkish) in a mail header (RFC 2047). */
const encodeHeader = (text: string) => (/^[\x20-\x7e]*$/.test(text) ? text : `=?UTF-8?B?${toBase64(text)}?=`);

export type SendRequest = { to: string; subject: string; body: string; inReplyTo?: string };

/** Sends one plain-text mail; a reply stays in the thread of the mail it answers. */
export async function sendMail(fetch: Fetch, accessToken: string, mail: SendRequest): Promise<{ id: string; threadId: string }> {
  const lines = [`To: ${mail.to}`, `Subject: ${encodeHeader(mail.subject)}`, 'MIME-Version: 1.0', 'Content-Type: text/plain; charset=UTF-8', 'Content-Transfer-Encoding: 8bit'];
  let threadId: string | undefined;
  if (mail.inReplyTo) {
    const original = await api<GmailMessage>(fetch, accessToken, `${GMAIL}/messages/${encodeURIComponent(mail.inReplyTo)}?format=metadata&metadataHeaders=Message-ID`);
    threadId = original.threadId;
    const messageId = header(original, 'Message-ID');
    if (messageId) lines.push(`In-Reply-To: ${messageId}`, `References: ${messageId}`);
  }
  const raw = toBase64url(`${lines.join('\r\n')}\r\n\r\n${mail.body}`);
  const sent = await api<{ id: string; threadId: string }>(fetch, accessToken, `${GMAIL}/messages/send`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(threadId ? { raw, threadId } : { raw }),
  });
  return { id: sent.id, threadId: sent.threadId };
}

export type EventRequest = { title: string; start: string; end: string };

export async function addEvent(fetch: Fetch, accessToken: string, event: EventRequest): Promise<{ id: string; htmlLink: string }> {
  return api(fetch, accessToken, CALENDAR, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ summary: event.title, start: { dateTime: event.start }, end: { dateTime: event.end } }),
  });
}

// ---------------------------------------------------------------------------- checks on what the app sends

const EMAIL = /^[^@\s<>]+@[^@\s<>]+\.[a-z]{2,}$/i;

/** ALLOWED_RECIPIENTS ("a@x.com, b@y.com") → lower-case list. */
export const allowList = (raw: string | undefined) =>
  (raw ?? '')
    .split(',')
    .map((x) => x.trim().toLowerCase())
    .filter(Boolean);

export function readSend(body: unknown): (SendRequest & { actionId: string }) | string {
  const b = body as Partial<SendRequest & { actionId: string }> | null;
  if (!b || typeof b !== 'object') return 'body must be JSON';
  if (typeof b.actionId !== 'string' || !b.actionId) return 'actionId is needed (the approved executor action)';
  if (typeof b.to !== 'string' || !EMAIL.test(b.to.trim())) return 'to must be one e-mail address';
  if (typeof b.subject !== 'string' || /[\r\n]/.test(b.subject)) return 'subject must be one line of text';
  if (typeof b.body !== 'string' || !b.body.trim()) return 'body must be text';
  if (b.inReplyTo !== undefined && typeof b.inReplyTo !== 'string') return 'inReplyTo must be a message id';
  return { actionId: b.actionId, to: b.to.trim().toLowerCase(), subject: b.subject, body: b.body, inReplyTo: b.inReplyTo };
}

export function readEvent(body: unknown): (EventRequest & { actionId: string }) | string {
  const b = body as Partial<EventRequest & { actionId: string }> | null;
  if (!b || typeof b !== 'object') return 'body must be JSON';
  if (typeof b.actionId !== 'string' || !b.actionId) return 'actionId is needed (the approved executor action)';
  if (typeof b.title !== 'string' || !b.title.trim()) return 'title must be text';
  if (typeof b.start !== 'string' || typeof b.end !== 'string' || !(Date.parse(b.end) > Date.parse(b.start))) return 'start and end must be times, end after start';
  return { actionId: b.actionId, title: b.title, start: b.start, end: b.end };
}
