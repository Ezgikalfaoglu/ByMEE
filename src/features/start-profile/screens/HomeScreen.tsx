import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, Switch, TextInput, View } from 'react-native';
import { StateView, useToast } from '@/components';
import { useApp } from '../app-context';
import { authService } from '../auth/auth-service';
import { emailIsValid, validateCode, validateCredentials, validateSignUp, type FormErrors } from '../auth/validation';
import { getVoiceAvailability } from '../voice/voice-service';
import { firstName, greeting, useProfile } from '../lib/greeting';
import { BackTitle, C, Chip, Field, go, Label, Mascot, Page, Primary, Social, styles, TextLink, translateErrors, type AuthKind } from '../components/ScreenParts';

export function HomeScreen() {
  const { language } = useApp(); const tr = language === 'tr'; const toast = useToast();
  const profile = useProfile();
  return <Page><View style={styles.homeHero}><Label color={C.soft} size={15}>{`${greeting(new Date().getHours(), tr)}, ${firstName(profile.name)}`}</Label><Label color={C.white} size={29} weight="700" style={{ maxWidth: 220 }}>{tr ? 'Bugün 3 görevini takip ediyorum.' : "I'm on 3 tasks for you today."}</Label><Label color={C.soft} size={14}>{tr ? 'Bir tanesi onayınızı bekliyor.' : 'One needs your OK.'}</Label><Mascot mood="home" width={190} style={styles.homeMascot} /></View><Pressable accessibilityRole="button" accessibilityLabel={tr ? 'Sesli giriş' : 'Voice input'} onPress={() => go('/voice')} style={styles.homeMic}><Ionicons name="mic-outline" size={32} color={C.white} /></Pressable><View style={styles.homeCards}><View style={styles.nextCard}><View style={styles.nextMeta}><View style={styles.nextPill}><View style={styles.goldDot} /><Label color={C.night} size={12} weight="700">{tr ? 'Sıradaki adım' : 'Next step'}</Label></View><Label color={C.muted} size={12}>{tr ? '2 dakika' : 'Takes 2 min'}</Label></View><Label size={24} weight="700">{tr ? 'Antalya otelini onayla' : 'Approve the Antalya hotel'}</Label><View style={styles.nextMeta}><Label color={C.muted} size={14} style={styles.flexOne}>Lara Kervan · {tr ? '3 gece' : '3 nights'} · ₺8.450</Label><Pressable accessibilityRole="button" accessibilityLabel={tr ? 'Sıradaki görev ayrıntıları' : 'Next task details'} onPress={() => router.push('/task/task-antalya/approve?actionId=book-antalya')} style={styles.nextArrow}><Ionicons name="chevron-forward" size={20} color={C.white} /></Pressable></View></View><View style={styles.statsRow}><View style={[styles.statCard, { backgroundColor: C.blue }]}><Label color={C.muted} size={13} weight="700">{tr ? 'Bu hafta' : 'This week'}</Label><Label size={32} weight="700">73%</Label><Label color={C.muted} size={12}>{tr ? '11 görevden 8’i tamamlandı' : '8 of 11 tasks done'}</Label></View><View style={[styles.statCard, { backgroundColor: C.cream }]}><Label color={C.muted} size={13} weight="700">{tr ? 'Tasarruf' : 'Saved'}</Label><Label size={32} weight="700">₺1.240</Label><Label color={C.muted} size={12}>{tr ? 'Fiyat takibiyle' : 'From price tracking'}</Label></View></View></View><View style={styles.flexOne} /></Page>;
}

export default HomeScreen;
