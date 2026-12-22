import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { isDemo } from '@/edition';
import { disconnectLiveMode } from '@/features/start-profile/lib/liveMode';
import { useEffect, useState } from 'react';
import { Image, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Switch, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useToast } from '@/components';
import { useApp } from '@/features/start-profile/app-context';
import { emailIsValid } from '@/features/start-profile/auth/validation';
import { SAMPLE_PROFILE } from '@/features/start-profile/lib/greeting';
import { getStoredProfile, markSignedOut, setStoredProfile, type StoredProfile } from '@/storage/settings';
import { fonts } from '@/theme/typography';
import { MINI } from '../components/minis';
import { SIDE, T } from '../components/SideStage';
import { addCard, loadAccount, removeCard, setNotify, useAccount, type Brand, type Card, type Notify } from '../data/account';

const MORE: { id: string; icon: keyof typeof Ionicons.glyphMap; en: string; tr: string; path: string }[] = [
  { id: 'settings', icon: 'options-outline', en: 'Live mode and voice', tr: 'Canlı mod ve ses', path: '/profile/settings' },
  { id: 'sources', icon: 'logo-google', en: 'Connected accounts', tr: 'Bağlı hesaplar', path: '/profile/sources' },
  { id: 'workflows', icon: 'repeat-outline', en: 'Learned workflows', tr: 'Öğrenilen iş akışları', path: '/workflows' },
  { id: 'rules', icon: 'notifications-outline', en: 'Rules', tr: 'Kurallar', path: '/profile/rules' },
  { id: 'permissions', icon: 'shield-checkmark-outline', en: 'Spending permissions', tr: 'Harcama izinleri', path: '/profile/permissions' },
  { id: 'research', icon: 'flask-outline', en: 'Research runs', tr: 'Araştırma koşuları', path: '/research' },
];

const CARD_BG: Record<Brand, [string, string]> = {
  visa: ['#2A2470', '#6A4BF0'],
  mastercard: ['#B8419B', '#E86A5A'],
  troy: ['#17834D', '#2E7FC0'],
  amex: ['#2E7FC0', '#0E9AA7'],
  card: ['#5F5A78', '#2A2470'],
};
const BRAND: Record<Brand, string> = { visa: 'VISA', mastercard: 'mastercard', troy: 'troy', amex: 'AMEX', card: 'KART' };

type Sheet = { kind: 'name' | 'email' | 'password' | 'card' } | { kind: 'cardInfo'; card: Card } | null;

function Round({ icon, label, onPress, bg = SIDE.night, fg = '#FFFFFF', id, disabled }: { icon: keyof typeof Ionicons.glyphMap; label: string; onPress: () => void; bg?: string; fg?: string; id?: string; disabled?: boolean }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} disabled={disabled} onPress={onPress} hitSlop={6} style={({ pressed }) => [st.round, { backgroundColor: bg }, (pressed || disabled) && { opacity: 0.55 }]} testID={id}>
      <Ionicons name={icon} size={20} color={fg} />
    </Pressable>
  );
}

function PayCard({ card, onPress }: { card: Card; onPress: () => void }) {
  const [a, b] = CARD_BG[card.brand];
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`${BRAND[card.brand]} ${card.last4}`} onPress={onPress} style={[st.pay, { backgroundColor: a }]} testID={`account-card-${card.last4}`}>
      <View style={[st.payGlow, { backgroundColor: b }]} />
      <View style={st.chip} />
      <T f="bold" size={15} color="#FFFFFF" style={{ letterSpacing: 2 }}>{`•••• ${card.last4}`}</T>
      <View style={st.payFoot}>
        <T f="medium" size={11} color="#FFFFFFCC">{card.exp}</T>
        <T f="bold" size={13} color="#FFFFFF">{BRAND[card.brand]}</T>
      </View>
    </Pressable>
  );
}

