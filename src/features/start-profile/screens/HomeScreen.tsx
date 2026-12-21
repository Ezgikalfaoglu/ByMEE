import { Ionicons } from '@expo/vector-icons';
import { router, useFocusEffect, type Href } from 'expo-router';
import { listMyTasks } from '@/features/task-tools/data/myTasks.mock';
import { taskHref } from '@/features/task-tools/lib/myTasks';
import type { MyTask } from '@/features/task-tools/types';
import { formatMoney } from '@/utils/formatMoney';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, Switch, TextInput, View } from 'react-native';
import { StateView, useToast } from '@/components';
import { useApp } from '../app-context';
import { AgentCard } from '@/features/proactive/components/AgentParts';
import { TalkingBeemy } from '@/features/proactive/components/TalkingBeemy';
import { agentLine, say } from '@/features/proactive/speech';
import { useAgent } from '@/features/proactive/useAgent';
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
  // 21 Dec: Beemy works in the background and comes back with one decision (the advisor's feedback).
  const agent = useAgent();
  // Beemy says it when the holiday is ready or booked (once each); the card keeps one sentence.
  const spoken = useRef<string | null>(null);
  useEffect(() => {
    if ((agent.phase === 'ready' || agent.phase === 'booked') && spoken.current !== agent.phase) {
      spoken.current = agent.phase;
      void say(agentLine(agent, tr), tr);
    }
  }, [agent, tr]);
  const hero = agent.phase === 'booked'
    ? { title: tr ? 'Tatilin hazır.' : 'Your holiday is set.', sub: tr ? 'Rezerve ettim, takvimine ekledim.' : 'Booked and added to your calendar.' }
    : agent.phase === 'working'
      ? { title: tr ? 'Senin için tatil planlıyorum.' : "I'm planning your holiday.", sub: tr ? 'Sana sormadan.' : 'No questions asked.' }
      : { title: tr ? 'Gerisini hallettim.' : 'I did the rest.', sub: tr ? 'Senden tek bir karar.' : 'Just one decision for you.' };
  const nextDetail = next ? [tr ? next.detail.tr : next.detail.en, next.amount !== undefined ? formatMoney(next.amount) : null].filter(Boolean).join(' · ') : '';
  return <Page><View style={styles.homeHero}><Label color={C.soft} size={15}>{`${greeting(new Date().getHours(), tr)}, ${firstName(profile.name)}`}</Label><Label color={C.white} size={29} weight="700" style={{ maxWidth: 220 }}>{hero.title}</Label><Label color={C.soft} size={14} style={{ maxWidth: 200 }}>{hero.sub}</Label><TalkingBeemy mood="home" width={190} style={styles.homeMascot} /></View><Pressable accessibilityRole="button" accessibilityLabel={tr ? 'Sesli giriş' : 'Voice input'} onPress={() => go('/voice')} style={styles.homeMic}><Ionicons name="mic-outline" size={32} color={C.white} /></Pressable><View style={styles.homeCards}><AgentCard agent={agent} tr={tr} />{next ? <Pressable accessibilityRole="button" accessibilityLabel={tr ? 'Diğer işler' : 'Other tasks'} onPress={() => router.push(taskHref(next) as Href)} style={styles.otherRow}><Label color={C.muted} size={13} style={styles.flexOne}>{tr ? `Diğer işler · ${nextTitle}` : `Other tasks · ${nextTitle}`}</Label><Ionicons name="chevron-forward" size={18} color={C.muted} /></Pressable> : null}</View></Page>;
}

export default HomeScreen;
