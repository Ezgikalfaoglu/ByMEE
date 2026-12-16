import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useState } from 'react';
import { Modal, Pressable, Share, StyleSheet, Switch, View } from 'react-native';
import { AppText, confirm, StateView, useToast } from '@/components';
import { markSignedOut } from '@/storage/settings';
import { useApp } from '../app-context';
import { useLanguagePreference } from '../lib/useLanguagePreference';
import { useProfile } from '../lib/greeting';
import { readLearnedItems, readRules, readSourceItems, readVoicePreference, readWakePreference, saveVoicePreference, saveWakePreference } from '../data/personalization';
import { C } from '../components/ScreenParts';
import { DetailHeader, DetailPage, SectionLabel, detailStyles as ds, webTabKeyboardProps } from '../components/PersonalizationParts';

const voices = ['Butter', 'Breeze', 'Ember'];
export function SettingsAndAccountScreen() {
  const profile = useProfile();
  const { language } = useApp();
  const { changeLanguage, failed, retry } = useLanguagePreference(); const tr = language === 'tr'; const toast = useToast();
  const [voice, setVoice] = useState(readVoicePreference); const [wake, setWake] = useState(readWakePreference); const [privacyOpen, setPrivacyOpen] = useState(false); const [signOutOpen, setSignOutOpen] = useState(false);
  const exportData = async () => {
    try {
      await Share.share({ title: tr ? 'ByMEE verileriniz' : 'Your ByMEE data', message: JSON.stringify({ profile: { name: profile.name, email: profile.email, language }, preferences: readLearnedItems(), sources: readSourceItems(), rules: readRules() }, null, 2) });
    } catch { toast(tr ? 'Dışa aktarma bu ortamda kullanılamıyor; veri paylaşılmadı.' : 'Export is unavailable in this environment; no data was shared.'); }
  };
  const signOut = async () => {
    try {
      await markSignedOut();
      setSignOutOpen(false);
      router.dismissAll();
      router.replace('/onboarding' as never);
    } catch { toast(tr ? 'Çıkış kaydedilemedi. Tekrar deneyin.' : 'Sign-out could not be saved. Please try again.'); }
  };
  const deleteAccount = async () => {
    const yes = await confirm({ title: tr ? 'Hesap silinsin mi?' : 'Delete account?', message: tr ? 'Silme servisi yapılandırılmadı. Devam ederseniz hiçbir hesap verisi silinmeyecek.' : 'Account deletion is not configured. No account data will be deleted.', confirmLabel: tr ? 'Anladım' : 'Understood', cancelLabel: tr ? 'Vazgeç' : 'Cancel', destructive: true });
    if (yes) toast(tr ? 'Gerçek hesap silinmedi; bu prototipte böyle bir servis yok.' : 'No real account was deleted; this service is not configured.');
  };
  const row = (icon: string, title: string, trailing: React.ReactNode, onPress: () => void, label = title) => <Pressable key={title} accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={({ pressed }) => [s.settingRow, pressed && ds.pressed]}><View style={ds.icon}><Ionicons name={icon as never} size={18} color={C.night} /></View><AppText style={ds.flex}>{title}</AppText>{trailing}</Pressable>;
  return <DetailPage>
    <DetailHeader title={tr ? 'Ayarlar' : 'Settings'} heading={tr ? 'Hesabınız' : 'Your account'} note={profile.email} noteTop={166} height={200} mascot="settings" mascotLabel={tr ? 'Beemy karşılıyor' : 'Beemy welcoming'} mascotTop={86} />
    <View style={s.content}>
      <SectionLabel>{tr ? 'Dil' : 'Language'}</SectionLabel>
      <View style={s.segment} accessibilityRole="tablist" accessibilityLabel={tr ? 'Uygulama dili' : 'App language'}>{(['en', 'tr'] as const).map((lang) => <Pressable key={lang} accessibilityRole="tab" {...webTabKeyboardProps} aria-selected={language === lang} accessibilityState={{ selected: language === lang }} accessibilityLabel={lang === 'en' ? 'English' : 'Türkçe'} onPress={() => void changeLanguage(lang)} style={[s.language, language === lang && s.selected]}><AppText style={[s.languageText, language === lang && s.selectedText]}>{lang === 'en' ? 'English' : 'Türkçe'}</AppText></Pressable>)}</View>
      {failed ? <StateView state="error" message={tr ? 'Dil tercihi bu cihaza kaydedilemedi.' : 'The language preference could not be saved on this device.'} actionLabel={tr ? 'Tekrar dene' : 'Try again'} onAction={() => void retry()} /> : null}
      <SectionLabel>{tr ? 'Ses' : 'Voice'}</SectionLabel>
      <View style={s.group}>
        {row('volume-high-outline', tr ? 'Beemy’nin sesi' : "Beemy's voice", <View style={s.trailing}><AppText style={s.voiceName}>{voices[voice]}</AppText><Ionicons name="chevron-forward" size={18} color={C.muted} /></View>, () => { const next = (voice + 1) % voices.length; saveVoicePreference(next); setVoice(next); }, tr ? 'Beemy sesini değiştir' : 'Change Beemy voice')}
        <View style={ds.divider} />
        <View style={s.settingRow}><View style={ds.icon}><Ionicons name="mic-outline" size={18} color={C.night} /></View><AppText style={ds.flex}>{tr ? '“Hey Beemy” ile uyandır' : 'Wake with “Hey Beemy”'}</AppText><Switch value={wake} onValueChange={(enabled) => { saveWakePreference(enabled); setWake(enabled); }} accessibilityLabel={tr ? 'Hey Beemy ile uyandır' : 'Wake with Hey Beemy'} accessibilityHint={tr ? 'Mikrofon dinleme bu prototipte etkin değil.' : 'Background microphone listening is not active in this prototype.'} trackColor={{ false: '#817C95', true: C.night }} thumbColor={C.white} /></View>
      </View>
      <SectionLabel>{tr ? 'Gizlilik' : 'Privacy'}</SectionLabel>
      <View style={s.group}>
        {row('lock-closed-outline', tr ? 'Veri ve gizlilik' : 'Data and privacy', <Ionicons name="chevron-forward" size={18} color={C.muted} />, () => setPrivacyOpen(true))}
        <View style={ds.divider} />
        {row('document-outline', tr ? 'Verilerimi dışa aktar' : 'Export my data', <Ionicons name="chevron-forward" size={18} color={C.muted} />, () => void exportData())}
      </View>
      <View style={s.accountGroup}>
        <Pressable accessibilityRole="button" onPress={() => setSignOutOpen(true)} style={s.accountAction}><AppText style={s.accountText}>{tr ? 'Çıkış yap' : 'Log out'}</AppText></Pressable>
        <View style={ds.divider} />
        <Pressable accessibilityRole="button" accessibilityLabel={tr ? 'Hesabı sil' : 'Delete account'} onPress={() => void deleteAccount()} style={s.accountAction}><AppText style={s.deleteText}>{tr ? 'Hesabı sil' : 'Delete account'}</AppText></Pressable>
      </View>
    </View>
    <Modal visible={signOutOpen} transparent animationType="fade" onRequestClose={() => setSignOutOpen(false)}>
      <View style={s.shade}><View style={s.dialog}>
        <AppText accessibilityRole="header" style={s.dialogTitle}>{tr ? 'Yerel demodan çıkılsın mı?' : 'Sign out of this demo?'}</AppText>
        <AppText style={s.dialogBody}>{tr ? 'Bu prototipte gerçek bir hesap oturumu yok.' : 'This prototype has no real authenticated account session.'}</AppText>
        <Pressable accessibilityRole="button" onPress={() => void signOut()} style={s.close}><AppText style={s.closeText}>{tr ? 'Çıkış yap' : 'Sign out'}</AppText></Pressable>
        <Pressable accessibilityRole="button" onPress={() => setSignOutOpen(false)} style={s.cancel}><AppText>{tr ? 'İptal' : 'Cancel'}</AppText></Pressable>
      </View></View>
    </Modal>
    <Modal visible={privacyOpen} transparent animationType="fade" onRequestClose={() => setPrivacyOpen(false)}><View style={s.shade}><View style={s.dialog}><AppText accessibilityRole="header" style={s.dialogTitle}>{tr ? 'Veri ve gizlilik' : 'Data and privacy'}</AppText><AppText style={s.dialogBody}>{tr ? 'Bu prototip gerçek kişisel hesaplara veya kaynaklara bağlı değil. Ekranlardaki veriler örnektir; üçüncü taraflarla paylaşılmaz.' : 'This prototype is not connected to real personal accounts or data sources. Screen data is illustrative and is not shared with third parties.'}</AppText><Pressable accessibilityRole="button" onPress={() => setPrivacyOpen(false)} style={s.close}><AppText style={s.closeText}>{tr ? 'Kapat' : 'Close'}</AppText></Pressable></View></View></Modal>
  </DetailPage>;
}
export default SettingsAndAccountScreen;

