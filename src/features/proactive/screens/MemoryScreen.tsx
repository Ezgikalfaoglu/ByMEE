import { Ionicons } from '@expo/vector-icons';
import { router, type Href } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, Image, Pressable, ScrollView, StyleSheet, TextInput, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useToast } from '@/components';
import { useApp } from '@/features/start-profile/app-context';
import { firstName, useProfile } from '@/features/start-profile/lib/greeting';
import { fonts } from '@/theme/typography';
import { SIDE, T } from '../components/SideStage';
import { doneItems, minutesSaved, useBrief } from '../data/brief';
import { useAgent } from '../useAgent';
import { editFact, forgetFact, loadMemory, REGION_ORDER, REGIONS, teachFact, useMemory, type Fact, type Rainbow, type Region } from '../data/memory';

/**
 * v5.3 (22 Dec, Ezgi): "What I know about you" tab. Beemy's memory drawn as a brain: you in the
 * middle, a region for each part of your life around you, and a small rainbow Beemy for each thing
 * it knows. Tap a Beemy to see where it learned it, correct it or make Beemy forget it. Tap a
 * region to see everything in it. "Teach me" adds a new one, which pops into its region.
 */
const FACE: Record<Rainbow, number> = {
  violet: require('../assets/rainbow-violet.png'),
  red: require('../assets/rainbow-red.png'),
  orange: require('../assets/rainbow-orange.png'),
  gold: require('../assets/rainbow-gold.png'),
  green: require('../assets/rainbow-green.png'),
  teal: require('../assets/rainbow-teal.png'),
  blue: require('../assets/rainbow-blue.png'),
  indigo: require('../assets/rainbow-indigo.png'),
};

type Sheet = { kind: 'fact'; id: string } | { kind: 'region'; region: Region } | { kind: 'you' } | null;
type P = { x: number; y: number };

const HUB = 50;
const hm = (min: number, tr: boolean) => {
  const h = Math.floor(min / 60);
  const m = min % 60;
  return h ? (tr ? `${h} sa${m ? ` ${m} dk` : ''}` : `${h} h${m ? ` ${m} min` : ''}`) : tr ? `${m} dk` : `${m} min`;
};
const NODE = 36;

/** Where everything sits: regions on an oval around you, each thing fanned out on the outside of its region. */
function layout(W: number, H: number, facts: Fact[]) {
  const c: P = { x: W / 2, y: H / 2 };
  const hubs = {} as Record<Region, P>;
  const nodes: Record<string, P> = {};
  REGION_ORDER.forEach((r, i) => {
    const a = -Math.PI / 2 + (i / REGION_ORDER.length) * Math.PI * 2;
    // 22 Dec phone test: on a narrow phone the outer things were pushed to the edge and sat on each other.
    hubs[r] = { x: c.x + Math.cos(a) * W * 0.25, y: c.y + Math.sin(a) * H * 0.3 };
    const mine = facts.filter((f) => f.region === r);
    mine.forEach((f, k) => {
      const spread = mine.length > 4 ? 0.62 : 0.8;
      const ang = a + (k - (mine.length - 1) / 2) * spread;
      const rad = W * 0.15 + (mine.length > 4 && k % 2 ? 18 : 0);
      nodes[f.id] = {
        x: Math.max(NODE / 2 + 4, Math.min(W - NODE / 2 - 4, hubs[r].x + Math.cos(ang) * rad)),
        y: Math.max(NODE / 2 + 4, Math.min(H - NODE / 2 - 16, hubs[r].y + Math.sin(ang) * rad)),
      };
    });
  });
  return { c, hubs, nodes };
}

/** A straight line between two points, drawn as a thin rotated bar. */
function Line({ a, b, color, w = 2 }: { a: P; b: P; color: string; w?: number }) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = Math.sqrt(dx * dx + dy * dy);
  return <View pointerEvents="none" style={{ position: 'absolute', left: (a.x + b.x) / 2 - len / 2, top: (a.y + b.y) / 2 - w / 2, width: len, height: w, borderRadius: w, backgroundColor: color, transform: [{ rotate: `${Math.atan2(dy, dx)}rad` }] }} />;
}

