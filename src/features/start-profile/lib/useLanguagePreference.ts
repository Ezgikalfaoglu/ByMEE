import { useState } from 'react';
import { useApp, type AppLanguage } from '../app-context';

/** The language changes immediately. Keep a failed persistence request retryable. */
export function useLanguagePreference() {
  const { setLanguage } = useApp();
  const [failed, setFailed] = useState<AppLanguage | null>(null);
  async function changeLanguage(next: AppLanguage) {
    try {
      await setLanguage(next);
      setFailed(null);
    } catch {
      setFailed(next);
    }
  }
  return { changeLanguage, failed, retry: () => failed ? changeLanguage(failed) : Promise.resolve() };
}
