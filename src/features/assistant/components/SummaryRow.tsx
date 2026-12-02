import { Pressable, StyleSheet, View } from 'react-native';
import { AppText, Tag } from '@/components';
import { colors, fonts, spacing } from '@/theme';

export type SummaryRowProps = {
  /** e.g. "Goal" */
  label: string;
  /** e.g. "Weekend in Antalya"; null when missing. */
  value: string | null;
  /** Shown in amber instead of the value when it is missing, e.g. "What's the budget?" */
  missingQuestion?: string;
  edited?: boolean;
  editedLabel: string;
  editHint: string;
  onPress: () => void;
};

/**
 * Key–value row of the summary card on 21: label on the left (muted), value
 * bold on the right. Tap opens the edit sheet. A missing required value is
 * amber with its question. Reads "Goal, Weekend in Antalya, button, edit".
 */
export function SummaryRow({ label, value, missingQuestion, edited = false, editedLabel, editHint, onPress }: SummaryRowProps) {
  const missing = !value;
  const shown = value ?? missingQuestion ?? '';
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${label}, ${shown}`}
      accessibilityHint={editHint}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
      testID={`row-${label}`}
    >
      <AppText style={styles.label}>{label}</AppText>
      <View style={styles.right}>
        {edited ? <Tag label={editedLabel} tone="info" /> : null}
        <AppText style={[styles.value, missing && styles.missing]} numberOfLines={2}>
          {shown}
        </AppText>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm + 4, minHeight: 24 },
  pressed: { opacity: 0.7 },
  label: { fontFamily: fonts.medium, fontSize: 14, lineHeight: 20, color: colors.muted },
  right: { flex: 1, flexDirection: 'row', justifyContent: 'flex-end', alignItems: 'center', gap: spacing.sm },
  value: { fontFamily: fonts.bold, fontSize: 14, lineHeight: 20, color: colors.ink, textAlign: 'right', flexShrink: 1 },
  missing: { color: colors.amber },
});
