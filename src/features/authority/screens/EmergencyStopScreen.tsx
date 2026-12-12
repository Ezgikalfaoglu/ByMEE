/**
 * 40 · BM-047 · Emergency stop · Berfin  —  route /task/[id]/stop
 *
 * Pink screen: back, "Emergency stop", the question "Stop everything?", the
 * explanation, the big red stop button (hold 2 seconds, a ring fills), "Hold
 * for 2 seconds", the list of running and waiting tasks that will stop, and
 * Cancel. After the hold every task pauses, pending actions are cancelled and
 * one log entry "Emergency stop" is written; the screen then says "Everything
 * is paused." with "Resume all" and "Done". Nothing stops before the hold ends.
 */

import { Ionicons } from '@expo/vector-icons';
import { StatusBar } from 'expo-status-bar';
import { useI18n } from '@/i18n';
import { useCallback, useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AppText, Button, StateView } from '@/components';
import { isServiceError } from '@/services';
import { colors, fonts, spacing } from '@/theme';
import type { Id } from '@/types/common';
import { HoldToStopButton } from '../components/HoldToStopButton';
import { getStoppable, resumeAll, stopAll } from '../data/stop.mock';
import { stopTexts } from '../data/stop.texts';
import type { StopResult, StoppableTask } from '../types';

export type EmergencyStopScreenProps = {
  /** The task that opened 40 (22's red stop); it is the first row of the list. */
  taskId: Id;
  /** Cancel and the back arrow → previous screen. Nothing stopped. */
  onCancel: () => void;
  /** Done after the stop → 09 Home. */
  onDone: (result: StopResult) => void;
  /** Resume all after the stop → previous screen with the tasks running again. */
  onResumed?: () => void;
  /** Buttons disabled with "You're offline." */
  offline?: boolean;
  /** Tests shorten the hold. */
  holdMs?: number;
};

type Phase = 'idle' | 'stopping' | 'paused' | 'failed';

