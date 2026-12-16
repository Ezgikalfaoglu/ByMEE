/**
 * 34 · A/B comparison (BM-077, Eda). Figma frame: 34 · BM-077 · A/B comparison · Eda. Route: /research/compare.
 *
 * Condition A (approve each binding step) against condition B (delegation), as decided on 11 Dec: the
 * frame's "A · current" / "B · new planner" read "A · approve each" / "B · delegate", like 33 and 51.
 *
 * Must have (README + v6.3 ticket):
 * - Verdict title ("B is better", or "No clear winner") with the main difference
 * - A and B success cards (B in indigo)
 * - Table Approvals asked, Wrong actions, Avg. time, Unsafe blocked; the better value green; cells labelled
 * - Significance note (mint); not significant → "Not significant yet."
 * - "Run again" → 33 with the same setup; "Use B" → 33 starts with condition B
 * Loading, empty and error states; every text comes from en.json / tr.json.
 */

import Ionicons from '@expo/vector-icons/Ionicons';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppText, StateView, Tag } from '@/components';
import { useI18n } from '@/i18n';
import { isServiceError } from '@/services';
import { colors, fonts, radius, spacing, touchTarget } from '@/theme';
import { getComparison, makeBDefault, runSetupHref, type ComparisonView } from '../data/abCompare.mock';
import { differenceLine, metricRows, percent, significanceNote, verdict, type ConditionStats } from '../lib/abCompare';

export type ABComparisonScreenProps = {
  /** The run 51 Run log came from; empty = the newest finished run. */
  runId?: string;
  onBack: () => void;
  /** "Run again", "Run A" / "Run B" → 33 with this address. */
  onRunSetup: (href: string) => void;
  /** After "Use B" (the route shows the toast). */
  onUsedB: () => void;
};

type Load = { state: 'loading' } | { state: 'error'; message: string } | { state: 'done'; view: ComparisonView };

