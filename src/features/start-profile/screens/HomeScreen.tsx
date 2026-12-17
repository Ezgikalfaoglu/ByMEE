import { Ionicons } from '@expo/vector-icons';
import { router, useFocusEffect, type Href } from 'expo-router';
import { listMyTasks } from '@/features/task-tools/data/myTasks.mock';
import { taskHref } from '@/features/task-tools/lib/myTasks';
import type { MyTask } from '@/features/task-tools/types';
import { formatMoney } from '@/utils/formatMoney';
import { useCallback, useEffect, useState } from 'react';
import { Pressable, Switch, TextInput, View } from 'react-native';
import { StateView, useToast } from '@/components';
import { useApp } from '../app-context';
import { BeemyFeed } from '../components/BeemyFeed';
import { HomeTools } from '../components/HomeTools';
import { authService } from '../auth/auth-service';
import { emailIsValid, validateCode, validateCredentials, validateSignUp, type FormErrors } from '../auth/validation';
import { getVoiceAvailability } from '../voice/voice-service';
import { firstName, greeting, useProfile } from '../lib/greeting';
import { BackTitle, C, Chip, Field, go, Label, Mascot, Page, Primary, Social, styles, TextLink, translateErrors, type AuthKind } from '../components/ScreenParts';

export function HomeScreen() {
  const { language } = useApp(); const tr = language === 'tr'; const toast = useToast();
  const profile = useProfile();
  // The "Next step" card shows the first task that needs you (else the first running one) and opens it,
  // the same way its card on 20 · My tasks does. Read again when Home comes back into view.
  const [next, setNext] = useState<MyTask | null>(null);
  useFocusEffect(useCallback(() => {
    let live = true;
    listMyTasks().then(({ data }) => { if (live) setNext(data.find((t) => t.group === 'needs_you') ?? data.find((t) => t.group === 'running') ?? null); }, () => undefined);
    return () => { live = false; };
  }, []));
  const nextTitle = next ? (next.action === 'approve' ? (tr ? `Onayla: ${next.title.tr}` : `Approve: ${next.title.en}`) : next.action === 'answer' ? (tr ? `Yanıtla: ${next.title.tr}` : `Answer: ${next.title.en}`) : (tr ? next.title.tr : next.title.en)) : (tr ? 'Bekleyen görev yok' : 'Nothing needs you');
  const nextDetail = next ? [tr ? next.detail.tr : next.detail.en, next.amount !== undefined ? formatMoney(next.amount) : null].filter(Boolean).join(' · ') : '';
  return <Page><View style={styles.homeHero}><Label color={C.soft} size={15}>{`${greeting(new Date().getHours(), tr)}, ${firstName(profile.name)}`}</Label><Label color={C.white} size={29} weight="700" style={{ maxWidth: 220 }}>{tr ? 'Bugün 3 görevini takip ediyorum.' : "I'm on 3 tasks for you today."}</Label><Label color={C.soft} size={14}>{tr ? 'Bir tanesi onayınızı bekliyor.' : 'One needs your OK.'}</Label><Mascot mood="home" width={190} style={styles.homeMascot} /></View><Pressable accessibilityRole="button" accessibilityLabel={tr ? 'Sesli giriş' : 'Voice input'} onPress={() => go('/voice')} style={styles.homeMic}><Ionicons name="mic-outline" size={32} color={C.white} /></Pressable><View style={styles.homeCards}><View style={styles.nextCard}><View style={styles.nextMeta}><View style={styles.nextPill}><View style={styles.goldDot} /><Label color={C.night} size={12} weight="700">{tr ? 'Sıradaki adım' : 'Next step'}</Label></View><Label color={C.muted} size={12}>{tr ? '2 dakika' : 'Takes 2 min'}</Label></View><Label size={24} weight="700">{nextTitle}</Label><View style={styles.nextMeta}><Label color={C.muted} size={14} style={styles.flexOne}>{nextDetail}</Label><Pressable accessibilityRole="button" accessibilityLabel={tr ? 'Sıradaki görev ayrıntıları' : 'Next task details'} disabled={!next} onPress={() => next && router.push(taskHref(next) as Href)} style={styles.nextArrow}><Ionicons name="chevron-forward" size={20} color={C.white} /></Pressable></View></View><View style={styles.statsRow}><View style={[styles.statCard, { backgroundColor: C.blue }]}><Label color={C.muted} size={13} weight="700">{tr ? 'Bu hafta' : 'This week'}</Label><Label size={32} weight="700">73%</Label><Label color={C.muted} size={12}>{tr ? '11 görevden 8’i tamamlandı' : '8 of 11 tasks done'}</Label></View><View style={[styles.statCard, { backgroundColor: C.cream }]}><Label color={C.muted} size={13} weight="700">{tr ? 'Tasarruf' : 'Saved'}</Label><Label size={32} weight="700">₺1.240</Label><Label color={C.muted} size={12}>{tr ? 'Fiyat takibiyle' : 'From price tracking'}</Label></View></View><HomeTools tr={tr} /></View><BeemyFeed lang={language} /></Page>;
}

export default HomeScreen;
