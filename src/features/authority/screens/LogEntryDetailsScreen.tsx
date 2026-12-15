/**
 * 46 · BM-071 · Log entry details · Berfin  —  route /log/[entryId]
 *
 * Header coloured by the result (approved mint, blocked pink, automatic sky,
 * waiting amber) with back, "Log entry", the action title, the time and the
 * mascot; the details card (Done by, Approved by, Amount, Data shared, Rule
 * used); "What you said" with a play button; the undo window (free
 * cancellation date) or, for a blocked entry, why it was blocked; "Cancel
 * booking" (only while the undo window is open, through 36 like any binding
 * action) and "Report a problem" (a sheet with a text field).
 */

import { Ionicons } from '@expo/vector-icons';
import { StatusBar } from 'expo-status-bar';
import { useI18n } from '@/i18n';
import { useCallback, useEffect, useState } from 'react';
import { Keyboard, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AppText, StateView } from '@/components';
import { isServiceError } from '@/services';
import { colors, fonts, spacing } from '@/theme';
import type { Id } from '@/types/common';
import { formatMoney } from '@/utils/formatMoney';
import { speak } from '@/voice/speak';
import { BeemyMascot, type MascotMood } from '../components/BeemyMascot';
import { cancelBooking, getLogEntry, reportProblem, type ActivityEntry } from '../data/log.mock';
import { clockTime, logEntryTexts, shortDate } from '../data/log.texts';
import { useToastIfAvailable } from '../lib/useToastIfAvailable';

export type LogEntryDetailsScreenProps = {
  entryId: Id;
  /** Back → 45 Activity log. */
  onBack: () => void;
  /** Cancel booking → 36 Approval before action with the cancellation. */
  onCancelBooking: (actionId: Id, taskId: Id) => void;
  offline?: boolean;
  /** Tests pass a fixed clock. */
  now?: () => Date;
};

const HEADER: Record<ActivityEntry['status'], { bg: string; mood: MascotMood }> = {
  approved: { bg: colors.successSoft, mood: 'approved' },
  auto: { bg: colors.infoSoft, mood: 'approved' },
  blocked: { bg: colors.dangerSoft, mood: 'noResult' },
  waiting: { bg: colors.amberSoft, mood: 'waiting' },
};

