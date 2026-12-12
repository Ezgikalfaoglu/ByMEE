/**
 * 42 · BM-048 · No valid option · Berfin  —  route /task/[id]/stopped
 *
 * Grey panel with back, the task title, "I couldn't find a match" and the
 * mascot in No result mood colour; the "What blocked it" timeline with each
 * failed constraint and its reason (and the ones that were fine); suggestion
 * chips to relax one constraint; "Try with these changes" (disabled until a
 * chip is picked; a budget chip above the limit goes through 43) and "Stop this
 * task". Beemy never relaxes a constraint without the user.
 */

import { Ionicons } from '@expo/vector-icons';
import { StatusBar } from 'expo-status-bar';
import { useI18n } from '@/i18n';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { AppText, Button, StateView } from '@/components';
import { isServiceError } from '@/services';
import { colors, fonts, spacing } from '@/theme';
import type { Id } from '@/types/common';
import { ColourPanel } from '../../assistant/components/ColourPanel';
import { readRule } from '../data/authority.mock';
import { getBlockers, stopTask, tryWithChanges } from '../data/blockers.mock';
import { noOptionTexts } from '../data/noOption.texts';
import { DEFAULT_LIMIT } from '../lib/authority';
import { useToastIfAvailable } from '../lib/useToastIfAvailable';
import type { Suggestion, TaskBlockers } from '../types';

export type NoValidOptionScreenProps = {
  taskId: Id;
  /** Back arrow → 22 Live plan. */
  onBack: () => void;
  /** Try with these changes → 22 Live plan, running again with the picked changes. */
  onTried: (applied: Suggestion[]) => void;
  /** Stop this task → 20 My tasks. */
  onStopped: () => void;
  /** A budget chip above the rule's limit → 43 New limit; nothing changes here. */
  onNeedsLimit: (suggestion: Suggestion) => void;
  /** Buttons disabled with "You're offline." */
  offline?: boolean;
};

