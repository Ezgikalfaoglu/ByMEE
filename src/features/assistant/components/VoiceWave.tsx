import { StyleSheet, View } from 'react-native';
import { colors } from '@/theme';

/** Bar heights of the Figma wave (17 bars, 6 px wide, 5 px apart, 64 px tall at full level). */
export const WAVE_BARS = [10, 18, 30, 46, 26, 58, 38, 22, 44, 64, 34, 20, 40, 28, 16, 24, 12] as const;
const MIN_HEIGHT = 4;

/**
 * Voice wave for 18 Voice assistant: the bars follow `level` (0..1) and rest
 * at a flat line while silent or paused, so the wave moves only with sound.
 * The level arrives with every partial update, so the bars move with speech.
 */
export function VoiceWave({ level }: { level: number }) {
  const scale = Math.min(Math.max(level, 0), 1);
  return (
    <View style={styles.row} accessible={false} importantForAccessibility="no-hide-descendants" testID="voice-wave">
      {WAVE_BARS.map((height, i) => (
        <View
          key={i}
          style={[
            styles.bar,
            {
              backgroundColor: i % 3 === 0 ? colors.blue : colors.violet,
              height: MIN_HEIGHT + (height - MIN_HEIGHT) * scale,
            },
          ]}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5, height: 64 },
  bar: { width: 6, borderRadius: 3 },
});
