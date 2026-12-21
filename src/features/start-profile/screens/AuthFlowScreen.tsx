import { Ionicons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Platform, Pressable, Switch, TextInput, View, useWindowDimensions } from 'react-native';
import { StateView, Tag, useToast } from '@/components';
import { useI18n } from '@/i18n';
import { markSetupCompleted, setStoredProfile } from '@/storage/settings';
import { useApp } from '../app-context';
import { clearPendingVerificationEmail, decrementResendCountdown, getPendingVerificationEmail, loadPendingVerificationEmail, setPendingVerificationEmail } from '../auth/auth-flow-state';
import { authService, SIMULATED_VERIFICATION_CODE, simulatedAuthService } from '../auth/auth-service';
import { finishSocialSignIn, signInErrorText } from '../auth/socialSignIn';
import { emailIsValid, validateCode, validateCredentials, validateSignUp, type FormErrors } from '../auth/validation';
import { BackTitle, C, Field, go, Label, Mascot, Page, Primary, Social, styles, TextLink, translateErrors, type AuthKind, type MascotMood } from '../components/ScreenParts';

export function AuthScreen({ kind }: { kind: AuthKind }) {
  const { width } = useWindowDimensions();
  const { language } = useApp(); const { t } = useI18n(); const tr = language === 'tr'; const [resetSent, setResetSent] = useState(false);
  const title = kind === 'signup' ? (tr ? 'Kaydol' : 'Sign up') : kind === 'login' ? (tr ? 'Giriş yap' : 'Log in') : kind === 'verify' ? (tr ? 'Doğrula' : 'Verify') : (tr ? 'Şifreyi yenile' : 'Reset password');
  const [name, setName] = useState(''); const [email, setEmail] = useState(kind === 'verify' ? getPendingVerificationEmail() : ''); const [password, setPassword] = useState(''); const [code, setCode] = useState(''); const [showPassword, setShowPassword] = useState(false); const [terms, setTerms] = useState(false); const [busy, setBusy] = useState(false); const [unavailable, setUnavailable] = useState(false); const [unavailableMessage, setUnavailableMessage] = useState(''); const [retryableError, setRetryableError] = useState(true); const [socialError, setSocialError] = useState(''); const [errors, setErrors] = useState<FormErrors>({}); const [resendSeconds, setResendSeconds] = useState(42);
  const submitting = useRef(false);
  const [codeFocused, setCodeFocused] = useState(false);
  const [resending, setResending] = useState(false);
  const resendLock = useRef(false);
  const [resendNotice, setResendNotice] = useState('');
  const [verificationEmail, setVerificationEmail] = useState(getPendingVerificationEmail());
  useEffect(() => {
    if (kind !== 'verify' || verificationEmail) return;
    let live = true;
    // After an app reload the pending email comes back from the device.
    void loadPendingVerificationEmail().then((saved) => {
      if (!live || !saved) return;
      setVerificationEmail(saved);
      setEmail((current) => current || saved);
    });
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kind]);
  // 22 Dec: back from Google or Apple. The server sent a one-time ticket (or a short reason) in the address.
  const params = useLocalSearchParams<{ beemy_ticket?: string; beemy_signin_error?: string }>();
  const returned = useRef(false);
  useEffect(() => {
    if (kind !== 'login' || returned.current) return;
    const ticket = typeof params.beemy_ticket === 'string' ? params.beemy_ticket : '';
    const problem = typeof params.beemy_signin_error === 'string' ? params.beemy_signin_error : '';
    if (!ticket && !problem) return;
    returned.current = true;
    void (async () => {
      if (problem) { setSocialError(signInErrorText(problem, tr)); return; }
      setBusy(true);
      const who = await finishSocialSignIn(ticket);
      setBusy(false);
      if (who) await finishLogin(true);
      else setSocialError(signInErrorText('failed', tr));
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kind, params.beemy_ticket, params.beemy_signin_error]);
  const setFieldError = (field: string, message: string) => {
    const nextMessage = message ? translateErrors({ [field]: message }, tr, kind)[field] : '';
    setErrors(previous => { const next = { ...previous }; if (nextMessage) next[field] = nextMessage; else delete next[field]; return next; });
  };
  const validSignUpFields = Boolean(name.trim() && emailIsValid(email) && password.length >= 8);
  const termsError = errors.terms || (validSignUpFields && !terms ? translateErrors({ terms: 'Please accept the Terms and Privacy Policy.' }, tr, kind).terms : '');
  useEffect(() => {
    if (kind !== 'verify') return;
    const timer = setInterval(() => setResendSeconds(decrementResendCountdown), 1000);
    return () => clearInterval(timer);
  }, [kind]);
  const finishLogin = async (viaProvider = false) => {
    try { await markSetupCompleted(); go('/home'); }
    catch {
      if (viaProvider) {
        setSocialError(tr ? 'Kurulum bu cihaza kaydedilemedi. Tekrar giriş yapın.' : 'Setup could not be saved on this device. Please sign in again.');
        return;
      }
      setRetryableError(true);
      setUnavailableMessage(tr ? 'Kurulum bu cihaza kaydedilemedi.' : 'Setup could not be saved on this device.');
      setUnavailable(true);
    }
  };
  const submit = async () => {
    if (submitting.current) return;
    const validation = kind === 'signup' ? { ...validateSignUp(name, email, password, password), ...(!terms ? { terms: 'Please accept the Terms and Privacy Policy.' } : {}) } : kind === 'login' ? validateCredentials(email, password) : kind === 'verify' ? { ...(emailIsValid(email) ? {} : { email: 'Enter a valid email address.' }), ...validateCode(code) } : emailIsValid(email) ? {} : { email: 'Enter a valid email address.' };
    setErrors(translateErrors(validation, tr, kind)); setUnavailable(false); setUnavailableMessage(''); setRetryableError(true); setResetSent(false); if (Object.keys(validation).length) return;
    submitting.current = true;
    setBusy(true);
    try {
      let result;
      try {
        result = kind === 'signup' ? await authService.signUp({ name: name.trim(), email: email.trim(), password }) : kind === 'login' ? await authService.logIn({ email: email.trim(), password }) : kind === 'verify' ? await authService.verifyCode({ email: email.trim(), code }) : await authService.requestPasswordReset({ email: email.trim() });
      } catch {
        result = { ok: false as const, reason: 'unavailable' as const };
      }
      if (!result.ok) {
        if (result.reason === 'rejected') {
          if (kind === 'verify') { setErrors({ code: tr ? 'Kod hatalı. Tekrar deneyin.' : 'Incorrect code. Try again.' }); setCode(''); }
          else if (kind === 'login') setErrors({ password: tr ? 'E-posta veya şifre hatalı.' : 'Email or password is incorrect.' });
          else if (kind === 'signup') setErrors({ email: tr ? 'Bu e-posta adresiyle kayıt yapılamadı.' : 'This email could not be used to create an account.' });
          else { setUnavailable(true); setUnavailableMessage(tr ? 'İstek işlenemedi. Lütfen tekrar deneyin.' : 'The request could not be processed. Please try again.'); }
        }
        else { setUnavailable(true); setUnavailableMessage(tr ? 'Bu servis henüz yapılandırılmadı. Bilgileriniz gönderilmedi.' : 'This service is not configured yet. Your information was not submitted.'); }
        return;
      }
      // Sign up → 04 Verify code → 07 Permissions → 08 Voice introduction → 09 Home (Figma "Step x of 4").
      if (kind === 'signup') { setPendingVerificationEmail(email); void setStoredProfile({ name, email }).catch(() => undefined); go('/auth/verify'); }
      else if (kind === 'verify') { clearPendingVerificationEmail(); go('/onboarding/permissions'); }
      else if (kind === 'login') {
        // A returning user skips onboarding from now on (BM-006 first-start check).
        await finishLogin();
      } else {
        // Forgot password: confirm on the screen; "Back to log in" stays below.
        setResetSent(true);
      }
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  };
  const signInWithProvider = async (provider: 'google' | 'apple') => {
    if (submitting.current) return;
    submitting.current = true;
    setBusy(true);
    try {
      setSocialError('');
      let result;
      try { result = await authService.signInWithProvider(provider); }
      catch { result = { ok: false as const, reason: 'unavailable' as const }; }
      if (result.ok) {
        if (kind === 'signup') go('/onboarding/permissions');
        else { await finishLogin(true); }
        return;
      }
      // The provider's page is opening; the person comes back to 05 Log in with a ticket.
      if (result.reason === 'redirecting') return;
      const providerName = provider === 'google' ? 'Google' : 'Apple';
      setSocialError(result.reason === 'not_set_up'
        ? (tr ? `${providerName} ile giriş sunucuda henüz ayarlanmadı. Hesabınız oluşturulmadı.` : `${providerName} sign-in is not set up on the server yet. No account was created.`)
        : tr
        ? `${providerName} ile giriş henüz yapılandırılmadı. Hesabınız oluşturulmadı.`
        : `${providerName} sign-in is not configured yet. No account was created.`);
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  };
  const resendCode = async () => {
    if (resendLock.current || resendSeconds > 0) return;
    resendLock.current = true;
    setResending(true);
    setResendNotice('');
    setUnavailable(false);
    let resendSucceeded = false;
    try {
      const result = await authService.resendCode({ email: verificationEmail });
      if (result.ok) {
        resendSucceeded = true;
        setResendSeconds(42);
        setResendNotice(tr ? 'Simülasyon kodu 123456. Gerçek e-posta gönderilmedi.' : 'Simulation code is 123456. No real email was sent.');
      } else {
        setUnavailableMessage(tr ? 'Yeni kod oluşturulamadı. Kayda dönüp tekrar deneyin.' : 'A new code could not be created. Return to sign up and try again.');
      }
    } catch {
      setUnavailableMessage(tr ? 'Yeni kod oluşturulamadı.' : 'A new code could not be created.');
    } finally {
      resendLock.current = false;
      setResending(false);
      if (!resendSucceeded) { setRetryableError(false); setUnavailable(true); }
    }
  };
  const headerTitle = kind === 'signup' ? (tr ? 'Hesabınızı oluşturun' : 'Create your account') : kind === 'login' ? (tr ? 'Tekrar hoş geldiniz.' : 'Welcome back.') : kind === 'verify' ? (tr ? 'E-postanızı kontrol edin' : 'Check your email') : (tr ? 'Şifrenizi mi unuttunuz?' : 'Forgot your password?');
  const helper = kind === 'signup' ? (tr ? 'Bir dakika sürer. Sırada sesli tanıtım var.' : 'Takes a minute. Voice comes next.') : kind === 'login' ? (tr ? 'Kaldığımız yerden devam edelim.' : "Let's pick up where we left off.") : kind === 'verify' ? authService === simulatedAuthService ? (tr ? `Simülasyon kodu: ${SIMULATED_VERIFICATION_CODE}` : `Simulation code: ${SIMULATED_VERIFICATION_CODE}`) : verificationEmail ? (tr ? `${verificationEmail} adresine 6 haneli kod gönderdim.` : `I sent a 6-digit code to ${verificationEmail}.`) : (tr ? 'Kayıt olduğunuz e-postayı ve kodu girin.' : 'Enter the email you signed up with and the code.') : authService === simulatedAuthService ? (tr ? 'Yenileme isteğini simülasyonda deneyin.' : 'Try a simulated reset request.') : (tr ? 'Sorun değil. Size bir yenileme bağlantısı göndereyim.' : "No problem. I'll send you a reset link.");
  const mood: MascotMood = kind === 'signup' ? 'signup' : kind === 'login' ? 'login' : kind === 'verify' ? 'verify' : 'forgot';
  const bannerColor = kind === 'forgot' ? C.cream : kind === 'verify' ? C.lavender : C.night;
  // 03 Sign up and 05 Log in have a dark banner: header text is white / soft lavender (Figma).
  const darkBanner = kind === 'signup' || kind === 'login';
  return <Page><View style={[styles.authBanner, { height: kind === 'signup' ? 250 : kind === 'login' ? 320 : 290, backgroundColor: bannerColor }, kind === 'login' && styles.loginBanner]}>{kind === 'login' ? <Label color={C.soft} size={14} style={styles.loginEyebrow}>Beemy</Label> : <BackTitle title={title} light={darkBanner} />}<View style={kind === 'login' ? { flexShrink: 1, paddingRight: 145 } : undefined}><Label size={kind === 'login' ? 36 : 30} weight="700" style={[kind === 'login' ? { flexShrink: 1, marginTop: 8 } : { maxWidth: 230, marginTop: kind === 'forgot' ? 24 : 8 }, darkBanner && { color: C.white }]}>{headerTitle}</Label><Label size={14} color={darkBanner ? C.soft : C.muted} style={kind === 'login' ? { flexShrink: 1 } : { maxWidth: kind === 'verify' ? Math.min(230, Math.max(120, width - 170)) : 230 }}>{helper}</Label></View><Mascot mood={mood} width={kind === 'login' ? 170 : 130} style={kind === 'login' ? { position: 'absolute', right: 8, top: 112 } : styles.authMascot} /></View><View style={styles.authForm}>
    {kind === 'signup' ? <Field label={tr ? 'Ad soyad' : 'Full name'} value={name} onChangeText={setName} onBlur={() => setFieldError('name', name.trim() ? '' : 'Enter your name.')} placeholder={tr ? 'Adınız' : 'Your name'} error={errors.name} /> : null}
    {kind !== 'verify' || !verificationEmail ? <Field label={tr ? 'E-posta' : 'Email'} value={email} onChangeText={setEmail} onBlur={() => setFieldError('email', emailIsValid(email) ? '' : 'Enter a valid email address.')} placeholder="name@example.com" keyboardType="email-address" error={errors.email} leftIcon="mail-outline" /> : null}
    {kind === 'signup' || kind === 'login' ? <Field label={tr ? 'Şifre' : 'Password'} value={password} onChangeText={setPassword} onBlur={() => setFieldError('password', kind === 'signup' ? (password.length >= 8 ? '' : 'Use at least 8 characters.') : (password ? '' : 'Enter your password.'))} placeholder={tr ? 'En az 8 karakter' : 'At least 8 characters'} secureTextEntry={!showPassword} error={errors.password} leftIcon="lock-closed-outline" right={<Pressable style={{ width: 44, height: 44, marginHorizontal: -12, alignItems: 'center', justifyContent: 'center' }} accessibilityRole="button" accessibilityLabel={showPassword ? (tr ? 'Şifreyi gizle' : 'Hide password') : (tr ? 'Şifreyi göster' : 'Show password')} onPress={() => setShowPassword(!showPassword)}><Ionicons name={showPassword ? 'eye-off-outline' : 'eye-outline'} size={20} color={C.muted} /></Pressable>} /> : null}
    {kind === 'signup' ? <><Pressable accessibilityRole="checkbox" accessibilityLabel={tr ? 'Kullanım Koşulları ve Gizlilik Politikası’nı kabul ediyorum' : 'I agree to the Terms and Privacy Policy'} aria-checked={terms} accessibilityState={{ checked: terms }} onPress={() => { setTerms(!terms); setFieldError('terms', terms ? 'Please accept the Terms and Privacy Policy.' : ''); }} style={styles.checkRow}><Ionicons name={terms ? 'checkbox' : 'square-outline'} size={22} color={C.primary} /><Label size={13} style={styles.flexOne}>{tr ? 'Kullanım Koşulları ve Gizlilik Politikası’nı kabul ediyorum.' : 'I agree to the Terms and Privacy Policy.'}</Label></Pressable>{termsError ? <View accessibilityLiveRegion="polite"><Label color="#B42318" size={12}>{termsError}</Label></View> : null}</> : null}
    {kind === 'verify' ? <View><Label size={13} weight="700">{tr ? '6 haneli kod' : '6-digit code'}</Label><View style={styles.otpField}>
      <View style={styles.otpRow} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        {Array.from({ length: 6 }, (_, i) => <View key={i} style={[styles.otpCell, (codeFocused ? i === Math.min(code.length, 5) : i === 0) && styles.otpActive]}><Label size={20} weight="700">{code[i] ?? ''}</Label></View>)}
      </View>
      <TextInput accessibilityLabel={tr ? 'Doğrulama kodu' : 'Verification code'} value={code}
        onFocus={() => setCodeFocused(true)} onBlur={() => setCodeFocused(false)}
        onChangeText={v => setCode(v.replace(/\D/g, '').slice(0, 6))}
        keyboardType="number-pad" inputMode="numeric" textContentType="oneTimeCode" autoComplete="one-time-code"
        maxLength={6} caretHidden style={[styles.otpInput, Platform.OS === 'android' && styles.otpInputAndroid]} />
    </View>{errors.code ? <View accessibilityLiveRegion="polite"><Label color="#B42318" size={12}>{errors.code}</Label></View> : null}{verificationEmail ? <TextLink disabled={resendSeconds > 0 || resending} label={resendSeconds > 0 ? `${tr ? 'Kodu tekrar gönder' : 'Resend code'} · 0:${String(resendSeconds).padStart(2, '0')}` : (tr ? 'Kodu tekrar gönder' : 'Resend code')} onPress={() => void resendCode()} /> : null}<View style={[styles.infoCard, { marginTop: 16, backgroundColor: C.lavender }]}><Ionicons name="mic-outline" size={20} color={C.primary} /><Label size={13} style={styles.flexOne}>{tr ? 'İpucu: kodu yapıştırabilirsiniz.' : 'Tip: you can paste the code.'}</Label></View></View> : null}
    {kind === 'login' ? <View style={{ alignSelf: 'flex-end' }}><TextLink label={tr ? 'Şifremi unuttum' : 'Forgot password?'} onPress={() => go('/auth/forgot-password')} /></View> : null}
    {kind === 'forgot' ? <View style={[styles.infoCard, { backgroundColor: C.lavender }]}><Ionicons name="time-outline" size={20} color={C.primary} /><Label size={13} style={styles.flexOne}>{authService === simulatedAuthService ? (tr ? 'Simülasyonda gerçek e-posta gönderilmez.' : 'No real email is sent in simulation.') : (tr ? 'Bağlantı 30 dakika geçerlidir. Gelen kutunuzda yoksa spam klasörünü kontrol edin.' : "The link works for 30 minutes. Check spam if you don't see it.")}</Label></View> : null}
    {resetSent ? <View style={styles.infoCard}><Ionicons name="checkmark-circle-outline" size={20} color={C.primary} /><Label size={13} style={styles.flexOne}>{tr ? 'Bu e-posta için simülasyon isteği alındı. Gerçek e-posta gönderilmedi.' : 'Simulated reset request received. No real email was sent.'}</Label></View> : null}
    {resendNotice ? <View accessibilityLiveRegion="polite"><Label size={12} color={C.muted}>{resendNotice}</Label></View> : null}
    {unavailable ? <StateView state="error" message={unavailableMessage} actionLabel={retryableError ? (tr ? 'Tekrar dene' : 'Try again') : undefined} onAction={retryableError ? () => void submit() : undefined} /> : null}
    <View style={styles.flexOne} />
    <Primary label={kind === 'signup' ? (tr ? 'Hesap oluştur' : 'Create account') : kind === 'login' ? (tr ? 'Giriş yap' : 'Log in') : kind === 'verify' ? (tr ? 'Doğrula' : 'Verify') : (tr ? 'Yenileme bağlantısı gönder' : 'Send reset link')} onPress={() => void submit()} disabled={(kind === 'verify' && !emailIsValid(email)) || (kind === 'signup' && !(name.trim() && emailIsValid(email) && password.length >= 8 && terms))} loading={busy} />
    {kind === 'signup' ? <View style={styles.socialRow}><Social label="Google" icon="logo-google" onPress={() => void signInWithProvider('google')} /><Social label="Apple" icon="logo-apple" onPress={() => void signInWithProvider('apple')} /></View> : null}
    {kind === 'login' ? <Pressable accessibilityRole="button" accessibilityLabel={tr ? 'Google ile devam et' : 'Continue with Google'} onPress={() => void signInWithProvider('google')} style={[styles.socialButton, { flexGrow: 0, flexShrink: 0, flexBasis: 'auto', width: '100%' }]}><Ionicons name="logo-google" size={18} color={C.ink} /><Label size={14} weight="700">{tr ? 'Google ile devam et' : 'Continue with Google'}</Label></Pressable> : null}
    {(kind === 'signup' || kind === 'login') && socialError ? <Label color="#B42318" size={12} center>{socialError}</Label> : null}
    {kind === 'signup' ? <TextLink label={tr ? 'Zaten hesabınız var mı? Giriş yapın' : 'Already have an account? Log in'} onPress={() => go('/auth/log-in')} /> : null}
    {kind === 'login' ? <TextLink label={tr ? 'Yeni misiniz? Hesap oluşturun' : 'New here? Create an account'} onPress={() => go('/auth/sign-up')} /> : null}
    {kind === 'verify' ? <TextLink label={tr ? 'Kayda dön' : 'Back to sign up'} onPress={() => go('/auth/sign-up')} /> : null}
    {kind === 'forgot' ? <TextLink label={tr ? 'Girişe dön' : 'Back to log in'} onPress={() => go('/auth/log-in')} /> : null}
    <Tag label={t('common.simulationBadge')} />
  </View></Page>;
}

export default AuthScreen;
