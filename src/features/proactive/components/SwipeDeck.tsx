import { Ionicons } from '@expo/vector-icons';
import { useRef, useState } from 'react';
import { Animated, Image, PanResponder, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MINI, type MiniColor } from './minis';
import { SIDE, T } from './SideStage';

/**
 * v5.2 (22 Dec, Ezgi): when the app opens, what is waiting for you comes as a stack of cards. Each
 * card says which of Beemy's helpers did it ("Love Beemy", "Work Beemy") with that helper's face and
 * colour. Swipe right for yes, left for the other choice (the card says what each side means), or
 * use the two big buttons. When the stack is empty, Home is there.
 */
export type DeckCard = {
  id: string;
  /** The helper's name, e.g. "Aşk Beemy'n". */
  who: string;
  text: string;
  /** A short second line: when, or what it costs. */
  note?: string;
  color: MiniColor;
  yes: { label: string; run: () => void };
  no: { label: string; run: () => void };
};

const OUT = 110;

export function SwipeDeck({ cards, title, sub, onClose, closeLabel }: { cards: DeckCard[]; title: string; sub: string; onClose: () => void; closeLabel: string }) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const [index, setIndex] = useState(0);
  const pos = useRef(new Animated.ValueXY()).current;
  const cardsRef = useRef(cards);
  const indexRef = useRef(index);
  const onCloseRef = useRef(onClose);
  cardsRef.current = cards;
  indexRef.current = index;
  onCloseRef.current = onClose;

  const finish = (dir: 1 | -1) => {
    const c = cardsRef.current[indexRef.current];
    if (!c) return;
    Animated.timing(pos, { toValue: { x: dir * width * 1.3, y: 30 }, duration: 230, useNativeDriver: false }).start(() => {
      (dir === 1 ? c.yes : c.no).run();
      pos.setValue({ x: 0, y: 0 });
      const n = indexRef.current + 1;
      if (n >= cardsRef.current.length) onCloseRef.current();
      else setIndex(n);
    });
  };
  const finishRef = useRef(finish);
  finishRef.current = finish;

  const pan = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) > 6,
      onPanResponderMove: Animated.event([null, { dx: pos.x, dy: pos.y }], { useNativeDriver: false }),
      onPanResponderRelease: (_, g) => {
        if (g.dx > OUT) finishRef.current(1);
        else if (g.dx < -OUT) finishRef.current(-1);
        else Animated.spring(pos, { toValue: { x: 0, y: 0 }, friction: 5, useNativeDriver: false }).start();
      },
    }),
  ).current;

  const card = cards[index];
  if (!card) return null;
  const rotate = pos.x.interpolate({ inputRange: [-width, 0, width], outputRange: ['-12deg', '0deg', '12deg'] });
  const yesOp = pos.x.interpolate({ inputRange: [0, OUT], outputRange: [0, 1], extrapolate: 'clamp' });
  const noOp = pos.x.interpolate({ inputRange: [-OUT, 0], outputRange: [1, 0], extrapolate: 'clamp' });
  // The cards underneath come forward a little as you drag the top one away.
  const lift = pos.x.interpolate({ inputRange: [-OUT, 0, OUT], outputRange: [1, 0, 1], extrapolate: 'clamp' });
  const c = MINI[card.color];
  const under = cards.slice(index + 1, index + 3);

  return (
    <View style={[st.cover, { paddingTop: insets.top + 22, paddingBottom: insets.bottom + 20 }]} testID="deck">
      <View style={st.progress}>
        {cards.map((k, i) => <View key={k.id + i} style={[st.bar, { backgroundColor: i < index ? SIDE.violet : i === index ? MINI[k.color].main : '#DCD6F3' }]} />)}
      </View>
      <View style={st.head}>
        <T f="bold" size={24} lh={1.15} color={SIDE.night}>{title}</T>
        <T f="medium" size={14} color={SIDE.sub}>{sub}</T>
      </View>

      <View style={st.stack}>
        {under.reverse().map((u, i) => {
          const depth = under.length - i; // 2 = farthest
          return (
            <Animated.View
              key={u.id}
              style={[
                st.card,
                st.under,
                {
                  backgroundColor: MINI[u.color].bg,
                  transform: [
                    { translateY: lift.interpolate({ inputRange: [0, 1], outputRange: [depth * 14, (depth - 1) * 14] }) },
                    { scale: lift.interpolate({ inputRange: [0, 1], outputRange: [1 - depth * 0.05, 1 - (depth - 1) * 0.05] }) },
                  ],
                },
              ]}
            />
          );
        })}
        <Animated.View {...pan.panHandlers} style={[st.card, { transform: [{ translateX: pos.x }, { translateY: pos.y }, { rotate }] }]} testID={`deck-card-${card.id}`}>
          <View style={[st.band, { backgroundColor: c.bg }]}>
            <View style={[st.blob, { backgroundColor: c.main, opacity: 0.12, right: -30, top: -40 }]} />
            <View style={[st.blob, { backgroundColor: c.main, opacity: 0.08, left: -50, bottom: -70, width: 160, height: 160 }]} />
          </View>
          <View style={st.avatarRow} pointerEvents="none">
            <View style={st.avatarRing}><Image source={c.src} style={st.avatar} accessibilityIgnoresInvertColors /></View>
          </View>
          <Animated.View style={[st.stamp, st.stampYes, { opacity: yesOp }]}><T f="bold" size={16} color="#11845B">{card.yes.label}</T></Animated.View>
          <Animated.View style={[st.stamp, st.stampNo, { opacity: noOp }]}><T f="bold" size={16} color="#A63F27">{card.no.label}</T></Animated.View>
          <View style={st.body}>
            <View style={[st.who, { backgroundColor: c.bg }]}>
              <View style={[st.dot, { backgroundColor: c.main }]} />
              <T f="bold" size={13} color={c.ink}>{card.who}</T>
            </View>
            <T f="bold" size={22} lh={1.25} color={SIDE.ink} style={{ textAlign: 'center' }}>{card.text}</T>
            {card.note ? <T f="medium" size={14} color={SIDE.sub} style={{ textAlign: 'center' }}>{card.note}</T> : null}
          </View>
          <View style={st.hint}>
            <View style={st.hintSide}><Ionicons name="arrow-back" size={14} color="#A63F27" /><T f="semibold" size={13} color="#A63F27">{card.no.label}</T></View>
            <View style={st.hintSide}><T f="semibold" size={13} color="#11845B">{card.yes.label}</T><Ionicons name="arrow-forward" size={14} color="#11845B" /></View>
          </View>
        </Animated.View>
      </View>

      <View style={st.buttons}>
        <View style={st.btnWrap}>
          <Pressable accessibilityRole="button" accessibilityLabel={card.no.label} onPress={() => finish(-1)} style={[st.round, { backgroundColor: '#FFFFFF', borderColor: '#F3C9BD' }]} testID="deck-no">
            <Ionicons name="close" size={30} color="#A63F27" />
          </Pressable>
          <T f="semibold" size={12} color={SIDE.sub}>{card.no.label}</T>
        </View>
        <View style={st.btnWrap}>
          <Pressable accessibilityRole="button" accessibilityLabel={card.yes.label} onPress={() => finish(1)} style={[st.round, { backgroundColor: SIDE.night, borderColor: SIDE.night }]} testID="deck-yes">
            <Ionicons name="checkmark" size={32} color="#FFFFFF" />
          </Pressable>
          <T f="semibold" size={12} color={SIDE.sub}>{card.yes.label}</T>
        </View>
      </View>
      <Pressable accessibilityRole="button" onPress={onClose} style={st.close} testID="deck-close">
        <T f="bold" size={14} color={SIDE.sub}>{closeLabel}</T>
      </Pressable>
    </View>
  );
}

