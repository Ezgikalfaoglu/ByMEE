/**
 * 24 · Recommendations (BM-043, Eda). Figma frame: 24 · BM-043 · Recommendations · Eda.
 * Route: /task/[id]/options.
 *
 * Must have (src/features/task-tools/README.md):
 * - Title "3 hotels fit", mascot in Comparing mood colour
 * - Best match card with % match, name, key facts, reason chips and price
 * - "Choose" starts the approval rules (36 or 37)
 * - Other options with match % and price; over budget shown in red
 * - "Compare all" → 25
 * The options come from the BM-042 search and compare tools. The title counts only options that keep
 * every hard rule. "Choose" proposes the booking to the executor, which decides (BM-029).
 * Loading, empty and error states; every text comes from en.json / tr.json.
 */

import Ionicons from '@expo/vector-icons/Ionicons';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppText, StateView } from '@/components';
import { useI18n } from '@/i18n';
import { isServiceError } from '@/services';
import { colors, fonts, radius, spacing, touchTarget } from '@/theme';
import type { Id } from '@/types/common';
import { BestMatchCard } from '../components/BestMatchCard';
import { ComparingMascot } from '../components/ComparingMascot';
import { OptionRow } from '../components/OptionRow';
import { chooseOption, getOptions, type ChooseOutcome, type OptionsResult } from '../data/options.mock';
import { recommendationsView } from '../lib/options';

export type RecommendationsScreenProps = {
  taskId: Id;
  onBack: () => void;
  /** "Compare all" → 25. */
  onCompare: () => void;
  /** After "Choose": done, approve (→ 36 / 37) or blocked is handled by the route. */
  onChosen: (outcome: ChooseOutcome) => void;
  /** Empty state: back to the rules (21 Task summary). */
  onChangeRules: () => void;
};

type Load = { state: 'loading' } | { state: 'error'; message: string } | { state: 'ready'; result: OptionsResult };

/** Comparing mood colour (Figma: header panel of 24 and 25). */
const MOOD = colors.infoSoft;

