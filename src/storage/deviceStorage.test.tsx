import AsyncStorage from '@react-native-async-storage/async-storage';
import { Text } from 'react-native';
import { act, renderRouter, waitFor } from 'expo-router/testing-library';
import { I18nProvider, useI18n } from '@/i18n';
import Index from '../../app/index';
import { connectDeviceStorage } from './deviceStorage';
import { createMemoryBackend, markSetupCompleted, setStorageBackend } from './settings';

/** Stand-ins for 01 Welcome and 09 Home: they only show which screen opened, and in which language. */
function Home() {
  const { t } = useI18n();
  return <Text>{`home:${t('tabs.home')}`}</Text>;
}
function Welcome() {
  const { lang, setLanguage } = useI18n();
  return <Text onPress={() => setLanguage('tr').then(markSetupCompleted)}>{`welcome:${lang}`}</Text>;
}

/** One start of the app: the real first-start check (app/index) decides between Welcome and Home. */
function startApp() {
  return renderRouter(
    { index: Index, onboarding: Welcome, home: Home },
    { initialUrl: '/', wrapper: ({ children }) => <I18nProvider>{children}</I18nProvider> },
  );
}

/** The user picks Türkçe and finishes setup on the first start. */
async function chooseTurkishAndFinish(app: Awaited<ReturnType<typeof startApp>>) {
  const welcome = await app.findByText('welcome:en');
  await act(async () => {
    welcome.props.onPress();
  });
}

beforeEach(async () => {
  await AsyncStorage.clear();
  setStorageBackend(createMemoryBackend());
});

describe('settings survive a restart (BM-006, AsyncStorage)', () => {
  it('TR is chosen and setup finishes; after a restart the app stays in Turkish and opens Home', async () => {
    connectDeviceStorage();
    const first = await startApp();
    await chooseTurkishAndFinish(first);
    await waitFor(async () => expect(await AsyncStorage.getItem('beemy.setupCompleted')).toBe('true'));
    expect(await AsyncStorage.getItem('beemy.appLanguage')).toBe('tr');
    first.unmount();

    // Restart: everything in memory is gone (a fresh memory backend); the root layout connects the phone storage again.
    setStorageBackend(createMemoryBackend());
    connectDeviceStorage();
    const second = await startApp();
    expect(await second.findByText('home:Ana sayfa')).toBeTruthy();
    expect(second.getPathname()).toBe('/home');
    second.unmount();
  });

  it('the root layout connects the phone storage before the first render', async () => {
    let settings!: typeof import('./settings');
    let storage!: typeof AsyncStorage;
    jest.isolateModules(() => {
      require('../../app/_layout');
      settings = require('./settings');
      const mod = require('@react-native-async-storage/async-storage');
      storage = mod.default ?? mod;
    });
    await settings.setAppLanguage('tr');
    await settings.markSetupCompleted();
    expect(await storage.getItem('beemy.appLanguage')).toBe('tr');
    expect(await storage.getItem('beemy.setupCompleted')).toBe('true');
  });
});
