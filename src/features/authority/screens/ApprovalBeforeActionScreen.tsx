/**
 * 36 · BM-021 · Approval before action · Berfin  —  route /task/[id]/approve
 *
 * Bottom sheet over the dimmed task screen. Beemy asks "Can I send this?"
 * with the action in one line and a details card (What, To, File, Last
 * check). "Approve and send" runs the action once and logs it; "Change" goes
 * back to the screen that created the action; "Cancel" blocks the step.
 * Saying "yes, send it" while the sheet is open approves by voice.
 */

import { Ionicons } from '@expo/vector-icons';
import { StatusBar } from 'expo-status-bar';
import { useI18n } from '@/i18n';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Animated, PanResponder, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AppText, Button, StateView } from '@/components';
import { isServiceError } from '@/services';
import { colors, fonts, spacing } from '@/theme';
import type { Id } from '@/types/common';
import { useSpeech, type SpeechEngine } from '@/voice';
import { BeemyMascot } from '../components/BeemyMascot';
import { KeyValueRow } from '../components/KeyValueRow';
import { approveTexts } from '../data/approve.texts';
import { approveAction, cancelAction, getAction, recheckAction } from '../data/actions.mock';
import { isApproveCommand } from '../lib/voiceCommands';
import type { Approval } from '@/execution/types';
import type { ApprovalRequest } from '../types';

/** The sheet follows the finger while it is dragged down. */
const AnimatedSafeAreaView = Animated.createAnimatedComponent(SafeAreaView);
/** Dragged further than this (or flicked down) = Cancel. */
const CLOSE_DISTANCE = 80;

/** A check older than this is repeated before the sheet is usable (§3 Freshness). */
export const FRESH_FOR_MS = 5 * 60 * 1000;

export type ApprovalBeforeActionScreenProps = {
  actionId: Id;
  /** Approve → 22 Live plan or 44 Task completed. */
  onApproved: (approval: Approval, action: ApprovalRequest) => void;
  /** Change → 21 Task summary / 30 Reply draft. */
  onChange: (action: ApprovalRequest) => void;
  /** Cancel → 22 Live plan with the step blocked. */
  onCancelled: (action: ApprovalRequest) => void;
  /** Back arrow on the dimmed header. */
  onBack: () => void;
  /** Buttons disabled with "You're offline." */
  offline?: boolean;
  /** Listen for "yes, send it" while the sheet is open. */
  listenForVoice?: boolean;
  /** Tests pass their own engine. */
  engine?: SpeechEngine;
  /** Tests pass a fixed clock. */
  now?: () => number;
  /**
   * The route opens this screen as a transparent modal over 22: dim the real task
   * screen behind it and slide the sheet up, instead of drawing a sample header.
   */
  asSheet?: boolean;
};

const timeOf = (iso: string) => {
  const d = new Date(iso);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
};

