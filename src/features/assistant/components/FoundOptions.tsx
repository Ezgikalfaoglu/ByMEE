/**
 * What the agents found, on 22 Live plan: one card per option with a picture,
 * a short summary, the price and where it was found ("Found on: …"). The best
 * match is the navy card, as on frame "24 · BM-043 · Recommendations".
 */
import { Feather } from '@expo/vector-icons';
import { StyleSheet, View } from 'react-native';
import { AppText } from '@/components';
import { colors, fonts, spacing } from '@/theme';
import { formatMoney } from '@/utils/formatMoney';
import type { FoundOption } from '../data/plan.mock';
import { FadeIn } from './Motion';
import { OptionPicture } from './OptionPicture';

export type FoundOptionsTexts = {
  found: (n: number) => string;
  best: string;
  source: (s: string) => string;
};

export function FoundOptions({ options, texts }: { options: FoundOption[]; texts: FoundOptionsTexts }) {
  if (!options.length) return null;
  return (
    <View style={styles.wrap} testID="found-options">
      <AppText muted style={styles.heading}>
        {texts.found(options.length)}
      </AppText>
      {options.map((option, index) => (
        <FadeIn key={option.id} delay={index * 90}>
          <OptionCard option={option} texts={texts} />
        </FadeIn>
      ))}
    </View>
  );
}

export function OptionCard({ option, texts }: { option: FoundOption; texts: FoundOptionsTexts }) {
  const best = !!option.best;
  const ink = best ? colors.surface : colors.ink;
  const soft = best ? colors.textSoft : colors.muted;
  const price = option.price === null ? null : `${formatMoney(option.price)}${option.priceNote ? ` ${option.priceNote}` : ''}`;
  return (
    <View
      style={[styles.card, best && styles.cardBest]}
      accessible
      accessibilityLabel={[best ? texts.best : null, option.name, option.summary, price, texts.source(option.source)].filter(Boolean).join(', ')}
      testID={`option-${option.id}`}
    >
      <OptionPicture kind={option.kind} />
      <View style={styles.texts}>
        {best ? (
          <View style={styles.bestPill}>
            <Feather name="star" size={11} color={colors.surface} />
            <AppText style={styles.bestText}>{texts.best}</AppText>
          </View>
        ) : null}
        <AppText color={ink} style={styles.name} numberOfLines={2}>
          {option.name}
        </AppText>
        <AppText color={soft} style={styles.summary} numberOfLines={2}>
          {option.summary}
        </AppText>
        <View style={styles.sourceRow}>
          <Feather name="globe" size={11} color={soft} />
          <AppText color={soft} style={styles.source} numberOfLines={1}>
            {texts.source(option.source)}
          </AppText>
        </View>
      </View>
      {price ? (
        <AppText color={ink} style={styles.price}>
          {price}
        </AppText>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: spacing.sm },
  heading: { fontFamily: fonts.bold, fontSize: 13, lineHeight: 18 },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm + 4,
    backgroundColor: colors.surface,
    borderRadius: 22,
    padding: 14,
  },
  cardBest: { backgroundColor: colors.nightSoft },
  texts: { flex: 1, gap: 2 },
  bestPill: {
    flexDirection: 'row',
    alignSelf: 'flex-start',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(255,255,255,0.16)',
    borderRadius: 999,
    paddingHorizontal: 9,
    paddingVertical: 3,
    marginBottom: 2,
  },
  bestText: {
    fontFamily: fonts.semibold,
    fontSize: 11,
    lineHeight: 15,
    color: colors.surface,
  },
  name: { fontFamily: fonts.bold, fontSize: 15, lineHeight: 21 },
  summary: { fontFamily: fonts.medium, fontSize: 12, lineHeight: 17 },
  sourceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 2,
  },
  source: { flex: 1, fontFamily: fonts.medium, fontSize: 11, lineHeight: 15 },
  price: {
    fontFamily: fonts.bold,
    fontSize: 15,
    lineHeight: 21,
    textAlign: 'right',
    maxWidth: 110,
  },
});
