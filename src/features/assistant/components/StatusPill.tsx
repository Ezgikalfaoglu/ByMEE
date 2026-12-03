import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { AppText } from '@/components';
import { colors, fonts } from '@/theme';

export type StatusPillTone = 'listening' | 'paused' | 'thinking';

const dots: Record<StatusPillTone, string> = {
  listening: colors.success,
  paused: colors.amber,
  thinking: colors.violet,
};

/**
 * Status pill on the dark panel: coloured dot + text ("Listening" green,
 * "Paused" amber, "Thinking" violet with a spinner).
 */
export function StatusPill({ tone, label }: { tone: StatusPillTone; label: string }) {
  return (
    <View style={styles.pill} accessibilityRole="text" accessibilityLiveRegion="polite" accessibilityLabel={label}>
      {tone === 'thinking' ? (
        <ActivityIndicator size="small" color={dots.thinking} style={styles.spinner} testID="status-spinner" />
      ) : (
        <View style={[styles.dot, { backgroundColor: dots[tone] }]} />
      )}
      <AppText color={colors.surface} style={styles.text}>
        {label}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.14)',
  },
  dot: { width: 8, height: 8, borderRadius: 4 },
  spinner: { width: 8, height: 8, transform: [{ scale: 0.6 }] },
  text: { fontFamily: fonts.semibold, fontSize: 13, lineHeight: 18 },
});