const st = StyleSheet.create({
  cover: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, backgroundColor: '#F4F1FF', paddingHorizontal: 22, zIndex: 20, elevation: 20 },
  progress: { flexDirection: 'row', gap: 5 },
  bar: { flex: 1, height: 4, borderRadius: 2 },
  head: { marginTop: 18, gap: 4 },
  stack: { flex: 1, justifyContent: 'center', marginTop: 14, marginBottom: 22 },
  card: { backgroundColor: '#FFFFFF', borderRadius: 32, overflow: 'hidden', minHeight: 400, elevation: 8, shadowColor: '#2A2470', shadowOpacity: 0.16, shadowRadius: 22, shadowOffset: { width: 0, height: 10 } },
  under: { position: 'absolute', left: 0, right: 0, height: 400, elevation: 2, shadowOpacity: 0.06 },
  band: { height: 150, overflow: 'hidden' },
  avatarRow: { position: 'absolute', left: 0, right: 0, top: 92, alignItems: 'center' },
  blob: { position: 'absolute', width: 140, height: 140, borderRadius: 70 },
  avatarRing: { width: 116, height: 116, borderRadius: 58, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center', elevation: 3, shadowColor: '#2A2470', shadowOpacity: 0.12, shadowRadius: 8, shadowOffset: { width: 0, height: 3 } },
  avatar: { width: 104, height: 104, borderRadius: 52 },
  body: { alignItems: 'center', gap: 12, paddingHorizontal: 22, paddingTop: 58 },
  who: { flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: 14, paddingHorizontal: 12, paddingVertical: 6 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  hint: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 22, paddingTop: 18, paddingBottom: 20, marginTop: 'auto' },
  hintSide: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  stamp: { position: 'absolute', top: 24, borderWidth: 2.5, borderRadius: 12, paddingHorizontal: 10, paddingVertical: 4, backgroundColor: '#FFFFFFE6', zIndex: 2 },
  stampYes: { left: 22, borderColor: '#11845B', transform: [{ rotate: '-10deg' }] },
  stampNo: { right: 22, borderColor: '#A63F27', transform: [{ rotate: '10deg' }] },
  buttons: { flexDirection: 'row', justifyContent: 'center', gap: 48 },
  btnWrap: { alignItems: 'center', gap: 6 },
  round: { width: 68, height: 68, borderRadius: 34, alignItems: 'center', justifyContent: 'center', borderWidth: 2 },
  close: { alignSelf: 'center', paddingVertical: 12, paddingHorizontal: 20, marginTop: 6 },
});
