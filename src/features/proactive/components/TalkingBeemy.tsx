import { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, Image, View } from 'react-native';
import { Mascot, type MascotMood } from '@/features/start-profile/components/ScreenParts';
import { mouthAt, mouthTimeline, type Mouth } from '../lipsync';
import { useSpokenLine, useTalking } from '../speech';

/**
 * The Beemy render, talking (21 Dec). The render itself is unchanged; small pieces cut from the same
 * picture sit over the mouth and eyes: four mouth shapes that follow the sentence being said, and a
 * blink every few seconds. While talking it also bobs and leans a little.
 * Sprites are made from mascot-home.png by scripts/beemy-talk/make_sprites_v2.py (v5.5 smooth render,
 * 22 Dec); boxes are in the 380×333 units of the app frame.
 */
const ART = { w: 380, h: 333 };
const MOUTH_BOX = [176.5, 173, 211.2, 205] as const;
const EYES_BOX = [112.8, 96, 290, 217] as const;
const MOUTHS: Record<Exclude<Mouth, 'rest'>, number> = {
  m1: require('@/features/start-profile/assets/beemy-talk-m1.png'),
  m2: require('@/features/start-profile/assets/beemy-talk-m2.png'),
  m3: require('@/features/start-profile/assets/beemy-talk-m3.png'),
  m4: require('@/features/start-profile/assets/beemy-talk-m4.png'),
};
const BLINK = require('@/features/start-profile/assets/beemy-talk-blink.png');

export function TalkingBeemy({ mood = 'home', width, style }: { mood?: MascotMood; width: number; style?: object }) {
  const talking = useTalking();
  const line = useSpokenLine();
  const mouth = useMouth(talking ? line : '');
  const blink = useBlink();
  const t = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!talking) {
      Animated.timing(t, { toValue: 0, duration: 200, useNativeDriver: false }).start();
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(t, { toValue: 1, duration: 420, easing: Easing.inOut(Easing.quad), useNativeDriver: false }),
        Animated.timing(t, { toValue: 0, duration: 480, easing: Easing.inOut(Easing.quad), useNativeDriver: false }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [talking, t]);
  const transform = [
    { translateY: t.interpolate({ inputRange: [0, 1], outputRange: [0, -4] }) },
    { rotate: t.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '-2deg'] }) },
  ];

  const height = width * 0.875;
  const scale = Math.min(width / ART.w, height / ART.h);
  const ox = (width - ART.w * scale) / 2;
  const oy = (height - ART.h * scale) / 2;
  const place = (b: readonly [number, number, number, number]) => ({
    position: 'absolute' as const,
    left: ox + b[0] * scale,
    top: oy + b[1] * scale,
    width: (b[2] - b[0]) * scale,
    height: (b[3] - b[1]) * scale,
  });
  const live = mood === 'home'; // the sprites are cut from the home render

  return (
    <Animated.View style={[style, { transform }]} testID={talking ? 'beemy-talking' : 'beemy-quiet'}>
      <View style={{ width, height }}>
        <Mascot mood={mood} width={width} />
        {live ? (
          <>
            {/* Always mounted (opacity only) so nothing has to load mid-sentence. */}
            <Image source={BLINK} style={[place(EYES_BOX), { opacity: blink ? 1 : 0 }]} testID={blink ? 'beemy-blink' : undefined} />
            {(Object.keys(MOUTHS) as (keyof typeof MOUTHS)[]).map((k) => (
              <Image key={k} source={MOUTHS[k]} style={[place(MOUTH_BOX), { opacity: mouth === k ? 1 : 0 }]} testID={mouth === k ? `beemy-mouth-${k}` : undefined} />
            ))}
          </>
        ) : null}
      </View>
    </Animated.View>
  );
}

/** Steps through the sentence's mouth shapes while it is being said. */
function useMouth(line: string): Mouth {
  const beats = useMemo(() => mouthTimeline(line), [line]);
  const [mouth, setMouth] = useState<Mouth>('rest');
  useEffect(() => {
    if (!line) {
      setMouth('rest');
      return;
    }
    const start = Date.now();
    setMouth(mouthAt(beats, 0));
    const id = setInterval(() => setMouth(mouthAt(beats, Date.now() - start)), 45);
    return () => clearInterval(id);
  }, [line, beats]);
  return mouth;
}

/** A natural blink every 2.5–5 seconds. */
function useBlink(): boolean {
  const [shut, setShut] = useState(false);
  useEffect(() => {
    let alive = true;
    let timer: ReturnType<typeof setTimeout>;
    const next = () => {
      timer = setTimeout(() => {
        if (!alive) return;
        setShut(true);
        timer = setTimeout(() => {
          if (!alive) return;
          setShut(false);
          next();
        }, 140);
      }, 2500 + Math.random() * 2500);
    };
    next();
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, []);
  return shut;
}
