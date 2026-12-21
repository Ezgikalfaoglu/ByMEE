import { Ionicons } from '@expo/vector-icons';
import { router, type Href } from 'expo-router';
import { useEffect, useRef } from 'react';
import { Animated, Pressable, StyleSheet, View } from 'react-native';
import { C, Label } from '@/features/start-profile/components/ScreenParts';
import { STEP_SECONDS, type AgentState, type AgentStep, type StepSource } from '../data/vacation';
import { agentCaption, agentLine, quiet, say, useTalking } from '../speech';
import { ago } from '../useAgent';

export const SOURCE: Record<StepSource, { icon: keyof typeof Ionicons.glyphMap; en: string; tr: string }> = {
  calendar: { icon: 'calendar-outline', en: 'Calendar', tr: 'Takvim' },
  interests: { icon: 'heart-outline', en: 'Your interests', tr: 'İlgi alanların' },
  learned: { icon: 'sparkles-outline', en: 'What I learned', tr: 'Öğrendiklerim' },
  search: { icon: 'airplane-outline', en: 'Travel', tr: 'Ulaşım' },
  email: { icon: 'mail-outline', en: 'E-mail', tr: 'E-posta' },
  price: { icon: 'trending-down-outline', en: 'Price watch', tr: 'Fiyat takibi' },
};

/** A soft pulsing dot: Beemy is working right now. */
export function LiveDot({ color = C.violet }: { color?: string }) {
  const a = useRef(new Animated.Value(0.35)).current;
  useEffect(() => {
    const loop = Animated.loop(Animated.sequence([Animated.timing(a, { toValue: 1, duration: 700, useNativeDriver: false }), Animated.timing(a, { toValue: 0.35, duration: 700, useNativeDriver: false })]));
    loop.start();
    return () => loop.stop();
  }, [a]);
  return <Animated.View style={[s.dot, { backgroundColor: color, opacity: a }]} />;
}

/** One thing Beemy did on its own: what, from where, when. */
export function StepRow({ step, tr, last }: { step: AgentStep; tr: boolean; last?: boolean }) {
  const src = SOURCE[step.source];
  return (
    <View style={s.stepRow} testID={`agent-${step.id}`}>
      <View style={s.rail}>
        <View style={s.icon}><Ionicons name={src.icon} size={17} color={C.night} /></View>
        {last ? null : <View style={s.line} />}
      </View>
      <View style={s.stepBody}>
        <View style={s.stepTop}>
          <Label size={15} weight="700" style={s.flex}>{tr ? step.title.tr : step.title.en}</Label>
          <Label color={C.muted} size={12}>{ago(step.at, tr)}</Label>
        </View>
        <Label color={C.muted} size={13}>{tr ? step.detail.tr : step.detail.en}</Label>
        <View style={s.chip}><Label color={C.night} size={11} weight="700">{tr ? src.tr : src.en}</Label></View>
      </View>
    </View>
  );
}

/** The round "listen" button: Beemy says it out loud. */
export function ListenButton({ text, tr, light = false }: { text: string; tr: boolean; light?: boolean }) {
  const talking = useTalking();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={talking ? (tr ? 'Sustur' : 'Stop') : tr ? 'Beemy’yi dinle' : 'Listen to Beemy'}
      onPress={() => void (talking ? quiet() : say(text, tr))}
      style={[s.listen, light && { backgroundColor: C.white }]}
      testID="agent-listen"
    >
      <Ionicons name={talking ? 'stop' : 'volume-high'} size={20} color={C.night} />
    </Pressable>
  );
}

/**
 * 09 · Home: one card, one sentence, one button (21 Dec: less on screen, Beemy tells the rest).
 */
export function AgentCard({ agent, tr }: { agent: AgentState; tr: boolean }) {
  const caption = agentCaption(agent, tr);
  const line = agentLine(agent, tr);
  if (agent.phase === 'working') {
    const done = agent.steps.length;
    return (
      <Pressable accessibilityRole="button" onPress={() => router.push('/plan' as Href)} style={[s.card, { backgroundColor: C.lavender }]} testID="agent-working">
        <View style={s.pill}><LiveDot /><Label color={C.night} size={12} weight="700">{tr ? 'Haziran tatilin için çalışıyorum' : 'Working on your June holiday'}</Label></View>
        <Label size={18} weight="700">{caption}</Label>
        <View style={s.bar}><View style={[s.barFill, { width: `${Math.round((done / STEP_SECONDS.length) * 100)}%` }]} /></View>
      </Pressable>
    );
  }
  if (agent.phase === 'booked') {
    return (
      <View style={[s.card, { backgroundColor: '#E4F6EF' }]} testID="agent-booked">
        <View style={s.pill}><Ionicons name="checkmark-circle" size={16} color="#067647" /><Label color="#067647" size={12} weight="700">{tr ? 'Tatilin hazır' : 'Holiday booked'}</Label></View>
        <View style={s.meta}>
          <Label size={18} weight="700" style={s.flex}>{caption}</Label>
          <ListenButton text={line} tr={tr} light />
        </View>
      </View>
    );
  }
  return (
    <View style={[s.card, { backgroundColor: C.cream }]} testID="agent-ready">
      <View style={s.pill}><View style={[s.dot, { backgroundColor: C.amber }]} /><Label color={C.night} size={12} weight="700">{agent.phase === 'waiting_payment' ? (tr ? 'Ödeme onayın bekleniyor' : 'Waiting for your payment OK') : tr ? 'Tek kararın kaldı' : 'One decision left'}</Label></View>
      <Label size={20} weight="700">{caption}</Label>
      <View style={s.actions}>
        <Pressable accessibilityRole="button" accessibilityLabel={tr ? 'Kararı gör' : 'See the decision'} onPress={() => router.push('/plan/decide' as Href)} style={s.cta} testID="agent-decide">
          <Label color={C.white} size={15} weight="700">{tr ? 'Kararı gör' : 'See it'}</Label>
        </Pressable>
        <ListenButton text={line} tr={tr} light />
      </View>
    </View>
  );
}

export const s = StyleSheet.create({
  card: { borderRadius: 28, padding: 20, gap: 8 },
  meta: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  pill: { alignSelf: 'flex-start', backgroundColor: C.white, flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 7, paddingHorizontal: 12, borderRadius: 18 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  bar: { height: 6, borderRadius: 3, backgroundColor: C.white, overflow: 'hidden', marginTop: 4 },
  barFill: { height: 6, borderRadius: 3, backgroundColor: C.night },
  arrow: { width: 40, height: 40, borderRadius: 20, backgroundColor: C.night, alignItems: 'center', justifyContent: 'center' },
  actions: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 4 },
  cta: { flex: 1, minHeight: 48, borderRadius: 24, backgroundColor: C.night, alignItems: 'center', justifyContent: 'center' },
  listen: { width: 48, height: 48, borderRadius: 24, backgroundColor: C.lavender, alignItems: 'center', justifyContent: 'center' },
  stepRow: { flexDirection: 'row', gap: 12 },
  rail: { alignItems: 'center', width: 36 },
  icon: { width: 36, height: 36, borderRadius: 18, backgroundColor: C.lavender, alignItems: 'center', justifyContent: 'center' },
  line: { flex: 1, width: 2, backgroundColor: C.line, marginVertical: 4 },
  stepBody: { flex: 1, gap: 4, paddingBottom: 18 },
  stepTop: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  flex: { flex: 1 },
  chip: { alignSelf: 'flex-start', backgroundColor: C.lavender, borderRadius: 10, paddingHorizontal: 8, paddingVertical: 3, marginTop: 2 },
});
