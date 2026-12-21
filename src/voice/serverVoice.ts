import { Platform } from 'react-native';
import { liveServer } from '@/model';

/**
 * BM-107 · Beemy's natural voice (22 Dec, Ezgi: "ses hala çok kötü"). The Beemy server reads the line
 * with ElevenLabs (the key stays on the server) and the app plays the audio. Web only for now (the phone
 * demo runs in Safari); the native app and any failure fall back to the phone's own voice.
 *
 * - The server answers 503 until the key is set, and 401 to a site it does not know: then the app stops
 *   asking for this session and uses the phone's voice.
 * - Lines already heard are kept in memory, so "say it again" plays at once.
 * - iPhone Safari plays sound only after a tap, so the first tap anywhere unlocks the one audio element.
 */

export const VOICE_SERVER_URL = 'https://beemy-server.selinezgikal.workers.dev';
const MAX = 380;

type Audio = HTMLAudioElement;
let off = Platform.OS !== 'web';
let el: Audio | null = null;
let stopCurrent: (() => void) | null = null;
const kept = new Map<string, string>();

/** Tests and Settings: is the natural voice being used (not switched off by an answer from the server)? */
export const serverVoiceOn = () => !off;
/** Tests: start over. */
export function resetServerVoice(on = Platform.OS === 'web') {
  off = !on;
  kept.clear();
  el = null;
  stopCurrent = null;
}

/** A twentieth of a second of silence (8 kHz WAV). */
const SILENT = 'data:audio/wav;base64,UklGRrQBAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YZABAACAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICA';

function audio(): Audio | null {
  if (el) return el;
  if (typeof window === 'undefined' || typeof window.Audio !== 'function') return null;
  el = new window.Audio();
  el.preload = 'auto';
  return el;
}

/** iPhone Safari: play a silent sound on the first tap, so later lines may play without a tap. */
function unlockOnFirstTap() {
  if (typeof document === 'undefined') return;
  const unlock = () => {
    const a = audio();
    if (a) {
      a.src = SILENT;
      a.play().catch(() => undefined);
    }
    document.removeEventListener('touchend', unlock, true);
    document.removeEventListener('click', unlock, true);
  };
  document.addEventListener('touchend', unlock, true);
  document.addEventListener('click', unlock, true);
}
if (!off) unlockOnFirstTap();

/** Splits a long line at sentence ends so each piece fits one call. */
export function pieces(text: string): string[] {
  const out: string[] = [];
  let cur = '';
  for (const s of text.match(/[^.!?…]+[.!?…]*\s*/g) ?? [text]) {
    if ((cur + s).length > MAX && cur) {
      out.push(cur.trim());
      cur = '';
    }
    cur += s.length > MAX ? s.slice(0, MAX) : s;
  }
  if (cur.trim()) out.push(cur.trim());
  return out;
}

async function fetchLine(text: string, language: 'tr' | 'en'): Promise<string | 'off' | null> {
  const key = `${language}|${text}`;
  const hit = kept.get(key);
  if (hit) return hit;
  const live = liveServer();
  let res: Response;
  try {
    res = await fetch(`${live?.serverUrl ?? VOICE_SERVER_URL}/voice`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...(live ? { authorization: `Bearer ${live.token}` } : {}) },
      body: JSON.stringify({ text, language }),
    });
  } catch {
    return null; // no network or blocked: the phone's voice this time
  }
  if (res.status === 503 || res.status === 401 || res.status === 404) return 'off';
  if (!res.ok) return null;
  const url = URL.createObjectURL(await res.blob());
  kept.set(key, url);
  return url;
}

function play(url: string): Promise<boolean> {
  const a = audio();
  if (!a) return Promise.resolve(false);
  return new Promise((resolve) => {
    let done = false;
    const end = (ok: boolean) => {
      if (done) return;
      done = true;
      a.onended = null;
      a.onerror = null;
      stopCurrent = null;
      resolve(ok);
    };
    stopCurrent = () => {
      a.pause();
      end(true);
    };
    a.onended = () => end(true);
    a.onerror = () => end(false);
    a.src = url;
    a.play().catch(() => end(false));
  });
}

/**
 * Says the line in the natural voice. 'played' when it was heard (or stopped on purpose by `stillMine`
 * turning false), 'fallback' when the phone's own voice should say it instead.
 */
export async function speakNatural(text: string, language: 'tr' | 'en', stillMine: () => boolean = () => true): Promise<'played' | 'fallback'> {
  if (off) return 'fallback';
  const parts = pieces(text);
  // Ask for the next piece while the current one plays, so there is no gap between them.
  let next = parts.length ? fetchLine(parts[0], language) : null;
  for (let i = 0; i < parts.length; i++) {
    const url = await next;
    if (!stillMine()) return 'played';
    if (url === 'off') {
      off = true;
      return 'fallback';
    }
    if (!url) return i === 0 ? 'fallback' : 'played';
    next = i + 1 < parts.length ? fetchLine(parts[i + 1], language) : null;
    const ok = await play(url);
    if (!stillMine()) return 'played';
    if (!ok) return i === 0 ? 'fallback' : 'played';
  }
  return 'played';
}

/** Stops the natural voice at once (mute, a newer line, or you start talking). */
export function stopNatural() {
  stopCurrent?.();
}
