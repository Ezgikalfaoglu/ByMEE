import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import { router } from 'expo-router';
import { AppProvider } from '../app-context';
import { I18nProvider } from '@/i18n';
import { setPendingVerificationEmail, getPendingVerificationEmail, clearPendingVerificationEmail, decrementResendCountdown } from '../auth/auth-flow-state';
import { authService } from '../auth/auth-service';
import { AuthScreen } from './AuthFlowScreen';
import { PermissionsAndDataSourcesScreen } from './PermissionsAndDataSourcesScreen';
import { VoiceIntroductionScreen } from './VoiceIntroductionScreen';
import { WelcomeScreen } from './WelcomeScreen';

jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));
jest.mock('expo-router', () => ({ useLocalSearchParams: () => ({}), router: { push: jest.fn(), back: jest.fn(), canGoBack: () => true, replace: jest.fn() } }));
jest.mock('@/components', () => {
  const actual = jest.requireActual('@/components');
  return { ...actual, useToast: () => jest.fn() };
});

async function renderScreen(node: React.ReactNode, lang: 'en' | 'tr' = 'en') {
  return await render(<I18nProvider initialLang={lang}><AppProvider>{node}</AppProvider></I18nProvider>);
}

describe('Sprint 3 authentication screens', () => {
  beforeEach(() => { jest.restoreAllMocks(); jest.clearAllMocks(); clearPendingVerificationEmail(); jest.useRealTimers(); });
  afterEach(() => { jest.useRealTimers(); });

  it('a direct verification visit asks for the email and keeps Verify off until email and code are there', async () => {
    await renderScreen(<AuthScreen kind="verify" />);
    expect(screen.getByText('Simulation code: 123456')).toBeTruthy();
    expect(screen.getByPlaceholderText('name@example.com')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Verify' }).props.accessibilityState.disabled).toBe(true);
    expect(screen.queryByRole('button', { name: /Resend code/ })).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Back to sign up' }));
    expect(router.push).toHaveBeenLastCalledWith('/auth/sign-up');
  });

  it('Welcome copy, language control and links match Figma and navigate to the correct routes', async () => {
    await renderScreen(<WelcomeScreen />);
    expect(screen.getByText('Hand it off.\nBeemy gets it done.')).toBeTruthy();
    expect(screen.getByText('Say what you need. I plan it, ask before I act and finish the job.')).toBeTruthy();
    expect(screen.queryByLabelText('Beemy welcome')).toBeNull();
    expect(screen.root?.queryAll((node) => node.props.source != null && node.props.accessible === false).length).toBeGreaterThan(0);
    expect(screen.getByRole('button', { name: 'Intro page 1 of 3' }).props.accessibilityState.selected).toBe(true);
    await fireEvent.press(screen.getByRole('button', { name: 'Intro page 2 of 3' }));
    expect(screen.getByText('I plan it.')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Intro page 1 of 3' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Get started' }));
    expect(router.push).toHaveBeenLastCalledWith('/onboarding/language');
    await fireEvent.press(screen.getByRole('button', { name: 'I already have an account' }));
    expect(router.push).toHaveBeenLastCalledWith('/auth/log-in');
    await fireEvent.press(screen.getByRole('button', { name: 'Choose app language' }));
    expect(router.push).toHaveBeenLastCalledWith('/onboarding/language');
  });

  it('Welcome Turkish copy and login link are localized', async () => {
    await renderScreen(<WelcomeScreen />, 'tr');
    expect(screen.getByText('Bana bırakın.\nBeemy halleder.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Zaten hesabım var' })).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Zaten hesabım var' }));
    expect(router.push).toHaveBeenLastCalledWith('/auth/log-in');
  });

  it('ignores repeated provider taps while the first request is pending', async () => {
    let complete!: (value: { ok: true }) => void;
    const pending = new Promise<{ ok: true }>((resolve) => { complete = resolve; });
    const provider = jest.spyOn(authService, 'signInWithProvider').mockReturnValue(pending);
    await renderScreen(<AuthScreen kind="login" />);
    const button = screen.getByRole('button', { name: 'Continue with Google' });
    await fireEvent.press(button);
    await fireEvent.press(button);
    expect(provider).toHaveBeenCalledTimes(1);
    await act(async () => { complete({ ok: true }); await pending; });
    await waitFor(() => expect(router.push).toHaveBeenCalledTimes(1));
  });

  it('Sign up disables submission until valid fields and consent, then reports unavailable without fake success', async () => {
    jest.spyOn(authService, 'signUp').mockResolvedValue({ ok: false, reason: 'unavailable' });
    await renderScreen(<AuthScreen kind="signup" />);
    const submit = screen.getByRole('button', { name: 'Create account' });
    expect(submit.props.accessibilityState.disabled).toBe(true);
    await fireEvent.changeText(screen.getByLabelText('Full name'), '');
    await fireEvent(screen.getByLabelText('Full name'), 'blur');
    await fireEvent.changeText(screen.getByLabelText('Email'), 'not-an-email');
    await fireEvent(screen.getByLabelText('Email'), 'blur');
    await fireEvent.changeText(screen.getByLabelText('Password'), 'short');
    await fireEvent(screen.getByLabelText('Password'), 'blur');
    expect(screen.getByText('Enter your name.')).toBeTruthy();
    expect(screen.getByText('Enter a valid email address.')).toBeTruthy();
    expect(screen.getByText('Use at least 8 characters.')).toBeTruthy();
    await fireEvent.changeText(screen.getByLabelText('Full name'), 'Elif Yılmaz');
    await fireEvent.changeText(screen.getByLabelText('Email'), 'elif@example.test');
    await fireEvent.changeText(screen.getByLabelText('Password'), 'password123');
    expect(screen.getByText('Please accept the Terms and Privacy Policy.')).toBeTruthy();
    await fireEvent.press(screen.getByRole('checkbox', { name: 'I agree to the Terms and Privacy Policy' }));
    expect(screen.getByRole('button', { name: 'Create account' }).props.accessibilityState.disabled).toBe(false);
    await fireEvent.press(screen.getByRole('button', { name: 'Create account' }));
    expect(await screen.findByText('This service is not configured yet. Your information was not submitted.')).toBeTruthy();
    expect(router.push).not.toHaveBeenCalled();
  });

  it('Sign up passes the email to Verify only after the service confirms success', async () => {
    jest.spyOn(authService, 'signUp').mockResolvedValue({ ok: true });
    await renderScreen(<AuthScreen kind="signup" />);
    await fireEvent.changeText(screen.getByLabelText('Full name'), 'Elif Yılmaz');
    await fireEvent.changeText(screen.getByLabelText('Email'), 'elif@example.test');
    await fireEvent.changeText(screen.getByLabelText('Password'), 'password123');
    await fireEvent.press(screen.getByRole('checkbox', { name: 'I agree to the Terms and Privacy Policy' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Create account' }));
    expect(router.push).toHaveBeenLastCalledWith('/auth/verify');
    expect(getPendingVerificationEmail()).toBe('elif@example.test');
  });

  it('completes the simulated Sign up → Verify → Permissions → Home flow', async () => {
    const signUpScreen = await renderScreen(<AuthScreen kind="signup" />);
    await fireEvent.changeText(screen.getByLabelText('Full name'), 'Elif Yılmaz');
    await fireEvent.changeText(screen.getByLabelText('Email'), 'elif@example.test');
    await fireEvent.changeText(screen.getByLabelText('Password'), 'password123');
    await fireEvent.press(screen.getByRole('checkbox', { name: 'I agree to the Terms and Privacy Policy' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Create account' }));
    expect(router.push).toHaveBeenLastCalledWith('/auth/verify');
    expect(getPendingVerificationEmail()).toBe('elif@example.test');
    await signUpScreen.rerender(<I18nProvider initialLang="en"><AppProvider><AuthScreen kind="verify" /></AppProvider></I18nProvider>);
    expect(await screen.findByText('Simulation code: 123456')).toBeTruthy();
    await fireEvent.changeText(screen.getByLabelText('Verification code'), '123456');
    expect(screen.getByLabelText('Verification code').props.value).toBe('123456');
    await fireEvent.press(screen.getByRole('button', { name: 'Verify' }));
    await waitFor(() => expect(router.push).toHaveBeenLastCalledWith('/onboarding/permissions'));
    expect(getPendingVerificationEmail()).toBe('');

    await signUpScreen.rerender(<I18nProvider initialLang="en"><AppProvider><PermissionsAndDataSourcesScreen /></AppProvider></I18nProvider>);
    await fireEvent.press(screen.getByRole('button', { name: 'Continue' }));
    expect(router.push).toHaveBeenLastCalledWith('/onboarding/about-you');
    await signUpScreen.rerender(<I18nProvider initialLang="en"><AppProvider><VoiceIntroductionScreen /></AppProvider></I18nProvider>);
    await fireEvent.press(screen.getByRole('button', { name: 'Skip' }));
    await waitFor(() => expect(router.push).toHaveBeenLastCalledWith('/home'));
  });

  it('shows the simulation badge in English on all four auth forms', async () => {
    const rendered = await renderScreen(<AuthScreen kind="signup" />);
    for (const kind of ['signup', 'verify', 'login', 'forgot'] as const) {
      if (kind !== 'signup') await rendered.rerender(<I18nProvider initialLang="en"><AppProvider><AuthScreen kind={kind} /></AppProvider></I18nProvider>);
      expect(await screen.findByText(/Simulation · synthetic data/)).toBeTruthy();
    }
  });

  it('shows the simulation badge in Turkish on all four auth forms', async () => {
    const rendered = await renderScreen(<AuthScreen kind="signup" />, 'tr');
    for (const kind of ['signup', 'verify', 'login', 'forgot'] as const) {
      if (kind !== 'signup') await rendered.rerender(<I18nProvider initialLang="tr"><AppProvider><AuthScreen kind={kind} /></AppProvider></I18nProvider>);
      expect(await screen.findByText(/Simülasyon · sentetik veri/)).toBeTruthy();
    }
  });

  it('lets Turkish log-in heading and helper wrap without a fixed maximum width', async () => {
    await renderScreen(<AuthScreen kind="login" />, 'tr');
    for (const text of ['Tekrar hoş geldiniz.', 'Kaldığımız yerden devam edelim.']) {
      const style = StyleSheet.flatten(screen.getByText(text).props.style);
      expect(style.flexShrink).toBe(1);
      expect(style.maxWidth).toBeUndefined();
    }
  });

  it('Verify shows the submitted email without another email field and handles a rejected code', async () => {
    setPendingVerificationEmail('elif@example.test');
    jest.spyOn(authService, 'verifyCode').mockResolvedValue({ ok: false, reason: 'rejected' });
    await renderScreen(<AuthScreen kind="verify" />);
    expect(screen.getByText('Simulation code: 123456')).toBeTruthy();
    expect(screen.queryByLabelText('Email')).toBeNull();
    const code = screen.getByLabelText('Verification code');
    await fireEvent.changeText(code, '123456');
    await fireEvent.press(screen.getByRole('button', { name: 'Verify' }));
    expect(screen.getByText('Incorrect code. Try again.')).toBeTruthy();
    await waitFor(() => expect(screen.getByLabelText('Verification code').props.value).toBe(''));
    expect(router.push).not.toHaveBeenCalled();
  });

  it('Verify unavailable response stays on Verify and shows a localized service error', async () => {
    setPendingVerificationEmail('elif@example.test');
    jest.spyOn(authService, 'verifyCode').mockResolvedValue({ ok: false, reason: 'unavailable' });
    await renderScreen(<AuthScreen kind="verify" />, 'tr');
    await fireEvent.changeText(screen.getByLabelText('Doğrulama kodu'), '123456');
    await fireEvent.press(screen.getByRole('button', { name: 'Doğrula' }));
    expect(await screen.findByText('Bu servis henüz yapılandırılmadı. Bilgileriniz gönderilmedi.')).toBeTruthy();
    expect(router.push).not.toHaveBeenCalled();
  });

  it('Verify exposes a full-size editable input and accepts pasted or corrected digits', async () => {
    setPendingVerificationEmail('paste@example.test');
    await renderScreen(<AuthScreen kind="verify" />);
    const input = screen.getByLabelText('Verification code');
    const style = StyleSheet.flatten(input.props.style);
    expect(style).toMatchObject({ position: 'absolute', top: 0, bottom: 0, left: 0, right: 0 });
    expect(style.opacity).toBeUndefined();
    expect(input.props.keyboardType).toBe('number-pad');
    await fireEvent(input, 'focus');
    await fireEvent.changeText(input, '12a3456');
    expect(screen.getByLabelText('Verification code').props.value).toBe('123456');
    await fireEvent.changeText(input, '12345');
    await fireEvent.changeText(input, '123456');
    expect(screen.getByLabelText('Verification code').props.value).toBe('123456');
  });

  it('Verify starts with a disabled resend link while the countdown is running', async () => {
    setPendingVerificationEmail('countdown@example.test');
    await renderScreen(<AuthScreen kind="verify" />);
    expect(screen.getByText('Resend code · 0:42')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Resend code · 0:42' }).props.accessibilityState.disabled).toBe(true);
  });

  it('Verify enables resend at zero and reports unavailable without claiming a new code was sent', async () => {
    setPendingVerificationEmail('resend@example.test');
    let intervalCallback: (() => void) | undefined;
    jest.spyOn(authService, 'resendCode').mockResolvedValue({ ok: false, reason: 'unavailable' });
    const intervalSpy = jest.spyOn(globalThis, 'setInterval').mockImplementation((callback: TimerHandler) => {
      if (typeof callback === 'function') intervalCallback = callback as () => void;
      return 1 as unknown as ReturnType<typeof setInterval>;
    });
    await renderScreen(<AuthScreen kind="verify" />);
    expect(intervalSpy).toHaveBeenCalled();
    expect(intervalCallback).toBeDefined();
    await act(async () => {
      for (let second = 0; second < 42; second += 1) intervalCallback?.();
      await Promise.resolve();
    });
    const resend = screen.getByRole('button', { name: 'Resend code' });
    expect(resend.props.accessibilityState.disabled).toBe(false);
    await fireEvent.press(resend);
    expect(await screen.findByText('A new code could not be created. Return to sign up and try again.')).toBeTruthy();
    expect(screen.queryByText(/code sent/i)).toBeNull();
  });

  it('Verify countdown reaches zero and stays there', () => {
    expect(decrementResendCountdown(42)).toBe(41);
    expect(decrementResendCountdown(1)).toBe(0);
    expect(decrementResendCountdown(0)).toBe(0);
  });

  it('Log in shows rejected credentials and includes Google without claiming a session', async () => {
    jest.spyOn(authService, 'logIn').mockResolvedValue({ ok: false, reason: 'rejected' });
    jest.spyOn(authService, 'signInWithProvider').mockResolvedValue({ ok: false, reason: 'unavailable' });
    await renderScreen(<AuthScreen kind="login" />);
    expect(screen.getByRole('button', { name: 'Continue with Google' })).toBeTruthy();
    await fireEvent.changeText(screen.getByLabelText('Email'), 'elif@example.test');
    await fireEvent.changeText(screen.getByLabelText('Password'), 'bad-password');
    await fireEvent.press(screen.getByRole('button', { name: 'Log in' }));
    expect(await screen.findByText('Email or password is incorrect.')).toBeTruthy();
    expect(router.push).not.toHaveBeenCalledWith('/home');
    await fireEvent.press(screen.getByRole('button', { name: 'Continue with Google' }));
    expect(await screen.findByText('Google sign-in is not configured yet. No account was created.')).toBeTruthy();
  });

  it('Log in validates blank and malformed credentials before calling the service', async () => {
    const logIn = jest.spyOn(authService, 'logIn');
    await renderScreen(<AuthScreen kind="login" />);
    await fireEvent.press(screen.getByRole('button', { name: 'Log in' }));
    expect(screen.getByText('Enter a valid email address.')).toBeTruthy();
    expect(screen.getByText('Enter your password.')).toBeTruthy();
    await fireEvent.changeText(screen.getByLabelText('Email'), 'bad-email');
    await fireEvent.changeText(screen.getByLabelText('Password'), 'anything');
    await fireEvent.press(screen.getByRole('button', { name: 'Log in' }));
    expect(screen.getByText('Enter a valid email address.')).toBeTruthy();
    expect(logIn).not.toHaveBeenCalled();
  });

  it('Forgot password validates email and does not claim a reset was sent when unconfigured', async () => {
    const requestReset = jest.spyOn(authService, 'requestPasswordReset').mockResolvedValue({ ok: false, reason: 'unavailable' });
    await renderScreen(<AuthScreen kind="forgot" />, 'tr');
    await fireEvent.press(screen.getByRole('button', { name: 'Yenileme bağlantısı gönder' }));
    expect(await screen.findByText('Geçerli bir e-posta girin.')).toBeTruthy();
    expect(requestReset).not.toHaveBeenCalled();
    await fireEvent.changeText(screen.getByLabelText('E-posta'), 'elif@example.test');
    await fireEvent.press(screen.getByRole('button', { name: 'Yenileme bağlantısı gönder' }));
    expect(requestReset).toHaveBeenCalledWith({ email: 'elif@example.test' });
    expect(await screen.findByText('Bu servis henüz yapılandırılmadı. Bilgileriniz gönderilmedi.')).toBeTruthy();
    expect(screen.queryByText('Bu e-posta için hesap varsa yenileme bağlantısı gönderildi.')).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Girişe dön' }));
    expect(router.push).toHaveBeenLastCalledWith('/auth/log-in');
  });
});