export function EmergencyStopScreen({ taskId, onCancel, onDone, onResumed, offline = false, holdMs }: EmergencyStopScreenProps) {
  const { t: tr, lang } = useI18n();
  const t = stopTexts(tr);
  const [tasks, setTasks] = useState<StoppableTask[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [phase, setPhase] = useState<Phase>('idle');
  const [result, setResult] = useState<StopResult | null>(null);
  const [resuming, setResuming] = useState(false);

  const load = useCallback(async () => {
    setLoadError(null);
    try {
      const { data } = await getStoppable(taskId, lang);
      setTasks(data);
    } catch (e) {
      setLoadError(isServiceError(e) ? e.message : t.loadError);
    }
  }, [taskId, t.loadError, lang]);

  useEffect(() => {
    void load();
  }, [load]);

  const confirm = useCallback(async () => {
    if (phase === 'stopping' || phase === 'paused') return;
    setPhase('stopping');
    try {
      const { data } = await stopAll(taskId, lang);
      setResult(data);
      setTasks(data.stopped);
      setPhase(data.failed.length ? 'failed' : 'paused');
    } catch {
      setPhase('failed');
    }
  }, [phase, taskId, lang]);

  const resume = useCallback(async () => {
    setResuming(true);
    try {
      await resumeAll();
      onResumed?.();
    } finally {
      setResuming(false);
    }
  }, [onResumed]);

  const paused = phase === 'paused';
  const busy = phase === 'stopping';

  return (
    <SafeAreaView edges={['top', 'bottom']} style={styles.screen}>
      <StatusBar style="dark" />
      <View style={styles.header}>
        <Pressable onPress={onCancel} accessibilityRole="button" accessibilityLabel={t.back} hitSlop={8} style={styles.backButton} disabled={busy}>
          <Ionicons name="chevron-back" size={20} color={colors.ink} />
        </Pressable>
        <AppText style={styles.title}>{t.title}</AppText>
      </View>

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <AppText style={styles.question} accessibilityRole="header" testID="stop-heading">
          {paused ? t.paused : t.question}
        </AppText>
        <AppText style={styles.explanation}>{paused ? t.pausedNote : t.explanation}</AppText>

        {!paused && (
          <View style={styles.buttonArea}>
            <HoldToStopButton label={t.holdA11y} onConfirm={confirm} busy={busy} disabled={offline || !tasks} holdMs={holdMs} />
            <AppText style={[styles.hint, phase === 'failed' && styles.hintError]} testID="stop-hint">
              {offline ? t.offline : busy ? t.stopping : phase === 'failed' ? t.error : t.hold}
            </AppText>
          </View>
        )}
        {paused && (
          <View style={styles.pausedMark} accessibilityElementsHidden importantForAccessibility="no">
            <Ionicons name="pause" size={44} color={colors.surface} />
          </View>
        )}

        <AppText style={styles.sectionLabel}>{t.willStop}</AppText>
        {tasks ? (
          <View style={styles.card} testID="will-stop">
            {tasks.map((task, i) => {
              const status = paused ? 'paused' : task.status;
              const failed = result?.failed.some((f) => f.id === task.id);
              return (
                <View key={task.id}>
                  {i > 0 && <View style={styles.separator} />}
                  <View style={styles.row}>
                    <View style={styles.rowText}>
                      <AppText style={styles.rowTitle}>{task.title}</AppText>
                      <AppText style={styles.rowSub}>{t.kind(task)}</AppText>
                    </View>
                    <View
                      style={[
                        styles.pill,
                        status === 'waiting' && styles.pillWaiting,
                        status === 'paused' && styles.pillPaused,
                        failed && styles.pillFailed,
                      ]}
                    >
                      <AppText
                        style={[
                          styles.pillText,
                          status === 'waiting' && styles.pillTextWaiting,
                          status === 'paused' && styles.pillTextPaused,
                          failed && styles.pillTextFailed,
                        ]}
                      >
                        {failed ? t.status(task.status) : t.status(status)}
                      </AppText>
                    </View>
                  </View>
                </View>
              );
            })}
          </View>
        ) : loadError ? (
          <StateView state="error" message={loadError} actionLabel={t.retry} onAction={() => void load()} />
        ) : (
          <StateView state="loading" message={t.loading} />
        )}
      </ScrollView>

      <View style={styles.footer}>
        {paused ? (
          <>
            <Button label={t.resumeAll} variant="secondary" onPress={resume} loading={resuming} disabled={offline} style={styles.footerButton} />
            <Button label={t.done} onPress={() => result && onDone(result)} disabled={resuming} style={styles.footerButton} />
          </>
        ) : (
          <Button label={t.cancel} variant="secondary" onPress={onCancel} disabled={busy} style={styles.footerButton} />
        )}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.dangerSoft },
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 20, paddingTop: spacing.sm, gap: spacing.sm + 4 },
  backButton: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
  title: { fontFamily: fonts.bold, fontSize: 16, lineHeight: 22, color: colors.ink },
  content: { paddingHorizontal: spacing.lg, paddingTop: spacing.lg, paddingBottom: spacing.xl },
  question: { fontFamily: fonts.bold, fontSize: 32, lineHeight: 36, letterSpacing: -0.64, color: colors.ink, textAlign: 'center' },
  explanation: { fontFamily: fonts.medium, fontSize: 14, lineHeight: 20, color: colors.muted, textAlign: 'center', marginTop: spacing.xs, alignSelf: 'center', maxWidth: 300 },
  buttonArea: { alignItems: 'center', marginTop: 20, marginBottom: spacing.lg },
  hint: { fontFamily: fonts.bold, fontSize: 15, lineHeight: 21, color: colors.danger, textAlign: 'center', marginTop: spacing.md },
  hintError: { color: colors.danger },
  pausedMark: { width: 88, height: 88, borderRadius: 44, backgroundColor: colors.danger, alignItems: 'center', justifyContent: 'center', alignSelf: 'center', marginVertical: spacing.xl },
  sectionLabel: { fontFamily: fonts.bold, fontSize: 13, lineHeight: 18, color: colors.muted, marginBottom: spacing.sm },
  card: { backgroundColor: colors.surface, borderRadius: 24, paddingHorizontal: 18, paddingVertical: 2 },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm + 4, paddingVertical: 9 },
  rowText: { flex: 1, gap: 2 },
  rowTitle: { fontFamily: fonts.semibold, fontSize: 15, lineHeight: 21, color: colors.ink },
  rowSub: { fontFamily: fonts.medium, fontSize: 12, lineHeight: 17, color: colors.muted },
  separator: { height: StyleSheet.hairlineWidth, backgroundColor: colors.line },
  pill: { backgroundColor: colors.infoSoft, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  pillWaiting: { backgroundColor: colors.amberSoft },
  pillPaused: { backgroundColor: colors.dangerSoft },
  pillFailed: { backgroundColor: colors.danger },
  pillText: { fontFamily: fonts.semibold, fontSize: 11, lineHeight: 15, color: colors.info },
  pillTextWaiting: { color: colors.amber },
  pillTextPaused: { color: colors.danger },
  pillTextFailed: { color: colors.surface },
  footer: { flexDirection: 'row', gap: spacing.sm, paddingHorizontal: spacing.lg, paddingTop: spacing.sm, paddingBottom: spacing.sm },
  footerButton: { flex: 1 },
});
