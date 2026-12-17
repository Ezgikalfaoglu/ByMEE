/**
 * 44 · BM-058 · Task completed · Berfin  —  route /task/[id]/result
 *
 * Mint panel with confetti, the mascot in Done mood colour (green), "Done!"
 * and the summary with the time saved; the receipt card (Booking · Confirmed,
 * name, dates, dashed line, Paid, Saved by price tracking, other items); the
 * "I learned" card; "See the log" and "Home". Honest results: shown only when
 * the booking record is verified, otherwise the route goes back to 22, which
 * says "Checking the booking…".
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
import { formatMoney } from '@/utils/formatMoney';
import { BeemyMascot } from '../components/BeemyMascot';
import { getResult } from '../data/result.mock';
import { resultTexts } from '../data/sprint7.texts';
import type { TaskResult } from '../types';

export type TaskCompletedScreenProps = {
  taskId: Id;
  /** The booking record is not verified yet → back to 22 ("Checking the booking…"). */
  onNotVerified: () => void;
  /** See the log → 45 filtered by this task. */
  onSeeLog: (taskId: Id) => void;
  /** Home → 09. */
  onHome: () => void;
  /** Receipt → 46 Log entry details. */
  onReceipt?: (logEntryId: Id) => void;
  /** I learned → 12 What I learned. */
  onLearned?: () => void;
};

/** Confetti pieces from the frame: [left, top, width, height, colour, rotation]. */
const CONFETTI: [number, number, number, number, string, number][] = [
  [60, 85, 14, 8, colors.violet, -20],
  [320, 80, 10, 10, colors.sun, 0],
  [87, 230, 12, 6, colors.blue, 30],
  [300, 213, 10, 10, colors.surface, -45],
  [40, 160, 8, 8, colors.nightSoft, 0],
  [350, 138, 14, 6, colors.sun, -60],
  [270, 60, 8, 8, colors.violet, 0],
  [110, 57, 10, 5, colors.surface, -15],
];

