import { Ionicons } from '@expo/vector-icons';
import { router, type Href } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Image, PanResponder, Pressable, StyleSheet, Text, TextInput, useWindowDimensions, View, type TextStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { fonts } from '@/theme/typography';
import { useApp } from '@/features/start-profile/app-context';
import { toggleTalking, useTalk } from '@/voice/conversation';
import { useTalking } from '../speech';
import { TalkingBeemy } from './TalkingBeemy';

/**
 * Beemy v5 (21 Dec, Ezgi's sketch): Beemy big on the left, cut off by the edge of the screen like a
 * window you slide, saying one sentence; what it did sits on the right. The flow goes left to right,
 * not top to bottom. Used on the screens where Beemy talks to you (Home, what it did, the holiday);
 * other screens keep their own layout.
 */

export const SIDE = { bg: '#ECE8FF', ink: '#1B1530', sub: '#5F5A78', night: '#2A2470', violet: '#6A4BF0', line: '#D9D3F5', soft: '#F5F3FC', green: '#11845B', greenBg: '#DDF5EA' } as const;

export function T({ children, style, f = 'semibold', size = 15, color = SIDE.ink, lh = 1.3, lines }: { children: React.ReactNode; style?: TextStyle; f?: keyof typeof fonts; size?: number; color?: string; lh?: number; lines?: number }) {
  return <Text numberOfLines={lines} style={[{ fontFamily: fonts[f], fontSize: size, lineHeight: Math.round(size * lh), color }, style]}>{children}</Text>;
}

export type Pose = 'home' | 'research';
/** Where Beemy's face is in each picture (share of its width and height), so the face stays in view. */
const POSES: Record<Exclude<Pose, 'home'>, { src: number; aspect: number; fx: number; fy: number }> = {
  research: { src: require('../assets/beemy-researching-hd.png'), aspect: 1108 / 1276, fx: 0.56, fy: 0.45 },
};
const HOME_FACE = { fx: 0.533, fy: 0.471 };
/** Poses that already have a render in the v5.5 smooth skin (add 'research' when it exists). */
const NEW_SKIN_POSES: Pose[] = [];

function Waves() {
  const a = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const loop = Animated.loop(Animated.timing(a, { toValue: 1, duration: 900, easing: Easing.inOut(Easing.quad), useNativeDriver: false }));
    loop.start();
    return () => loop.stop();
  }, [a]);
  return (
    <View style={st.waves}>
      {[0, 0.33, 0.66].map((d) => (
        <Animated.View key={d} style={[st.wave, { height: a.interpolate({ inputRange: [0, 0.5, 1], outputRange: d ? [6 + d * 10, 16 - d * 6, 6 + d * 10] : [6, 16, 6] }) }]} />
      ))}
    </View>
  );
}

