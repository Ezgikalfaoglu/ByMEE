import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ToastProvider } from '@/components';
import { I18nProvider } from '@/i18n';
import { AppProvider } from '@/features/start-profile/app-context';
import { createMemoryBackend, getStoredProfile, setStorageBackend } from '@/storage/settings';
import { addCard, cardNumberOk, expiryOk, readAccount, resetAccount } from '../data/account';
import { AccountScreen } from './AccountScreen';

jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));
jest.mock('expo-router', () => ({ router: { push: jest.fn(), replace: jest.fn(), dismissAll: jest.fn() } }));

const wrap = (ui: React.ReactElement) => (
  <SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } }}>
    <I18nProvider initialLang="tr"><AppProvider><ToastProvider>{ui}</ToastProvider></AppProvider></I18nProvider>
  </SafeAreaProvider>
);

beforeEach(() => {
  setStorageBackend(createMemoryBackend());
  resetAccount();
});

it('v5.5 · a card keeps only its last four digits, and a wrong number is refused', () => {
  expect(cardNumberOk('4111 1111 1111 1111')).toBe(true);
  expect(cardNumberOk('4111 1111 1111 1112')).toBe(false);
  expect(expiryOk('01/20')).toBe(false);
  expect(addCard('4111 1111 1111 1112', '12/30')).toBeNull();
  const c = addCard('5555 5555 5555 4444', '12/30');
  expect(c).toEqual(expect.objectContaining({ brand: 'mastercard', last4: '4444', exp: '12/30' }));
  expect(JSON.stringify(readAccount())).not.toContain('5555 5555');
});

it('v5.5 · Profile: change the email, switch a notification; no cards or password (audit 22 Dec)', async () => {
  await render(wrap(<AccountScreen />));
  expect(screen.queryByText('Kartlarım')).toBeNull();
  expect(screen.queryByTestId('account-card-4417')).toBeNull();
  expect(screen.queryByTestId('account-password')).toBeNull();

  await fireEvent.press(screen.getByTestId('account-email'));
  await act(async () => { fireEvent.changeText(screen.getByTestId('account-input-a'), 'elif@yeni.com'); });
  await act(async () => { fireEvent.press(screen.getByTestId('account-save')); });
  expect(screen.getAllByText('elif@yeni.com').length).toBe(2); // header and the email row
  expect((await getStoredProfile())?.email).toBe('elif@yeni.com');

  await act(async () => { fireEvent(screen.getByTestId('account-notify-morning'), 'valueChange', false); });
  expect(readAccount().notify.morning).toBe(false);
});

it('reaches live mode and voice and connected accounts; the research runs open only by a long press on the face', async () => {
  const { router } = jest.requireMock('expo-router') as { router: { push: jest.Mock } };
  await render(wrap(<AccountScreen />));
  await fireEvent.press(await screen.findByTestId('account-more-settings'));
  expect(router.push).toHaveBeenCalledWith('/profile/settings');
  await fireEvent.press(screen.getByTestId('account-more-sources'));
  expect(router.push).toHaveBeenCalledWith('/profile/sources');
  expect(screen.queryByTestId('account-more-research')).toBeNull();
  await fireEvent(screen.getByTestId('account-research'), 'longPress');
  expect(router.push).toHaveBeenCalledWith('/research');
});
