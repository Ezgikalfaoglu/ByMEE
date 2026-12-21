import { fireEvent, render, screen } from '@testing-library/react-native';
import { AppProvider } from './app-context';
import { I18nProvider } from '@/i18n';
import { AuthScreen } from '@/features/start-profile/screens/AuthFlowScreen';
import { LanguageScreen } from '@/features/start-profile/screens/LanguageScreen';

jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));
jest.mock('expo-router', () => ({ useLocalSearchParams: () => ({}), router: { push: jest.fn() } }));

describe('application localization', () => {
  it('applies the selected language immediately in the language flow', async () => {
    await render(<I18nProvider initialLang="en"><AppProvider><LanguageScreen /></AppProvider></I18nProvider>);
    expect(screen.getAllByText('Which language should I speak?').length).toBeGreaterThan(0);
    await fireEvent.press(screen.getByRole('button', { name: 'Türkçe' }));
    expect(screen.getAllByText('Hangi dilde konuşayım?').length).toBeGreaterThan(0);
    expect(screen.getByText('Devam')).toBeTruthy();
  });

  it('keeps sign-up disabled until fields and consent are valid', async () => {
    await render(<I18nProvider initialLang="en"><AppProvider><AuthScreen kind="signup" /></AppProvider></I18nProvider>);
    expect(screen.getByRole('button', { name: 'Create account' }).props.accessibilityState.disabled).toBe(true);
    await fireEvent(screen.getByLabelText('Full name'), 'blur');
    await fireEvent(screen.getByLabelText('Email'), 'blur');
    await fireEvent(screen.getByLabelText('Password'), 'blur');
    expect(screen.getByText('Enter your name.')).toBeTruthy();
    expect(screen.getByText('Enter a valid email address.')).toBeTruthy();
    expect(screen.getByText('Use at least 8 characters.')).toBeTruthy();
  });

  it('shows the missing-password validation on log-in', async () => {
    await render(<I18nProvider initialLang="en"><AppProvider><AuthScreen kind="login" /></AppProvider></I18nProvider>);
    await fireEvent.changeText(screen.getByLabelText('Email'), 'person@example.com');
    await fireEvent.press(screen.getByRole('button', { name: 'Log in' }));
    expect(screen.getByText('Enter your password.')).toBeTruthy();
  });
});
