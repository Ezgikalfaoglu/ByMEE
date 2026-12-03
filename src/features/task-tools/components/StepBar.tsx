import { StyleSheet, View } from 'react-native';
import { colors } from '@/theme';

/**
 * Plan progress from Figma ("Adım çubuğu"): one segment per step.
 * Steps up to the current one are indigo, the next step is lavender, later steps are light grey
 * (same as Figma: "Step 2 of 4" = 2 indigo, 1 lavender, 1 grey).
 */
export function StepBar({ step, total, label }: { step: number; total: number; label: string }) {
  return (
    <View
      style={styles.row}
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={label}
      accessibilityValue={{ min: 0, max: total, now: step }}
    >
      {Array.from({ length: total }, (_, i) => {
        const n = i + 1;
        const tone = n <= step ? styles.done : n === step + 1 ? styles.next : styles.todo;
        return <View key={n} testID={`step-${n}`} style={[styles.segment, tone]} />;
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 6 },
  segment: { flex: 1, height: 8, borderRadius: 4 },
  done: { backgroundColor: colors.nightSoft },
  next: { backgroundColor: '#A39ECF' },
  todo: { backgroundColor: colors.line },
});