export function NoValidOptionScreen({ taskId, onBack, onTried, onStopped, onNeedsLimit, offline = false }: NoValidOptionScreenProps) {
  const { t: tr, lang } = useI18n();
  const t = noOptionTexts(tr);
  const toast = useToastIfAvailable();
  const [data, setData] = useState<TaskBlockers | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [selected, setSelected] = useState<Set<Id>>(new Set());
  const [trying, setTrying] = useState(false);
  const [stopping, setStopping] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const limit = readRule(taskId)?.limitPerAction ?? DEFAULT_LIMIT;

  const load = useCallback(async () => {
    setLoadError(null);
    try {
      const { data: blockers } = await getBlockers(taskId, lang);
      setData(blockers);
    } catch (e) {
      setLoadError(isServiceError(e) ? e.message : t.loadError);
    }
  }, [taskId, t.loadError, lang]);

  useEffect(() => {
    void load();
  }, [load]);

  const toggle = useCallback((id: Id) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
    setError(null);
  }, []);

  const chosen = useMemo(() => (data ? data.suggestions.filter((s) => selected.has(s.id)) : []), [data, selected]);

  const tryAgain = useCallback(async () => {
    if (!data || chosen.length === 0) return;
    const overLimit = chosen.find((s) => s.kind === 'budget' && s.amount !== undefined && s.amount > limit);
    if (overLimit) {
      onNeedsLimit(overLimit);
      return;
    }
    setTrying(true);
    setError(null);
    try {
      const { data: result } = await tryWithChanges(
        taskId,
        chosen.map((s) => s.id),
      );
      onTried(result.applied);
    } catch {
      setError(t.tryFailed);
    } finally {
      setTrying(false);
    }
  }, [chosen, data, limit, onNeedsLimit, onTried, t.tryFailed, taskId]);

  const stop = useCallback(async () => {
    setStopping(true);
    setError(null);
    try {
      await stopTask(taskId);
      toast?.(t.stopped);
      onStopped();
    } catch {
      setError(t.stopFailed);
    } finally {
      setStopping(false);
    }
  }, [onStopped, t.stopFailed, t.stopped, taskId, toast]);

  const busy = trying || stopping;

  return (
    <View style={styles.screen}>
      <StatusBar style="dark" />
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <ColourPanel background={colors.line} glow={colors.bg} title={data?.title ?? ''} heading={t.heading} mood="noResult" backLabel={t.back} onBack={onBack} />

        <View style={styles.content}>
          {data ? (
            <>
              <View style={styles.card} testID="blockers">
                <AppText style={styles.cardLabel}>{t.blocked}</AppText>
                {data.blockers.map((b, i) => {
                  const last = i === data.blockers.length - 1;
                  const ok = b.status === 'ok';
                  return (
                    <View key={b.id} style={styles.blockerRow} accessibilityLabel={`${b.constraint}: ${ok ? t.fine : b.reason}`}>
                      <View style={styles.marker}>
                        <View style={[styles.dot, ok && styles.dotOk]}>
                          <Ionicons name={ok ? 'checkmark' : 'close'} size={ok ? 13 : 12} color={ok ? colors.surface : colors.danger} />
                        </View>
                        {!last && <View style={styles.connector} />}
                      </View>
                      <View style={styles.blockerText}>
                        <AppText style={styles.constraint}>{b.constraint}</AppText>
                        <AppText style={[styles.reason, ok && styles.reasonOk]}>{ok ? t.fine : b.reason}</AppText>
                      </View>
                    </View>
                  );
                })}
              </View>

              <AppText style={styles.sectionLabel}>{t.suggest}</AppText>
              <View style={styles.chips} testID="suggestions">
                {data.suggestions.map((s) => {
                  const on = selected.has(s.id);
                  return (
                    <Pressable
                      key={s.id}
                      onPress={() => toggle(s.id)}
                      disabled={busy}
                      accessibilityRole="button"
                      accessibilityLabel={s.label}
                      accessibilityState={{ selected: on, disabled: busy }}
                      style={[styles.chip, on && styles.chipOn]}
                      testID={`chip-${s.id}`}
                    >
                      {on && <Ionicons name="checkmark" size={14} color={colors.surface} style={styles.chipIcon} />}
                      <AppText style={[styles.chipText, on && styles.chipTextOn]}>{s.label}</AppText>
                    </Pressable>
                  );
                })}
              </View>
              {error && (
                <AppText style={styles.error} accessibilityLiveRegion="polite">
                  {error}
                </AppText>
              )}
              {offline && <AppText style={styles.error}>{t.offline}</AppText>}
            </>
          ) : loadError ? (
            <StateView state="error" message={loadError} actionLabel={t.retry} onAction={() => void load()} />
          ) : (
            <StateView state="loading" message={t.loading} />
          )}
        </View>
      </ScrollView>

      <View style={styles.footer}>
        <Button label={trying ? t.trying : t.tryChanges} onPress={tryAgain} loading={trying} disabled={offline || !data || chosen.length === 0 || stopping} fullWidth />
        <Button label={t.stopTask} variant="text" onPress={stop} loading={stopping} disabled={offline || !data || trying} fullWidth />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  scroll: { paddingBottom: spacing.lg },
  content: { paddingHorizontal: spacing.lg, paddingTop: 20, gap: spacing.sm + 4 },
  card: { backgroundColor: colors.surface, borderRadius: 24, paddingHorizontal: 18, paddingVertical: spacing.md, gap: spacing.xs },
  cardLabel: { fontFamily: fonts.bold, fontSize: 13, lineHeight: 18, color: colors.muted },
  blockerRow: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm + 4, paddingTop: spacing.xs },
  marker: { alignItems: 'center', gap: spacing.xs },
  dot: { width: 22, height: 22, borderRadius: 11, backgroundColor: colors.dangerSoft, alignItems: 'center', justifyContent: 'center' },
  dotOk: { backgroundColor: colors.nightSoft },
  connector: { width: 2, height: 14, borderRadius: 1, backgroundColor: colors.line },
  blockerText: { flex: 1, gap: 1 },
  constraint: { fontFamily: fonts.semibold, fontSize: 14, lineHeight: 20, color: colors.ink },
  reason: { fontFamily: fonts.medium, fontSize: 12, lineHeight: 17, color: colors.danger },
  reasonOk: { color: colors.muted },
  sectionLabel: { fontFamily: fonts.bold, fontSize: 13, lineHeight: 18, color: colors.muted },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  chip: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.primarySoft, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 7, minHeight: 36 },
  chipOn: { backgroundColor: colors.nightSoft },
  chipIcon: { marginRight: 4 },
  chipText: { fontFamily: fonts.semibold, fontSize: 13, lineHeight: 18, color: colors.nightSoft },
  chipTextOn: { color: colors.surface },
  error: { fontFamily: fonts.medium, fontSize: 13, lineHeight: 18, color: colors.danger },
  footer: { paddingHorizontal: spacing.lg, paddingTop: spacing.sm, paddingBottom: spacing.lg, gap: spacing.xs + 2 },
});
