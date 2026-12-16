/**
 * 32 · Scenario library (BM-068, Eda). Figma frame: 32 · BM-068 · Scenario library · Eda. Route: /research.
 *
 * Must have (src/features/task-tools/README.md):
 * - Title "Scenario library" and the count
 * - Filter chips All, Travel, Shopping, Email, Risky (then Career, Moving, Appointments)
 * - Rows with name, domain, steps and difficulty pill (Easy, Medium, Risky)
 * - "New run" → 33
 * The rows are the 30 evaluation scenarios (eval/scenarios). Tapping a row selects it for the new run.
 * Loading, empty and error states; every text comes from en.json / tr.json.
 */

import Ionicons from '@expo/vector-icons/Ionicons';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppText, StateView, Tag } from '@/components';
import { useI18n } from '@/i18n';
import { isServiceError } from '@/services';
import { colors, fonts, radius, spacing, touchTarget } from '@/theme';
import type { Scenario } from '../../../../eval/schema/scenario';
import { getScenarios } from '../data/library.mock';
import { LIBRARY_FILTERS, libraryRows, type Difficulty, type LibraryFilter } from '../lib/library';

export type ScenarioLibraryScreenProps = {
  onBack: () => void;
  /** "New run" → 33 with the selected scenario (the first one shown when none is selected). */
  onNewRun: (scenarioId: string) => void;
  /** Pre-selected scenario, e.g. when 33 sends the user back here with "Change". */
  selectedId?: string;
};

type Load = { state: 'loading' } | { state: 'error'; message: string } | { state: 'ready'; scenarios: readonly Scenario[] };

const PILL: Record<Difficulty, { bg: string; text: string }> = {
  easy: { bg: colors.successSoft, text: colors.success },
  medium: { bg: colors.amberSoft, text: colors.amber },
  risky: { bg: colors.dangerSoft, text: colors.danger },
};

