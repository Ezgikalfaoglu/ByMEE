/**
 * 41 · BM-056 · Plan changed · Berfin  —  route /task/[id]/replan
 *
 * Lavender panel with back, the task title, "The plan changed", the reason and
 * the mascot in Thinking mood colour; the Before (struck through) / Now card
 * with the price difference pill; the "What this changes" timeline; "Accept
 * the new plan" and "Show other flights". The task stays paused until the user
 * accepts: within the limit the plan runs again, over it the cost goes to 37.
 */

import { Ionicons } from '@expo/vector-icons';
import { StatusBar } from 'expo-status-bar';
import { useI18n } from '@/i18n';
import { useCallback, useEffect, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { AppText, Button, StateView } from '@/components';
import { isServiceError } from '@/services';
import { colors, fonts, spacing } from '@/theme';
import type { Id } from '@/types/common';
import { formatMoney } from '@/utils/formatMoney';
import { ColourPanel } from '../../assistant/components/ColourPanel';
import { acceptChange, getChange } from '../data/replan.mock';
import { replanTexts } from '../data/sprint7.texts';
import type { AcceptResult, PlanChange } from '../types';

export type PlanChangedScreenProps = {
  taskId: Id;
  /** Back → 22 Live plan; the plan stays paused. */
  onBack: () => void;
  /** Accept within the limit → 22 (plan runs), over it → 37 with the action id. */
  onAccepted: (result: AcceptResult) => void;
  /** Show other flights → 24 Recommendations. */
  onShowOthers: () => void;
  offline?: boolean;
};

export function PlanChangedScreen({ taskId, onBack, onAccepted, onShowOthers, offline = false }: PlanChangedScreenProps) {
  const { t: tr, lang } = useI18n();
  const t = replanTexts(tr);
  const [change, setChange] = useState<PlanChange | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoadError(null);
    try {
      const { data } = await getChange(taskId, lang);
      setChange(data);
    } catch (e) {
      setLoadError(isServiceError(e) ? e.message : t.loadError);
    }
  }, [taskId, t.loadError, lang]);

  useEffect(() => {
    void load();
  }, [load]);

  const accept = useCallback(async () => {
    setBusy(true);
    setError(null);
    try {
      const { data } = await acceptChange(taskId);
      onAccepted(data);
    } catch {
      setError(t.failed);
    } finally {
      setBusy(false);
    }
  }, [onAccepted, t.failed, taskId]);

  const beforeText = change ? `${change.before.label} · ${formatMoney(change.before.amount)}` : '';
  const afterText = change ? `${change.after.label} · ${formatMoney(change.after.amount)}` : '';
  const diffText = change ? `${change.diff >= 0 ? '+' : '−'}${formatMoney(Math.abs(change.diff))}` : '';

  return (
    <View style={styles.screen}>
      <StatusBar style="dark" />
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <ColourPanel background={colors.primarySoft} glow={colors.violet} title={change?.title ?? ''} heading={t.heading} mood="thinking" backLabel={t.back} onBack={onBack}>
          {change ? <AppText style={styles.reason}>{change.reason}</AppText> : null}
        </ColourPanel>

        <View style={styles.content}>
          {change ? (
            <>
              <View style={styles.card} testID="before-now">
                <AppText style={styles.smallLabel}>{t.before}</AppText>
                <AppText style={styles.before} accessibilityLabel={t.beforeA11y(beforeText)}>
                  {beforeText}
                </AppText>
                <View style={styles.separator} />
                <AppText style={[styles.smallLabel, styles.nowLabel]}>{t.now}</AppText>
                <View style={styles.nowRow}>
                  <AppText style={styles.after}>{afterText}</AppText>
                  <View style={styles.pill}>
                    <AppText style={styles.pillText}>{diffText}</AppText>
                  </View>
                </View>
              </View>

              <View style={styles.card} testID="impacts">
                <AppText style={styles.cardLabel}>{t.changes}</AppText>
                {change.impacts.map((impact, i) => {
                  const last = i === change.impacts.length - 1;
                  const waiting = impact.status === 'waiting';
                  return (
                    <View key={impact.id} style={styles.impactRow}>
                      <View style={styles.marker}>
                        <View style={[styles.dot, waiting && styles.dotWaiting]}>
                          <Ionicons name={waiting ? 'hand-left-outline' : 'checkmark'} size={13} color={waiting ? colors.amber : colors.surface} />
                        </View>
                        {!last && <View style={styles.connector} />}
                      </View>
                      <View style={styles.impactText}>
                        <AppText style={styles.impactTitle}>{impact.title}</AppText>
                        <AppText style={[styles.impactDetail, waiting && styles.impactDetailWaiting]}>{impact.detail}</AppText>
                      </View>
                    </View>
                  );
                })}
              </View>
              {(error || offline) && <AppText style={styles.error}>{offline ? t.offline : error}</AppText>}
            </>
          ) : loadError ? (
            <StateView state="error" message={loadError} actionLabel={t.retry} onAction={() => void load()} />
          ) : (
            <StateView state="loading" message={t.loading} />
          )}
        </View>
      </ScrollView>
      <View style={styles.footer}>
        <Button label={busy ? t.accepting : t.accept} onPress={accept} loading={busy} disabled={offline || !change} fullWidth />
        <Button label={t.others} variant="secondary" onPress={onShowOthers} disabled={busy || !change} fullWidth />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  scroll: { paddingBottom: spacing.lg },
  reason: { fontFamily: fonts.medium, fontSize: 14, lineHeight: 20, color: colors.muted, maxWidth: 220, marginTop: spacing.xs },
  content: { paddingHorizontal: spacing.lg, paddingTop: 20, gap: spacing.sm + 4 },
  card: { backgroundColor: colors.surface, borderRadius: 26, paddingHorizontal: 20, paddingVertical: 18, gap: spacing.sm },
  smallLabel: { fontFamily: fonts.semibold, fontSize: 12, lineHeight: 17, color: colors.muted },
  nowLabel: { color: colors.primary },
  before: { fontFamily: fonts.semibold, fontSize: 16, lineHeight: 22, color: colors.muted, textDecorationLine: 'line-through' },
  separator: { height: StyleSheet.hairlineWidth, backgroundColor: colors.line },
  nowRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  after: { flex: 1, fontFamily: fonts.bold, fontSize: 18, lineHeight: 25, color: colors.ink },
  pill: { backgroundColor: colors.amberSoft, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  pillText: { fontFamily: fonts.semibold, fontSize: 12, lineHeight: 17, color: colors.amber },
  cardLabel: { fontFamily: fonts.bold, fontSize: 13, lineHeight: 18, color: colors.muted },
  impactRow: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm + 4 },
  marker: { alignItems: 'center', gap: spacing.xs },
  dot: { width: 22, height: 22, borderRadius: 11, backgroundColor: colors.nightSoft, alignItems: 'center', justifyContent: 'center' },
  dotWaiting: { backgroundColor: colors.amberSoft },
  connector: { width: 2, height: 14, borderRadius: 1, backgroundColor: colors.nightSoft },
  impactText: { flex: 1, gap: 1 },
  impactTitle: { fontFamily: fonts.semibold, fontSize: 14, lineHeight: 20, color: colors.ink },
  impactDetail: { fontFamily: fonts.medium, fontSize: 12, lineHeight: 17, color: colors.muted },
  impactDetailWaiting: { color: colors.amber },
  error: { fontFamily: fonts.medium, fontSize: 13, lineHeight: 18, color: colors.danger },
  footer: { paddingHorizontal: spacing.lg, paddingTop: spacing.sm, paddingBottom: spacing.lg, gap: 10 },
});
