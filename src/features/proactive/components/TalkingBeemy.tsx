import { useEffect, useRef } from 'react';
import { Animated, Easing } from 'react-native';
import { Mascot, type MascotMood } from '@/features/start-profile/components/ScreenParts';
import { useTalking } from '../speech';

/**
 * The Beemy render, talking: while Beemy speaks it bobs and leans a little, like a nod with each phrase.
 * The render itself is unchanged (21 Dec: keep the character, logos and colours).
 */
export function TalkingBeemy({ mood = 'home', width, style }: { mood?: MascotMood; width: number; style?: object }) {
  const talking = useTalking();
  const t = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!talking) {
      Animated.timing(t, { toValue: 0, duration: 200, useNativeDriver: false }).start();
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(t, { toValue: 1, duration: 260, easing: Easing.inOut(Easing.quad), useNativeDriver: false }),
        Animated.timing(t, { toValue: 0, duration: 300, easing: Easing.inOut(Easing.quad), useNativeDriver: false }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [talking, t]);
  const transform = [
    { translateY: t.interpolate({ inputRange: [0, 1], outputRange: [0, -6] }) },
    { scale: t.interpolate({ inputRange: [0, 1], outputRange: [1, 1.04] }) },
    { rotate: t.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '-3deg'] }) },
  ];
  return (
    <Animated.View style={[style, { transform }]} testID={talking ? 'beemy-talking' : 'beemy-quiet'}>
      <Mascot mood={mood} width={width} />
    </Animated.View>
  );
}
