import { useState } from 'react';
import { Pressable, StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import { colors } from '@/theme';

type Props = {
  value: number;
  min: number;
  max: number;
  onChange: (value: number) => void;
  /** What a screen reader says, e.g. "Repetitions, 3 per language". */
  accessibilityLabel: string;
};

const THUMB = 24;

/**
 * Whole-number slider (Repetitions on 33) without a new package: tap or drag on the track; screen
 * readers use increment / decrement. The track keeps a 44 pt touch height.
 */
export function StepSlider({ value, min, max, onChange, accessibilityLabel }: Props) {
  const [width, setWidth] = useState(0);
  const ratio = max > min ? (value - min) / (max - min) : 0;
  const set = (v: number) => {
    const next = Math.min(max, Math.max(min, Math.round(v)));
    if (next !== value) onChange(next);
  };
  const fromX = (x: number) => (width > 0 ? set(min + (x / width) * (max - min)) : undefined);

  return (
    <Pressable
      onLayout={(e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width)}
      onPress={(e) => fromX(e.nativeEvent.locationX)}
      onResponderMove={(e) => fromX(e.nativeEvent.locationX)}
      onMoveShouldSetResponder={() => true}
      accessibilityRole="adjustable"
      accessibilityLabel={accessibilityLabel}
      accessibilityValue={{ min, max, now: value }}
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      onAccessibilityAction={(e) => set(e.nativeEvent.actionName === 'increment' ? value + 1 : value - 1)}
      style={styles.touch}
    >
      <View style={styles.track}>
        <View style={[styles.fill, { width: `${ratio * 100}%` }]} />
      </View>
      <View pointerEvents="none" style={[styles.thumb, { left: Math.max(0, ratio * width - THUMB / 2) }]} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  touch: { height: 44, justifyContent: 'center' },
  track: { height: 8, borderRadius: 4, backgroundColor: colors.line, overflow: 'hidden' },
  fill: { height: 8, backgroundColor: colors.nightSoft },
  thumb: {
    position: 'absolute',
    width: THUMB,
    height: THUMB,
    borderRadius: THUMB / 2,
    backgroundColor: colors.surface,
    borderWidth: 3,
    borderColor: colors.nightSoft,
    top: (44 - THUMB) / 2,
  },
});
