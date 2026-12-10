import { StyleSheet, View } from 'react-native';
import { AppText } from '@/components';
import { colors, fonts, spacing } from '@/theme';
import type { OptionRowView } from '../lib/options';

/** 24 · One of the other options (BM-043): name, short facts with % match, price. Over budget in red. */
export function OptionRow({ view }: { view: OptionRowView }) {
  const priceColor = view.overBudget ? colors.danger : view.soldOut ? colors.muted : colors.ink;
  return (
    <View
      style={styles.row}
      accessible
      accessibilityLabel={[view.name, view.detail, view.price].join(', ')}
    >
      <View style={styles.text}>
        <AppText style={styles.name} numberOfLines={1}>
          {view.name}
        </AppText>
        <AppText style={styles.detail} color={colors.muted} numberOfLines={2}>
          {view.detail}
        </AppText>
      </View>
      <AppText style={styles.price} color={priceColor}>
        {view.price}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderRadius: 22,
    paddingHorizontal: 18,
    paddingVertical: 16,
    gap: spacing.md,
    minHeight: 73,
  },
  text: { flex: 1, gap: 2 },
  name: { fontFamily: fonts.semibold, fontSize: 17, lineHeight: 22, color: colors.ink },
  detail: { fontFamily: fonts.regular, fontSize: 13, lineHeight: 17 },
  price: { fontFamily: fonts.bold, fontSize: 18, lineHeight: 24 },
});
