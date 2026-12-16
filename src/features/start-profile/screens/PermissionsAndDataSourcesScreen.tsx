import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, Switch, TextInput, View } from 'react-native';
import { StateView, useToast } from '@/components';
import { useApp } from '../app-context';
import { authService } from '../auth/auth-service';
import { emailIsValid, validateCode, validateCredentials, validateSignUp, type FormErrors } from '../auth/validation';
import { getVoiceAvailability } from '../voice/voice-service';
import { BackTitle, C, Chip, Field, go, Label, Mascot, Page, Primary, Social, styles, TextLink, translateErrors, type AuthKind } from '../components/ScreenParts';

export function PermissionsAndDataSourcesScreen() {
  const { language, sourceChoices, setSourceChoices, setConsent } = useApp(); const tr = language === 'tr'; const toast = useToast();
  const [mic, setMic] = useState(true); const [contacts, setContacts] = useState(false); const [location, setLocation] = useState(false); const [payments, setPayments] = useState(false);
  const rows = [
    { name: tr ? 'Mikrofon' : 'Microphone', sub: tr ? 'İsteklerinizi duymak için' : 'To hear your requests', icon: 'mic-outline' as const, value: mic, change: setMic },
    { name: tr ? 'Takvim' : 'Calendar', sub: tr ? 'Boş zaman bul, etkinlik ekle' : 'Find free time, add events', icon: 'calendar-outline' as const, value: sourceChoices.calendar, change: (v: boolean) => setSourceChoices({ ...sourceChoices, calendar: v }) },
    { name: tr ? 'E-posta' : 'Email', sub: tr ? 'Salt okunur. Siz onaylamadan göndermem' : 'Read only. I never send without you', icon: 'mail-outline' as const, value: sourceChoices.email, change: (v: boolean) => setSourceChoices({ ...sourceChoices, email: v }) },
    { name: tr ? 'Kişiler' : 'Contacts', sub: tr ? 'Kime mesaj gönderileceği' : 'Who to message', icon: 'person-outline' as const, value: contacts, change: setContacts },
    { name: tr ? 'Konum' : 'Location', sub: tr ? 'Yakındaki seçenekler' : 'Nearby options', icon: 'globe-outline' as const, value: location, change: setLocation },
    { name: tr ? 'Ödemeler' : 'Payments', sub: tr ? 'Her zaman önce sorarım' : 'I always ask first', icon: 'card-outline' as const, value: payments, change: setPayments },
  ];
  return <Page><View style={styles.permissionHero}><Label color={C.muted} size={14}>{tr ? 'Adım 2 / 4' : 'Step 2 of 4'}</Label><Label size={30} weight="700" style={{ maxWidth: 210, flexShrink: 1 }}>{tr ? 'Neleri kullanabilirim?' : 'What can I use?'}</Label><Label color={C.muted} size={14} style={{ maxWidth: 210 }}>{tr ? 'Yalnızca rahat olduğunuz izinleri açın.' : "Turn on only what you're comfortable with."}</Label><Mascot mood="permissions" width={120} style={styles.permissionMascot} /></View><View style={styles.permissionList}>{rows.map((row, i) => <View key={row.name}><View style={styles.permissionRow}><View style={styles.iconBox}><Ionicons name={row.icon} size={19} color={C.night} /></View><View style={styles.flexOne}><Label weight="700">{row.name}</Label><Label size={12} color={C.muted}>{row.sub}</Label></View>{row.name === (tr ? 'Ödemeler' : 'Payments') ? <View style={styles.askTag}><Label size={12} color="#795500" weight="700">{tr ? 'Önce sor' : 'Ask first'}</Label></View> : <Switch value={row.value} onValueChange={row.change} trackColor={{ false: '#817C95', true: C.night }} thumbColor={C.white} accessibilityLabel={row.name} />}</View>{i < rows.length - 1 ? <View style={styles.divider} /> : null}</View>)}</View><Label color={C.muted} size={12} center>{tr ? 'Seçimlerinizi istediğiniz zaman değiştirebilirsiniz. Henüz gerçek bir hesap bağlanmadı.' : 'You can change your choices anytime. No accounts are connected yet.'}</Label><View style={styles.flexOne} /><Primary label={tr ? 'Devam' : 'Continue'} onPress={() => { setConsent(true); toast(tr ? 'Seçimler bu oturum için kaydedildi.' : 'Choices saved for this session.'); go('/onboarding/about-you'); }} /></Page>;
}

export default PermissionsAndDataSourcesScreen;
