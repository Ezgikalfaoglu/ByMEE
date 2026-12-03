import { fireEvent, render, screen } from '@testing-library/react-native';
import { AppProvider } from './app-context';
import { AuthScreen, LanguageScreen } from './screens';

jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));
jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));

describe('application localization', () => {
  it('applies the selected language immediately in the language flow', async () => {
    await render(<AppProvider><LanguageScreen /></AppProvider>);
    expect(screen.getAllByText('Which language should I speak?').length).toBeGreaterThan(0);
    await fireEvent.press(screen.getByRole('button', { name: 'Türkçe' }));
    expect(screen.getAllByText('Hangi dilde konuşayım?').length).toBeGreaterThan(0);
    expect(screen.getByText('Devam')).toBeTruthy();
  });

  it('shows field validation on sign-up without calling an unavailable backend', async () => {
    await render(<AppProvider><AuthScreen kind="signup" /></AppProvider>);
    await fireEvent.press(screen.getByRole('button', { name: 'Create account' }));
    expect(screen.getByText('Enter your name.')).toBeTruthy();
    expect(screen.getByText('Enter a valid email address.')).toBeTruthy();
    expect(screen.getByText('Use at least 8 characters.')).toBeTruthy();
  });

  it('shows the missing-password validation on log-in', async () => {
    await render(<AppProvider><AuthScreen kind="login" /></AppProvider>);
    await fireEvent.changeText(screen.getByLabelText('Email'), 'person@example.com');
    await fireEvent.press(screen.getByRole('button', { name: 'Log in' }));
    expect(screen.getByText('Enter your password.')).toBeTruthy();
  });
});
