import { Ionicons } from '@expo/vector-icons';
import { useRef, useState } from 'react';
import { Animated, Image, PanResponder, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { SIDE, T } from './SideStage';
import { MINI, type MiniColor } from './WorkStrips';

/**
 * v5 (22 Dec, Ezgi): when the app opens, what is waiting for you comes as a stack of cards. Swipe
 * right to say yes, left for the other choice (each card says what the two sides mean), or use the
 * two big buttons. When the stack is empty, Home is there.
 */
export type DeckCard = {
  id: string;
  tag: string;
  text: string;
  color: MiniColor;
  yes: { label: string; run: () => void };
  no: { label: string; run: () => void };
};

const OUT = 120;

export function SwipeDeck({ cards, title, onClose, closeLabel }: { cards: DeckCard[]; title: string; onClose: () => void; closeLabel: string }) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const [index, setIndex] = useState(0);
  const pos = useRef(new Animated.ValueXY()).current;
  const card = cards[index];
  const next = cards[index + 1];

  const finish = (dir: 1 | -1) => {
    const c = cardsRef.current[indexRef.current];
    if (!c) return;
    Animated.timing(pos, { toValue: { x: dir * width * 1.3, y: 0 }, duration: 220, useNativeDriver: false }).start(() => {
      (dir === 1 ? c.yes : c.no).run();
      pos.setValue({ x: 0, y: 0 });
      const n = indexRef.current + 1;
      if (n >= cardsRef.current.length) onCloseRef.current();
      else setIndex(n);
    });
  };
  const cardsRef = useRef(cards);
  const indexRef = useRef(index);
  const onCloseRef = useRef(onClose);
  const finishRef = useRef(finish);
  cardsRef.current = cards;
  indexRef.current = index;
  onCloseRef.current = onClose;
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

  if (!card) return null;
  const rotate = pos.x.interpolate({ inputRange: [-width, 0, width], outputRange: ['-14deg', '0deg', '14deg'] });
  const yesOp = pos.x.interpolate({ inputRange: [0, OUT], outputRange: [0, 1], extrapolate: 'clamp' });
  const noOp = pos.x.interpolate({ inputRange: [-OUT, 0], outputRange: [1, 0], extrapolate: 'clamp' });
  const c = MINI[card.color];

  return (
    <View style={[st.cover, { paddingTop: insets.top + 24, paddingBottom: insets.bottom + 24 }]} testID="deck">
      <View style={st.head}>
        <T f="bold" size={22} color={SIDE.night}>{title}</T>
        <View style={st.count}><T f="bold" size={13} color={SIDE.night}>{`${index + 1}/${cards.length}`}</T></View>
      </View>

      <View style={st.stack}>
        {next ? (
          <View style={[st.card, st.behind, { backgroundColor: MINI[next.color].bg }]} />
        ) : null}
        <Animated.View {...pan.panHandlers} style={[st.card, { backgroundColor: c.bg, transform: [{ translateX: pos.x }, { translateY: pos.y }, { rotate }] }]} testID={`deck-card-${card.id}`}>
          <Animated.View style={[st.stamp, st.stampYes, { opacity: yesOp }]}><T f="bold" size={16} color="#11845B">{card.yes.label}</T></Animated.View>
          <Animated.View style={[st.stamp, st.stampNo, { opacity: noOp }]}><T f="bold" size={16} color="#A63F27">{card.no.label}</T></Animated.View>
          <Image source={c.src} style={st.mini} accessibilityIgnoresInvertColors />
          <View style={[st.tag, { backgroundColor: '#FFFFFF' }]}><T f="bold" size={12} color={c.ink}>{card.tag}</T></View>
          <T f="bold" size={21} lh={1.25} color={SIDE.ink} style={{ textAlign: 'center' }}>{card.text}</T>
          <View style={st.hint}>
            <T f="semibold" size={13} color={c.ink}>{`← ${card.no.label}`}</T>
            <T f="semibold" size={13} color={c.ink}>{`${card.yes.label} →`}</T>
          </View>
        </Animated.View>
      </View>

      <View style={st.buttons}>
        <Pressable accessibilityRole="button" accessibilityLabel={card.no.label} onPress={() => finish(-1)} style={[st.round, { backgroundColor: '#FCE9E3' }]} testID="deck-no">
          <Ionicons name="close" size={30} color="#A63F27" />
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel={card.yes.label} onPress={() => finish(1)} style={[st.round, { backgroundColor: '#DDF5EA' }]} testID="deck-yes">
          <Ionicons name="checkmark" size={32} color="#11845B" />
        </Pressable>
      </View>
      <Pressable accessibilityRole="button" onPress={onClose} style={st.close} testID="deck-close">
        <T f="bold" size={14} color={SIDE.sub}>{closeLabel}</T>
      </Pressable>
    </View>
  );
}

const st = StyleSheet.create({
  cover: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, backgroundColor: '#F7F6FC', paddingHorizontal: 22, zIndex: 20, elevation: 20 },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  count: { backgroundColor: '#ECE8FF', borderRadius: 12, paddingHorizontal: 10, paddingVertical: 4 },
  stack: { flex: 1, justifyContent: 'center', marginVertical: 18 },
  card: { borderRadius: 30, padding: 24, alignItems: 'center', gap: 14, minHeight: 380, justifyContent: 'center', elevation: 6, shadowColor: '#2A2470', shadowOpacity: 0.14, shadowRadius: 18, shadowOffset: { width: 0, height: 6 } },
  behind: { position: 'absolute', left: 14, right: 14, top: 14, bottom: -14, opacity: 0.7, elevation: 2 },
  mini: { width: 120, height: 120, borderRadius: 60 },
  tag: { borderRadius: 12, paddingHorizontal: 12, paddingVertical: 5 },
  hint: { flexDirection: 'row', justifyContent: 'space-between', alignSelf: 'stretch', marginTop: 8 },
  stamp: { position: 'absolute', top: 22, borderWidth: 2.5, borderRadius: 12, paddingHorizontal: 10, paddingVertical: 4, backgroundColor: '#FFFFFFCC' },
  stampYes: { left: 22, borderColor: '#11845B', transform: [{ rotate: '-10deg' }] },
  stampNo: { right: 22, borderColor: '#A63F27', transform: [{ rotate: '10deg' }] },
  buttons: { flexDirection: 'row', justifyContent: 'center', gap: 40 },
  round: { width: 72, height: 72, borderRadius: 36, alignItems: 'center', justifyContent: 'center' },
  close: { alignSelf: 'center', paddingVertical: 14, paddingHorizontal: 20, marginTop: 4 },
});
