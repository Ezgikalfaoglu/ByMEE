import type { Lang } from '@/types/common';

/**
 * BM-006: small settings saved on the phone.
 * - App language (02 Language and 16 Settings change it)
 * - "Setup completed" (first start opens 01 Welcome, later starts open 09 Home)
 *
 * The storage engine is behind a small interface. The app uses AsyncStorage
 * (@react-native-async-storage/async-storage, approved by Ezgi on 12 Dec): app/_layout.tsx calls
 * connectDeviceStorage() (./deviceStorage.ts) before the first render, so settings survive a restart.
 * The memory backend stays the default for tests and anything that runs before that call.
 */
export interface StorageBackend {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  removeItem(key: string): Promise<void>;
}

export function createMemoryBackend(): StorageBackend {
  const items = new Map<string, string>();
  return {
    getItem: async (key) => items.get(key) ?? null,
    setItem: async (key, value) => {
      items.set(key, value);
    },
    removeItem: async (key) => {
      items.delete(key);
    },
  };
}

let backend: StorageBackend = createMemoryBackend();

export function setStorageBackend(next: StorageBackend): void {
  backend = next;
}

const KEYS = {
  appLanguage: 'beemy.appLanguage',
  setupCompleted: 'beemy.setupCompleted',
  permissions: 'beemy.permissions',
} as const;

const isLang = (value: unknown): value is Lang => value === 'en' || value === 'tr';

/** Saved app language, or null when the user has not picked one yet. */
export async function getAppLanguage(): Promise<Lang | null> {
  try {
    const value = await backend.getItem(KEYS.appLanguage);
    return isLang(value) ? value : null;
  } catch {
    return null;
  }
}

export async function setAppLanguage(lang: Lang): Promise<void> {
  await backend.setItem(KEYS.appLanguage, lang);
}

export async function isSetupCompleted(): Promise<boolean> {
  try {
    return (await backend.getItem(KEYS.setupCompleted)) === 'true';
  } catch {
    return false;
  }
}

/** Called once at the end of onboarding (Melike's flow), so the next start opens 09 Home. */
export async function markSetupCompleted(): Promise<void> {
  await backend.setItem(KEYS.setupCompleted, 'true');
  await backend.removeItem('beemy.signedOut');
}

/** Local demo sign-out survives a reload while retaining onboarding and language preferences. */
export async function markSignedOut(): Promise<void> {
  await backend.setItem('beemy.signedOut', 'true');
}

export async function isSignedOut(): Promise<boolean> {
  try { return (await backend.getItem('beemy.signedOut')) === 'true'; }
  catch { return true; }
}

/** The global permissions of 50 Permissions and approval rules (BM-072), as saved JSON; null when never saved or unreadable. */
export async function getStoredPermissions(): Promise<unknown> {
  try {
    const raw = await backend.getItem(KEYS.permissions);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export async function setStoredPermissions(value: unknown): Promise<void> {
  await backend.setItem(KEYS.permissions, JSON.stringify(value));
}

/** The signed-up user's own name and email (09 Home greeting, 16 Settings). Null before sign-up. */
export type StoredProfile = { name: string; email: string };

export async function getStoredProfile(): Promise<StoredProfile | null> {
  try {
    const raw = await backend.getItem('beemy.profile');
    const value = raw ? JSON.parse(raw) : null;
    return value && typeof value.name === 'string' && typeof value.email === 'string' ? value : null;
  } catch {
    return null;
  }
}

export async function setStoredProfile(profile: StoredProfile): Promise<void> {
  await backend.setItem('beemy.profile', JSON.stringify({ name: profile.name.trim(), email: profile.email.trim() }));
}

/** The email waiting for its code (03 Sign up → 04 Verify), kept across an app reload. */
export async function getStoredPendingEmail(): Promise<string> {
  try { return (await backend.getItem('beemy.pendingEmail')) ?? ''; }
  catch { return ''; }
}

export async function setStoredPendingEmail(email: string): Promise<void> {
  try {
    if (email) await backend.setItem('beemy.pendingEmail', email);
    else await backend.removeItem('beemy.pendingEmail');
  } catch {
    // Memory still holds it for this session.
  }
}

/** The live-mode session (BM-089/BM-090): server address, token and its end. Never the access code or an API key. */
export type StoredLiveSession = { serverUrl: string; token: string; expiresAt: string };

export async function getStoredLiveSession(): Promise<StoredLiveSession | null> {
  try {
    const raw = await backend.getItem('beemy.liveSession');
    const v = raw ? JSON.parse(raw) : null;
    return v && typeof v.serverUrl === 'string' && typeof v.token === 'string' && typeof v.expiresAt === 'string' ? v : null;
  } catch {
    return null;
  }
}

export async function setStoredLiveSession(value: StoredLiveSession | null): Promise<void> {
  try {
    if (value) await backend.setItem('beemy.liveSession', JSON.stringify(value));
    else await backend.removeItem('beemy.liveSession');
  } catch {
    // The session still works until the app closes.
  }
}

/** A small saved value for features that keep their own data (e.g. what Beemy knows about you). */
export async function loadSetting(key: string): Promise<string | null> {
  try {
    return await backend.getItem(key);
  } catch {
    return null;
  }
}
export async function saveSetting(key: string, value: string): Promise<void> {
  try {
    await backend.setItem(key, value);
  } catch {
    // Saving is best effort; the app keeps working with what is in memory.
  }
}
