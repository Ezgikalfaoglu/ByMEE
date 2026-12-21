import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { I18nProvider } from '@/i18n';
import { createMemoryBackend, setStorageBackend } from '@/storage/settings';
import { AppProvider } from '../app-context';
import { clearPendingVerificationEmail, setPendingVerificationEmail } from '../auth/auth-flow-state';
import { AuthScreen } from './AuthFlowScreen';
import { decisionKeyboardValue } from './DecisionTwinScreen';
import { LanguageScreen } from './LanguageScreen';
import { WelcomeScreen } from './WelcomeScreen';

jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));
jest.mock('expo-router', () => ({ useLocalSearchParams: () => ({}), router: { push: jest.fn(), back: jest.fn() } }));

function App({ children }: { children: React.ReactNode }) {
  return <I18nProvider><AppProvider>{children}</AppProvider></I18nProvider>;
}

beforeEach(() => setStorageBackend(createMemoryBackend()));
afterEach(() => { clearPendingVerificationEmail(); setStorageBackend(createMemoryBackend()); });

it('announces the selected language and restores it after remount', async () => {
  const app = await render(<App><LanguageScreen /></App>);
  expect(screen.getByRole('button', { name: 'English' }).props.accessibilityState.selected).toBe(true);
  await fireEvent.press(screen.getByRole('button', { name: 'Türkçe' }));
  expect(screen.getByRole('button', { name: 'Türkçe' }).props.accessibilityState.selected).toBe(true);
  await app.unmount();
  await render(<App><WelcomeScreen /></App>);
  await waitFor(() => expect(screen.getByRole('button', { name: 'Uygulama dilini seç' })).toBeTruthy());
});

it.each([
  ['en', 'Back', 'Show password', 'Hide password'],
  ['tr', 'Geri', 'Şifreyi göster', 'Şifreyi gizle'],
] as const)('labels navigation and password visibility in %s', async (lang, back, show, hide) => {
  await render(<I18nProvider initialLang={lang}><AppProvider><AuthScreen kind="signup" /></AppProvider></I18nProvider>);
  expect(screen.getByRole('button', { name: back })).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: show }));
  expect(screen.getByRole('button', { name: hide })).toBeTruthy();
});

it('announces verification errors in a live region', async () => {
  setPendingVerificationEmail('accessibility@example.test');
  await render(<App><AuthScreen kind="verify" /></App>);
  await fireEvent.press(screen.getByRole('button', { name: 'Verify' }));
  const error = await screen.findByText('Enter the 6-digit code.');
  expect(error.parent?.props.accessibilityLiveRegion).toBe('polite');
});

it('supports slider keyboard adjustments and respects bounds', () => {
  expect(decisionKeyboardValue('ArrowRight', 35)).toBe(40);
  expect(decisionKeyboardValue('ArrowDown', 35)).toBe(30);
  expect(decisionKeyboardValue('ArrowLeft', 0)).toBe(0);
  expect(decisionKeyboardValue('ArrowUp', 100)).toBe(100);
  expect(decisionKeyboardValue('Home', 35)).toBe(0);
  expect(decisionKeyboardValue('End', 35)).toBe(100);
  expect(decisionKeyboardValue('Tab', 35)).toBeUndefined();
});
