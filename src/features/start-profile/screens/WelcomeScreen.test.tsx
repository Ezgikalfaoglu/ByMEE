import { fireEvent, render, screen } from '@testing-library/react-native';
import { I18nProvider } from '@/i18n';
import { AppProvider } from '../app-context';
import { WelcomeScreen, welcomeSlideForGesture } from './WelcomeScreen';

jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));

it('paginates horizontal swipes, clamps boundaries and leaves vertical scroll alone', () => {
  expect(welcomeSlideForGesture(0, -80, 5)).toBe(1);
  expect(welcomeSlideForGesture(1, -80, 5)).toBe(2);
  expect(welcomeSlideForGesture(2, -80, 5)).toBe(2);
  expect(welcomeSlideForGesture(1, 80, 5)).toBe(0);
  expect(welcomeSlideForGesture(0, 80, 5)).toBe(0);
  expect(welcomeSlideForGesture(1, -20, 80)).toBe(1);
});

it('handles consecutive touch swipes in both directions', async () => {
  await render(<I18nProvider initialLang="en"><AppProvider><WelcomeScreen /></AppProvider></I18nProvider>);
  const swipe = async (from: number, to: number) => {
    const title = screen.getByText(/^(Hand it off\.|The result comes first\.|Edit it if you like\.)/);
    await fireEvent(title, 'touchStart', { nativeEvent: { changedTouches: [{ pageX: from, pageY: 200 }] } });
    await fireEvent(title, 'touchEnd', { nativeEvent: { changedTouches: [{ pageX: to, pageY: 200 }] } });
  };
  await swipe(300, 60);
  expect(screen.getByText('The result comes first.')).toBeTruthy();
  await swipe(300, 60);
  expect(screen.getByText('Edit it if you like.')).toBeTruthy();
  await swipe(60, 300);
  expect(screen.getByText('The result comes first.')).toBeTruthy();
  await swipe(60, 300);
  expect(screen.getByText(/Hand it off/)).toBeTruthy();
});
