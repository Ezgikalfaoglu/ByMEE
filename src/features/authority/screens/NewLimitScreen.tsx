/**
 * 43 · BM-057 · New limit · Berfin  —  route /task/[id]/new-limit
 *
 * Amber panel with back, the task title, "This needs a higher limit" and the
 * mascot in Waiting for approval mood colour; the Now (struck) → New card with
 * an amber slider; the switches "Only for this task" and "Expires in 24 hours"
 * (both on); the note that Beemy still asks before paying; "Set ₺{x}" and
 * "Keep ₺{now}". With "Only for this task" off a warning says the change applies
 * to all tasks.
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
import { ColourPanel } from '../../assistant/components/ColourPanel';
import { LimitSlider } from '../components/LimitSlider';
import { PermissionSwitchRow } from '../components/PermissionSwitchRow';
import { getLimitContext, raiseLimit } from '../data/limit.mock';
import { newLimitTexts } from '../data/sprint7.texts';
import { formatLimit, formatLiraSpoken } from '../lib/format';
import type { AuthorityRule, LimitContext } from '../types';

export type NewLimitScreenProps = {
  taskId: Id;
  /** The payment that hit the limit (37), if any. */
  actionId?: Id | null;
  /** From 42: the budget chip amount. */
  suggested?: number;
  /** Set → previous screen (37 / 28 / 22). */
  onSet: (rule: AuthorityRule) => void;
  /** Keep and the back arrow → previous; the task stays blocked. */
  onKeep: () => void;
  offline?: boolean;
};

export function NewLimitScreen({ taskId, actionId = null, suggested, onSet, onKeep, offline = false }: NewLimitScreenProps) {
  const { t: tr, lang } = useI18n();
  const t = newLimitTexts(tr);
  const [ctx, setCtx] = useState<LimitContext | null>(null);
  const [value, setValue] = useState(0);
  const [onlyThisTask, setOnlyThisTask] = useState(true);
  const [expires, setExpires] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoadError(null);
    try {
      const { data } = await getLimitContext(taskId, actionId, suggested, lang);
      setCtx(data);
      setValue(data.suggested);
    } catch (e) {
      setLoadError(isServiceError(e) ? e.message : t.loadError);
    }
  }, [actionId, suggested, taskId, t.loadError, lang]);

  useEffect(() => {
    void load();
  }, [load]);

  const set = useCallback(async () => {
    if (!ctx) return;
    setBusy(true);
    setError(null);
    try {
      const { data } = await raiseLimit(taskId, value, { onlyThisTask, expiresIn24h: expires, actionId: ctx.actionId });
      onSet(data);
    } catch {
      setError(t.failed);
    } finally {
      setBusy(false);
    }
  }, [ctx, expires, onSet, onlyThisTask, t.failed, taskId, value]);

  return (
    <View style={styles.screen}>
      <StatusBar style="dark" />
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <ColourPanel background={colors.amberSoft} glow={colors.sun} title={ctx?.title ?? ''} heading={t.heading} mood="waiting" backLabel={t.back} onBack={onKeep} />

        <View style={styles.content}>
          {ctx ? (
            <>
              <View style={styles.card}>
                <View style={styles.compare}>
                  <View style={styles.compareCol}>
                    <AppText style={styles.smallMuted}>{t.now}</AppText>
                    <AppText style={styles.nowValue} testID="now-value">
                      {formatLimit(ctx.current)}
                    </AppText>
                  </View>
                  <Ionicons name="chevron-forward" size={24} color={colors.muted} />
                  <View style={styles.compareCol}>
                    <AppText style={styles.smallAmber}>{t.new}</AppText>
                    <AppText style={styles.newValue} testID="new-value">
                      {formatLimit(value)}
                    </AppText>
                  </View>
                </View>
                <LimitSlider value={value} min={ctx.min} max={ctx.max} step={ctx.step} onChange={setValue} label={t.label} format={formatLimit} spoken={formatLiraSpoken} accent={colors.amber} valueColor={colors.amber} />
              </View>

              <View style={styles.switchCard}>
                <PermissionSwitchRow title={t.onlyThisTask} value={onlyThisTask} onChange={setOnlyThisTask} divider />
                {!onlyThisTask && (
                  <AppText style={styles.warning} accessibilityLiveRegion="polite" testID="global-warning">
                    {t.globalWarning}
                  </AppText>
                )}
                <PermissionSwitchRow title={t.expires} value={expires} onChange={setExpires} />
              </View>

              <AppText style={styles.note}>{t.note(formatLimit(ctx.itemAmount))}</AppText>
              {(error || offline) && <AppText style={styles.error}>{offline ? t.offline : error}</AppText>}
            </>
          ) : loadError ? (
            <StateView state="error" message={loadError} actionLabel={t.retry} onAction={() => void load()} />
          ) : (
            <StateView state="loading" message={t.loading} />
          )}
        </View>
      </ScrollView>
      {ctx ? (
        <View style={styles.footer}>
          <Button label={t.set(formatLimit(value))} onPress={set} loading={busy} disabled={offline || value <= ctx.current} style={styles.setButton} />
          <Button label={t.keep(formatLimit(ctx.current))} variant="secondary" onPress={onKeep} disabled={busy} />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  scroll: { paddingBottom: spacing.lg },
  content: { paddingHorizontal: spacing.lg, paddingTop: 20, gap: spacing.sm + 4 },
  card: { backgroundColor: colors.surface, borderRadius: 26, paddingHorizontal: 20, paddingVertical: 18, gap: 14 },
  compare: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  compareCol: { flex: 1 },
  smallMuted: { fontFamily: fonts.semibold, fontSize: 12, lineHeight: 17, color: colors.muted },
  smallAmber: { fontFamily: fonts.semibold, fontSize: 12, lineHeight: 17, color: colors.amber },
  nowValue: { fontFamily: fonts.bold, fontSize: 30, lineHeight: 34, letterSpacing: -0.6, color: colors.muted, textDecorationLine: 'line-through' },
  newValue: { fontFamily: fonts.bold, fontSize: 30, lineHeight: 34, letterSpacing: -0.6, color: colors.ink },
  switchCard: { backgroundColor: colors.surface, borderRadius: 24, paddingHorizontal: 18, paddingVertical: 2 },
  warning: { fontFamily: fonts.medium, fontSize: 12, lineHeight: 17, color: colors.amber, backgroundColor: colors.amberSoft, borderRadius: 10, padding: spacing.sm, marginVertical: spacing.xs },
  note: { fontFamily: fonts.medium, fontSize: 13, lineHeight: 18, color: colors.muted, textAlign: 'center' },
  error: { fontFamily: fonts.medium, fontSize: 13, lineHeight: 18, color: colors.danger, textAlign: 'center' },
  footer: { flexDirection: 'row', gap: 10, paddingHorizontal: spacing.lg, paddingTop: spacing.sm, paddingBottom: spacing.lg },
  setButton: { flex: 1 },
});
