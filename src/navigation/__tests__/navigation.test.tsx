import { screen, waitFor } from '@testing-library/react-native';
import { renderRouter } from 'expo-router/testing-library';
import { Text } from 'react-native';
import { I18nProvider } from '@/i18n';
import { createMemoryBackend, markSetupCompleted, setAppLanguage, setStorageBackend } from '@/storage/settings';
import Index from '../../../app/index';
import TabsLayout from '../../../app/(tabs)/_layout';

// Icon fonts are not loaded in Jest.
jest.mock('@expo/vector-icons/Ionicons', () => () => null);

const Placeholder = (name: string) => () => <Text>{name} screen</Text>;

/** The real root redirect and tab bar, with simple placeholder screens. */
const routes = {
  _layout: () => null,
  index: Index,
  'onboarding/index': Placeholder('Welcome'),
  '(tabs)/_layout': TabsLayout,
  '(tabs)/home/index': Placeholder('Home'),
  '(tabs)/tasks/index': Placeholder('My tasks'),
  '(tabs)/memory/index': Placeholder('Memory'),
  '(tabs)/log/index': Placeholder('Activity log'),
  '(tabs)/profile/index': Placeholder('Profile'),
};

async function renderApp(lang: 'en' | 'tr') {
  const { _layout, ...files } = routes;
  return renderRouter(files, {
    initialUrl: '/',
    wrapper: ({ children }: { children: React.ReactNode }) => (
      <I18nProvider initialLang={lang}>{children}</I18nProvider>
    ),
  });
}

beforeEach(() => {
  setStorageBackend(createMemoryBackend());
});

describe('Navigation shell (BM-006)', () => {
  it('Given first start, when the app opens, then 01 Welcome shows', async () => {
    await renderApp('en');
    await waitFor(() => expect(screen.getByText('Welcome screen')).toBeTruthy());
  });

  it('Given setup is completed, when the app opens, then 09 Home shows', async () => {
    await markSetupCompleted();
    await renderApp('en');
    await waitFor(() => expect(screen.getByText('Home screen')).toBeTruthy());
  });

  it('Given the app is in English, when the tabs show, then the tab labels are in English', async () => {
    await markSetupCompleted();
    await renderApp('en');
    await waitFor(() => expect(screen.getByText('Home screen')).toBeTruthy());
    for (const label of ['Home', 'Tasks', 'Memory']) {
      expect(screen.getAllByText(label).length).toBeGreaterThan(0);
    }
    // v5.4: Log and Profile are no longer tabs (their content lives on the Tasks cards and in Memory).
    for (const label of ['Log', 'Profile']) expect(screen.queryByText(label)).toBeNull();
  });

  it('Given the app is in Turkish, when the tabs show, then the tab labels are in Turkish', async () => {
    await markSetupCompleted();
    await setAppLanguage('tr');
    await renderApp('tr');
    await waitFor(() => expect(screen.getByText('Home screen')).toBeTruthy());
    for (const label of ['Ana sayfa', 'Görevler', 'Hafıza']) {
      expect(screen.getAllByText(label).length).toBeGreaterThan(0);
    }
    for (const label of ['Kayıtlar', 'Profil']) expect(screen.queryByText(label)).toBeNull();
  });
});