export function MemoryScreen() {
  const { language } = useApp();
  const tr = language === 'tr';
  const toast = useToast();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const profile = useProfile();
  const { facts } = useMemory();
  useBrief();
  const agent = useAgent();
  const [sheet, setSheet] = useState<Sheet>(null);
  const [focus, setFocus] = useState<Region | null>(null);
  const [draft, setDraft] = useState('');
  const [editing, setEditing] = useState(false);
  const [fresh, setFresh] = useState<string | null>(null);
  useEffect(() => { void loadMemory(); }, []);

  const W = Math.min(width - 16, 440);
  const H = Math.max(440, Math.min(height - insets.top - insets.bottom - 170, 620));
  const { c, hubs, nodes } = useMemo(() => layout(W, H, facts), [W, H, facts]);

  // Everything floats a little, like thoughts.
  const t = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const loop = Animated.loop(Animated.timing(t, { toValue: 1, duration: 4200, easing: Easing.inOut(Easing.sin), useNativeDriver: false }));
    loop.start();
    return () => loop.stop();
  }, [t]);
  const pop = useRef(new Animated.Value(1)).current;

  const L = (b: { en: string; tr: string }) => (tr ? b.tr : b.en);
  const fact = sheet?.kind === 'fact' ? facts.find((f) => f.id === sheet.id) : undefined;
  const close = () => { setSheet(null); setFocus(null); setEditing(false); setDraft(''); };
  const openFact = (f: Fact) => { setSheet({ kind: 'fact', id: f.id }); setFocus(f.region); setEditing(false); };
  const teach = () => {
    const f = teachFact(draft);
    if (!f) return;
    setDraft('');
    setFresh(f.id);
    pop.setValue(0);
    Animated.spring(pop, { toValue: 1, friction: 4, tension: 90, useNativeDriver: false }).start();
    setSheet(null);
    setFocus(f.region);
    toast(tr ? 'Öğrendim, hafızama ekledim.' : 'Learned it. It’s in my memory.');
  };

  const dim = (r: Region) => (focus && focus !== r ? 0.28 : 1);

  return (
    <View style={[st.root, { paddingTop: insets.top + 16 }]} testID="memory">
      <View style={st.head}>
        <T f="bold" size={23} lh={1.15} color={SIDE.night}>{tr ? 'Senin hakkında bildiklerim' : 'What I know about you'}</T>
      </View>

      <Pressable accessibilityLabel={tr ? 'Hafıza' : 'Memory'} onPress={close} style={[st.canvas, { width: W, height: H }]} testID="memory-brain">
        {/* The brain: soft overlapping lobes behind everything. */}
        <View pointerEvents="none" style={[st.lobe, { left: W * 0.04, top: H * 0.1, width: W * 0.56, height: H * 0.5, borderRadius: W * 0.3 }]} />
        <View pointerEvents="none" style={[st.lobe, { left: W * 0.4, top: H * 0.06, width: W * 0.56, height: H * 0.52, borderRadius: W * 0.3 }]} />
        <View pointerEvents="none" style={[st.lobe, { left: W * 0.08, top: H * 0.42, width: W * 0.5, height: H * 0.48, borderRadius: W * 0.28, opacity: 0.8 }]} />
        <View pointerEvents="none" style={[st.lobe, { left: W * 0.44, top: H * 0.44, width: W * 0.5, height: H * 0.46, borderRadius: W * 0.28, opacity: 0.8 }]} />

        {REGION_ORDER.map((r) => <Line key={`l-${r}`} a={c} b={hubs[r]} color={REGIONS[r].main + (focus === r ? 'AA' : '44')} w={focus === r ? 3 : 2} />)}
        {facts.map((f) => (nodes[f.id] ? <Line key={`lf-${f.id}`} a={hubs[f.region]} b={nodes[f.id]} color={REGIONS[f.region].main + (focus === f.region ? '99' : '33')} /> : null))}

        <Pressable accessibilityRole="button" accessibilityLabel={firstName(profile.name) || (tr ? 'Sen' : 'You')} onPress={() => { setSheet({ kind: 'you' }); setFocus(null); }} style={[st.center, { left: c.x - 38, top: c.y - 38 }]} testID="memory-you">
          <Image source={FACE.violet} style={{ width: 68, height: 68, borderRadius: 34 }} accessibilityIgnoresInvertColors />
        </Pressable>
        <View style={[st.centerTag, { left: c.x - 50, top: c.y + 40 }]} pointerEvents="none">
          <T f="bold" size={12} color={REGIONS.self.main} style={{ textAlign: 'center' }}>{firstName(profile.name) || (tr ? 'Sen' : 'You')}</T>
        </View>

        {REGION_ORDER.map((r, i) => {
          const p = hubs[r];
          const R = REGIONS[r];
          return (
            <Animated.View key={r} style={{ position: 'absolute', left: p.x - 50, width: 100, top: p.y - HUB / 2, alignItems: 'center', opacity: dim(r), transform: [{ translateY: t.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0, i % 2 ? 3 : -3, 0] }) }] }}>
              <Pressable accessibilityRole="button" accessibilityLabel={L(R.name)} onPress={() => { setSheet({ kind: 'region', region: r }); setFocus(r); }} style={[st.hub, { borderColor: R.main }]} testID={`memory-region-${r}`}>
                <Image source={FACE[R.color]} style={{ width: HUB - 8, height: HUB - 8, borderRadius: (HUB - 8) / 2 }} accessibilityIgnoresInvertColors />
              </Pressable>
              <View style={[st.hubTag, { backgroundColor: R.main }]}><T f="bold" size={10} lh={1.2} color="#FFFFFF" lines={1}>{L(R.name)}</T></View>
            </Animated.View>
          );
        })}

        {facts.map((f, i) => {
          const p = nodes[f.id];
          if (!p) return null;
          const R = REGIONS[f.region];
          const isFresh = fresh === f.id;
          return (
            <Animated.View
              key={f.id}
              style={{
                position: 'absolute',
                left: p.x - NODE / 2,
                top: p.y - NODE / 2,
                alignItems: 'center',
                width: NODE,
                opacity: dim(f.region),
                transform: [{ translateY: t.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0, i % 2 ? -2.5 : 2.5, 0] }) }, { scale: isFresh ? pop : 1 }],
              }}
            >
              <Pressable accessibilityRole="button" accessibilityLabel={`${L(f.label)}: ${L(f.value)}`} hitSlop={6} onPress={() => openFact(f)} style={[st.node, { borderColor: sheet?.kind === 'fact' && sheet.id === f.id ? R.main : '#FFFFFF' }]} testID={`memory-node-${f.id}`}>
                <Image source={FACE[R.color]} style={{ width: NODE - 4, height: NODE - 4, borderRadius: (NODE - 4) / 2 }} accessibilityIgnoresInvertColors />
              </Pressable>
              <T f="bold" size={9} lh={1.15} color={R.main} style={st.nodeLabel}>{L(f.label)}</T>
            </Animated.View>
          );
        })}
      </Pressable>

      {sheet ? (
        <View style={[st.sheet, { paddingBottom: 18 }]} testID={`memory-sheet-${sheet.kind}`}>
          <View style={st.grab} />
          {sheet.kind === 'fact' && fact ? (
            <>
              <View style={[st.chip, { backgroundColor: REGIONS[fact.region].soft }]}><View style={[st.dot, { backgroundColor: REGIONS[fact.region].main }]} /><T f="bold" size={12} color={REGIONS[fact.region].main}>{L(REGIONS[fact.region].name)}</T></View>
              <T f="bold" size={14} color={SIDE.sub}>{L(fact.label)}</T>
              {editing ? (
                <TextInput value={draft} onChangeText={setDraft} autoFocus style={st.input} placeholder={L(fact.value)} placeholderTextColor="#77728F" accessibilityLabel={tr ? 'Doğrusu' : 'The right value'} onSubmitEditing={() => { editFact(fact.id, draft); setEditing(false); toast(tr ? 'Düzelttim.' : 'Fixed.'); }} testID="memory-edit-input" />
              ) : (
                <T f="bold" size={22} lh={1.25} color={SIDE.ink}>{L(fact.value)}</T>
              )}
              <T f="medium" size={13} color={SIDE.sub}>{tr ? `Nereden: ${L(fact.source)}` : `From: ${L(fact.source)}`}</T>
              <View style={st.row}>
                {editing ? (
                  <Pressable accessibilityRole="button" accessibilityLabel={tr ? 'Kaydet' : 'Save'} onPress={() => { editFact(fact.id, draft); setEditing(false); toast(tr ? 'Düzelttim.' : 'Fixed.'); }} style={[st.btn, { backgroundColor: SIDE.night }]} testID="memory-save"><Ionicons name="checkmark" size={24} color="#FFFFFF" /></Pressable>
                ) : (
                  <Pressable accessibilityRole="button" accessibilityLabel={tr ? 'Düzelt' : 'Fix it'} onPress={() => { setDraft(L(fact.value)); setEditing(true); }} style={[st.btn, { backgroundColor: SIDE.night }]} testID="memory-fix"><Ionicons name="pencil" size={21} color="#FFFFFF" /></Pressable>
                )}
                <Pressable accessibilityRole="button" accessibilityLabel={tr ? 'Unut' : 'Forget'} onPress={() => { forgetFact(fact.id); close(); toast(tr ? 'Unuttum.' : 'Forgotten.'); }} style={[st.btn, { backgroundColor: '#FCE6E8' }]} testID="memory-forget"><Ionicons name="trash-outline" size={21} color="#B4303B" /></Pressable>
              </View>
            </>
          ) : sheet.kind === 'you' ? (
            <>
              <View style={st.youRow}>
                <Image source={FACE.violet} style={{ width: 52, height: 52, borderRadius: 26 }} accessibilityIgnoresInvertColors />
                <View style={{ flex: 1 }}>
                  <T f="bold" size={20} color={SIDE.ink}>{profile.name || (tr ? 'Sen' : 'You')}</T>
                  <T f="medium" size={13} color={SIDE.sub}>{tr ? `Bugün ${doneItems().length + (agent.phase === 'booked' ? 1 : 0)} iş · ~${hm(minutesSaved(agent.phase === 'booked'), tr)} kazandın` : `${doneItems().length + (agent.phase === 'booked' ? 1 : 0)} jobs today · ~${hm(minutesSaved(agent.phase === 'booked'), tr)} saved`}</T>
                </View>
              </View>
              <View style={st.row}>
                <Pressable accessibilityRole="button" accessibilityLabel={tr ? 'Geçmiş' : 'History'} onPress={() => router.push('/done' as Href)} style={[st.btn, { backgroundColor: '#F1EEFB' }]} testID="memory-you-history"><Ionicons name="time-outline" size={22} color={SIDE.night} /></Pressable>
                <Pressable accessibilityRole="button" accessibilityLabel={tr ? 'Yetkilerim' : 'My limits'} onPress={() => router.push('/plan/rules' as Href)} style={[st.btn, { backgroundColor: '#F1EEFB' }]} testID="memory-you-limits"><Ionicons name="shield-checkmark-outline" size={22} color={SIDE.night} /></Pressable>
                <Pressable accessibilityRole="button" accessibilityLabel={tr ? 'Ayarlar' : 'Settings'} onPress={() => router.push('/profile' as Href)} style={[st.btn, { backgroundColor: '#F1EEFB' }]} testID="memory-you-settings"><Ionicons name="options-outline" size={22} color={SIDE.night} /></Pressable>
              </View>
            </>
          ) : sheet.kind === 'region' ? (
            <>
              <View style={[st.chip, { backgroundColor: REGIONS[sheet.region].soft }]}><View style={[st.dot, { backgroundColor: REGIONS[sheet.region].main }]} /><T f="bold" size={12} color={REGIONS[sheet.region].main}>{L(REGIONS[sheet.region].name)}</T></View>
              <ScrollView style={{ maxHeight: 190 }} contentContainerStyle={{ gap: 6 }}>
                {facts.filter((f) => f.region === sheet.region).map((f) => (
                  <Pressable key={f.id} accessibilityRole="button" onPress={() => openFact(f)} style={st.listRow}>
                    <Image source={FACE[REGIONS[f.region].color]} style={{ width: 24, height: 24, borderRadius: 12 }} accessibilityIgnoresInvertColors />
                    <T f="bold" size={14} style={{ width: 74 }} color={SIDE.sub}>{L(f.label)}</T>
                    <T f="semibold" size={14} style={{ flex: 1 }}>{L(f.value)}</T>
                  </Pressable>
                ))}
              </ScrollView>
            </>
          ) : null}
        </View>
      ) : (
        <View style={[st.teachBar, { bottom: 14 }]}>
          <TextInput value={draft} onChangeText={setDraft} onSubmitEditing={teach} returnKeyType="send" style={st.teachInput} placeholder={tr ? 'Bana bir şey öğret…' : 'Teach me something…'} placeholderTextColor="#77728F" accessibilityLabel={tr ? 'Bana bir şey öğret' : 'Teach me something'} testID="memory-teach-input" />
          <Pressable accessibilityRole="button" accessibilityLabel={tr ? 'Ekle' : 'Add'} disabled={!draft.trim()} onPress={teach} style={[st.teachSend, !draft.trim() && { opacity: 0.4 }]} testID="memory-teach-save">
            <Ionicons name="arrow-up" size={22} color="#FFFFFF" />
          </Pressable>
        </View>
      )}
    </View>
  );
}

