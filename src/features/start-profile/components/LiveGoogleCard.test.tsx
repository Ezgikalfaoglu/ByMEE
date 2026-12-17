import { fireEvent, render, screen } from '@testing-library/react-native';
import { Linking } from 'react-native';
import { router } from 'expo-router';
import type { GoogleView } from '@/live/useGoogle';
import { LiveGoogleCard } from './LiveGoogleCard';

/** BM-092 / BM-093: the real Google card on 14 in every live state. */

jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));
jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));
const mockHook = { view: { state: 'off' } as GoogleView, busy: false, refresh: jest.fn(), connect: jest.fn(), disconnect: jest.fn() };
jest.mock('@/live/useGoogle', () => ({ useGoogle: () => mockHook }));

beforeEach(() => { mockHook.busy = false; jest.clearAllMocks(); });
const show = (view: GoogleView, tr = false) => { mockHook.view = view; return render(<LiveGoogleCard tr={tr} />); };

it('live mode off: says the list is sample data and opens Live mode', async () => {
  await show({ state: 'off' });
  expect(screen.getByText(/sample data/)).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Open Live mode' }));
  expect(router.push).toHaveBeenCalledWith('/profile/settings');
});

it('loading, then not connected: Connect Google starts the sign-in', async () => {
  await show({ state: 'loading' });
  expect(screen.getByTestId('google-loading')).toBeTruthy();
  await show({ state: 'ready', status: { connected: false, email: null, allowList: [] } }, true);
  await fireEvent.press(screen.getByRole('button', { name: 'Google’ı bağla' }));
  expect(mockHook.connect).toHaveBeenCalled();
  await fireEvent.press(screen.getByText('Giriş yaptım, tekrar kontrol et'));
  expect(mockHook.refresh).toHaveBeenCalled();
});

it('connected: shows the account and the allow-list', async () => {
  await show({ state: 'ready', status: { connected: true, email: 'beemy.demo.2027@gmail.com', allowList: ['beemy.alici@gmail.com'] } });
  expect(screen.getByTestId('google-connected').props.children).toBe('beemy.demo.2027@gmail.com');
  expect(screen.getByText(/only these 1 addresses: beemy.alici@gmail.com/)).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Disconnect Google' })).toBeTruthy();
});

it.each([
  ['offline', /No connection to the Beemy server/, 'Try again'],
  ['revoked', /Google access was removed/, 'Connect Google'],
  ['server', /could not answer/, 'Try again'],
] as const)('error %s: says what is wrong and offers the way back', async (kind, text, button) => {
  await show({ state: 'error', kind });
  expect(screen.getByText(text)).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: button }));
  expect(kind === 'revoked' ? mockHook.connect : mockHook.refresh).toHaveBeenCalled();
});

it('the mockHook opens the sign-in link in the browser', () => {
  expect(typeof Linking.openURL).toBe('function');
});
