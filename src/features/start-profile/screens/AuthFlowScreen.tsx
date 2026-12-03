import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, Switch, TextInput, View } from 'react-native';
import { StateView, useToast } from '@/components';
import { markSetupCompleted } from '@/storage/settings';
import { useApp } from '../app-context';
import { authService } from '../auth/auth-service';
import { emailIsValid, validateCode, validateCredentials, validateSignUp, type FormErrors } from '../auth/validation';
import { getVoiceAvailability } from '../voice/voice-service';
import { BackTitle, C, Field, go, Label, Mascot, Page, Primary, Social, styles, TextLink, translateErrors, type AuthKind, type MascotMood } from '../components/ScreenParts';

export function AuthScreen({ kind }: { kind: AuthKind }) {
  const { language } = useApp(); const tr = language === 'tr'; const [resetSent, setResetSent] = useState(false);
  const title = kind === 'signup' ? (tr ? 'Kaydol' : 'Sign up') : kind === 'login' ? (tr ? 'Giriş yap' : 'Log in') : kind === 'verify' ? (tr ? 'Doğrula' : 'Verify') : (tr ? 'Şifreyi yenile' : 'Reset password');
  const [name, setName] = useState(''); const [email, setEmail] = useState(''); const [password, setPassword] = useState(''); const [code, setCode] = useState(''); const [showPassword, setShowPassword] = useState(false); const [terms, setTerms] = useState(false); const [busy, setBusy] = useState(false); const [unavailable, setUnavailable] = useState(false); const [socialError, setSocialError] = useState(''); const [errors, setErrors] = useState<FormErrors>({}); const [resendSeconds, setResendSeconds] = useState(42);
  useEffect(() => {
    if (kind !== 'verify' || resendSeconds <= 0) return;
    const timer = setInterval(() => setResendSeconds(seconds => Math.max(0, seconds - 1)), 1000);
    return () => clearInterval(timer);
  }, [kind, resendSeconds]);
  const submit = async () => {
    const validation = kind === 'signup' ? { ...validateSignUp(name, email, password, password), ...(!terms ? { terms: 'Please accept the Terms and Privacy Policy.' } : {}) } : kind === 'login' ? validateCredentials(email, password) : kind === 'verify' ? { ...(emailIsValid(email) ? {} : { email: 'Enter a valid email address.' }), ...validateCode(code) } : emailIsValid(email) ? {} : { email: 'Enter a valid email address.' };
    setErrors(translateErrors(validation, tr, kind)); setUnavailable(false); setResetSent(false); if (Object.keys(validation).length) return;
    setBusy(true);
    const result = kind === 'signup' ? await authService.signUp({ name: name.trim(), email: email.trim(), password }) : kind === 'login' ? await authService.logIn({ email: email.trim(), password }) : kind === 'verify' ? await authService.verifyCode({ email: email.trim(), code }) : await authService.requestPasswordReset({ email: email.trim() });
    setBusy(false);
    if (!result.ok) {
      if (result.reason === 'rejected') setErrors(translateErrors({ code: 'Enter the 6-digit code.' }, tr, kind));
      else setUnavailable(true);
      return;
    }
    // Sign up → 04 Verify code → 07 Permissions → 08 Voice introduction → 09 Home (Figma "Step x of 4").
    if (kind === 'signup') go('/auth/verify');
    else if (kind === 'verify') go('/onboarding/permissions');
    else if (kind === 'login') {
      // A returning user skips onboarding from now on (BM-006 first-start check).
      await markSetupCompleted();
      go('/home');
    } else {
      // Forgot password: confirm on the screen; "Back to log in" stays below.
      setResetSent(true);
    }
  };
  const signInWithProvider = async (provider: 'google' | 'apple') => {
    setSocialError('');
    const result = await authService.signInWithProvider(provider);
    if (result.ok) {
      // A new account through Google or Apple still goes through onboarding (07, 08).
      go('/onboarding/permissions');
      return;
    }
    const providerName = provider === 'google' ? 'Google' : 'Apple';
    setSocialError(tr
      ? `${providerName} ile giriş henüz yapılandırılmadı. Hesabınız oluşturulmadı.`
      : `${providerName} sign-in is not configured yet. No account was created.`);
  };
  const headerTitle = kind === 'signup' ? (tr ? 'Hesabınızı oluşturun' : 'Create your account') : kind === 'login' ? (tr ? 'Tekrar hoş geldiniz.' : 'Welcome back.') : kind === 'verify' ? (tr ? 'E-postanızı kontrol edin' : 'Check your email') : (tr ? 'Şifrenizi mi unuttunuz?' : 'Forgot your password?');
  const helper = kind === 'signup' ? (tr ? 'Bir dakika sürer. Sırada sesli tanıtım var.' : 'Takes a minute. Voice comes next.') : kind === 'login' ? (tr ? 'Kaldığımız yerden devam edelim.' : "Let's pick up where we left off.") : kind === 'verify' ? (tr ? 'E-posta adresinize 6 haneli bir kod gönderdim.' : 'I sent a 6-digit code to your email address.') : (tr ? 'Sorun değil. Size bir yenileme bağlantısı göndereyim.' : "No problem. I'll send you a reset link.");
  const mood: MascotMood = kind === 'signup' ? 'signup' : kind === 'login' ? 'login' : kind === 'verify' ? 'verify' : 'forgot';
  const bannerColor = kind === 'forgot' ? C.cream : kind === 'verify' ? C.lavender : C.night;
  // 03 Sign up and 05 Log in have a dark banner: header text is white / soft lavender (Figma).
  const darkBanner = kind === 'signup' || kind === 'login';
  return <Page><View style={[styles.authBanner, { height: kind === 'signup' ? 250 : kind === 'login' ? 320 : 290, backgroundColor: bannerColor }, kind === 'login' && styles.loginBanner]}>{kind === 'login' ? <Label color={C.soft} size={14} style={styles.loginEyebrow}>Beemy</Label> : <BackTitle title={title} light={darkBanner} />}<Label size={kind === 'login' ? 36 : 30} weight="700" style={[{ maxWidth: 230, marginTop: kind === 'forgot' ? 24 : 8 }, darkBanner && { color: C.white }]}>{headerTitle}</Label><Label size={14} color={darkBanner ? C.soft : C.muted} style={{ maxWidth: 230 }}>{helper}</Label><Mascot mood={mood} width={kind === 'login' ? 170 : 130} style={styles.authMascot} /></View><View style={styles.authForm}>
    {kind === 'signup' ? <Field label={tr ? 'Ad soyad' : 'Full name'} value={name} onChangeText={setName} placeholder={tr ? 'Adınız' : 'Your name'} error={errors.name} /> : null}
    <Field label={tr ? 'E-posta' : 'Email'} value={email} onChangeText={setEmail} placeholder="name@example.com" keyboardType="email-address" error={errors.email} leftIcon="mail-outline" />
    {kind === 'signup' || kind === 'login' ? <Field label={tr ? 'Şifre' : 'Password'} value={password} onChangeText={setPassword} placeholder={tr ? 'En az 8 karakter' : 'At least 8 characters'} secureTextEntry={!showPassword} error={errors.password} leftIcon="lock-closed-outline" right={<Pressable accessibilityRole="button" accessibilityLabel={tr ? 'Şifreyi göster' : 'Show password'} onPress={() => setShowPassword(!showPassword)}><Ionicons name={showPassword ? 'eye-off-outline' : 'eye-outline'} size={20} color={C.muted} /></Pressable>} /> : null}
    {kind === 'signup' ? <><Pressable accessibilityRole="checkbox" accessibilityState={{ checked: terms }} onPress={() => setTerms(!terms)} style={styles.checkRow}><Ionicons name={terms ? 'checkbox' : 'square-outline'} size={22} color={C.primary} /><Label size={13} style={styles.flexOne}>{tr ? 'Kullanım Koşulları ve Gizlilik Politikası’nı kabul ediyorum.' : 'I agree to the Terms and Privacy Policy.'}</Label></Pressable>{errors.terms ? <Label color="#B42318" size={12}>{errors.terms}</Label> : null}</> : null}
    {kind === 'verify' ? <View><Label size={13} weight="700">{tr ? '6 haneli kod' : '6-digit code'}</Label><View style={styles.otpRow}>{Array.from({ length: 6 }, (_, i) => <View key={i} style={[styles.otpCell, i === code.length && styles.otpActive]}><Label size={20} weight="700">{code[i] ?? ''}</Label></View>)}</View><TextInput accessibilityLabel={tr ? 'Doğrulama kodu' : 'Verification code'} value={code} onChangeText={v => setCode(v.replace(/\D/g, '').slice(0, 6))} keyboardType="number-pad" maxLength={6} style={styles.otpInput} /><TextLink disabled={resendSeconds > 0} label={resendSeconds > 0 ? `${tr ? 'Kodu tekrar gönder' : 'Resend code'} · 0:${String(resendSeconds).padStart(2, '0')}` : (tr ? 'Kodu tekrar gönder' : 'Resend code')} onPress={() => setUnavailable(true)} /><View style={[styles.infoCard, { marginTop: 16, backgroundColor: C.lavender }]}><Ionicons name="mic-outline" size={20} color={C.primary} /><Label size={13} style={styles.flexOne}>{tr ? 'İpucu: kodu sesli okuyun, ben doldurayım.' : "Tip: read the code out loud and I'll fill it in."}</Label></View></View> : null}
    {kind === 'forgot' ? <View style={[styles.infoCard, { backgroundColor: C.lavender }]}><Ionicons name="time-outline" size={20} color={C.primary} /><Label size={13} style={styles.flexOne}>{tr ? 'Bağlantı 30 dakika geçerlidir. Gelen kutunuzda yoksa spam klasörünü kontrol edin.' : "The link works for 30 minutes. Check spam if you don't see it."}</Label></View> : null}
    {resetSent ? <View style={styles.infoCard}><Ionicons name="checkmark-circle-outline" size={20} color={C.primary} /><Label size={13} style={styles.flexOne}>{tr ? 'Bu e-posta için hesap varsa yenileme bağlantısı gönderildi.' : 'If an account exists for this email, a reset link was sent.'}</Label></View> : null}
    {unavailable ? <StateView state="error" message={tr ? 'Bu servis henüz yapılandırılmadı. Bilgileriniz gönderilmedi.' : 'This service is not configured yet. Your information was not submitted.'} actionLabel={tr ? 'Tekrar dene' : 'Try again'} onAction={() => void submit()} /> : null}
    <View style={styles.flexOne} />
    <Primary label={kind === 'signup' ? (tr ? 'Hesap oluştur' : 'Create account') : kind === 'login' ? (tr ? 'Giriş yap' : 'Log in') : kind === 'verify' ? (tr ? 'Doğrula' : 'Verify') : (tr ? 'Yenileme bağlantısı gönder' : 'Send reset link')} onPress={() => void submit()} loading={busy} />
    {kind === 'signup' ? <View style={styles.socialRow}><Social label="Google" icon="logo-google" onPress={() => void signInWithProvider('google')} /><Social label="Apple" icon="logo-apple" onPress={() => void signInWithProvider('apple')} /></View> : null}
    {kind === 'signup' && socialError ? <Label color="#B42318" size={12} center>{socialError}</Label> : null}
    {kind === 'signup' ? <TextLink label={tr ? 'Zaten hesabınız var mı? Giriş yapın' : 'Already have an account? Log in'} onPress={() => go('/auth/log-in')} /> : null}
    {kind === 'login' ? <TextLink label={tr ? 'Şifremi unuttum' : 'Forgot password?'} onPress={() => go('/auth/forgot-password')} /> : null}
    {kind === 'login' ? <TextLink label={tr ? 'Yeni misiniz? Hesap oluşturun' : 'New here? Create an account'} onPress={() => go('/auth/sign-up')} /> : null}
    {kind === 'verify' ? <TextLink label={tr ? 'Kayda dön' : 'Back to sign up'} onPress={() => go('/auth/sign-up')} /> : null}
    {kind === 'forgot' ? <TextLink label={tr ? 'Girişe dön' : 'Back to log in'} onPress={() => go('/auth/log-in')} /> : null}
  </View></Page>;
}

export default AuthScreen;
