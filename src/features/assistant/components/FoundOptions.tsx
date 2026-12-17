/**
 * What the agents found, on 22 Live plan: one card per option with a picture,
 * a short summary, the price and where it was found ("Found on: …"). The best
 * match is the navy card, as on frame "24 · BM-043 · Recommendations".
 */
import { Feather } from '@expo/vector-icons';
import { Pressable, StyleSheet, View } from 'react-native';
import { AppText } from '@/components';
import { colors, fonts, spacing } from '@/theme';
import { formatMoney } from '@/utils/formatMoney';
import type { FoundOption, PlanMap } from '../data/plan.mock';
import { FadeIn } from './Motion';
import { OptionPicture } from './OptionPicture';
import { PlaceMap, TRAFFIC_COLOR, type MapTexts } from './PlaceMap';

export type FoundOptionsTexts = {
  found: (n: number) => string;
  best: string;
  source: (s: string) => string;
  /** Read out on a card you can tap: "Opens the details". */
  openHint?: string;
  walk?: (min: number) => string;
  drive?: (min: number) => string;
  onMap?: string;
  map?: MapTexts;
};

export function FoundOptions({
  options,
  texts,
  onOpen,
  map,
}: {
  options: FoundOption[];
  texts: FoundOptionsTexts;
  /** With a map, the options also show as pins you can tap. */
  map?: PlanMap;
  /** Tap a card to open its details. */
  onOpen?: (option: FoundOption) => void;
}) {
  if (!options.length) return null;
  return (
    <View style={styles.wrap} testID="found-options">
      <AppText muted style={styles.heading}>
        {texts.found(options.length)}
      </AppText>
      {map && texts.map && options.some((o) => o.place) ? (
        <FadeIn>
          <PlaceMap map={map} options={options} texts={texts.map} selectedId={options.find((o) => o.best)?.id} onSelect={onOpen} height={170} />
        </FadeIn>
      ) : null}
      {options.map((option, index) => (
        <FadeIn key={option.id} delay={index * 90}>
          <OptionCard option={option} texts={texts} onPress={onOpen ? () => onOpen(option) : undefined} />
        </FadeIn>
      ))}
    </View>
  );
}

export function OptionCard({ option, texts, onPress }: { option: FoundOption; texts: FoundOptionsTexts; onPress?: () => void }) {
  const best = !!option.best;
  const ink = best ? colors.surface : colors.ink;
  const soft = best ? colors.textSoft : colors.muted;
  const price = option.price === null ? null : `${formatMoney(option.price)}${option.priceNote ? ` ${option.priceNote}` : ''}`;
  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole={onPress ? 'button' : undefined}
      accessibilityHint={onPress ? texts.openHint : undefined}
      style={({ pressed }) => [styles.card, best && styles.cardBest, pressed && styles.pressed]}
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
        {option.place && texts.drive ? (
          <View style={styles.sourceRow} testID={`distance-${option.id}`}>
            <View style={[styles.trafficDot, { backgroundColor: TRAFFIC_COLOR[option.place.traffic] }]} />
            <AppText color={soft} style={styles.source} numberOfLines={1}>
              {[option.place.distance, option.place.walkMin && texts.walk ? texts.walk(option.place.walkMin) : null, texts.drive(option.place.driveMin)].filter(Boolean).join(' · ')}
            </AppText>
          </View>
        ) : null}
        <View style={styles.sourceRow}>
          <Feather name="globe" size={11} color={soft} />
          <AppText color={soft} style={styles.source} numberOfLines={1}>
            {texts.source(option.source)}
          </AppText>
        </View>
      </View>
      <View style={styles.end}>
        {price ? (
          <AppText color={ink} style={styles.price}>
            {price}
          </AppText>
        ) : null}
        {onPress ? <Feather name="chevron-right" size={18} color={soft} /> : null}
      </View>
    </Pressable>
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
  pressed: { opacity: 0.85, transform: [{ scale: 0.99 }] },
  end: { alignItems: 'flex-end', gap: 4 },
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
  trafficDot: { width: 8, height: 8, borderRadius: 4 },
  source: { flex: 1, fontFamily: fonts.medium, fontSize: 11, lineHeight: 15 },
  price: {
    fontFamily: fonts.bold,
    fontSize: 15,
    lineHeight: 21,
    textAlign: 'right',
    maxWidth: 110,
  },
});
