/**
 * One found option, opened by tapping its card or pin on 22 Live plan: the
 * pictures to swipe through, the key facts (rooms, m², board…), where it is on
 * the map with the way there and the traffic, step-by-step directions, where
 * Beemy found it, and the other options to move between. Demo data only.
 */
import { Feather } from '@expo/vector-icons';
import { useCallback, useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { AppText, Button, Screen, ScreenHeader, StateView } from '@/components';
import { useI18n } from '@/i18n';
import { isServiceError } from '@/services';
import { colors, fonts, spacing } from '@/theme';
import type { Id } from '@/types/common';
import { formatMoney } from '@/utils/formatMoney';
import { FadeIn } from '../components/Motion';
import { OptionCard } from '../components/FoundOptions';
import { OptionPicture } from '../components/OptionPicture';
import { PhotoGallery } from '../components/PhotoGallery';
import { PlaceMap, TRAFFIC_COLOR, TrafficLegend } from '../components/PlaceMap';
import { foundOptionTexts } from '../data/livePlan.texts';
import { chooseOption, getPlan, type FoundOption, type Plan } from '../data/plan.mock';

export type FoundOptionScreenProps = {
  taskId: Id;
  optionId: Id;
  onBack: () => void;
};

export function FoundOptionScreen({ taskId, optionId, onBack }: FoundOptionScreenProps) {
  const { t: tr, lang } = useI18n();
  const t = foundOptionTexts(tr);
  const [plan, setPlan] = useState<Plan | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<Id>(optionId);

  const load = useCallback(async () => {
    setError(null);
    try {
      const { data } = await getPlan(taskId, lang);
      setPlan(data);
    } catch (e) {
      setError(isServiceError(e) ? e.message : t.loadError);
    }
  }, [taskId, lang]);

  useEffect(() => {
    void load();
  }, [load]);
  useEffect(() => setSelectedId(optionId), [optionId]);

  const header = <ScreenHeader title={t.title} showBack onBack={onBack} />;
  if (error) {
    return (
      <Screen header={header}>
        <StateView state="error" message={error} actionLabel={t.retry} onAction={load} />
      </Screen>
    );
  }
  if (!plan) {
    return (
      <Screen header={header}>
        <StateView state="loading" message={t.loading} />
      </Screen>
    );
  }

  const options = plan.found ?? [];
  const index = options.findIndex((o) => o.id === selectedId);
  const option = options[index];
  if (!option) {
    return (
      <Screen header={header}>
        <StateView state="empty" message={t.notFound} actionLabel={t.backToPlan} onAction={onBack} />
      </Screen>
    );
  }

  const others = options.filter((o) => o.id !== option.id);
  const price = option.price === null ? null : `${formatMoney(option.price)}${option.priceNote ? ` ${option.priceNote}` : ''}`;
  const place = option.place;

  return (
    <Screen
      key={option.id}
      header={
        <ScreenHeader
          title={t.title}
          showBack
          onBack={onBack}
          right={
            options.length > 1 ? (
              <AppText muted style={styles.position} testID="option-position">
                {t.position(index + 1, options.length)}
              </AppText>
            ) : undefined
          }
        />
      }
      footer={
        option.kind === 'letter' && !option.best ? (
          <View style={styles.footer}>
            <Button
              label={t.useThis}
              onPress={async () => {
                try {
                  const { data } = await chooseOption(taskId, option.id, lang);
                  setPlan(data);
                } catch (e) {
                  setError(isServiceError(e) ? e.message : t.loadError);
                }
              }}
            />
            <Button label={t.backToPlan} variant="secondary" onPress={onBack} />
          </View>
        ) : (
          <Button label={t.backToPlan} variant="secondary" onPress={onBack} />
        )
      }
      contentStyle={styles.content}
    >
      <FadeIn style={styles.stack}>
        {option.photos?.length ? (
          <PhotoGallery kind={option.kind} photos={option.photos} texts={t.gallery} />
        ) : (
          <View style={styles.pictureRow}>
            <OptionPicture kind={option.kind} size={96} />
          </View>
        )}

        {options.length > 1 ? (
          <View style={styles.browse}>
            <BrowseButton
              icon="chevron-left"
              label={t.prevOption}
              disabled={index === 0}
              onPress={() => setSelectedId(options[index - 1].id)}
              testID="option-prev"
            />
            <BrowseButton
              icon="chevron-right"
              label={t.nextOption}
              disabled={index === options.length - 1}
              onPress={() => setSelectedId(options[index + 1].id)}
              testID="option-next"
              end
            />
          </View>
        ) : null}

        <View style={[styles.card, option.best && styles.cardBest]} testID="option-detail">
          {option.best ? (
            <View style={styles.bestPill}>
              <Feather name="star" size={11} color={colors.surface} />
              <AppText style={styles.bestText}>{t.best}</AppText>
            </View>
          ) : null}
          <AppText color={option.best ? colors.surface : colors.ink} style={styles.name}>
            {option.name}
          </AppText>
          <AppText color={option.best ? colors.textSoft : colors.muted} style={styles.summary}>
            {option.summary}
          </AppText>
          {price ? (
            <AppText color={option.best ? colors.surface : colors.ink} style={styles.price}>
              {price}
            </AppText>
          ) : null}
          {option.best ? (
            <AppText color={colors.textSoft} style={styles.summary}>
              {t.whyBest}
            </AppText>
          ) : null}
        </View>

        {option.body ? (
          <Section title={t.fullText}>
            <View style={styles.letter} testID="option-body">
              <AppText style={styles.letterText}>{option.body}</AppText>
            </View>
          </Section>
        ) : null}

        {option.facts?.length ? (
          <Section title={t.details}>
            <View style={styles.facts}>
              {option.facts.map((fact) => (
                <View key={fact.label} style={styles.fact} accessible accessibilityLabel={`${fact.label}: ${fact.value}`}>
                  <AppText muted style={styles.factLabel}>
                    {fact.label}
                  </AppText>
                  <AppText style={styles.factValue}>{fact.value}</AppText>
                </View>
              ))}
            </View>
          </Section>
        ) : null}

        {place && plan.map ? (
          <Section title={t.onMap}>
            <PlaceMap map={plan.map} options={options} selectedId={option.id} onSelect={(o: FoundOption) => setSelectedId(o.id)} texts={t.map} height={230} />
            <TrafficLegend texts={t.map} />
            <View style={styles.chips}>
              <Chip icon="navigation" text={place.distance} />
              {place.walkMin ? <Chip icon="user" text={t.walk(place.walkMin)} /> : null}
              <Chip icon="truck" text={t.drive(place.driveMin)} />
              <Chip dot={TRAFFIC_COLOR[place.traffic]} text={t.map.traffic[place.traffic]} testID="traffic-now" />
            </View>
            <AppText muted style={styles.small}>
              {t.from(plan.map.from)}
            </AppText>
          </Section>
        ) : null}

        {place?.directions.length ? (
          <Section title={t.directions}>
            <View style={styles.directions} testID="directions">
              {place.directions.map((step, i) => (
                <View key={i} style={styles.direction}>
                  <View style={styles.stepNo}>
                    <AppText style={styles.stepNoText}>{i + 1}</AppText>
                  </View>
                  <AppText style={styles.directionText}>{step}</AppText>
                </View>
              ))}
            </View>
          </Section>
        ) : null}

        <Section title={t.foundOn}>
          <View style={styles.sourceRow}>
            <Feather name="globe" size={14} color={colors.muted} />
            <AppText style={styles.directionText}>{option.source}</AppText>
          </View>
        </Section>

        {plan.request ? (
          <Section title={t.yourAsk}>
            <AppText style={styles.directionText}>{plan.request}</AppText>
          </Section>
        ) : null}

        {others.length ? (
          <Section title={t.others}>
            {others.map((other) => (
              <OptionCard key={other.id} option={other} texts={t} onPress={() => setSelectedId(other.id)} />
            ))}
          </Section>
        ) : null}
      </FadeIn>
    </Screen>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View style={styles.section}>
      <AppText muted style={styles.sectionTitle}>
        {title}
      </AppText>
      {children}
    </View>
  );
}

function Chip({ icon, dot, text, testID }: { icon?: React.ComponentProps<typeof Feather>['name']; dot?: string; text: string; testID?: string }) {
  return (
    <View style={styles.chip} testID={testID}>
      {icon ? <Feather name={icon} size={12} color={colors.muted} /> : null}
      {dot ? <View style={[styles.chipDot, { backgroundColor: dot }]} /> : null}
      <AppText style={styles.chipText}>{text}</AppText>
    </View>
  );
}

function BrowseButton({
  icon,
  label,
  disabled,
  onPress,
  end,
  testID,
}: {
  icon: 'chevron-left' | 'chevron-right';
  label: string;
  disabled: boolean;
  onPress: () => void;
  end?: boolean;
  testID: string;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      style={({ pressed }) => [styles.browseButton, end && styles.browseEnd, disabled && styles.browseOff, pressed && styles.pressed]}
      testID={testID}
    >
      {!end ? <Feather name={icon} size={16} color={colors.primary} /> : null}
      <AppText style={styles.browseText}>{label}</AppText>
      {end ? <Feather name={icon} size={16} color={colors.primary} /> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  content: { paddingBottom: spacing.xl },
  stack: { gap: spacing.md },
  position: { fontFamily: fonts.semibold, fontSize: 13, lineHeight: 18 },
  pictureRow: { alignItems: 'center', paddingVertical: spacing.md },
  browse: { flexDirection: 'row', justifyContent: 'space-between', gap: spacing.sm },
  browseButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: colors.primarySoft,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  browseEnd: { marginLeft: 'auto' },
  browseOff: { opacity: 0.4 },
  pressed: { opacity: 0.8 },
  browseText: { fontFamily: fonts.semibold, fontSize: 13, lineHeight: 18, color: colors.primary },
  card: { backgroundColor: colors.surface, borderRadius: 24, padding: spacing.md + 2, gap: 4 },
  cardBest: { backgroundColor: colors.nightSoft },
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
  bestText: { fontFamily: fonts.semibold, fontSize: 11, lineHeight: 15, color: colors.surface },
  name: { fontFamily: fonts.bold, fontSize: 20, lineHeight: 27 },
  summary: { fontFamily: fonts.medium, fontSize: 13, lineHeight: 19 },
  price: { fontFamily: fonts.bold, fontSize: 18, lineHeight: 25, marginTop: 4 },
  section: { gap: spacing.sm },
  footer: { gap: spacing.sm },
  letter: { backgroundColor: colors.surface, borderRadius: 16, borderWidth: 1, borderColor: colors.line, padding: spacing.md },
  letterText: { fontFamily: fonts.regular, fontSize: 14, lineHeight: 22, color: colors.ink },
  sectionTitle: { fontFamily: fonts.bold, fontSize: 13, lineHeight: 18 },
  facts: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  fact: { flexBasis: '47%', flexGrow: 1, backgroundColor: colors.surface, borderRadius: 18, padding: 12, gap: 2 },
  factLabel: { fontFamily: fonts.medium, fontSize: 11, lineHeight: 15 },
  factValue: { fontFamily: fonts.bold, fontSize: 14, lineHeight: 20, color: colors.ink },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs + 2 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: colors.surface, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5 },
  chipDot: { width: 8, height: 8, borderRadius: 4 },
  chipText: { fontFamily: fonts.semibold, fontSize: 12, lineHeight: 16, color: colors.ink },
  small: { fontFamily: fonts.medium, fontSize: 11, lineHeight: 15 },
  directions: { backgroundColor: colors.surface, borderRadius: 22, padding: spacing.md, gap: spacing.sm + 2 },
  direction: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm },
  stepNo: { width: 22, height: 22, borderRadius: 11, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center' },
  stepNoText: { fontFamily: fonts.bold, fontSize: 12, lineHeight: 16, color: colors.primary },
  directionText: { flex: 1, fontFamily: fonts.medium, fontSize: 14, lineHeight: 20, color: colors.ink },
  sourceRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, backgroundColor: colors.surface, borderRadius: 18, padding: 12 },
});
