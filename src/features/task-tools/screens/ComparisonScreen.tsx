/**
 * 25 · Comparison table (BM-044, Eda). Figma frame: 25 · BM-044 · Comparison table · Eda.
 * Route: /task/[id]/options/compare (from "Compare all" on 24).
 *
 * Must have (src/features/task-tools/README.md):
 * - "Side by side" table: one column per option, the best match highlighted
 * - Price, sea view, rating, free cancellation, minutes to the beach and match % (rows without data are left out)
 * - Values that break a rule in red (over budget, a missing wish)
 * - A note that says why the best match wins and which options break a rule
 * - "Choose <best match>" starts the approval rules (36 or 37), same as "Choose" on 24
 * Same data as 24 (BM-042 search + compare tools). Loading, empty and error states; every text comes
 * from en.json / tr.json.
 */

import Ionicons from '@expo/vector-icons/Ionicons';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppText, StateView } from '@/components';
import { useI18n } from '@/i18n';
import { isServiceError } from '@/services';
import { colors, fonts, radius, spacing, touchTarget } from '@/theme';
import type { Id } from '@/types/common';
import { formatMoney } from '@/utils/formatMoney';
import { ComparingMascot } from '../components/ComparingMascot';
import { ComparisonTable } from '../components/ComparisonTable';
import { chooseOption, getOptions, type ChooseOutcome, type OptionsResult } from '../data/options.mock';
import { compareView } from '../lib/compare';

export type ComparisonScreenProps = {
  taskId: Id;
  onBack: () => void;
  /** After "Choose": done, approve (→ 36 / 37) or blocked is handled by the route. */
  onChosen: (outcome: ChooseOutcome) => void;
  /** Empty state: back to the rules (21 Task summary). */
  onChangeRules: () => void;
};

type Load = { state: 'loading' } | { state: 'error'; message: string } | { state: 'ready'; result: OptionsResult };

/** Header panel of frame 25 (lavender; 24 uses the blue Comparing mood colour). */
const MOOD = colors.primarySoft;

export function ComparisonScreen({ taskId, onBack, onChosen, onChangeRules }: ComparisonScreenProps) {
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
      setLoad({ state: 'error', message: isServiceError(error) ? error.message : t('compare.error') });
    }
  }, [taskId, lang, t]);

  useEffect(() => {
    fetchOptions();
  }, [fetchOptions]);

  const view = useMemo(() => (load.state === 'ready' ? compareView(load.result.comparison, t) : null), [load, t]);
  const hasOptions = !!view && view.columns.length > 0;

  const choose = async () => {
    if (load.state !== 'ready' || !view?.best || choosing) return;
    setChoosing(true);
    setBlocked(null);
    try {
      const { data } = await chooseOption(load.result, view.best, lang);
      if (data.kind === 'blocked') setBlocked(t('compare.blocked', { reason: data.reason }));
      else onChosen(data);
    } catch (error) {
      setBlocked(isServiceError(error) ? error.message : t('compare.error'));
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
              accessibilityLabel={t('compare.back')}
              style={({ pressed }) => [styles.back, pressed && styles.pressed]}
              hitSlop={4}
            >
              <Ionicons name="chevron-back" size={22} color={colors.ink} />
            </Pressable>
            <AppText style={styles.headerLabel}>{t('compare.header')}</AppText>
          </View>
          <View style={styles.headerBody}>
            <View style={styles.headerText}>
              <AppText style={styles.title} accessibilityRole="header">
                {t('compare.title')}
              </AppText>
            </View>
            <View style={styles.mascot}>
              <ComparingMascot width={100} height={88} />
            </View>
          </View>
        </View>

        <View style={styles.content}>
          {load.state === 'loading' ? (
            <StateView state="loading" message={t('compare.loading')} />
          ) : load.state === 'error' ? (
            <StateView state="error" message={load.message} actionLabel={t('compare.retry')} onAction={fetchOptions} />
          ) : !view || !hasOptions ? (
            <StateView state="empty" message={t('compare.empty')} actionLabel={t('compare.changeRules')} onAction={onChangeRules} />
          ) : (
            <>
              <ComparisonTable view={view} bestA11y={(name) => t('compare.bestColumn', { name })} />
              {view.note ? (
                <View style={styles.note} accessible accessibilityLiveRegion="polite">
                  <Ionicons name="information-circle-outline" size={20} color={colors.amber} />
                  <AppText style={styles.noteText}>{view.note}</AppText>
                </View>
              ) : null}
              {blocked ? (
                <AppText style={styles.blocked} color={colors.danger} accessibilityLiveRegion="assertive">
                  {blocked}
                </AppText>
              ) : null}
            </>
          )}
        </View>
      </ScrollView>

      {view?.best ? (
        <View style={[styles.footer, { paddingBottom: insets.bottom + spacing.md }]}>
          <Pressable
            onPress={choose}
            disabled={choosing}
            accessibilityRole="button"
            accessibilityState={{ busy: choosing, disabled: choosing }}
            accessibilityLabel={t('compare.chooseA11y', { name: view.best.name, price: formatMoney(view.best.total) })}
            style={({ pressed }) => [styles.choose, pressed && styles.pressed]}
          >
            {choosing ? (
              <ActivityIndicator color={colors.onPrimary} />
            ) : (
              <AppText style={styles.chooseText} color={colors.onPrimary} numberOfLines={1}>
                {t('compare.choose', { name: view.best.name })}
              </AppText>
            )}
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
    paddingBottom: 24,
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
  headerBody: { flexDirection: 'row', alignItems: 'center' },
  headerText: { flex: 1, paddingLeft: 4 },
  title: { fontFamily: fonts.bold, fontSize: 30, lineHeight: 36, color: colors.ink },
  mascot: { marginRight: -spacing.sm },
  content: { paddingHorizontal: spacing.md, paddingTop: 14, gap: 12 },
  note: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: colors.cream,
    borderRadius: 20,
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  noteText: { flex: 1, fontFamily: fonts.medium, fontSize: 14, lineHeight: 18, color: colors.ink },
  blocked: { fontFamily: fonts.medium, fontSize: 14, paddingHorizontal: spacing.xs },
  footer: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: spacing.md, paddingTop: spacing.sm, backgroundColor: colors.bg },
  choose: {
    minHeight: 56,
    borderRadius: radius.pill,
    backgroundColor: colors.nightSoft,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.lg,
  },
  chooseText: { fontFamily: fonts.semibold, fontSize: 17 },
  pressed: { opacity: 0.85 },
});
