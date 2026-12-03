import type { Lang } from '@/types/common';

/**
 * BM-006: small settings saved on the phone.
 * - App language (02 Language and 16 Settings change it)
 * - "Setup completed" (first start opens 01 Welcome, later starts open 09 Home)
 *
 * The storage engine is behind a small interface. No new package is added without PM approval (README),
 * so the app uses the memory backend for now: everything works, but settings are lost when the app restarts.
 * When @react-native-async-storage/async-storage is approved (Issue for Ezgi), call
 * setStorageBackend(AsyncStorage) once in app/_layout.tsx. AsyncStorage already matches this interface.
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
}
