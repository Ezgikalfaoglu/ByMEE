import { Pressable, StyleSheet, View } from 'react-native';
import { AppText } from '@/components';
import { colors, fonts, radius, spacing } from '@/theme';

export type TaskCardProps = {
  title: string;
  detail: string;
  /** Pill on the left, e.g. "Approve". Amber pill for approvals, blue for questions, none for others. */
  pill?: { label: string; tone: 'approve' | 'answer' };
  /** Small text on the right of the first row, e.g. "2 min ago" or "Step 2 of 4". */
  meta: string;
  /** Formatted amount, shown big on the right, e.g. "₺8.450". */
  amount?: string;
  /** Step bar or other content under the detail. */
  footer?: React.ReactNode;
  /** Approval cards are amber (Beemy is waiting for the user). */
  highlighted?: boolean;
  onPress: () => void;
  accessibilityLabel: string;
};

/** One task card on 20 · My tasks, as in the Figma frame ("Kart"). */
export function TaskCard({
  title,
  detail,
  pill,
  meta,
  amount,
  footer,
  highlighted = false,
  onPress,
  accessibilityLabel,
}: TaskCardProps) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      style={({ pressed }) => [styles.card, highlighted && styles.highlighted, pressed && styles.pressed]}
    >
      <View style={styles.topRow}>
        {pill ? (
          <View style={[styles.pill, pill.tone === 'answer' && styles.pillAnswer]}>
            <View style={[styles.dot, { backgroundColor: pill.tone === 'answer' ? colors.info : colors.amber }]} />
            <AppText
              variant="caption"
              color={pill.tone === 'answer' ? colors.info : colors.amber}
              style={styles.pillText}
            >
              {pill.label}
            </AppText>
          </View>
        ) : null}
        <AppText variant="caption" muted style={styles.meta} numberOfLines={1}>
          {meta}
        </AppText>
      </View>

      <AppText variant="heading" numberOfLines={2}>
        {title}
      </AppText>

      <View style={styles.bottomRow}>
        <AppText muted style={styles.detail} numberOfLines={2}>
          {detail}
        </AppText>
        {amount ? (
          <AppText variant="heading" style={styles.amount}>
            {amount}
          </AppText>
        ) : null}
      </View>

      {footer}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderRadius: 22,
    paddingHorizontal: 18,
    paddingVertical: spacing.md,
    gap: spacing.sm,
  },
  highlighted: { backgroundColor: colors.amberSoft },
  pressed: { opacity: 0.9 },
  topRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: colors.surface,
    borderRadius: radius.pill,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  pillAnswer: { backgroundColor: colors.infoSoft },
  dot: { width: 8, height: 8, borderRadius: 4 },
  pillText: { fontFamily: fonts.semibold, fontSize: 13 },
  meta: { flex: 1, textAlign: 'right' },
  bottomRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  detail: { flex: 1, fontSize: 14 },
  amount: { fontSize: 22 },
});