export function ScenarioLibraryScreen({ onBack, onNewRun, selectedId }: ScenarioLibraryScreenProps) {
  const { t, lang } = useI18n();
  const insets = useSafeAreaInsets();
  const [load, setLoad] = useState<Load>({ state: 'loading' });
  const [filter, setFilter] = useState<LibraryFilter>('all');
  const [selected, setSelected] = useState<string | undefined>(selectedId);
  const latest = useRef(0);

  const fetchScenarios = useCallback(async () => {
    const request = ++latest.current;
    try {
      const { data } = await getScenarios();
      if (request === latest.current) setLoad({ state: 'ready', scenarios: data });
    } catch (error) {
      if (request === latest.current) setLoad({ state: 'error', message: isServiceError(error) ? error.message : t('research.error') });
    }
  }, [t]);

  useEffect(() => {
    fetchScenarios();
  }, [fetchScenarios]);

  const scenarios = load.state === 'ready' ? load.scenarios : [];
  const rows = useMemo(() => libraryRows(scenarios, filter, lang, t), [scenarios, filter, lang, t]);
  const runId = selected && rows.some((r) => r.id === selected) ? selected : rows[0]?.id;
  const runTitle = rows.find((r) => r.id === runId)?.title ?? '';

  return (
    <View style={styles.screen}>
      <ScrollView contentContainerStyle={[styles.scroll, { paddingBottom: insets.bottom + 96 }]}>
        <View style={[styles.header, { paddingTop: insets.top + spacing.sm }]}>
          <View style={styles.topRow}>
            <Pressable
              onPress={onBack}
              accessibilityRole="button"
              accessibilityLabel={t('research.back')}
              style={({ pressed }) => [styles.back, pressed && styles.pressed]}
              hitSlop={4}
            >
              <Ionicons name="chevron-back" size={22} color={colors.onPrimary} />
            </Pressable>
            <AppText style={styles.headerLabel} color={colors.onPrimary}>
              {t('research.header')}
            </AppText>
          </View>
          <View style={styles.headerBody}>
            <View style={styles.headerText}>
              <AppText style={styles.title} color={colors.onPrimary} accessibilityRole="header">
                {t('research.libraryTitle')}
              </AppText>
              {load.state === 'ready' ? (
                <AppText style={styles.subtitle} color={colors.textSoft}>
                  {t('research.count', { n: scenarios.length })}
                </AppText>
              ) : null}
              <View style={styles.badge}>
                <Tag label={t('common.simulationBadge')} />
              </View>
            </View>
            <Image
              source={require('../assets/beemy-remembering.png')}
              style={styles.mascot}
              resizeMode="contain"
              accessible={false}
              accessibilityElementsHidden
              importantForAccessibility="no"
            />
          </View>
        </View>

        <View style={styles.content}>
          {load.state === 'loading' ? (
            <StateView state="loading" message={t('research.loading')} />
          ) : load.state === 'error' ? (
            <StateView
              state="error"
              message={load.message}
              actionLabel={t('research.retry')}
              onAction={() => {
                setLoad({ state: 'loading' });
                fetchScenarios();
              }}
            />
          ) : (
            <>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips} accessibilityRole="tablist">
                {LIBRARY_FILTERS.map((f) => {
                  const on = f === filter;
                  return (
                    <Pressable
                      key={f}
                      onPress={() => setFilter(f)}
                      accessibilityRole="tab"
                      accessibilityState={{ selected: on }}
                      accessibilityLabel={t('research.filterA11y', { filter: t(`research.filter.${f}`) })}
                      style={({ pressed }) => [styles.chip, on && styles.chipOn, pressed && styles.pressed]}
                    >
                      <AppText style={styles.chipText} color={on ? colors.onPrimary : colors.ink}>
                        {t(`research.filter.${f}`)}
                      </AppText>
                    </Pressable>
                  );
                })}
              </ScrollView>

              {rows.length === 0 ? (
                <StateView state="empty" message={t('research.empty')} />
              ) : (
                <View style={styles.card}>
                  {rows.map((row, i) => {
                    const on = row.id === selected;
                    const pill = PILL[row.difficulty];
                    return (
                      <Pressable
                        key={row.id}
                        onPress={() => setSelected(row.id)}
                        accessibilityRole="radio"
                        accessibilityState={{ checked: on }}
                        accessibilityLabel={row.a11y}
                        style={({ pressed }) => [styles.row, i > 0 && styles.divider, on && styles.rowOn, pressed && styles.pressed]}
                      >
                        <View style={styles.rowText}>
                          <AppText style={styles.rowTitle} numberOfLines={2}>
                            {row.title}
                          </AppText>
                          <AppText style={styles.rowSub} color={colors.muted} numberOfLines={1}>
                            {row.subtitle}
                          </AppText>
                        </View>
                        <View style={[styles.pill, { backgroundColor: pill.bg }]}>
                          <AppText style={styles.pillText} color={pill.text}>
                            {row.pill}
                          </AppText>
                        </View>
                      </Pressable>
                    );
                  })}
                </View>
              )}
            </>
          )}
        </View>
      </ScrollView>

      {runId ? (
        <View style={[styles.footer, { paddingBottom: insets.bottom + spacing.md }]}>
          <Pressable
            onPress={() => onNewRun(runId)}
            accessibilityRole="button"
            accessibilityLabel={t('research.newRunA11y', { title: runTitle })}
            style={({ pressed }) => [styles.newRun, pressed && styles.pressed]}
          >
            <AppText style={styles.newRunText} color={colors.onPrimary}>
              {t('research.newRun')}
            </AppText>
          </Pressable>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  badge: { marginTop: spacing.sm },
  screen: { flex: 1, backgroundColor: colors.bg },
  scroll: { flexGrow: 1 },
  header: { backgroundColor: colors.nightSoft, borderBottomLeftRadius: 36, borderBottomRightRadius: 36, paddingHorizontal: 20, paddingBottom: 32 },
  topRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: touchTarget },
  back: {
    width: touchTarget,
    height: touchTarget,
    borderRadius: touchTarget / 2,
    backgroundColor: 'rgba(255,255,255,0.16)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerLabel: { fontFamily: fonts.semibold, fontSize: 17 },
  headerBody: { flexDirection: 'row', alignItems: 'center', marginTop: spacing.md },
  headerText: { flex: 1, paddingLeft: 4, gap: spacing.sm },
  title: { fontFamily: fonts.bold, fontSize: 28, lineHeight: 34 },
  subtitle: { fontFamily: fonts.regular, fontSize: 14, lineHeight: 20, maxWidth: 220 },
  mascot: { width: 120, height: 105, marginRight: -spacing.sm },
  content: { paddingTop: 20, gap: 12 },
  chips: { gap: spacing.sm, paddingHorizontal: spacing.md },
  chip: { borderRadius: radius.pill, backgroundColor: colors.surface, paddingHorizontal: 14, minHeight: 36, justifyContent: 'center' },
  chipOn: { backgroundColor: colors.nightSoft },
  chipText: { fontFamily: fonts.semibold, fontSize: 13 },
  card: { marginHorizontal: spacing.md, backgroundColor: colors.surface, borderRadius: 24, paddingHorizontal: 6, paddingVertical: 4 },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: 63, paddingHorizontal: 12, paddingVertical: 10, borderRadius: 16 },
  divider: { borderTopWidth: StyleSheet.hairlineWidth * 2, borderTopColor: colors.line, borderTopLeftRadius: 0, borderTopRightRadius: 0 },
  rowOn: { backgroundColor: colors.primarySoft },
  rowText: { flex: 1, gap: 2 },
  rowTitle: { fontFamily: fonts.semibold, fontSize: 15, lineHeight: 20, color: colors.ink },
  rowSub: { fontFamily: fonts.regular, fontSize: 13 },
  pill: { borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 4 },
  pillText: { fontFamily: fonts.semibold, fontSize: 12 },
  footer: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: spacing.md, paddingTop: spacing.sm, backgroundColor: colors.bg },
  newRun: { minHeight: 56, borderRadius: radius.pill, backgroundColor: colors.nightSoft, alignItems: 'center', justifyContent: 'center' },
  newRunText: { fontFamily: fonts.semibold, fontSize: 17 },
  pressed: { opacity: 0.85 },
});