/**
 * 11 · Profile, v5.5 (22 Dec, Ezgi: "profil olsun ama boğmasın, basic"). You at the top, your linked
 * cards as little cards to swipe, email and password, three notification switches, language and
 * sign-out. Every action is an icon; editing opens one small sheet with one field.
 */
export function AccountScreen() {
  const { language, setLanguage } = useApp();
  const tr = language === 'tr';
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const account = useAccount();
  const [me, setMe] = useState<StoredProfile>(SAMPLE_PROFILE);
  const [sheet, setSheet] = useState<Sheet>(null);
  const [a, setA] = useState('');
  const [b, setB] = useState('');
  useEffect(() => {
    void loadAccount();
    void getStoredProfile().then((p) => p?.name && setMe(p));
  }, []);

  const open = (s: Sheet) => {
    setA(s?.kind === 'name' ? me.name : s?.kind === 'email' ? me.email : '');
    setB('');
    setSheet(s);
  };
  const close = () => setSheet(null);
  const saveMe = async (next: StoredProfile, msg: string) => {
    setMe(next);
    try {
      await setStoredProfile(next);
    } catch {
      // the screen still shows it
    }
    close();
    toast(msg);
  };

  const save = () => {
    if (!sheet) return;
    if (sheet.kind === 'name') {
      if (!a.trim()) return toast(tr ? 'Adını yaz.' : 'Type your name.');
      return void saveMe({ ...me, name: a.trim() }, tr ? 'Adını güncelledim.' : 'Name updated.');
    }
    if (sheet.kind === 'email') {
      if (!emailIsValid(a.trim())) return toast(tr ? 'Bu e-posta doğru görünmüyor.' : 'That email doesn’t look right.');
      return void saveMe({ ...me, email: a.trim() }, tr ? 'E-postanı güncelledim.' : 'Email updated.');
    }
    if (sheet.kind === 'password') {
      if (a.length < 8) return toast(tr ? 'En az 8 karakter olsun.' : 'Use at least 8 characters.');
      if (a !== b) return toast(tr ? 'İki şifre aynı değil.' : 'The two passwords differ.');
      close();
      return toast(tr ? 'Şifreni güncelledim.' : 'Password updated.');
    }
    if (sheet.kind === 'card') {
      const c = addCard(a, b);
      if (!c) return toast(tr ? 'Kart numarası ya da tarih hatalı.' : 'Card number or date is wrong.');
      close();
      return toast(tr ? `•••• ${c.last4} bağlandı.` : `•••• ${c.last4} linked.`);
    }
  };

  const notify = async (k: keyof Notify, on: boolean) => {
    setNotify(k, on);
    if (on && Platform.OS === 'web' && typeof window !== 'undefined' && 'Notification' in window && window.Notification.permission === 'default') {
      try {
        await window.Notification.requestPermission();
      } catch {
        // the choice is still saved
      }
    }
  };

  const signOut = async () => {
    try {
      await markSignedOut();
      router.dismissAll?.();
      // The working app also leaves live mode and goes back to its sign-in.
      if (!isDemo) await disconnectLiveMode();
      router.replace((isDemo ? '/onboarding' : '/start') as never);
    } catch {
      toast(tr ? 'Çıkış yapılamadı.' : 'Could not sign out.');
    }
  };

  const NOTE: { k: keyof Notify; icon: keyof typeof Ionicons.glyphMap; t: string }[] = [
    { k: 'done', icon: 'checkmark-done-outline', t: tr ? 'Bir iş bitince' : 'When a job is done' },
    { k: 'asks', icon: 'help-circle-outline', t: tr ? 'Onayın gerekince' : 'When I need your OK' },
    { k: 'morning', icon: 'sunny-outline', t: tr ? 'Sabah özeti' : 'Morning summary' },
  ];

  const sheetTitle = !sheet ? '' : sheet.kind === 'name' ? (tr ? 'Adın' : 'Your name') : sheet.kind === 'email' ? (tr ? 'E-posta' : 'Email') : sheet.kind === 'password' ? (tr ? 'Yeni şifre' : 'New password') : sheet.kind === 'card' ? (tr ? 'Kart bağla' : 'Link a card') : '';

  return (
    <View style={st.root} testID="account">
      <ScrollView contentContainerStyle={{ paddingTop: insets.top + 14, paddingBottom: insets.bottom + 30, paddingHorizontal: 16, gap: 14 }} showsVerticalScrollIndicator={false}>
        <View style={st.hero}>
          <View style={st.heroBlob} />
          <View style={st.faceRing}><Image source={MINI.violet.src} style={st.face} accessibilityIgnoresInvertColors /></View>
          <View style={{ flex: 1 }}>
            <T f="bold" size={20} color="#FFFFFF">{me.name || (tr ? 'Adını ekle' : 'Add your name')}</T>
            <T f="medium" size={13} color="#FFFFFFCC">{me.email}</T>
          </View>
          <Round icon="pencil" label={tr ? 'Adını düzenle' : 'Edit name'} onPress={() => open({ kind: 'name' })} bg="#FFFFFF33" id="account-edit-name" />
        </View>

        <View style={st.box}>
          <View style={st.boxHead}>
            <Ionicons name="card-outline" size={18} color={SIDE.violet} />
            <T f="bold" size={15} style={{ flex: 1 }}>{tr ? 'Kartlarım' : 'My cards'}</T>
            <Round icon="add" label={tr ? 'Kart bağla' : 'Link a card'} onPress={() => open({ kind: 'card' })} bg={SIDE.violet} id="account-add-card" />
          </View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10, paddingRight: 4 }}>
            {account.cards.map((c) => <PayCard key={c.id} card={c} onPress={() => setSheet({ kind: 'cardInfo', card: c })} />)}
            {account.cards.length === 0 ? (
              <Pressable accessibilityRole="button" accessibilityLabel={tr ? 'Kart bağla' : 'Link a card'} onPress={() => open({ kind: 'card' })} style={[st.pay, st.payEmpty]}>
                <Ionicons name="add" size={26} color={SIDE.violet} />
              </Pressable>
            ) : null}
          </ScrollView>
        </View>

        <View style={st.box}>
          <Pressable accessibilityRole="button" accessibilityLabel={tr ? 'E-postayı değiştir' : 'Change email'} onPress={() => open({ kind: 'email' })} style={st.row} testID="account-email">
            <Ionicons name="mail-outline" size={19} color={SIDE.violet} />
            <T f="semibold" size={15} style={{ flex: 1 }} lines={1}>{me.email || (tr ? 'E-posta ekle' : 'Add your email')}</T>
            <Ionicons name="pencil" size={16} color={SIDE.sub} />
          </Pressable>
          <View style={st.line} />
          <Pressable accessibilityRole="button" accessibilityLabel={tr ? 'Şifreyi değiştir' : 'Change password'} onPress={() => open({ kind: 'password' })} style={st.row} testID="account-password">
            <Ionicons name="lock-closed-outline" size={19} color={SIDE.violet} />
            <T f="semibold" size={15} style={{ flex: 1, letterSpacing: 2 }}>••••••••</T>
            <Ionicons name="pencil" size={16} color={SIDE.sub} />
          </Pressable>
        </View>

        <View style={st.box}>
          {NOTE.map((n, i) => (
            <View key={n.k}>
              {i ? <View style={st.line} /> : null}
              <View style={st.row}>
                <Ionicons name={n.icon} size={19} color={SIDE.violet} />
                <T f="semibold" size={15} style={{ flex: 1 }}>{n.t}</T>
                <Switch value={account.notify[n.k]} onValueChange={(v) => void notify(n.k, v)} trackColor={{ true: SIDE.violet, false: '#DDD8EE' }} thumbColor="#FFFFFF" {...({ activeThumbColor: '#FFFFFF' } as object)} accessibilityLabel={n.t} testID={`account-notify-${n.k}`} />
              </View>
            </View>
          ))}
        </View>

        {/* 22 Dec audit: the simple Profile still reaches the rest of Beemy (live mode and voice, the
            Google account, the research runs), one quiet row each. */}
        <View style={st.box}>
          {MORE.map((m, i) => (
            <View key={m.path}>
              {i ? <View style={st.line} /> : null}
              <Pressable accessibilityRole="button" accessibilityLabel={tr ? m.tr : m.en} onPress={() => router.push(m.path as never)} style={st.row} testID={`account-more-${m.id}`}>
                <Ionicons name={m.icon} size={19} color={SIDE.violet} />
                <T f="semibold" size={15} style={{ flex: 1 }}>{tr ? m.tr : m.en}</T>
                <Ionicons name="chevron-forward" size={18} color={SIDE.sub} />
              </Pressable>
            </View>
          ))}
        </View>

        <View style={[st.box, st.rowBox]}>
          <View style={st.lang}>
            {(['tr', 'en'] as const).map((l) => (
              <Pressable key={l} accessibilityRole="button" accessibilityState={{ selected: language === l }} onPress={() => void setLanguage(l)} style={[st.langPill, language === l && { backgroundColor: SIDE.night }]} testID={`account-lang-${l}`}>
                <T f="bold" size={13} color={language === l ? '#FFFFFF' : SIDE.sub}>{l.toUpperCase()}</T>
              </Pressable>
            ))}
          </View>
          <View style={{ flex: 1 }} />
          <Round icon="log-out-outline" label={tr ? 'Çıkış yap' : 'Sign out'} onPress={() => void signOut()} bg="#FCE6E8" fg="#B4303B" id="account-sign-out" />
        </View>
      </ScrollView>

      {sheet ? (
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={StyleSheet.absoluteFill} pointerEvents="box-none">
          <Pressable accessibilityLabel={tr ? 'Kapat' : 'Close'} onPress={close} style={st.backdrop} />
          <View style={[st.sheet, { paddingBottom: insets.bottom + 18 }]} testID={`account-sheet-${sheet.kind}`}>
            <View style={st.grab} />
            {sheet.kind === 'cardInfo' ? (
              <>
                <PayCard card={sheet.card} onPress={() => undefined} />
                <View style={st.sheetRow}>
                  <View style={{ flex: 1 }} />
                  <Round icon="trash-outline" label={tr ? 'Kartı kaldır' : 'Remove card'} onPress={() => { removeCard(sheet.card.id); close(); toast(tr ? 'Kartı kaldırdım.' : 'Card removed.'); }} bg="#FCE6E8" fg="#B4303B" id="account-card-remove" />
                </View>
              </>
            ) : (
              <>
                <T f="bold" size={17}>{sheetTitle}</T>
                <TextInput
                  value={a}
                  onChangeText={(t) => setA(sheet.kind === 'card' ? t.replace(/\D/g, '').slice(0, 19).replace(/(\d{4})(?=\d)/g, '$1 ') : t)}
                  autoFocus
                  style={st.input}
                  placeholder={sheet.kind === 'card' ? (tr ? 'Kart numarası' : 'Card number') : sheet.kind === 'password' ? (tr ? 'Yeni şifre' : 'New password') : ''}
                  placeholderTextColor="#77728F"
                  secureTextEntry={sheet.kind === 'password'}
                  keyboardType={sheet.kind === 'card' ? 'number-pad' : sheet.kind === 'email' ? 'email-address' : 'default'}
                  autoCapitalize={sheet.kind === 'name' ? 'words' : 'none'}
                  autoComplete={sheet.kind === 'card' ? 'off' : undefined}
                  accessibilityLabel={sheetTitle}
                  testID="account-input-a"
                />
                {sheet.kind === 'password' || sheet.kind === 'card' ? (
                  <TextInput
                    value={b}
                    onChangeText={(t) => setB(sheet.kind === 'card' ? t.replace(/\D/g, '').slice(0, 4).replace(/^(\d{2})(\d)/, '$1/$2') : t)}
                    style={st.input}
                    placeholder={sheet.kind === 'card' ? (tr ? 'AA/YY' : 'MM/YY') : tr ? 'Tekrar' : 'Again'}
                    placeholderTextColor="#77728F"
                    secureTextEntry={sheet.kind === 'password'}
                    keyboardType={sheet.kind === 'card' ? 'number-pad' : 'default'}
                    autoCapitalize="none"
                    maxLength={sheet.kind === 'card' ? 5 : undefined}
                    accessibilityLabel={sheet.kind === 'card' ? (tr ? 'Son kullanma tarihi' : 'Expiry date') : tr ? 'Şifre tekrar' : 'Password again'}
                    testID="account-input-b"
                  />
                ) : null}
                <View style={st.sheetRow}>
                  {sheet.kind === 'card' ? <T f="medium" size={12} color={SIDE.sub} style={{ flex: 1 }}>{tr ? 'Sadece son 4 hane saklanır.' : 'Only the last 4 digits are kept.'}</T> : <View style={{ flex: 1 }} />}
                  <Round icon="checkmark" label={tr ? 'Kaydet' : 'Save'} onPress={save} bg={SIDE.violet} id="account-save" />
                </View>
              </>
            )}
          </View>
        </KeyboardAvoidingView>
      ) : null}
    </View>
  );
}