export function SideStage({
  side: initial = 196,
  drag = false,
  pose = 'home',
  label,
  line,
  back = false,
  onBeemy,
  onLongBeemy,
  onSlideFull,
  tint = SIDE.bg,
  children,
  bottom,
  testID,
}: {
  side?: number;
  drag?: boolean;
  pose?: Pose;
  label?: string;
  line?: string;
  back?: boolean;
  onBeemy?: () => void;
  /** Press and hold Beemy (e.g. to talk). */
  onLongBeemy?: () => void;
  /** The handle was pulled all the way to the right: Beemy takes the screen (e.g. it listens). */
  onSlideFull?: () => void;
  /** The colour behind Beemy, so each job can have its own. */
  tint?: string;
  children: React.ReactNode;
  bottom?: React.ReactNode;
  testID?: string;
}) {
  const insets = useSafeAreaInsets();
  const { language } = useApp();
  const { width, height } = useWindowDimensions();
  const talking = useTalking();
  const [side, setSide] = useState(initial);
  const start = useRef(initial);
  const min = Math.round(width * 0.3);
  const max = Math.round(width * 0.68);
  const sideRef = useRef(side);
  const minRef = useRef(min);
  const maxRef = useRef(max);
  const fullRef = useRef(onSlideFull);
  fullRef.current = onSlideFull;
  const pan = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderGrant: () => { start.current = sideRef.current; },
      onPanResponderMove: (_, g) => setSide(Math.max(minRef.current, Math.min(maxRef.current + 40, start.current + g.dx))),
      onPanResponderRelease: (_, g) => {
        if (start.current + g.dx >= maxRef.current + 24 && fullRef.current) {
          setSide(start.current);
          fullRef.current();
        } else setSide(Math.max(minRef.current, Math.min(maxRef.current, start.current + g.dx)));
      },
    }),
  ).current;
  sideRef.current = side;
  minRef.current = min;
  maxRef.current = max;

  // A little bounce when you touch Beemy, so it feels alive.
  const pop = useRef(new Animated.Value(1)).current;
  const touch = () => {
    Animated.sequence([
      Animated.timing(pop, { toValue: 1.06, duration: 110, useNativeDriver: false }),
      Animated.spring(pop, { toValue: 1, friction: 3, tension: 120, useNativeDriver: false }),
    ]).start();
    onBeemy?.();
  };

  // Beemy is drawn bigger than the column, its face kept a little below the middle of the screen.
  const big = Math.min(Math.max(height * 0.74, 520), 720);
  const faceY = height * 0.56;
  let art: React.ReactNode;
  // v5.5 (22 Dec): only the smooth home render is in the new skin so far, so every pose uses it.
  if (pose === 'home' || !NEW_SKIN_POSES.includes(pose)) {
    const h = big * 0.875;
    art = <TalkingBeemy mood="home" width={big} style={{ position: 'absolute', left: side / 2 - HOME_FACE.fx * big, top: faceY - HOME_FACE.fy * h }} />;
  } else {
    const p = POSES[pose];
    const w = big * 0.82;
    const h = w * p.aspect;
    art = <Image source={p.src} accessibilityIgnoresInvertColors style={{ position: 'absolute', width: w, height: h, left: side / 2 - p.fx * w, top: faceY - p.fy * h }} />;
  }

  return (
    <View style={st.root} testID={testID}>
      <Pressable accessibilityRole="button" accessibilityLabel={line ?? 'Beemy'} accessibilityHint={onLongBeemy ? 'Basılı tutarsan seni dinler' : undefined} onPress={touch} onLongPress={onLongBeemy} disabled={!onBeemy && !onLongBeemy} style={[st.side, { width: side, backgroundColor: tint }]} testID={testID ? `${testID}-beemy` : 'side-beemy'}>
        <Animated.View style={{ position: 'absolute', left: 0, top: 0, right: 0, bottom: 0, transform: [{ scale: pop }] }} pointerEvents="none">{art}</Animated.View>
        <View style={[st.top, { paddingTop: insets.top + 22 }]} pointerEvents="box-none">
          <View style={st.labelRow}>
            {back ? (
              <Pressable accessibilityRole="button" accessibilityLabel={language === 'tr' ? 'Geri' : 'Back'} hitSlop={8} onPress={() => (router.canGoBack() ? router.back() : router.replace('/home' as Href))} style={st.back}>
                <Ionicons name="chevron-back" size={18} color={SIDE.night} />
              </Pressable>
            ) : null}
            {talking ? <Waves /> : null}
            {label ? <T f="bold" size={13} color={SIDE.night} style={{ flexShrink: 1 }}>{label}</T> : null}
          </View>
          {line ? <T f="bold" size={side < 170 ? 18 : 20} lh={1.25} color={SIDE.night} style={{ marginTop: 12, letterSpacing: -0.2 }}>{line}</T> : null}
        </View>
      </Pressable>
      <View style={[st.divider, { left: side - 1 }]} />
      {drag ? (
        <View {...pan.panHandlers} style={[st.handle, { left: side - 18, top: height * 0.47 }]} accessibilityLabel="Beemy’yi kaydır; sonuna kadar çekersen seni dinler" testID="side-handle">
          <Ionicons name="code-outline" size={18} color={SIDE.violet} />
        </View>
      ) : null}
      <View style={[st.right, { paddingTop: insets.top + 22, paddingBottom: bottom ? 96 + insets.bottom : insets.bottom + 16 }]}>{children}</View>
      {bottom ? <View style={[st.bottom, { paddingBottom: insets.bottom + 18 }]} pointerEvents="box-none">{bottom}</View> : null}
    </View>
  );
}

/**
 * Type a job (or a change) for Beemy at the point you need it. Not a chat. 22 Dec: the mic talks
 * with Beemy right here (the voice bar at the top listens), instead of opening another screen.
 */