const s = StyleSheet.create({
  content: { paddingHorizontal: 16, paddingTop: 18, paddingBottom: 24, gap: 10 }, segment: { borderRadius: 22, backgroundColor: C.white, padding: 4, flexDirection: 'row', gap: 4 }, language: { flex: 1, minHeight: 40, borderRadius: 18, alignItems: 'center', justifyContent: 'center' }, selected: { backgroundColor: C.night }, languageText: { fontFamily: 'PlusJakartaSans_600SemiBold', fontSize: 13, color: C.muted }, selectedText: { color: C.white },
  group: { backgroundColor: C.white, borderRadius: 24, paddingHorizontal: 18 }, settingRow: { minHeight: 58, flexDirection: 'row', alignItems: 'center', gap: 12 }, trailing: { flexDirection: 'row', alignItems: 'center', gap: 10 }, voiceName: { fontFamily: 'PlusJakartaSans_600SemiBold', fontSize: 14 },
  accountGroup: { backgroundColor: C.white, borderRadius: 24, paddingHorizontal: 18 }, accountAction: { minHeight: 46, justifyContent: 'center' }, accountText: { fontFamily: 'PlusJakartaSans_600SemiBold', fontSize: 15 }, deleteText: { fontFamily: 'PlusJakartaSans_600SemiBold', fontSize: 15, color: '#B42348' },
  cancel: { minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  shade: { flex: 1, backgroundColor: '#1B153077', justifyContent: 'center', padding: 24 }, dialog: { backgroundColor: C.bg, borderRadius: 28, padding: 20, gap: 14 }, dialogTitle: { fontFamily: 'PlusJakartaSans_700Bold', fontSize: 20 }, dialogBody: { color: C.muted, fontSize: 14, lineHeight: 21 }, close: { minHeight: 48, backgroundColor: C.night, borderRadius: 24, alignItems: 'center', justifyContent: 'center' }, closeText: { color: C.white, fontFamily: 'PlusJakartaSans_600SemiBold' },
});