export function RecommendationsScreen({ taskId, onBack, onCompare, onChosen, onChangeRules }: RecommendationsScreenProps) {
  const { t, lang } = useI18n();
  const insets = useSafeAreaInsets();
  const [load, setLoad] = useState<Load>({ state: 'loading' });
  const [choosing, setChoosing] = useState(false);
  const [blocked, setBlocked] = useState<string | null>(null);

  const fetchOptions = useCallback(async () => {
    setLoad({ state: 'loading' });
    try {
      const { data } = await getOptions(taskId, lang);
      setLoad({ state: 'ready', result: data });
    } catch (error) {
      setLoad({ state: 'error', message: isServiceError(error) ? error.message : t('options.error') });
    }
  }, [taskId, lang, t]);

  useEffect(() => {
    fetchOptions();
  }, [fetchOptions]);

  const view = useMemo(
    () => (load.state === 'ready' ? recommendationsView(load.result.comparison, load.result.task, t) : null),
    [load, t],
  );

  const choose = async () => {
    if (load.state !== 'ready' || !view?.best || choosing) return;
    setChoosing(true);
    setBlocked(null);
    try {
      const { data } = await chooseOption(load.result, view.best.option, lang);
      if (data.kind === 'blocked') setBlocked(t('options.blocked', { reason: data.reason }));
      else onChosen(data);
    } catch (error) {
      setBlocked(isServiceError(error) ? error.message : t('options.error'));
    } finally {
      setChoosing(false);
    }
  };

  return (
    <View style={styles.screen}>
      <ScrollView contentContainerStyle={[styles.scroll, { paddingBottom: insets.bottom + 96 }]}>
        <View style={[styles.header, { paddingTop: insets.top + spacing.sm }]}>
          <View style={styles.topRow}>
            <Pressable
              onPress={onBack}
              accessibilityRole="button"
              accessibilityLabel={t('options.back')}
              style={({ pressed }) => [styles.back, pressed && styles.pressed]}
              hitSlop={4}
            >
              <Ionicons name="chevron-back" size={22} color={colors.ink} />
            </Pressable>
            <AppText style={styles.headerLabel}>{t('options.header')}</AppText>
          </View>
          <View style={styles.headerBody}>
            <View style={styles.headerText}>
              <AppText style={styles.title} accessibilityRole="header" accessibilityLiveRegion="polite">
                {view ? view.title : ' '}
              </AppText>
              <AppText style={styles.subtitle} color={colors.muted}>
                {t('options.subtitle')}
              </AppText>
            </View>
            <View style={styles.mascot}>
              <ComparingMascot />
            </View>
          </View>
        </View>

        <View style={styles.content}>
          {load.state === 'loading' ? (
            <StateView state="loading" message={t('options.loading')} />
          ) : load.state === 'error' ? (
            <StateView state="error" message={load.message} actionLabel={t('options.retry')} onAction={fetchOptions} />
          ) : !view || (view.best === null && view.others.length === 0) ? (
            <StateView state="empty" message={t('options.empty')} actionLabel={t('options.changeRules')} onAction={onChangeRules} />
          ) : (
            <>
              {view.best ? (
                <BestMatchCard
                  view={view.best}
                  chooseLabel={t('options.choose')}
                  chooseA11y={t('options.chooseA11y', { name: view.best.name, price: view.best.price })}
                  onChoose={choose}
                  busy={choosing}
                />
              ) : (
                <StateView state="empty" message={t('options.empty')} actionLabel={t('options.changeRules')} onAction={onChangeRules} />
              )}
              {blocked ? (
                <AppText style={styles.blocked} color={colors.danger} accessibilityLiveRegion="assertive">
                  {blocked}
                </AppText>
              ) : null}
              {view.others.map((row) => (
                <OptionRow key={row.id} view={row} />
              ))}
            </>
          )}
        </View>
      </ScrollView>

      {view && (view.best !== null || view.others.length > 0) ? (
        <View style={[styles.footer, { paddingBottom: insets.bottom + spacing.md }]}>
          <Pressable
            onPress={onCompare}
            accessibilityRole="button"
            style={({ pressed }) => [styles.compare, pressed && styles.pressed]}
          >
            <AppText style={styles.compareText}>{t('options.compareAll')}</AppText>
          </Pressable>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  scroll: { flexGrow: 1 },
  header: {
    backgroundColor: MOOD,
    borderBottomLeftRadius: 36,
    borderBottomRightRadius: 36,
    paddingHorizontal: 20,
    paddingBottom: 40,
  },
  topRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: touchTarget },
  back: {
    width: touchTarget,
    height: touchTarget,
    borderRadius: touchTarget / 2,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerLabel: { fontFamily: fonts.semibold, fontSize: 17, color: colors.ink },
  headerBody: { flexDirection: 'row', alignItems: 'center', marginTop: spacing.md },
  headerText: { flex: 1, paddingLeft: 4, gap: spacing.sm },
  title: { fontFamily: fonts.bold, fontSize: 30, lineHeight: 36, color: colors.ink },
  subtitle: { fontFamily: fonts.regular, fontSize: 15, lineHeight: 20, maxWidth: 220 },
  mascot: { marginRight: -spacing.sm, marginTop: -spacing.lg },
  content: { paddingHorizontal: spacing.md, paddingTop: 20, gap: 10 },
  blocked: { fontFamily: fonts.medium, fontSize: 14, paddingHorizontal: spacing.xs },
  footer: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: spacing.md, paddingTop: spacing.sm, backgroundColor: colors.bg },
  compare: {
    minHeight: 56,
    borderRadius: radius.pill,
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  compareText: { fontFamily: fonts.semibold, fontSize: 17, color: colors.nightSoft },
  pressed: { opacity: 0.85 },
});