const st = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#FBFAFF' },
  hero: { flexDirection: 'row', alignItems: 'center', gap: 14, backgroundColor: SIDE.violet, borderRadius: 26, padding: 16, overflow: 'hidden' },
  heroBlob: { position: 'absolute', right: -50, top: -60, width: 170, height: 170, borderRadius: 85, backgroundColor: '#FFFFFF22' },
  faceRing: { width: 62, height: 62, borderRadius: 31, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center' },
  face: { width: 56, height: 56, borderRadius: 28 },
  round: { width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center' },
  box: { backgroundColor: '#FFFFFF', borderRadius: 24, padding: 14, gap: 10, elevation: 2, shadowColor: '#2A2470', shadowOpacity: 0.06, shadowRadius: 10, shadowOffset: { width: 0, height: 2 } },
  boxHead: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  rowBox: { flexDirection: 'row', alignItems: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 44 },
  line: { height: 1, backgroundColor: '#F0EDF8' },
  pay: { width: 176, height: 108, borderRadius: 18, padding: 14, justifyContent: 'space-between', overflow: 'hidden' },
  payGlow: { position: 'absolute', right: -40, bottom: -50, width: 150, height: 150, borderRadius: 75, opacity: 0.8 },
  payEmpty: { backgroundColor: '#F5F3FC', borderWidth: 2, borderStyle: 'dashed', borderColor: '#D9D3F5', alignItems: 'center', justifyContent: 'center' },
  chip: { width: 30, height: 22, borderRadius: 5, backgroundColor: '#FFE7A3CC' },
  payFoot: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end' },
  lang: { flexDirection: 'row', backgroundColor: '#F5F3FC', borderRadius: 20, padding: 3 },
  langPill: { paddingHorizontal: 16, paddingVertical: 8, borderRadius: 17 },
  backdrop: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, backgroundColor: '#1B153066' },
  sheet: { position: 'absolute', left: 0, right: 0, bottom: 0, backgroundColor: '#FFFFFF', borderTopLeftRadius: 28, borderTopRightRadius: 28, paddingHorizontal: 20, paddingTop: 10, gap: 12 },
  grab: { alignSelf: 'center', width: 40, height: 5, borderRadius: 3, backgroundColor: '#DDD8EE' },
  input: { height: 52, borderRadius: 16, backgroundColor: '#F5F3FC', paddingHorizontal: 16, fontFamily: fonts.semibold, fontSize: 16, color: SIDE.ink },
  sheetRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
});