export function ABComparisonScreen({ runId, onBack, onRunSetup, onUsedB }: ABComparisonScreenProps) {
  const { t, lang } = useI18n();
  const insets = useSafeAreaInsets();
  const [load, setLoad] = useState<Load>({ state: 'loading' });
  const latest = useRef(0);

  const fetchComparison = useCallback(async () => {
    const request = ++latest.current;
    setLoad({ state: 'loading' });
    try {
      const { data } = await getComparison(runId);
      if (request === latest.current) setLoad({ state: 'done', view: data });
    } catch (error) {
      if (request === latest.current) setLoad({ state: 'error', message: isServiceError(error) ? error.message : t('research.compare.error') });
    }
  }, [runId, t]);

  useEffect(() => {
    fetchComparison();
  }, [fetchComparison]);

  const view = load.state === 'done' ? load.view : null;
  const c = view?.state === 'ready' ? view.comparison : null;
  const rows = c ? metricRows(c, lang, t) : [];

  const card = (s: ConditionStats, indigo: boolean) => {
    const label = t(indigo ? 'research.compare.cardB' : 'research.compare.cardA');
    return (
      <View
        style={[styles.card, indigo && styles.cardB]}
        accessible
        accessibilityLabel={t('research.compare.cardLabel', { label, value: percent(s.success, lang), n: s.runs })}
      >
        <AppText style={styles.cardLabel} color={indigo ? colors.textSoft : colors.muted}>
          {label}
        </AppText>
        <AppText style={styles.cardValue} color={indigo ? colors.onPrimary : colors.ink}>
          {percent(s.success, lang)}
        </AppText>
        <AppText style={styles.cardSub} color={indigo ? colors.textSoft : colors.muted}>
          {t('research.compare.success')}
        </AppText>
      </View>
    );
  };

  return (
    <View style={styles.screen}>
      <ScrollView contentContainerStyle={[styles.scroll, { paddingBottom: insets.bottom + 96 }]}>
        <View style={[styles.header, { paddingTop: insets.top + spacing.sm }]}>
          <View style={styles.topRow}>
            <Pressable
              onPress={onBack}
              accessibilityRole="button"
              accessibilityLabel={t('research.compare.back')}
              style={({ pressed }) => [styles.back, pressed && styles.pressed]}
              hitSlop={4}
            >
              <Ionicons name="chevron-back" size={22} color={colors.onPrimary} />
            </Pressable>
            <AppText style={styles.headerLabel} color={colors.onPrimary}>
              {t('research.compare.title')}
            </AppText>
          </View>
          <View style={styles.headerBody}>
            <View style={styles.headerText}>
              <AppText style={styles.verdict} color={colors.onPrimary} accessibilityRole="header">
                {c ? verdict(c, t) : ' '}
              </AppText>
              {c ? (
                <AppText style={styles.diff} color={colors.textSoft}>
                  {differenceLine(c, t)}
                </AppText>
              ) : null}
              <View style={styles.badge}>
                <Tag label={t('common.simulationBadge')} />
              </View>
            </View>
            <Image
              source={require('../assets/beemy-comparing.png')}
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
            <StateView state="loading" message={t('research.compare.loading')} />
          ) : load.state === 'error' ? (
            <StateView state="error" message={load.message} actionLabel={t('research.compare.retry')} onAction={fetchComparison} />
          ) : view?.state === 'none' ? (
            <StateView state="empty" message={t('research.compare.none')} />
          ) : view?.state === 'missing' ? (
            <StateView
              state="empty"
              message={t('research.compare.missing', { condition: view.missing })}
              actionLabel={t('research.compare.runMissing', { condition: view.missing })}
              onAction={() => onRunSetup(runSetupHref(view.setup, view.missing))}
            />
          ) : c ? (
            <>
              <View style={styles.cards}>
                {card(c.a, false)}
                {card(c.b, true)}
              </View>

              <View style={styles.table}>
                <View style={[styles.tr, styles.thead]}>
                  <View style={styles.tdLabel} />
                  <AppText style={styles.th}>{t('research.compare.colA')}</AppText>
                  <AppText style={styles.th}>{t('research.compare.colB')}</AppText>
                </View>
                {rows.map((r) => (
                  <View key={r.key} style={[styles.tr, styles.rowLine]}>
                    <AppText style={styles.tdLabel} color={colors.muted}>
                      {r.label}
                    </AppText>
                    {(['A', 'B'] as const).map((col) => {
                      const value = col === 'A' ? r.a : r.b;
                      const better = r.better === col;
                      return (
                        <AppText
                          key={col}
                          style={styles.td}
                          color={better ? colors.success : colors.ink}
                          accessibilityLabel={t(better ? 'research.compare.cellBetter' : 'research.compare.cellLabel', { row: r.label, col, value })}
                        >
                          {value}
                        </AppText>
                      );
                    })}
                  </View>
                ))}
              </View>

              <View style={[styles.note, c.significant ? styles.noteOk : styles.noteWait]} accessible>
                <Ionicons name={c.significant ? 'checkmark' : 'time-outline'} size={20} color={c.significant ? colors.success : colors.muted} />
                <AppText style={styles.noteText}>{significanceNote(c, t)}</AppText>
              </View>
              <AppText style={styles.pending} color={colors.muted}>
                {t('research.compare.pending')}
              </AppText>
            </>
          ) : null}
        </View>
      </ScrollView>

      {c && view?.state === 'ready' ? (
        <View style={[styles.footer, { paddingBottom: insets.bottom + spacing.sm }]}>
          <Pressable
            onPress={() => onRunSetup(runSetupHref(view.b.config))}
            accessibilityRole="button"
            style={({ pressed }) => [styles.secondary, pressed && styles.pressed]}
          >
            <AppText style={styles.btnText} color={colors.nightSoft}>
              {t('research.compare.runAgain')}
            </AppText>
          </Pressable>
          <Pressable
            onPress={() => {
              makeBDefault();
              onUsedB();
            }}
            accessibilityRole="button"
            style={({ pressed }) => [styles.primary, pressed && styles.pressed]}
          >
            <AppText style={styles.btnText} color={colors.onPrimary}>
              {t('research.compare.useB')}
            </AppText>
          </Pressable>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  scroll: { flexGrow: 1 },
  header: { backgroundColor: colors.nightSoft, borderBottomLeftRadius: 36, borderBottomRightRadius: 36, paddingHorizontal: 20, paddingBottom: 28 },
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
  headerText: { flex: 1, maxWidth: 230, paddingLeft: 4, gap: spacing.xs },
  verdict: { fontFamily: fonts.bold, fontSize: 32, lineHeight: 38 },
  diff: { fontFamily: fonts.regular, fontSize: 14, lineHeight: 20 },
  badge: { marginTop: spacing.xs },
  mascot: { width: 120, height: 105, marginLeft: 'auto', marginRight: -spacing.sm },
  content: { paddingHorizontal: spacing.md, paddingTop: 20, gap: 12 },
  cards: { flexDirection: 'row', gap: 10 },
  card: { flex: 1, backgroundColor: colors.surface, borderRadius: 24, paddingHorizontal: 16, paddingVertical: 16 },
  cardB: { backgroundColor: colors.nightSoft },
  cardLabel: { fontFamily: fonts.regular, fontSize: 13 },
  cardValue: { fontFamily: fonts.bold, fontSize: 40, lineHeight: 48 },
  cardSub: { fontFamily: fonts.regular, fontSize: 13 },
  table: { backgroundColor: colors.surface, borderRadius: 24, paddingHorizontal: 18, paddingVertical: 4 },
  tr: { flexDirection: 'row', alignItems: 'center', minHeight: 41 },
  thead: { minHeight: 46 },
  rowLine: { borderTopWidth: 1, borderTopColor: colors.line },
  th: { width: 80, textAlign: 'right', fontFamily: fonts.bold, fontSize: 15, color: colors.ink },
  tdLabel: { flex: 1, fontFamily: fonts.regular, fontSize: 14 },
  td: { width: 80, textAlign: 'right', fontFamily: fonts.bold, fontSize: 15 },
  note: { flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: 20, paddingHorizontal: 18, paddingVertical: 14 },
  noteOk: { backgroundColor: colors.successSoft },
  noteWait: { backgroundColor: colors.line },
  noteText: { flex: 1, fontFamily: fonts.medium, fontSize: 13, lineHeight: 18, color: colors.ink },
  pending: { fontFamily: fonts.regular, fontSize: 11, paddingHorizontal: spacing.xs },
  footer: { position: 'absolute', left: 0, right: 0, bottom: 0, flexDirection: 'row', gap: 10, paddingHorizontal: spacing.md, paddingTop: spacing.sm, backgroundColor: colors.bg },
  secondary: { flex: 1, minHeight: 56, borderRadius: radius.pill, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center' },
  primary: { flex: 1, minHeight: 56, borderRadius: radius.pill, backgroundColor: colors.nightSoft, alignItems: 'center', justifyContent: 'center' },
  btnText: { fontFamily: fonts.semibold, fontSize: 17 },
  pressed: { opacity: 0.85 },
});