export function LogEntryDetailsScreen({ entryId, onBack, onCancelBooking, offline = false, now = () => new Date() }: LogEntryDetailsScreenProps) {
  const { t: tr, lang } = useI18n();
  const t = logEntryTexts(tr);
  const toast = useToastIfAvailable();
  const [entry, setEntry] = useState<ActivityEntry | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reportOpen, setReportOpen] = useState(false);
  const [report, setReport] = useState('');
  const [reportError, setReportError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoadError(null);
    try {
      const { data } = await getLogEntry(entryId, lang, now());
      setEntry(data);
    } catch (e) {
      setLoadError(isServiceError(e) || e instanceof Error ? e.message : t.loadError);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [entryId, lang, t.loadError]);

  useEffect(() => {
    void load();
  }, [load]);

  const cancel = useCallback(async () => {
    if (!entry) return;
    setBusy(true);
    setError(null);
    try {
      const { data } = await cancelBooking(entry.id, now());
      onCancelBooking(data.actionId, data.taskId);
    } catch {
      setError(t.failed);
    } finally {
      setBusy(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [entry, onCancelBooking, t.failed]);

  const send = useCallback(async () => {
    if (!entry) return;
    setReportError(null);
    Keyboard.dismiss();
    try {
      await reportProblem(entry.id, report);
      setReportOpen(false);
      setReport('');
      toast?.(t.reported);
    } catch (e) {
      setReportError(e instanceof Error ? e.message : t.failed);
    }
  }, [entry, report, t.failed, t.reported, toast]);

  if (!entry) {
    return (
      <SafeAreaView style={styles.center}>
        {loadError ? <StateView state="error" message={loadError} actionLabel={t.retry} onAction={() => void load()} /> : <StateView state="loading" message={t.loading} />}
      </SafeAreaView>
    );
  }

  const header = HEADER[entry.status];
  const time = clockTime(entry.at);
  const today = sameDay(new Date(entry.at), now());
  const yesterday = sameDay(new Date(entry.at), new Date(now().getTime() - 24 * 60 * 60 * 1000));
  const when = today ? t.today(time) : yesterday ? t.yesterday(time) : t.on(shortDate(entry.at, lang), time);
  const canUndo = !!entry.undoUntil && new Date(entry.undoUntil).getTime() > now().getTime();
  const rows: [string, string][] = [
    [t.doneBy, entry.doneBy],
    [t.approvedBy, entry.approvedBy],
    ...(entry.amount !== null ? ([[t.amount, formatMoney(entry.amount)]] as [string, string][]) : []),
    [t.dataShared, entry.dataShared.length ? entry.dataShared.join(', ') : t.none],
    [t.ruleUsed, entry.ruleUsed],
  ];

  return (
    <View style={styles.screen}>
      <StatusBar style="dark" />
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <SafeAreaView edges={['top']} style={[styles.panel, { backgroundColor: header.bg }]} testID="entry-header">
          <View style={styles.glow} />
          <View style={styles.topRow}>
            <Pressable onPress={onBack} accessibilityRole="button" accessibilityLabel={t.back} hitSlop={8} style={styles.backButton}>
              <Ionicons name="chevron-back" size={20} color={colors.ink} />
            </Pressable>
            <AppText style={styles.topTitle}>{t.title}</AppText>
          </View>
          <View style={styles.headingRow}>
            <View style={styles.headingTexts}>
              <AppText style={styles.heading} accessibilityRole="header">
                {entry.title}
              </AppText>
              <AppText style={styles.when}>{when}</AppText>
            </View>
            <BeemyMascot mood={header.mood} width={110} height={96} />
          </View>
        </SafeAreaView>

        <View style={styles.content}>
          <View style={styles.card} testID="details">
            {rows.map(([label, value]) => (
              <View key={label} style={styles.kv}>
                <AppText style={styles.kvLabel}>{label}</AppText>
                <AppText style={styles.kvValue}>{value}</AppText>
              </View>
            ))}
          </View>

          {entry.transcript ? (
            <View style={[styles.softCard, { backgroundColor: colors.primarySoft }]}>
              <AppText style={styles.softLabel}>{t.said}</AppText>
              <View style={styles.saidRow}>
                <AppText style={styles.quote}>{`“${entry.transcript}”`}</AppText>
                <Pressable
                  onPress={() => void speak(entry.transcript ?? '', { language: lang }).catch(() => undefined)}
                  accessibilityRole="button"
                  accessibilityLabel={t.play}
                  style={styles.play}
                  testID="play"
                >
                  <Ionicons name="play-outline" size={14} color={colors.nightSoft} />
                  <AppText style={styles.playText}>{`0:${String(entry.transcriptSeconds ?? 1).padStart(2, '0')}`}</AppText>
                </Pressable>
              </View>
            </View>
          ) : null}

          {entry.status === 'blocked' ? (
            <View style={[styles.softCard, { backgroundColor: colors.dangerSoft }]} testID="why-blocked">
              <AppText style={styles.softLabel}>{t.why}</AppText>
              <AppText style={styles.softValue}>{entry.reason ?? entry.line}</AppText>
            </View>
          ) : canUndo ? (
            <View style={[styles.softCard, { backgroundColor: colors.cream }]} testID="undo-window">
              <AppText style={styles.softLabel}>{t.undo}</AppText>
              <AppText style={styles.softValue}>{t.undoUntil(shortDate(entry.undoUntil!, lang))}</AppText>
            </View>
          ) : null}

          {(error || offline) && <AppText style={styles.error}>{offline ? t.offline : error}</AppText>}
        </View>
      </ScrollView>

      <View style={styles.footer}>
        {canUndo && entry.status !== 'blocked' ? (
          <Pressable
            onPress={() => void cancel()}
            disabled={busy || offline}
            accessibilityRole="button"
            accessibilityState={{ disabled: busy || offline, busy }}
            style={[styles.button, styles.danger, (busy || offline) && styles.disabled]}
            testID="cancel-booking"
          >
            <AppText style={[styles.buttonText, { color: colors.danger }]}>{t.cancel}</AppText>
          </Pressable>
        ) : null}
        <Pressable onPress={() => setReportOpen(true)} accessibilityRole="button" style={[styles.button, styles.secondary]} testID="report">
          <AppText style={[styles.buttonText, { color: colors.nightSoft }]}>{t.report}</AppText>
        </Pressable>
      </View>

      <Modal visible={reportOpen} transparent animationType="slide" onRequestClose={() => setReportOpen(false)}>
        {/* The sheet moves up with the keyboard; tapping the dim area or "Done" closes the keyboard. */}
        <KeyboardAvoidingView style={styles.dim} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
          <Pressable style={StyleSheet.absoluteFill} onPress={Keyboard.dismiss} accessible={false} testID="report-dim" />
          <View style={styles.sheet} testID="report-sheet">
            <AppText style={styles.sheetTitle}>{t.reportTitle}</AppText>
            <TextInput
              value={report}
              onChangeText={setReport}
              placeholder={t.reportPlaceholder}
              placeholderTextColor={colors.muted}
              multiline
              returnKeyType="done"
              submitBehavior="blurAndSubmit"
              style={styles.input}
              accessibilityLabel={t.reportTitle}
              testID="report-input"
            />
            {reportError && <AppText style={styles.error}>{reportError}</AppText>}
            <View style={styles.sheetButtons}>
              <Pressable
                onPress={() => {
                  Keyboard.dismiss();
                  setReportOpen(false);
                }}
                accessibilityRole="button"
                style={[styles.button, styles.secondary]}
              >
                <AppText style={[styles.buttonText, { color: colors.nightSoft }]}>{t.close}</AppText>
              </Pressable>
              <Pressable onPress={() => void send()} accessibilityRole="button" style={[styles.button, styles.primary]} testID="report-send">
                <AppText style={[styles.buttonText, { color: colors.surface }]}>{t.send}</AppText>
              </Pressable>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
}

const sameDay = (a: Date, b: Date) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  center: { flex: 1, backgroundColor: colors.bg, justifyContent: 'center' },
  scroll: { paddingBottom: spacing.lg },
  panel: { borderBottomLeftRadius: 44, borderBottomRightRadius: 44, paddingHorizontal: spacing.lg, paddingBottom: spacing.xl, overflow: 'hidden' },
  glow: { position: 'absolute', width: 300, height: 300, borderRadius: 150, top: -25, left: 170, backgroundColor: colors.surface, opacity: 0.35 },
  topRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm + 4, paddingTop: spacing.sm + 4, marginLeft: -spacing.xs },
  backButton: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
  topTitle: { fontFamily: fonts.bold, fontSize: 16, lineHeight: 22, color: colors.ink },
  headingRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.md, marginTop: spacing.md },
  headingTexts: { flex: 1, maxWidth: 230 },
  heading: { fontFamily: fonts.bold, fontSize: 30, lineHeight: 34, letterSpacing: -0.6, color: colors.ink },
  when: { fontFamily: fonts.medium, fontSize: 14, lineHeight: 20, color: colors.muted, marginTop: spacing.xs },
  content: { paddingHorizontal: spacing.lg, paddingTop: 20, gap: 10 },
  card: { backgroundColor: colors.surface, borderRadius: 24, paddingHorizontal: 18, paddingVertical: spacing.md, gap: 10 },
  kv: { flexDirection: 'row', gap: spacing.sm + 4 },
  kvLabel: { fontFamily: fonts.medium, fontSize: 14, lineHeight: 20, color: colors.muted },
  kvValue: { flex: 1, fontFamily: fonts.bold, fontSize: 14, lineHeight: 20, color: colors.ink, textAlign: 'right' },
  softCard: { borderRadius: 22, paddingHorizontal: 18, paddingVertical: 14, gap: 4 },
  softLabel: { fontFamily: fonts.semibold, fontSize: 12, lineHeight: 17, color: colors.muted },
  softValue: { fontFamily: fonts.bold, fontSize: 15, lineHeight: 21, color: colors.ink },
  saidRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  quote: { flex: 1, fontFamily: fonts.semibold, fontSize: 15, lineHeight: 21, color: colors.ink },
  play: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: colors.surface, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 7 },
  playText: { fontFamily: fonts.semibold, fontSize: 12, lineHeight: 17, color: colors.nightSoft },
  error: { fontFamily: fonts.medium, fontSize: 13, lineHeight: 18, color: colors.danger },
  footer: { flexDirection: 'row', gap: 10, paddingHorizontal: spacing.lg, paddingTop: spacing.sm, paddingBottom: spacing.lg },
  button: { flex: 1, height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center', paddingHorizontal: spacing.md },
  danger: { backgroundColor: colors.dangerSoft },
  secondary: { backgroundColor: colors.primarySoft },
  primary: { backgroundColor: colors.nightSoft },
  disabled: { opacity: 0.5 },
  buttonText: { fontFamily: fonts.semibold, fontSize: 16, lineHeight: 20, textAlign: 'center' },
  dim: { flex: 1, backgroundColor: 'rgba(27,21,48,0.45)', justifyContent: 'flex-end' },
  sheet: { backgroundColor: colors.bg, borderTopLeftRadius: 32, borderTopRightRadius: 32, padding: spacing.lg, gap: spacing.sm + 4 },
  sheetTitle: { fontFamily: fonts.bold, fontSize: 20, lineHeight: 26, color: colors.ink },
  input: { minHeight: 110, backgroundColor: colors.surface, borderRadius: 18, padding: spacing.md, fontFamily: fonts.medium, fontSize: 15, color: colors.ink, textAlignVertical: 'top' },
  sheetButtons: { flexDirection: 'row', gap: 10 },
});
