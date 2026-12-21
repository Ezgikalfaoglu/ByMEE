import { useEffect, useRef } from 'react';
import { Animated, Easing, Image, StyleSheet, useWindowDimensions, View } from 'react-native';
import { T } from './SideStage';

/**
 * v5 (22 Dec, Ezgi): when Beemy starts a job, little helper Beemys in different colours slide in from
 * the sides, one strip each, saying what they are doing right now ("looking for hotels", "writing
 * an email", "checking the sites"). They slide out when the job is done.
 */
export type MiniColor = 'blue' | 'green' | 'coral' | 'pink';
export const MINI: Record<MiniColor, { src: number; bg: string; ink: string }> = {
  blue: { src: require('../assets/mini-beemy-blue.png'), bg: '#E3F0FB', ink: '#1F5F93' },
  green: { src: require('../assets/mini-beemy-green.png'), bg: '#E1F4EA', ink: '#136B3F' },
  coral: { src: require('../assets/mini-beemy-coral.png'), bg: '#FCE9E3', ink: '#A63F27' },
  pink: { src: require('../assets/mini-beemy-pink.png'), bg: '#F5E6F5', ink: '#83357F' },
};
export type Strip = { id: string; text: string; color: MiniColor };

function Dots({ color }: { color: string }) {
  const t = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const loop = Animated.loop(Animated.timing(t, { toValue: 1, duration: 1100, easing: Easing.linear, useNativeDriver: false }));
    loop.start();
    return () => loop.stop();
  }, [t]);
  return (
    <View style={st.dots}>
      {[0, 1, 2].map((i) => (
        <Animated.View key={i} style={[st.dot, { backgroundColor: color, opacity: t.interpolate({ inputRange: [0, (i + 0.5) / 3, 1], outputRange: [0.25, 1, 0.25] }) }]} />
      ))}
    </View>
  );
}

function OneStrip({ strip, index, show }: { strip: Strip; index: number; show: boolean }) {
  const { width } = useWindowDimensions();
  const from = index % 2 === 0 ? width : -width;
  const x = useRef(new Animated.Value(from)).current;
  useEffect(() => {
    Animated.timing(x, { toValue: show ? 0 : -from, duration: 420, delay: show ? index * 160 : index * 90, easing: Easing.out(Easing.cubic), useNativeDriver: false }).start();
  }, [show, x, from, index]);
  const c = MINI[strip.color];
  return (
    <Animated.View style={[st.strip, { backgroundColor: c.bg, transform: [{ translateX: x }] }]} testID={`strip-${strip.id}`}>
      <Image source={c.src} style={st.mini} accessibilityIgnoresInvertColors />
      <T f="bold" size={14} color={c.ink} style={{ flex: 1 }} lh={1.2}>{strip.text}</T>
      <Dots color={c.ink} />
    </Animated.View>
  );
}

export function WorkStrips({ strips, show }: { strips: Strip[]; show: boolean }) {
  if (!strips.length) return null;
  return (
    <View style={st.wrap} pointerEvents="none" accessibilityLiveRegion="polite">
      {strips.map((s, i) => <OneStrip key={s.id} strip={s} index={i} show={show} />)}
    </View>
  );
}

const st = StyleSheet.create({
  wrap: { gap: 6, marginBottom: 10 },
  strip: { flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: 22, paddingLeft: 5, paddingRight: 14, height: 44, elevation: 3, shadowColor: '#2A2470', shadowOpacity: 0.1, shadowRadius: 8, shadowOffset: { width: 0, height: 2 } },
  mini: { width: 34, height: 34, borderRadius: 17 },
  dots: { flexDirection: 'row', gap: 3 },
  dot: { width: 5, height: 5, borderRadius: 3 },
});