const st = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#FBFAFF', alignItems: 'center' },
  head: { alignSelf: 'stretch', paddingHorizontal: 18 },
  teachBar: { position: 'absolute', left: 14, right: 14, flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: '#FFFFFF', borderRadius: 30, paddingLeft: 18, paddingRight: 6, height: 60, elevation: 6, shadowColor: '#2A2470', shadowOpacity: 0.12, shadowRadius: 14, shadowOffset: { width: 0, height: 2 } },
  teachInput: { flex: 1, fontFamily: fonts.medium, fontSize: 15, color: SIDE.ink },
  teachSend: { width: 48, height: 48, borderRadius: 24, backgroundColor: SIDE.violet, alignItems: 'center', justifyContent: 'center' },
  canvas: { marginTop: 8 },
  lobe: { position: 'absolute', backgroundColor: '#F1ECFF' },
  center: { position: 'absolute', width: 76, height: 76, borderRadius: 38, alignItems: 'center', justifyContent: 'center', overflow: 'hidden', borderWidth: 4, borderColor: '#FFFFFF', elevation: 5, shadowColor: '#2A2470', shadowOpacity: 0.18, shadowRadius: 10, shadowOffset: { width: 0, height: 3 } },
  centerTag: { position: 'absolute', width: 100, backgroundColor: '#FFFFFF', borderRadius: 10, paddingVertical: 2 },
  hub: { width: HUB, height: HUB, borderRadius: HUB / 2, borderWidth: 3, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center', elevation: 3, shadowColor: '#2A2470', shadowOpacity: 0.12, shadowRadius: 6, shadowOffset: { width: 0, height: 2 } },
  hubTag: { marginTop: -8, borderRadius: 9, paddingHorizontal: 7, paddingVertical: 2 },
  node: { width: NODE, height: NODE, borderRadius: NODE / 2, borderWidth: 2, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center', elevation: 2, shadowColor: '#2A2470', shadowOpacity: 0.1, shadowRadius: 4, shadowOffset: { width: 0, height: 1 } },
  nodeLabel: { textAlign: 'center', width: 64, marginTop: 1 },
  sheet: { position: 'absolute', left: 10, right: 10, bottom: 10, backgroundColor: '#FFFFFF', borderRadius: 28, paddingHorizontal: 20, paddingTop: 10, gap: 10, elevation: 10, shadowColor: '#2A2470', shadowOpacity: 0.18, shadowRadius: 20, shadowOffset: { width: 0, height: -2 } },
  grab: { alignSelf: 'center', width: 40, height: 5, borderRadius: 3, backgroundColor: '#DDD8EE' },
  chip: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: 12, paddingHorizontal: 10, paddingVertical: 5 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  row: { flexDirection: 'row', gap: 10 },
  btn: { flex: 1, minHeight: 50, flexShrink: 0, borderRadius: 25, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16 },
  input: { height: 52, borderRadius: 16, backgroundColor: '#F5F3FC', paddingHorizontal: 16, fontFamily: fonts.semibold, fontSize: 16, color: SIDE.ink },
  youRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  listRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 6 },
});
