import Ionicons from '@expo/vector-icons/Ionicons';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import { AppText } from '@/components';
import { colors, fonts, radius, spacing, touchTarget } from '@/theme';
import type { BestMatchView } from '../lib/options';

type Props = {
  view: BestMatchView;
  chooseLabel: string;
  chooseA11y: string;
  onChoose: () => void;
  busy?: boolean;
};

/** 24 · Best match card (BM-043): % match, name, key facts, reason chips, price and "Choose". */
export function BestMatchCard({ view, chooseLabel, chooseA11y, onChoose, busy = false }: Props) {
  return (
    <View style={styles.card}>
      <View style={styles.pill}>
        <Ionicons name="sparkles" size={14} color={colors.onPrimary} />
        <AppText style={styles.pillText} color={colors.onPrimary}>
          {view.matchLabel}
        </AppText>
      </View>
      <AppText style={styles.name} color={colors.onPrimary} accessibilityRole="header">
        {view.name}
      </AppText>
      {view.facts ? (
        <AppText style={styles.facts} color={colors.textSoft}>
          {view.facts}
        </AppText>
      ) : null}
      {view.chips.length ? (
        <View style={styles.chips}>
          {view.chips.map((chip) => (
            <View key={chip} style={styles.chip}>
              <AppText style={styles.chipText} color={colors.onPrimary}>
                {chip}
              </AppText>
            </View>
          ))}
        </View>
      ) : null}
      <View style={styles.bottom}>
        <AppText style={styles.price} color={colors.onPrimary} adjustsFontSizeToFit numberOfLines={1}>
          {view.price}
        </AppText>
        <Pressable
          onPress={onChoose}
          disabled={busy}
          accessibilityRole="button"
          accessibilityLabel={chooseA11y}
          accessibilityState={{ busy, disabled: busy }}
          style={({ pressed }) => [styles.choose, pressed && styles.pressed]}
        >
          {busy ? (
            <ActivityIndicator color={colors.ink} />
          ) : (
            <AppText style={styles.chooseText} color={colors.ink}>
              {chooseLabel}
            </AppText>
          )}
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.nightSoft, borderRadius: 28, padding: 20, gap: spacing.sm },
  pill: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: radius.pill,
    backgroundColor: 'rgba(255,255,255,0.16)',
  },
  pillText: { fontFamily: fonts.semibold, fontSize: 13, lineHeight: 17 },
  name: { fontFamily: fonts.bold, fontSize: 26, lineHeight: 34, marginTop: spacing.xs },
  facts: { fontFamily: fonts.regular, fontSize: 14, lineHeight: 18 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginTop: 2 },
  chip: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: radius.pill, backgroundColor: 'rgba(255,255,255,0.12)' },
  chipText: { fontFamily: fonts.medium, fontSize: 13, lineHeight: 17 },
  bottom: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: spacing.xs, gap: spacing.md },
  price: { flex: 1, fontFamily: fonts.bold, fontSize: 30, lineHeight: 38 },
  choose: {
    minWidth: 109,
    minHeight: Math.max(56, touchTarget),
    paddingHorizontal: spacing.lg,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chooseText: { fontFamily: fonts.semibold, fontSize: 17 },
  pressed: { opacity: 0.85 },
});
