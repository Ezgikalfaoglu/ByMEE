import { Ionicons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Image, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { TransportError } from '@/model/transport';
import { useApp } from '@/features/start-profile/app-context';
import { finishSocialSignIn, signInErrorText, startSocialSignIn } from '@/features/start-profile/auth/socialSignIn';
import { connectLiveMode } from '@/features/start-profile/lib/liveMode';
import { markSetupCompleted, setStoredProfile } from '@/storage/settings';
import { fonts } from '@/theme/typography';
import { MINI } from '../components/minis';
import { SIDE, T } from '../components/SideStage';

/**
 * The working app's door (main, 22 Dec, Ezgi: "bana girebileceğim bir arayüz"). The working app opens
 * here until you are signed in: Google (or Apple, once its keys are on the server) or the team's access
 * code. Both give a live session on the Beemy server; then Home opens with your real mail and calendar.
 */
export function StartScreen() {
  const { language, setLanguage } = useApp();
  const tr = language === 'tr';
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ beemy_ticket?: string; beemy_signin_error?: string }>();
  const [busy, setBusy] = useState<'google' | 'apple' | 'code' | 'back' | null>(null);
  const [error, setError] = useState('');
  const [name, setName] = useState('');
  const [code, setCode] = useState('');

  const enter = async () => {
    await markSetupCompleted().catch(() => undefined);
    router.replace('/home' as never);
  };

  // Back from Google or Apple with a one-time ticket (or a short reason).
  const handled = useRef(false);
  useEffect(() => {
    if (handled.current) return;
    const ticket = typeof params.beemy_ticket === 'string' ? params.beemy_ticket : '';
    const problem = typeof params.beemy_signin_error === 'string' ? params.beemy_signin_error : '';
    if (!ticket && !problem) return;
    handled.current = true;
    if (problem) {
      setError(signInErrorText(problem, tr));
      return;
    }
    setBusy('back');
    void finishSocialSignIn(ticket).then((who) => {
      setBusy(null);
      if (who) void enter();
      else setError(signInErrorText('failed', tr));
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params.beemy_ticket, params.beemy_signin_error]);

  const social = async (provider: 'google' | 'apple') => {
    setError('');
    setBusy(provider);
    const out = await startSocialSignIn(provider, undefined, undefined, undefined, '/start');
    if (out.ok || out.reason === 'redirecting') return; // the provider's page is opening
    setBusy(null);
    setError(
      out.reason === 'not_set_up'
        ? provider === 'apple'
          ? tr ? 'Apple ile giriş sunucuda henüz ayarlanmadı. Google ile ya da erişim koduyla girebilirsin.' : 'Sign in with Apple is not set up on the server yet. Use Google or the access code.'
          : tr ? 'Google ile giriş sunucuda henüz ayarlanmadı.' : 'Sign in with Google is not set up on the server yet.'
        : tr ? 'Sunucuya ulaşılamadı. İnternet bağlantını kontrol et.' : 'Could not reach the server. Check your internet connection.',
    );
  };

  const withCode = async () => {
    if (!code.trim()) {
      setError(tr ? 'Erişim kodunu yaz.' : 'Type the access code.');
      return;
    }
    setError('');
    setBusy('code');
    try {
      await connectLiveMode(code);
      if (name.trim()) await setStoredProfile({ name: name.trim(), email: '' }).catch(() => undefined);
      setCode('');
      await enter();
    } catch (e) {
      const status = e instanceof TransportError ? e.status : undefined;
      setError(
        status === 401
          ? tr ? 'Erişim kodu hatalı.' : 'Wrong access code.'
          : status === 429
            ? tr ? 'Çok fazla yanlış deneme. 15 dakika sonra tekrar dene.' : 'Too many wrong tries. Try again in 15 minutes.'
            : tr ? 'Sunucuya ulaşılamadı. Biraz sonra tekrar dene.' : 'Could not reach the server. Try again in a moment.',
      );
    } finally {
      setBusy(null);
    }
  };

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={st.root} testID="start">
      <ScrollView contentContainerStyle={[st.page, { paddingTop: insets.top + 24, paddingBottom: insets.bottom + 24 }]} keyboardShouldPersistTaps="handled">
        <View style={st.langRow}>
          {(['tr', 'en'] as const).map((l) => (
            <Pressable key={l} accessibilityRole="button" accessibilityState={{ selected: language === l }} onPress={() => void setLanguage(l)} style={[st.langPill, language === l && { backgroundColor: SIDE.night }]} testID={`start-lang-${l}`}>
              <T f="bold" size={12} color={language === l ? '#FFFFFF' : SIDE.sub}>{l.toUpperCase()}</T>
            </Pressable>
          ))}
        </View>

        <View style={st.hero}>
          <View style={st.faceRing}><Image source={MINI.violet.src} style={st.face} accessibilityIgnoresInvertColors /></View>
          <T f="bold" size={28} lh={1.15} color={SIDE.night} style={{ textAlign: 'center' }}>{tr ? 'Beemy’ye giriş' : 'Sign in to Beemy'}</T>
          <T f="medium" size={15} color={SIDE.sub} style={{ textAlign: 'center' }}>{tr ? 'Girince Beemy gerçek e-postan ve takviminle çalışır. Her işten önce sana sorar.' : 'Once you are in, Beemy works with your real mail and calendar. It asks you before anything is done.'}</T>
        </View>

        <View style={st.box}>
          <Pressable accessibilityRole="button" accessibilityLabel={tr ? 'Google ile gir' : 'Continue with Google'} disabled={!!busy} onPress={() => void social('google')} style={({ pressed }) => [st.provider, pressed && st.pressed]} testID="start-google">
            {busy === 'google' ? <ActivityIndicator color={SIDE.night} /> : <Ionicons name="logo-google" size={20} color={SIDE.night} />}
            <T f="bold" size={16} color={SIDE.night}>{tr ? 'Google ile gir' : 'Continue with Google'}</T>
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel={tr ? 'Apple ile gir' : 'Continue with Apple'} disabled={!!busy} onPress={() => void social('apple')} style={({ pressed }) => [st.provider, st.apple, pressed && st.pressed]} testID="start-apple">
            {busy === 'apple' ? <ActivityIndicator color="#FFFFFF" /> : <Ionicons name="logo-apple" size={20} color="#FFFFFF" />}
            <T f="bold" size={16} color="#FFFFFF">{tr ? 'Apple ile gir' : 'Continue with Apple'}</T>
          </Pressable>
        </View>

        <View style={st.orRow}>
          <View style={st.orLine} />
          <T f="semibold" size={13} color={SIDE.sub}>{tr ? 'ya da erişim koduyla' : 'or with the access code'}</T>
          <View style={st.orLine} />
        </View>

        <View style={st.box}>
          <TextInput value={name} onChangeText={setName} placeholder={tr ? 'Adın (isteğe bağlı)' : 'Your name (optional)'} placeholderTextColor="#77728F" autoCapitalize="words" style={st.input} accessibilityLabel={tr ? 'Adın' : 'Your name'} testID="start-name" />
          <TextInput value={code} onChangeText={setCode} placeholder={tr ? 'Erişim kodu' : 'Access code'} placeholderTextColor="#77728F" autoCapitalize="none" autoCorrect={false} secureTextEntry style={st.input} accessibilityLabel={tr ? 'Erişim kodu' : 'Access code'} onSubmitEditing={() => void withCode()} testID="start-code" />
          <Pressable accessibilityRole="button" disabled={!!busy} onPress={() => void withCode()} style={({ pressed }) => [st.go, pressed && st.pressed, !!busy && { opacity: 0.7 }]} testID="start-code-go">
            {busy === 'code' ? <ActivityIndicator color="#FFFFFF" /> : <T f="bold" size={16} color="#FFFFFF">{tr ? 'Gir' : 'Sign in'}</T>}
          </Pressable>
        </View>

        {busy === 'back' ? <T f="semibold" size={14} color={SIDE.sub} style={{ textAlign: 'center' }}>{tr ? 'Girişini tamamlıyorum…' : 'Finishing your sign-in…'}</T> : null}
        {error ? <View style={st.error} accessibilityLiveRegion="polite"><Ionicons name="alert-circle" size={18} color="#B4303B" /><T f="semibold" size={14} color="#B4303B" style={{ flex: 1 }}>{error}</T></View> : null}

        <T f="medium" size={12} color={SIDE.sub} style={{ textAlign: 'center' }}>{tr ? 'Erişim kodu proje ekibinde. Google ile giriş yalnızca izin verilen hesaplarla çalışır.' : 'The access code is with the project team. Google sign-in works only for allowed accounts.'}</T>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const st = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#F4F1FF' },
  page: { paddingHorizontal: 20, gap: 16, maxWidth: 480, width: '100%', alignSelf: 'center' },
  langRow: { flexDirection: 'row', alignSelf: 'flex-end', backgroundColor: '#FFFFFF', borderRadius: 18, padding: 3 },
  langPill: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 15 },
  hero: { alignItems: 'center', gap: 10, paddingVertical: 8 },
  faceRing: { width: 112, height: 112, borderRadius: 56, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center', elevation: 4, shadowColor: '#2A2470', shadowOpacity: 0.14, shadowRadius: 14, shadowOffset: { width: 0, height: 4 } },
  face: { width: 100, height: 100, borderRadius: 50 },
  box: { backgroundColor: '#FFFFFF', borderRadius: 24, padding: 14, gap: 10, elevation: 2, shadowColor: '#2A2470', shadowOpacity: 0.06, shadowRadius: 10, shadowOffset: { width: 0, height: 2 } },
  provider: { height: 52, borderRadius: 26, borderWidth: 1, borderColor: SIDE.line, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, backgroundColor: '#FFFFFF' },
  apple: { backgroundColor: '#111111', borderColor: '#111111' },
  pressed: { transform: [{ scale: 0.98 }] },
  orRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  orLine: { flex: 1, height: 1, backgroundColor: '#DDD8EE' },
  input: { height: 52, borderRadius: 16, backgroundColor: '#F5F3FC', paddingHorizontal: 16, fontFamily: fonts.semibold, fontSize: 16, color: SIDE.ink },
  go: { height: 52, borderRadius: 26, backgroundColor: SIDE.violet, alignItems: 'center', justifyContent: 'center' },
  error: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: '#FCE6E8', borderRadius: 16, padding: 12 },
});
