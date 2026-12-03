import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { colors, fonts, spacing } from '@/theme';
import { AppText } from '@/components';

export type KeyValueRowProps = {
  label: string;
  value: string | ReactNode;
  /** Value colour, e.g. success for a fresh check. */
  valueColor?: string;
  onPress?: () => void;
  accessibilityHint?: string;
  testID?: string;
};

/** Key on the left (muted), value bold on the right; used in the details cards of the approval sheets. */
export function KeyValueRow({ label, value, valueColor = colors.ink, onPress, accessibilityHint, testID }: KeyValueRowProps) {
  const content = (
    <>
      <AppText style={styles.label}>{label}</AppText>
      <View style={styles.right}>
        {typeof value === 'string' ? (
          <AppText style={[styles.value, { color: valueColor }]} numberOfLines={2}>
            {value}
          </AppText>
        ) : (
          value
        )}
      </View>
    </>
  );
  if (onPress) {
    return (
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={`${label}, ${typeof value === 'string' ? value : ''}`}
        accessibilityHint={accessibilityHint}
        style={({ pressed }) => [styles.row, pressed && styles.pressed]}
        testID={testID}
      >
        {content}
      </Pressable>
    );
  }
  return (
    <View style={styles.row} accessibilityRole="text" accessibilityLabel={`${label}, ${typeof value === 'string' ? value : ''}`} testID={testID}>
      {content}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm + 4, minHeight: 20 },
  pressed: { opacity: 0.7 },
  label: { fontFamily: fonts.medium, fontSize: 14, lineHeight: 20, color: colors.muted },
  right: { flex: 1, alignItems: 'flex-end' },
  value: { fontFamily: fonts.bold, fontSize: 14, lineHeight: 20, textAlign: 'right' },
});
