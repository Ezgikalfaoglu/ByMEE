import { useToast } from '@/components';

/** useToast() needs the app's ToastProvider; screens rendered alone (tests, previews) still work. */
export function useToastIfAvailable() {
  try {
    return useToast();
  } catch {
    return null;
  }
}