export function GiveBar({ placeholder, onGive, testID }: { placeholder: string; onGive: (text: string) => void; testID?: string }) {
  const [draft, setDraft] = useState('');
  const { language } = useApp();
  const tr = language === 'tr';
  const talk = useTalk();
  const live = talk.phase !== 'off';
  const send = () => {
    const t = draft.trim();
    if (!t) return;
    onGive(t);
    setDraft('');
  };
  return (
    <View style={st.give}>
      <TextInput
        value={draft}
        onChangeText={setDraft}
        onSubmitEditing={send}
        returnKeyType="send"
        placeholder={placeholder}
        placeholderTextColor="#77728F"
        accessibilityLabel={placeholder}
        style={st.giveInput}
        testID={testID}
      />
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={draft.trim() ? (tr ? 'Gönder' : 'Send') : live ? (tr ? 'Dinlemeyi bitir' : 'Stop listening') : tr ? 'Sesli söyle' : 'Say it'}
        accessibilityState={{ selected: live }}
        onPress={() => (draft.trim() ? send() : toggleTalking(tr ? 'tr' : 'en'))}
        style={[st.giveMic, live && !draft.trim() && { backgroundColor: '#E0457B' }]}
        testID={testID ? `${testID}-mic` : undefined}
      >
        <Ionicons name={draft.trim() ? 'arrow-up' : live ? 'stop' : 'mic'} size={22} color="#FFFFFF" />
      </Pressable>
    </View>
  );
}

/** A small green check, the mark for something Beemy finished. */
export function Check() {
  return (
    <View style={st.check}>
      <Ionicons name="checkmark" size={12} color={SIDE.green} />
    </View>
  );
}

/**
 * A button. With an icon it is just the icon in a circle (22 Dec: words like "Ekle" or "Öğret" on
 * buttons felt silly); the label is still read out by screen readers.
 */
export function Btn({ label, onPress, kind = 'dark', id, disabled, icon, color }: { label: string; onPress: () => void; kind?: 'dark' | 'soft' | 'white' | 'ghost'; id?: string; disabled?: boolean; icon?: keyof typeof Ionicons.glyphMap; color?: string }) {
  const bg = kind === 'dark' ? SIDE.night : kind === 'white' ? '#FFFFFF' : kind === 'ghost' ? '#FFFFFF1F' : '#F1EEFB';
  const fg = color ?? (kind === 'dark' || kind === 'ghost' ? '#FFFFFF' : SIDE.night);
  if (icon)
    return (
      <Pressable accessibilityRole="button" accessibilityLabel={label} disabled={disabled} onPress={onPress} testID={id} hitSlop={6} style={({ pressed }) => [st.iconBtn, { backgroundColor: bg }, kind === 'ghost' && st.ghostRing, (pressed || disabled) && { opacity: 0.7, transform: [{ scale: 0.94 }] }]}>
        <Ionicons name={icon} size={22} color={fg} />
      </Pressable>
    );
  return (
    <Pressable accessibilityRole="button" disabled={disabled} onPress={onPress} testID={id} style={({ pressed }) => [st.btn, { backgroundColor: bg }, (pressed || disabled) && { opacity: 0.8 }]}>
      <T f="bold" size={15} color={fg} lh={1.2} style={{ textAlign: 'center' }}>{label}</T>
    </Pressable>
  );
}

const st = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#FFFFFF', flexDirection: 'row' },
  side: { overflow: 'hidden' },
  top: { paddingHorizontal: 16 },
  labelRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
  back: { width: 34, height: 34, borderRadius: 17, backgroundColor: '#FFFFFFB3', alignItems: 'center', justifyContent: 'center' },
  waves: { flexDirection: 'row', alignItems: 'center', gap: 3, height: 16 },
  wave: { width: 4, borderRadius: 2, backgroundColor: SIDE.violet },
  divider: { position: 'absolute', top: 0, bottom: 0, width: 2, backgroundColor: SIDE.line },
  handle: { position: 'absolute', width: 36, height: 60, borderRadius: 18, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center', elevation: 4, shadowColor: SIDE.night, shadowOpacity: 0.15, shadowRadius: 8, shadowOffset: { width: 0, height: 2 }, zIndex: 3 },
  right: { flex: 1, paddingLeft: 18, paddingRight: 14 },
  bottom: { position: 'absolute', left: 14, right: 14, bottom: 0 },
  give: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: '#FFFFFF', borderRadius: 30, paddingLeft: 18, paddingRight: 6, height: 60, elevation: 6, shadowColor: SIDE.night, shadowOpacity: 0.12, shadowRadius: 14, shadowOffset: { width: 0, height: 2 } },
  giveInput: { flex: 1, fontFamily: fonts.medium, fontSize: 15, color: SIDE.ink },
  giveMic: { width: 48, height: 48, borderRadius: 24, backgroundColor: SIDE.violet, alignItems: 'center', justifyContent: 'center' },
  check: { width: 20, height: 20, borderRadius: 10, backgroundColor: SIDE.greenBg, alignItems: 'center', justifyContent: 'center', marginTop: 1 },
  iconBtn: { width: 50, height: 50, borderRadius: 25, alignItems: 'center', justifyContent: 'center' },
  ghostRing: { borderWidth: 1.5, borderColor: '#FFFFFF59' },
  btn: { minHeight: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 14 },
});