export function TaskCompletedScreen({ taskId, onNotVerified, onSeeLog, onHome, onReceipt, onLearned }: TaskCompletedScreenProps) {
  const { t: tr, lang } = useI18n();
  const t = resultTexts(tr);
  const [result, setResult] = useState<TaskResult | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoadError(null);
    try {
      const { data } = await getResult(taskId, undefined, lang);
      if (!data.verified) {
        onNotVerified();
        return;
      }
      setResult(data);
    } catch (e) {
      setLoadError(isServiceError(e) ? e.message : t.loadError);
    }
  }, [onNotVerified, taskId, t.loadError, lang]);

  useEffect(() => {
    void load();
  }, [load]);

  if (!result) {
    return (
      <SafeAreaView style={styles.center}>
        {loadError ? <StateView state="error" message={loadError} actionLabel={t.retry} onAction={() => void load()} /> : <StateView state="loading" message={t.loading} />}
      </SafeAreaView>
    );
  }

  const h = Math.floor(result.timeSavedMin / 60);
  const m = result.timeSavedMin % 60;

  return (
    <View style={styles.screen}>
      <StatusBar style="dark" />
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <SafeAreaView edges={['top']} style={styles.panel}>
          <View style={styles.glow} />
          {CONFETTI.map(([left, top, width, height, color, rotate], i) => (
            <View key={i} style={[styles.confetti, { left, top, width, height, backgroundColor: color, transform: [{ rotate: `${rotate}deg` }] }]} />
          ))}
          <View style={styles.mascot}>
            <BeemyMascot mood="done" width={200} height={175} />
          </View>
          <AppText style={styles.title} accessibilityRole="header" accessibilityLiveRegion="polite">
            {t.done}
          </AppText>
          <AppText style={styles.summary}>{result.ending === 'done' ? t.summaryDone(result.title, result.timeSavedMin) : t.summary(result.title, h, m)}</AppText>
        </SafeAreaView>

        <View style={styles.content}>
          <Pressable
            onPress={onReceipt && result.receiptLogEntryId ? () => onReceipt(result.receiptLogEntryId!) : undefined}
            disabled={!onReceipt || !result.receiptLogEntryId}
            accessibilityRole={onReceipt ? 'button' : undefined}
            style={styles.receipt}
            testID="receipt"
          >
            <View style={styles.receiptTop}>
              <AppText style={styles.receiptKind}>{result.booking.kind}</AppText>
              <View style={styles.confirmed}>
                <Ionicons name="checkmark" size={13} color={colors.success} />
                <AppText style={styles.confirmedText}>{t.confirmed}</AppText>
              </View>
            </View>
            <AppText style={styles.receiptName}>{result.booking.name}</AppText>
            <AppText style={styles.receiptDates}>{result.booking.dates}</AppText>
            <View style={styles.dashes}>
              {Array.from({ length: 22 }, (_, i) => (
                <View key={i} style={styles.dash} />
              ))}
            </View>
            {result.paid !== null ? (
              <View style={styles.line}>
                <AppText style={styles.lineLabel}>{t.paid}</AppText>
                <AppText style={styles.lineValue}>{formatMoney(result.paid)}</AppText>
              </View>
            ) : null}
            {result.saved !== null ? (
              <View style={styles.line}>
                <AppText style={styles.lineLabel}>{t.saved}</AppText>
                <AppText style={[styles.lineValue, styles.savedValue]}>{formatMoney(result.saved)}</AppText>
              </View>
            ) : null}
            {result.items.map((item) => (
              <View key={item.label} style={styles.line}>
                <AppText style={styles.lineLabel}>{item.label}</AppText>
                <AppText style={styles.lineValue}>{item.value}</AppText>
              </View>
            ))}
          </Pressable>

          {result.learnedFact ? (
            <Pressable onPress={onLearned} disabled={!onLearned} accessibilityRole={onLearned ? 'button' : undefined} style={styles.learned} testID="learned">
              <View style={styles.sparkle}>
                <Ionicons name="sparkles-outline" size={18} color={colors.violet} />
              </View>
              <View style={styles.learnedText}>
                <AppText style={styles.learnedLabel}>{t.learned}</AppText>
                <AppText style={styles.learnedFact}>{result.learnedFact.text}</AppText>
              </View>
            </Pressable>
          ) : null}
        </View>
      </ScrollView>
      <View style={styles.footer}>
        <Button label={t.seeLog} variant="secondary" onPress={() => onSeeLog(taskId)} style={styles.flex} />
        <Button label={t.home} onPress={onHome} style={styles.flex} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  center: { flex: 1, backgroundColor: colors.bg, justifyContent: 'center' },
  scroll: { paddingBottom: spacing.lg },
  panel: { backgroundColor: colors.mint, borderBottomLeftRadius: 44, borderBottomRightRadius: 44, paddingBottom: 56, alignItems: 'center', overflow: 'hidden' },
  glow: { position: 'absolute', width: 340, height: 340, borderRadius: 170, top: 0, backgroundColor: colors.surface, opacity: 0.18 },
  confetti: { position: 'absolute', borderRadius: 3 },
  mascot: { marginTop: spacing.lg },
  title: { fontFamily: fonts.bold, fontSize: 44, lineHeight: 49, letterSpacing: -0.88, color: colors.ink, textAlign: 'center', marginTop: spacing.xs },
  summary: { fontFamily: fonts.medium, fontSize: 15, lineHeight: 21, color: 'rgba(27,21,48,0.75)', textAlign: 'center', maxWidth: 290, marginTop: spacing.sm },
  content: { paddingHorizontal: 20, marginTop: -28, gap: spacing.sm + 4 },
  receipt: {
    backgroundColor: colors.surface,
    borderRadius: 28,
    paddingHorizontal: 22,
    paddingVertical: 20,
    gap: 10,
    shadowColor: '#292470',
    shadowOpacity: 0.12,
    shadowRadius: 15,
    shadowOffset: { width: 0, height: 10 },
    elevation: 4,
  },
  receiptTop: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  receiptKind: { flex: 1, fontFamily: fonts.semibold, fontSize: 13, lineHeight: 18, color: colors.muted },
  confirmed: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: colors.successSoft, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5 },
  confirmedText: { fontFamily: fonts.semibold, fontSize: 12, lineHeight: 17, color: colors.success },
  receiptName: { fontFamily: fonts.bold, fontSize: 22, lineHeight: 31, color: colors.ink },
  receiptDates: { fontFamily: fonts.medium, fontSize: 14, lineHeight: 20, color: colors.muted },
  dashes: { flexDirection: 'row', gap: 6, overflow: 'hidden' },
  dash: { width: 8, height: 2, borderRadius: 1, backgroundColor: colors.line },
  line: { flexDirection: 'row', gap: spacing.sm + 4 },
  lineLabel: { fontFamily: fonts.medium, fontSize: 14, lineHeight: 20, color: colors.muted },
  lineValue: { flex: 1, fontFamily: fonts.bold, fontSize: 14, lineHeight: 20, color: colors.ink, textAlign: 'right' },
  savedValue: { color: colors.success },
  learned: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm + 4, backgroundColor: colors.primarySoft, borderRadius: 22, paddingHorizontal: spacing.md, paddingVertical: 14 },
  sparkle: { width: 36, height: 36, borderRadius: 18, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
  learnedText: { flex: 1, gap: 2 },
  learnedLabel: { fontFamily: fonts.semibold, fontSize: 12, lineHeight: 17, color: colors.muted },
  learnedFact: { fontFamily: fonts.semibold, fontSize: 13, lineHeight: 18, color: colors.ink },
  footer: { flexDirection: 'row', gap: 10, paddingHorizontal: spacing.lg, paddingTop: spacing.sm, paddingBottom: spacing.lg },
  flex: { flex: 1 },
});
