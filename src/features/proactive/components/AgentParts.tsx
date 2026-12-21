import { Ionicons } from '@expo/vector-icons';
import { router, type Href } from 'expo-router';
import { useEffect, useRef } from 'react';
import { Animated, Pressable, StyleSheet, View } from 'react-native';
import { C, Label } from '@/features/start-profile/components/ScreenParts';
import { formatMoney } from '@/utils/formatMoney';
import { hotelById, LEAVE, priceNow, STEP_SECONDS, type AgentState, type AgentStep, type StepSource } from '../data/vacation';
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

/** 09 · Home: where the holiday stands, with the single thing Elif may need to do. */
export function AgentCard({ agent, tr }: { agent: AgentState; tr: boolean }) {
  const pick = hotelById(agent.pickId);
  const booked = hotelById(agent.bookedId);
  if (agent.phase === 'working') {
    const done = agent.steps.length;
    return (
      <Pressable accessibilityRole="button" onPress={() => router.push('/plan' as Href)} style={[s.card, { backgroundColor: C.lavender }]} testID="agent-working">
        <View style={s.meta}>
          <View style={s.pill}><LiveDot /><Label color={C.night} size={12} weight="700">{tr ? 'Şu an çalışıyorum' : 'Working on it now'}</Label></View>
          <Label color={C.muted} size={12}>{tr ? `${done}/${STEP_SECONDS.length} adım` : `${done}/${STEP_SECONDS.length} steps`}</Label>
        </View>
        <Label size={22} weight="700">{tr ? 'Haziran tatilin' : 'Your June holiday'}</Label>
        <Label color={C.muted} size={14}>{agent.current ? (tr ? agent.current.tr : agent.current.en) : ''}</Label>
        <View style={s.bar}><View style={[s.barFill, { width: `${Math.round((done / STEP_SECONDS.length) * 100)}%` }]} /></View>
        <Label color={C.night} size={13} weight="700">{tr ? 'Ne yaptığımı gör ›' : 'See what I am doing ›'}</Label>
      </Pressable>
    );
  }
  if (agent.phase === 'booked' && booked) {
    return (
      <Pressable accessibilityRole="button" onPress={() => router.push('/plan/decide' as Href)} style={[s.card, { backgroundColor: '#E4F6EF' }]} testID="agent-booked">
        <View style={s.pill}><Ionicons name="checkmark-circle" size={16} color="#067647" /><Label color="#067647" size={12} weight="700">{tr ? 'Rezerve edildi' : 'Booked'}</Label></View>
        <Label size={22} weight="700">{booked.name}</Label>
        <Label color={C.muted} size={14}>{tr ? `${LEAVE.text.tr} · takvimine ekledim` : `${LEAVE.text.en} · added to your calendar`}</Label>
      </Pressable>
    );
  }
  if (!pick) return null;
  const drop = pick.prices[0] - priceNow(pick);
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={tr ? 'Kararı gör' : 'See the decision'} onPress={() => router.push('/plan/decide' as Href)} style={[s.card, { backgroundColor: C.cream }]} testID="agent-ready">
      <View style={s.meta}>
        <View style={s.pill}><View style={[s.dot, { backgroundColor: C.amber }]} /><Label color={C.night} size={12} weight="700">{agent.phase === 'waiting_payment' ? (tr ? 'Ödeme onayın bekleniyor' : 'Waiting for your payment OK') : tr ? 'Tek kararın kaldı' : 'One decision left'}</Label></View>
        <Label color={C.muted} size={12}>{tr ? '1 dakika' : '1 min'}</Label>
      </View>
      <Label size={22} weight="700">{pick.name}</Label>
      <Label color={C.muted} size={14}>{`${tr ? pick.place.tr : pick.place.en} · ${tr ? LEAVE.text.tr : LEAVE.text.en} · ${formatMoney(priceNow(pick))}`}</Label>
      {drop > 0 ? <Label color="#067647" size={13} weight="700">{tr ? `Fiyat ${formatMoney(drop)} düştü` : `Price dropped by ${formatMoney(drop)}`}</Label> : null}
      <View style={s.meta}>
        <Label color={C.night} size={13} weight="700">{tr ? 'Kararı gör' : 'See the choice'}</Label>
        <View style={s.arrow}><Ionicons name="chevron-forward" size={20} color={C.white} /></View>
      </View>
    </Pressable>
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
  stepRow: { flexDirection: 'row', gap: 12 },
  rail: { alignItems: 'center', width: 36 },
  icon: { width: 36, height: 36, borderRadius: 18, backgroundColor: C.lavender, alignItems: 'center', justifyContent: 'center' },
  line: { flex: 1, width: 2, backgroundColor: C.line, marginVertical: 4 },
  stepBody: { flex: 1, gap: 4, paddingBottom: 18 },
  stepTop: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  flex: { flex: 1 },
  chip: { alignSelf: 'flex-start', backgroundColor: C.lavender, borderRadius: 10, paddingHorizontal: 8, paddingVertical: 3, marginTop: 2 },
});
