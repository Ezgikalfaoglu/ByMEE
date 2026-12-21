/**
 * BM-107 · Beemy's natural voice (22 Dec, Ezgi: "ses hala çok kötü, daha gelişmiş bir ses yükleyemez miyiz").
 *
 * POST /voice { text, language } → audio/mpeg, read by ElevenLabs. The ElevenLabs key is a Worker secret
 * (ELEVENLABS_API_KEY) and never reaches the phone. Without the key the server answers 503 and the app
 * keeps using the phone's own voice.
 *
 * The route is open to the web demo (an allowed Origin) and to a signed-in app (a session token), so it
 * also works before live mode is on. To keep the bill small:
 * - one call is at most MAX_VOICE_CHARS letters;
 * - each address may use DAILY_CHARS_PER_ADDRESS letters a day, and the whole server VOICE_DAILY_CHARS
 *   (default DEFAULT_DAILY_CHARS);
 * - the same line in the same voice is read once and then served from KV for CACHE_DAYS days, so the
 *   demo's fixed lines cost nothing after the first time.
 */

import type { TokenStore } from './google';

export type VoiceEnv = {
  ELEVENLABS_API_KEY?: string;
  /** A voice from the ElevenLabs voice library (wrangler.toml [vars]); not a secret. */
  ELEVENLABS_VOICE_ID?: string;
  /** eleven_flash_v2_5 (fast, half the credits) or eleven_multilingual_v2 (richest). */
  ELEVENLABS_MODEL?: string;
  /** Letters a day for the whole server (wrangler.toml [vars]). */
  VOICE_DAILY_CHARS?: string;
  GOOGLE_TOKENS?: TokenStore;
};

/** "Jessica", a young and warm premade ElevenLabs voice that speaks Turkish and English. */
export const DEFAULT_VOICE = 'cgSgspJ2msm6clMCkdW9';
export const DEFAULT_MODEL = 'eleven_flash_v2_5';
export const MAX_VOICE_CHARS = 400;
export const DAILY_CHARS_PER_ADDRESS = 4000;
export const DEFAULT_DAILY_CHARS = 30000;
export const CACHE_DAYS = 30;

export const voiceReady = (env: VoiceEnv) => !!env.ELEVENLABS_API_KEY;

type Fetch = (input: string, init?: RequestInit) => Promise<Response>;

const day = (now: Date) => now.toISOString().slice(0, 10);

async function sha(text: string): Promise<string> {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

function toBase64(buf: ArrayBuffer): string {
  const bytes = new Uint8Array(buf);
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

function fromBase64(b64: string): ArrayBuffer {
  const s = atob(b64);
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out.buffer as ArrayBuffer;
}

const audio = (bytes: ArrayBuffer, cached: boolean) =>
  new Response(bytes, { status: 200, headers: { 'content-type': 'audio/mpeg', 'cache-control': 'public, max-age=2592000', 'x-beemy-voice': cached ? 'cache' : 'new' } });

const fail = (status: number, error: string) => new Response(JSON.stringify({ error }), { status, headers: { 'content-type': 'application/json' } });

/** Reads the request body; a string is the reason it is refused. */
export function readVoiceRequest(body: unknown): { text: string; language: 'tr' | 'en' } | string {
  const b = body as { text?: unknown; language?: unknown } | null;
  const text = typeof b?.text === 'string' ? b.text.replace(/\s+/g, ' ').trim() : '';
  if (!text) return 'text is empty';
  if (text.length > MAX_VOICE_CHARS) return `text is longer than ${MAX_VOICE_CHARS} letters`;
  const language = b?.language === 'en' ? 'en' : 'tr';
  return { text, language };
}

/** Adds letters to a daily counter; false when that would go over the limit. */
async function spend(store: TokenStore, key: string, n: number, limit: number): Promise<boolean> {
  const used = Number((await store.get(key)) ?? 0) || 0;
  if (used + n > limit) return false;
  await store.put(key, String(used + n), { expirationTtl: 60 * 60 * 26 });
  return true;
}

export async function speakResponse(request: Request, env: VoiceEnv, fetcher: Fetch, now: Date): Promise<Response> {
  if (!voiceReady(env) || !env.GOOGLE_TOKENS) return fail(503, 'voice_not_set_up');
  const read = readVoiceRequest(await request.json().catch(() => null));
  if (typeof read === 'string') return fail(400, 'bad_request');
  const voice = env.ELEVENLABS_VOICE_ID || DEFAULT_VOICE;
  const model = env.ELEVENLABS_MODEL || DEFAULT_MODEL;
  const store = env.GOOGLE_TOKENS;

  const cacheKey = `voice:${await sha(`${voice}|${model}|${read.language}|${read.text}`)}`;
  const hit = await store.get(cacheKey);
  if (hit) return audio(fromBase64(hit), true);

  const ip = request.headers.get('cf-connecting-ip') ?? 'unknown';
  const n = read.text.length;
  const limit = Number(env.VOICE_DAILY_CHARS) > 0 ? Number(env.VOICE_DAILY_CHARS) : DEFAULT_DAILY_CHARS;
  if (!(await spend(store, `voicechars:${day(now)}:${ip}`, n, DAILY_CHARS_PER_ADDRESS))) return fail(429, 'voice_limit');
  if (!(await spend(store, `voicechars:${day(now)}`, n, limit))) return fail(429, 'voice_limit');

  const res = await fetcher(`https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voice)}?output_format=mp3_44100_64`, {
    method: 'POST',
    headers: { 'xi-api-key': env.ELEVENLABS_API_KEY!, 'content-type': 'application/json', accept: 'audio/mpeg' },
    body: JSON.stringify({
      text: read.text,
      model_id: model,
      language_code: read.language,
      voice_settings: { stability: 0.45, similarity_boost: 0.75, style: 0.25, use_speaker_boost: true },
    }),
  });
  if (!res.ok) return fail(res.status === 401 ? 502 : res.status === 429 ? 429 : 502, 'voice_unavailable');
  const buf = await res.arrayBuffer();
  // Lines up to about 300 KB are kept (a KV value may be much larger; this keeps the store small).
  if (buf.byteLength < 300_000) await store.put(cacheKey, toBase64(buf), { expirationTtl: CACHE_DAYS * 86400 });
  return audio(buf, false);
}
