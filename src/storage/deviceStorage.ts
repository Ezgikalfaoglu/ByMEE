import AsyncStorage from '@react-native-async-storage/async-storage';
import { setStorageBackend } from './settings';

/**
 * BM-006: settings live on the phone, so the app language and "setup completed" survive a restart.
 * app/_layout.tsx calls this once, before the first render. AsyncStorage already matches StorageBackend.
 */
export function connectDeviceStorage(): void {
  setStorageBackend(AsyncStorage);
}