export function ApprovalBeforeActionScreen({
  actionId,
  onApproved,
  onChange,
  onCancelled,
  onBack,
  offline = false,
  listenForVoice = true,
  engine,
  now = Date.now,
  asSheet = false,
}: ApprovalBeforeActionScreenProps) {
  const { t: tr, lang } = useI18n();
  const t = approveTexts(tr);
  const [action, setAction] = useState<ApprovalRequest | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);
  const [busy, setBusy] = useState<'approve' | 'cancel' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const speech = useSpeech({ engine });

  const load = useCallback(async () => {
    setLoadError(null);
    setAction(null);
    try {
      const { data } = await getAction(actionId, lang);
      setAction(data);
      if (now() - new Date(data.lastCheckAt).getTime() > FRESH_FOR_MS) {
        setChecking(true);
        try {
          const fresh = await recheckAction(actionId, lang);
          setAction(fresh.data);
        } finally {
          setChecking(false);
        }
      }
    } catch (e) {
      setLoadError(isServiceError(e) ? e.message : t.loadError);
    }
  }, [actionId, now, lang]);

  useEffect(() => {
    void load();
  }, [load]);

  const locked = !action || checking || busy !== null || offline;

  const approve = useCallback(
    async (channel: 'tap' | 'voice', transcript?: string) => {
      if (!action || locked) return;
      setBusy('approve');
      setError(null);
      try {
        const { data } = await approveAction(action.id, channel, transcript);
        onApproved(data, { ...action, status: 'done' });
      } catch (e) {
        setError(isServiceError(e) ? e.message : t.approveFailed(action.kind));
        setBusy(null);
      }
    },
    [action, locked, onApproved],
  );

  const cancel = useCallback(async () => {
    if (!action || locked) return;
    setBusy('cancel');
    setError(null);
    try {
      await cancelAction(action.id);
      onCancelled({ ...action, status: 'blocked', blockedReason: t.cancelledNote });
    } catch (e) {
      setError(isServiceError(e) ? e.message : t.approveFailed(action.kind));
      setBusy(null);
    }
  }, [action, locked, onCancelled]);

  // Voice: start listening once the sheet is usable; "yes, send it" approves.
  const { start: startSpeech, partial, reset: resetSpeech } = speech;
  useEffect(() => {
    if (listenForVoice && action && !checking) void startSpeech();
    return () => resetSpeech();
  }, [listenForVoice, action, checking, startSpeech, resetSpeech]);

  const heard = useRef('');
  useEffect(() => {
    if (!action || !partial || partial === heard.current) return;
    heard.current = partial;
    if (isApproveCommand(partial, action.kind)) void approve('voice', partial);
  }, [partial, action, approve]);

  // Swipe the top of the sheet down = Cancel. The grab area is the full width and 32 px tall (the 5 px
  // handle alone could not be caught on a phone), and the sheet follows the finger.
  const dragY = useRef(new Animated.Value(0)).current;
  const pan = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: (_e, g) => Math.abs(g.dy) > 4,
        onPanResponderMove: (_e, g) => dragY.setValue(Math.max(0, g.dy)),
        onPanResponderRelease: (_e, g) => {
          if (g.dy > CLOSE_DISTANCE || g.vy > 0.8) void cancel();
          else Animated.spring(dragY, { toValue: 0, useNativeDriver: false }).start();
        },
        onPanResponderTerminate: () => Animated.spring(dragY, { toValue: 0, useNativeDriver: false }).start(),
      }),
    [cancel, dragY],
  );

  let sheetBody;
  if (loadError) {
    sheetBody = <StateView state="error" message={loadError} actionLabel={t.retry} onAction={() => void load()} />;
  } else if (!action) {
    sheetBody = <StateView state="loading" message={t.loading} />;
  } else {
    sheetBody = (
      <>
        <View style={styles.centered}>
          <BeemyMascot mood="waiting" width={110} height={96} />
        </View>
        <AppText style={styles.question} accessibilityRole="header">
          {t.question(action.kind)}
        </AppText>
        <AppText style={styles.summary}>{action.summary}</AppText>

        <View style={styles.card} testID="details-card">
          <KeyValueRow label={t.what} value={action.what} />
          <KeyValueRow label={t.to} value={action.to} />
          {action.file ? <KeyValueRow label={t.file} value={action.file} /> : null}
          <KeyValueRow
            label={t.lastCheck}
            value={
              checking ? (
                <View style={styles.checking} accessibilityLabel={t.checking} accessibilityRole="progressbar">
                  <ActivityIndicator size="small" color={colors.primary} testID="check-spinner" />
                  <AppText style={[styles.checkText, { color: colors.muted }]}>{t.checking}</AppText>
                </View>
              ) : (
                `${timeOf(action.lastCheckAt)} · ${action.lastCheckNote}`
              )
            }
            valueColor={action.lastCheckOk ? colors.success : colors.danger}
          />
        </View>

        <AppText style={styles.scope}>{t.scope}</AppText>
        {offline ? (
          <AppText style={styles.inlineNote} accessibilityLiveRegion="polite">
            {t.offline}
          </AppText>
        ) : null}
        {error ? (
          <AppText color={colors.danger} style={styles.inlineNote} accessibilityLiveRegion="assertive">
            {error}
          </AppText>
        ) : null}

        <Button
          label={t.approve(action.kind)}
          onPress={() => void approve('tap')}
          disabled={locked && busy !== 'approve'}
          loading={busy === 'approve'}
          style={styles.approve}
        />
        <View style={styles.secondaryRow}>
          <Button label={t.change} variant="secondary" onPress={() => onChange(action)} disabled={locked} style={styles.change} />
          <Button label={t.cancel} variant="text" onPress={() => void cancel()} disabled={locked} loading={busy === 'cancel'} style={styles.cancel} />
        </View>
      </>
    );
  }

  const sheet = (
    <AnimatedSafeAreaView edges={['bottom']} style={[styles.sheet, { transform: [{ translateY: dragY }] }]} testID="approval-sheet">
      <View style={styles.grab} {...pan.panHandlers} testID="approval-sheet-grab" accessibilityLabel={t.cancel} accessibilityRole="adjustable" accessibilityHint="Swipe down to cancel">
        <View style={styles.handle} />
      </View>
      <ScrollView style={styles.sheetScrollView} contentContainerStyle={styles.sheetScroll} keyboardShouldPersistTaps="handled" bounces={false}>
        {sheetBody}
      </ScrollView>
    </AnimatedSafeAreaView>
  );

  if (asSheet) {
    // Transparent modal over the real 22: dim it and slide the sheet up. Tap outside = no action (story).
    return (
      <View style={styles.overlay}>
        <View style={styles.dim} />
        {sheet}
      </View>
    );
  }

  return (
    <View style={styles.screen}>
      <StatusBar style="light" />
      {/* Dimmed task screen behind the sheet */}
      <SafeAreaView edges={['top']} style={styles.header}>
        <View style={styles.topRow}>
          <Pressable onPress={onBack} accessibilityRole="button" accessibilityLabel={t.back} hitSlop={8} style={styles.backButton}>
            <Ionicons name="chevron-back" size={20} color={colors.surface} />
          </Pressable>
          <AppText color={colors.surface} style={styles.taskTitle} numberOfLines={1}>
            {action?.taskTitle ?? ''}
          </AppText>
        </View>
        <AppText style={styles.stepText}>{action ? `${action.step.index}/${action.step.total}` : ''}</AppText>
      </SafeAreaView>
      <View style={styles.dim} pointerEvents="none" />
      {sheet}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  overlay: { flex: 1, backgroundColor: 'transparent' },
  sheetScrollView: { alignSelf: 'stretch' },
  sheetScroll: { paddingHorizontal: 20, paddingTop: 12, paddingBottom: 30, alignItems: 'stretch', gap: 12 },
  centered: { alignItems: 'center' },
  header: {
    backgroundColor: colors.nightSoft,
    borderBottomLeftRadius: 44,
    borderBottomRightRadius: 44,
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.xxl + spacing.lg,
  },
  topRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm + 4, paddingTop: spacing.sm + 4, marginLeft: -spacing.xs },
  backButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(255,255,255,0.16)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  taskTitle: { fontFamily: fonts.bold, fontSize: 16, lineHeight: 22, flex: 1 },
  stepText: { fontFamily: fonts.bold, fontSize: 64, lineHeight: 72, letterSpacing: -1.28, color: 'rgba(255,255,255,0.5)', marginTop: spacing.lg },
  dim: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(27,21,48,0.45)' },
  sheet: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    maxHeight: '88%',
    backgroundColor: colors.surface,
    borderTopLeftRadius: 36,
    borderTopRightRadius: 36,
    paddingTop: 12,
    alignItems: 'center',
    gap: 12,
  },
  grab: { alignSelf: 'stretch', height: 32, marginTop: -12, marginBottom: -8, alignItems: 'center', justifyContent: 'center' },
  handle: { width: 40, height: 5, borderRadius: 3, backgroundColor: 'rgba(107,104,128,0.4)' },
  question: { fontFamily: fonts.bold, fontSize: 28, lineHeight: 31, letterSpacing: -0.56, color: colors.ink, textAlign: 'center' },
  summary: { fontFamily: fonts.medium, fontSize: 14, lineHeight: 20, color: colors.muted, textAlign: 'center' },
  card: { alignSelf: 'stretch', backgroundColor: colors.bg, borderRadius: 22, paddingHorizontal: 18, paddingVertical: 16, gap: 10 },
  checking: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  checkText: { fontFamily: fonts.bold, fontSize: 14, lineHeight: 20 },
  scope: { fontFamily: fonts.medium, fontSize: 12, lineHeight: 17, color: colors.muted, textAlign: 'center' },
  inlineNote: { fontFamily: fonts.medium, fontSize: 13, lineHeight: 18, textAlign: 'center' },
  approve: { alignSelf: 'stretch', backgroundColor: colors.nightSoft, borderRadius: 28, minHeight: 56 },
  secondaryRow: { flexDirection: 'row', alignSelf: 'stretch', gap: 10 },
  change: { flex: 1, borderRadius: 28, minHeight: 56, backgroundColor: colors.primarySoft, borderWidth: 0 },
  cancel: { flex: 1, borderRadius: 28, minHeight: 56 },
});
