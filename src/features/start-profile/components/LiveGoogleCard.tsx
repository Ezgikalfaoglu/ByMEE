import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import { AppText, confirm } from '@/components';
import { useGoogle } from '@/live/useGoogle';
import { C } from './ScreenParts';

/**
 * 14 · the real Google account (BM-092), with the live states of BM-093:
 * live mode off · loading · no connection / server error / access removed · connected or not.
 */
export function LiveGoogleCard({ tr }: { tr: boolean }) {
  const { view, busy, refresh, connect, disconnect } = useGoogle();
  const T = (en: string, trText: string) => (tr ? trText : en);

  let body: React.ReactNode;
  if (view.state === 'off') {
    body = <>
      <AppText style={s.note}>{T('Live mode is off, so the sources below are sample data. Turn on live mode to connect your real Google account.', 'Canlı mod kapalı, aşağıdaki kaynaklar örnek veri. Gerçek Google hesabını bağlamak için canlı modu açın.')}</AppText>
      <Button label={T('Open Live mode', 'Canlı moda git')} onPress={() => router.push('/profile/settings')} />
    </>;
  } else if (view.state === 'loading') {
    body = <View style={s.row} testID="google-loading"><ActivityIndicator color={C.night} /><AppText style={s.note}>{T('Checking your Google account…', 'Google hesabınız kontrol ediliyor…')}</AppText></View>;
  } else if (view.state === 'error') {
    const msg = view.kind === 'offline'
      ? T('No connection to the Beemy server. Check your internet.', 'Beemy sunucusuna bağlantı yok. İnternetinizi kontrol edin.')
      : view.kind === 'revoked'
        ? T('Google access was removed. Connect again.', 'Google erişimi kaldırılmış. Yeniden bağlayın.')
        : view.kind === 'not_live'
          ? T('The live session ended. Turn on live mode again.', 'Canlı oturum bitti. Canlı modu yeniden açın.')
          : T('The server could not answer. Try again in a moment.', 'Sunucu yanıt veremedi. Biraz sonra tekrar deneyin.');
    body = <>
      <AppText style={s.error} accessibilityLiveRegion="polite">{msg}</AppText>
      <Button label={view.kind === 'revoked' ? T('Connect Google', 'Google’ı bağla') : T('Try again', 'Tekrar dene')} onPress={() => void (view.kind === 'revoked' ? connect() : refresh())} busy={busy} />
    </>;
  } else if (!view.status.connected) {
    body = <>
      <AppText style={s.note}>{T('Not connected. Sign in with the demo Google account; Google sends you back to Beemy. Beemy reads your inbox and writes only after your approval.', 'Bağlı değil. Demo Google hesabıyla giriş yapın, Google sizi Beemy’ye geri gönderir. Beemy gelen kutunuzu okur, yalnızca onayınızdan sonra yazar.')}</AppText>
      <Button label={T('Connect Google', 'Google’ı bağla')} onPress={() => void connect()} busy={busy} />
      <Pressable accessibilityRole="button" onPress={() => void refresh()} style={s.link}><AppText style={s.linkText}>{T('I signed in, check again', 'Giriş yaptım, tekrar kontrol et')}</AppText></Pressable>
    </>;
  } else {
    const list = view.status.allowList;
    body = <>
      <View style={s.row}><View style={s.dot} /><AppText style={s.title} testID="google-connected">{view.status.email ?? 'Google'}</AppText></View>
      <AppText style={s.note}>{T(`Gmail and Calendar are real. Beemy may e-mail only these ${list.length} addresses: ${list.join(', ')}.`, `Gmail ve Takvim gerçek. Beemy yalnızca şu ${list.length} adrese e-posta yazabilir: ${list.join(', ')}.`)}</AppText>
      <Button secondary label={T('Disconnect Google', 'Google bağlantısını kaldır')} busy={busy} onPress={() => void (async () => {
        const yes = await confirm({ title: T('Disconnect Google?', 'Google bağlantısı kaldırılsın mı?'), message: T('Beemy forgets the access; Google removes it too.', 'Beemy erişimi unutur, Google da kaldırır.'), confirmLabel: T('Disconnect', 'Kaldır'), cancelLabel: T('Keep', 'Kalsın'), destructive: true });
        if (yes) await disconnect();
      })()} />
    </>;
  }

  return <View style={s.card} testID="live-google">
    <View style={s.row}><View style={s.icon}><Ionicons name="logo-google" size={18} color={C.night} /></View><AppText accessibilityRole="header" style={s.title}>{T('Real Google account', 'Gerçek Google hesabı')}</AppText>{view.state !== 'off' ? <AppText style={s.badge}>{T('Live', 'Canlı')}</AppText> : null}</View>
    {body}
  </View>;
}

function Button({ label, onPress, busy, secondary }: { label: string; onPress: () => void; busy?: boolean; secondary?: boolean }) {
  return <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled: !!busy, busy: !!busy }} disabled={busy} onPress={onPress} style={({ pressed }) => [s.button, secondary && s.secondary, (pressed || busy) && { opacity: 0.7 }]}>
    {busy ? <ActivityIndicator color={secondary ? C.night : C.white} /> : <AppText style={[s.buttonText, secondary && { color: C.night }]}>{label}</AppText>}
  </Pressable>;
}

const s = StyleSheet.create({
  card: { backgroundColor: C.white, borderRadius: 24, padding: 18, gap: 12 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  icon: { width: 36, height: 36, borderRadius: 18, backgroundColor: C.lavender, alignItems: 'center', justifyContent: 'center' },
  title: { fontFamily: 'PlusJakartaSans_600SemiBold', fontSize: 15, flexShrink: 1 },
  badge: { marginLeft: 'auto', color: '#066641', backgroundColor: '#E4F6EF', borderRadius: 12, paddingHorizontal: 8, paddingVertical: 3, fontSize: 12, overflow: 'hidden' },
  note: { color: C.muted, fontSize: 13, lineHeight: 18, flexShrink: 1 },
  error: { color: '#B42318', fontSize: 13, lineHeight: 18 },
  dot: { width: 10, height: 10, borderRadius: 5, backgroundColor: '#12B76A' },
  button: { height: 48, borderRadius: 24, backgroundColor: C.night, alignItems: 'center', justifyContent: 'center' },
  secondary: { backgroundColor: C.lavender },
  buttonText: { color: C.white, fontFamily: 'PlusJakartaSans_600SemiBold' },
  link: { alignSelf: 'center', paddingVertical: 4 },
  linkText: { color: C.night, fontSize: 13, textDecorationLine: 'underline' },
});
