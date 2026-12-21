import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, Switch, TextInput, View } from 'react-native';
import { StateView, useToast } from '@/components';
import { useApp } from '../app-context';
import { authService } from '../auth/auth-service';
import { emailIsValid, validateCode, validateCredentials, validateSignUp, type FormErrors } from '../auth/validation';
import { getVoiceAvailability } from '../voice/voice-service';
import { useProfile } from '../lib/greeting';
import { BackTitle, C, Chip, Field, go, Label, Mascot, Page, Primary, Social, styles, TextLink, translateErrors, type AuthKind } from '../components/ScreenParts';
import { HomeTools } from '../components/HomeTools';

export function ProfileScreen() {
  const { language } = useApp(); const tr = language === 'tr'; const toast = useToast();
  const profile = useProfile();
  const initials = profile.name.trim().split(/\s+/).map((w) => w[0]).slice(0, 2).join('').toLocaleUpperCase(tr ? 'tr' : 'en');
  const rows = [{ icon: 'sparkles-outline' as const, title: tr ? 'Öğrendiklerim' : 'What I learned', detail: tr ? '12 örnek tercih' : '12 sample preferences', path: '/profile/learned' }, { icon: 'flask-outline' as const, title: tr ? 'Karar ikizim' : 'Decision twin', detail: tr ? 'Örnek eşleşme: %90' : 'Example match: 90%', path: '/profile/decision-twin' }, { icon: 'globe-outline' as const, title: tr ? 'Bağlı kaynaklar' : 'Connected sources', detail: tr ? '4 kaynak bağlı' : '4 connected sources', path: '/profile/sources' }, { icon: 'notifications-outline' as const, title: tr ? 'Kurallar' : 'Rules', detail: tr ? 'Örnek: 4 kural' : 'Example: 4 rules', path: '/profile/rules' }, { icon: 'shield-checkmark-outline' as const, title: tr ? 'İzinler' : 'Permissions', detail: tr ? 'Ödemeler için önce sor' : 'Ask first before payments', path: '/profile/permissions' }, { icon: 'library-outline' as const, title: tr ? 'Araştırma' : 'Research', detail: tr ? '30 senaryo · A/B koşuları' : '30 scenarios · A/B runs', path: '/research' }, { icon: 'stats-chart-outline' as const, title: tr ? 'Değerlendirme özeti' : 'Evaluation summary', detail: tr ? 'Koşuların sonuçları' : 'Results of the runs', path: '/research/summary' }];
  return <Page><View style={styles.profileHero}><Pressable onPress={() => go('/profile/settings')} accessibilityRole="button" accessibilityLabel={tr ? 'Ayarlar' : 'Settings'} style={styles.settingsButton}><Ionicons name="options-outline" size={21} color={C.white} /></Pressable><View style={styles.avatar}><Label color={C.white} size={23} weight="700">{initials}</Label></View><Label color={C.white} size={26} weight="700">{profile.name}</Label><Label color={C.soft} size={13}>{tr ? 'Örnek profil · değerler temsilidir' : 'Example profile · illustrative values'}</Label><Mascot mood="profile" width={130} style={styles.profileMascot} /><View style={styles.profileStats}>{[[tr ? 'Tamamlanan görev' : 'Tasks done', '48'], [tr ? 'Kazanılan süre' : 'Time saved', '21 h'], [tr ? 'Tasarruf' : 'Saved', '₺3.420']].map(([a, b]) => <View key={a} style={styles.profileStat}><Label color={C.muted} size={12} weight="700">{a}</Label><Label size={20} weight="700">{b}</Label></View>)}</View></View><View style={styles.profileList}>{rows.map((row, i) => <View key={row.title}><Pressable disabled={!row.path} onPress={() => row.path ? go(row.path) : toast(tr ? 'Bu özellik henüz kullanılamıyor.' : 'This feature is not available yet.')} accessibilityRole="button" accessibilityLabel={row.title} accessibilityState={{ disabled: !row.path }} style={styles.profileRow}><View style={styles.iconBox}><Ionicons name={row.icon} size={18} color={C.night} /></View><View style={styles.flexOne}><Label weight="700">{row.title}</Label><Label color={C.muted} size={12}>{row.detail}</Label></View><Ionicons name="chevron-forward" size={18} color={C.muted} /></Pressable>{i < rows.length - 1 ? <View style={styles.divider} /> : null}</View>)}</View><View style={{ paddingHorizontal: 16, paddingTop: 16 }}><HomeTools tr={tr} /></View><View style={styles.flexOne} /></Page>;
}

export default ProfileScreen;
