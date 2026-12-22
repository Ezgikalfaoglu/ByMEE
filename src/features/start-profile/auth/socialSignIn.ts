import Constants from 'expo-constants';
import * as Linking from 'expo-linking';
import { Platform } from 'react-native';
import { restoreLive } from '@/model';
import { setStoredLiveSession, setStoredProfile } from '@/storage/settings';
import { LIVE_SERVER_URL } from '../lib/liveMode';
import type { AuthResult, SocialAuthProvider } from './auth-service';

/**
 * Google and Apple sign-in, for real (22 Dec, Ezgi: "Google ve Apple girişi canlıda kusursuz çalışmalı").
 * The Beemy server does the sign-in with Google or Apple and sends the browser back to 05 Log in
 * with a one-time ticket; the app swaps it for a session. That session is the same as the access
 * code's, so live mode, Gmail and the calendar work right after signing in.
 */

/** The web build's base path ('' locally, '/ByMEE' or '/ByMEE/live' on GitHub Pages). */
export function webBase(): string {
  const base = (Constants.expoConfig?.experiments as { baseUrl?: string } | undefined)?.baseUrl ?? '';
  if (base) return base.replace(/\/+$/, '');
  const path = typeof window !== 'undefined' ? window.location.pathname : '';
  return path.match(/^\/ByMEE(\/live)?(?=\/|$)/)?.[0] ?? '';
}

/** Where the provider sends the person back: 05 Log in, in the web demo or in the app. */
export function returnAddress(path = '/auth/log-in'): string {
  // 22 Dec test: the phone demo lives under /ByMEE (or /ByMEE/live), so Google must come back there.
  if (Platform.OS === 'web' && typeof window !== 'undefined') return `${window.location.origin}${webBase()}${path}`;
  try {
    return Linking.createURL(path);
  } catch {
    return `bymee:/${path}`;
  }
}

type Open = (url: string) => void;
const openUrl: Open = (url) => {
  if (Platform.OS === 'web' && typeof window !== 'undefined') window.location.assign(url);
  else void Linking.openURL(url);
};

/** Opens the provider's sign-in page. Resolves 'redirecting' when the page is opening. */
export async function startSocialSignIn(provider: SocialAuthProvider, serverUrl = LIVE_SERVER_URL, open: Open = openUrl, fetchFn: typeof fetch = fetch, backTo = '/auth/log-in'): Promise<AuthResult> {
  let res: Response;
  try {
    res = await fetchFn(`${serverUrl}/auth/${provider}/start`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ returnTo: returnAddress(backTo) }) });
  } catch {
    return { ok: false, reason: 'unavailable' };
  }
  if (res.status === 503) return { ok: false, reason: 'not_set_up' };
  if (!res.ok) return { ok: false, reason: 'unavailable' };
  const body = (await res.json().catch(() => ({}))) as { authUrl?: string };
  if (!body.authUrl?.startsWith('https://')) return { ok: false, reason: 'unavailable' };
  open(body.authUrl);
  return { ok: false, reason: 'redirecting' };
}

export type SignedIn = { email: string; name: string; provider: SocialAuthProvider };

/** Back from the provider with a ticket: the session goes live and the profile gets the name and e-mail. */
export async function finishSocialSignIn(ticket: string, serverUrl = LIVE_SERVER_URL, fetchFn: typeof fetch = fetch, wait = (ms: number) => new Promise((r) => setTimeout(r, ms))): Promise<SignedIn | null> {
  // A fresh ticket may take a moment to be visible everywhere on the server: try a few times.
  for (let i = 0; i < 4; i += 1) {
    let res: Response;
    try {
      res = await fetchFn(`${serverUrl}/auth/ticket`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ticket }) });
    } catch {
      return null;
    }
    if (res.ok) {
      const b = (await res.json()) as SignedIn & { token: string; expiresAt: string };
      const live = { serverUrl, token: b.token, expiresAt: b.expiresAt };
      if (!restoreLive(live)) return null;
      await setStoredLiveSession(live).catch(() => undefined);
      await setStoredProfile({ name: b.name || b.email.split('@')[0], email: b.email }).catch(() => undefined);
      return { email: b.email, name: b.name, provider: b.provider };
    }
    if (res.status !== 404) return null;
    await wait(800);
  }
  return null;
}

/** What the person reads when the provider sent them back without a sign-in. */
export function signInErrorText(code: string, tr: boolean): string {
  switch (code) {
    case 'cancelled':
      return tr ? 'Giriş iptal edildi.' : 'Sign-in was cancelled.';
    case 'expired':
      return tr ? 'Bu giriş bağlantısı kullanıldı. Bir daha dene.' : 'That sign-in link was already used. Try again.';
    case 'not_allowed':
    case 'access_denied':
      return tr ? 'Bu hesap Beemy’ye eklenmemiş. Ekipten seni test kullanıcısı olarak eklemesini iste.' : "This account isn't on Beemy yet. Ask the team to add you as a test user.";
    case 'email_not_verified':
      return tr ? 'Bu hesabın e-postası doğrulanmamış.' : "This account's e-mail isn't verified.";
    default:
      return tr ? 'Giriş tamamlanamadı. Bir daha dene.' : "Sign-in didn't finish. Try again.";
  }
}
