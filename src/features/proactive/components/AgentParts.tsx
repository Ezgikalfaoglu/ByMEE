import { Ionicons } from '@expo/vector-icons';
import { router, type Href } from 'expo-router';
import { useEffect, useRef } from 'react';
import { Animated, Pressable, StyleSheet, View } from 'react-native';
import { C, Label } from '@/features/start-profile/components/ScreenParts';
import { useToast } from '@/components';
import { approveItem, ITEMS, itemStatus, minutesSaved, PERMS, permOn, skipItem, undoItem, useBrief } from '../data/brief';
import { cancelBooking, cancelDay, hotelById, STEP_SECONDS, type AgentState, type AgentStep, type StepSource } from '../data/vacation';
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
        <Label color={C.muted} size={12}>{tr ? `Neden başladım: ${agent.trigger.tr}` : `Why I started: ${agent.trigger.en}`}</Label>
        <View style={s.bar}><View style={[s.barFill, { width: `${Math.round((done / STEP_SECONDS.length) * 100)}%` }]} /></View>
      </Pressable>
    );
  }
  if (agent.phase === 'booked') {
    const h = hotelById(agent.bookedId);
    const until = h ? cancelDay(h, tr ? 'tr' : 'en') : null;
    return (
      <View style={[s.card, { backgroundColor: '#E4F6EF' }]} testID="agent-booked">
        <View style={s.pill}><Ionicons name="checkmark-circle" size={16} color="#067647" /><Label color="#067647" size={12} weight="700">{agent.auto ? (tr ? 'Sana sormadan rezerve ettim' : 'Booked without asking you') : tr ? 'Tatilin hazır' : 'Holiday booked'}</Label></View>
        <View style={s.meta}>
          <Label size={18} weight="700" style={s.flex}>{caption}</Label>
          <ListenButton text={line} tr={tr} light />
        </View>
        {agent.auto && until ? <UndoBooking until={until} tr={tr} /> : null}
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

/** "Undo" for the holiday Beemy booked on its own, while it is still free to cancel. */
export function UndoBooking({ until, tr }: { until: string; tr: boolean }) {
  const toast = useToast();
  return (
    <>
    <Label color={C.muted} size={12}>{tr ? `${until} tarihine kadar ücretsiz iptal edebilirim.` : `I can cancel for free until ${until}.`}</Label>
    <View style={s.actions}>
      <Pressable accessibilityRole="button" onPress={() => router.push('/plan/decide' as Href)} style={s.ghost}>
        <Label color={C.night} size={14} weight="700">{tr ? 'Gör' : 'See it'}</Label>
      </Pressable>
      <Pressable
        accessibilityRole="button"
        onPress={() => void cancelBooking().then((ok) => ok && toast(tr ? 'Ücretsiz iptal ettim. Karar sende.' : 'Cancelled at no cost. Your call now.'))}
        style={s.ghost}
        testID="agent-undo"
      >
        <Label color={C.night} size={14} weight="700">{tr ? 'Geri al' : 'Undo'}</Label>
      </Pressable>
    </View>
    </>
  );
}

const hm = (min: number, tr: boolean) => {
  const h = Math.floor(min / 60);
  const m = min % 60;
  return tr ? [h ? `${h} sa` : '', m ? `${m} dk` : ''].filter(Boolean).join(' ') : [h ? `${h} h` : '', m ? `${m} min` : ''].filter(Boolean).join(' ');
};

/**
 * v2 · Home: "While you were away". The small things Beemy did inside your limits, one line each,
 * each with a one-tap undo; what it could not do alone (a limit is off) comes as a yes/no.
 */
export function BriefCard({ agent, tr }: { agent: AgentState; tr: boolean }) {
  useBrief();
  const toast = useToast();
  const saved = minutesSaved(agent.phase === 'booked' || agent.phase === 'ready');
  const allowed = PERMS.filter((p) => permOn(p.id)).length;
  return (
    <View style={[s.card, { backgroundColor: C.white }]} testID="brief">
      <View style={s.meta}>
        <View style={[s.pill, { backgroundColor: C.lavender }]}><Ionicons name="moon-outline" size={14} color={C.night} /><Label color={C.night} size={12} weight="700">{tr ? 'Sen yokken' : 'While you were away'}</Label></View>
        <Label color={C.muted} size={12}>{tr ? `~${hm(saved, tr)} kazandın` : `~${hm(saved, tr)} saved`}</Label>
      </View>
      {ITEMS.map((item) => {
        const st = itemStatus(item);
        if (st === 'skipped') return null;
        return (
          <View key={item.id} style={s.briefRow} testID={`brief-${item.id}-${st}`}>
            <View style={[s.icon, st === 'asks' && { backgroundColor: C.cream }]}><Ionicons name={st === 'undone' ? 'arrow-undo-outline' : item.icon} size={16} color={C.night} /></View>
            <Label size={14} weight={st === 'asks' ? '700' : '400'} color={st === 'undone' ? C.muted : C.night} style={s.flex}>
              {st === 'asks' ? (tr ? item.ask.tr : item.ask.en) : st === 'undone' ? (tr ? 'Geri aldım.' : 'Undone.') : tr ? item.done.tr : item.done.en}
            </Label>
            {st === 'done' ? (
              <Pressable accessibilityRole="button" accessibilityLabel={tr ? 'Geri al' : 'Undo'} onPress={() => { undoItem(item.id); toast(tr ? 'Geri aldım.' : 'Undone.'); }} style={s.small} testID={`brief-undo-${item.id}`}>
                <Label color={C.primary} size={13} weight="700">{tr ? 'Geri al' : 'Undo'}</Label>
              </Pressable>
            ) : st === 'asks' ? (
              <View style={{ flexDirection: 'row', gap: 6 }}>
                <Pressable accessibilityRole="button" onPress={() => approveItem(item.id)} style={[s.small, { backgroundColor: C.night }]} testID={`brief-yes-${item.id}`}>
                  <Label color={C.white} size={13} weight="700">{tr ? 'Yap' : 'Do it'}</Label>
                </Pressable>
                <Pressable accessibilityRole="button" onPress={() => skipItem(item.id)} style={s.small}>
                  <Label color={C.muted} size={13} weight="700">{tr ? 'Geç' : 'Skip'}</Label>
                </Pressable>
              </View>
            ) : null}
          </View>
        );
      })}
      <Pressable accessibilityRole="button" onPress={() => router.push('/plan/rules' as Href)} style={s.rulesLink} testID="brief-rules">
        <Ionicons name="shield-checkmark-outline" size={16} color={C.primary} />
        <Label color={C.primary} size={13} weight="700" style={s.flex}>{tr ? `Yetkilerin · ${allowed} işi sormadan yapıyorum` : `Your limits · ${allowed} things I do without asking`}</Label>
        <Ionicons name="chevron-forward" size={16} color={C.primary} />
      </Pressable>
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
  ghost: { flex: 1, minHeight: 44, borderRadius: 22, backgroundColor: C.white, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 10 },
  briefRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 4 },
  small: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: 16, backgroundColor: C.lavender },
  rulesLink: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingTop: 8, marginTop: 2, borderTopWidth: 1, borderTopColor: C.line },
  chip: { alignSelf: 'flex-start', backgroundColor: C.lavender, borderRadius: 10, paddingHorizontal: 8, paddingVertical: 3, marginTop: 2 },
});
