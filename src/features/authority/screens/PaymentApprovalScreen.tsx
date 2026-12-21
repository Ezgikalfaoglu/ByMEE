/**
 * 37 · BM-030 · Payment approval · Berfin  —  route /task/[id]/approve-payment
 *
 * Amber header with "Payment", the amount in large text, what it is for, the
 * reason pill ("Over your ₺500 auto limit") and the mascot; a details card
 * (Card, Seat, Leaves, Refund); "Slide to pay ₺650", which needs a full slide;
 * and "Cancel". The payment is simulated through the executor and logged
 * with its amount and transaction id. Back = Cancel.
 */

import { Feather, Ionicons } from '@expo/vector-icons';
import { StatusBar } from 'expo-status-bar';
import { useI18n } from '@/i18n';
import { useCallback, useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AppText, Screen, StateView } from '@/components';
import type { Approval } from '@/execution/types';
import { isServiceError } from '@/services';
import { colors, fonts, spacing } from '@/theme';
import type { Id } from '@/types/common';
import { BeemyMascot } from '../components/BeemyMascot';
import { KeyValueRow } from '../components/KeyValueRow';
import { SlideToPay } from '../components/SlideToPay';
import { approveAction, cancelAction, getAction } from '../data/actions.mock';
import { paymentTexts } from '../data/payment.texts';
import { formatLimit } from '../lib/format';
import { useToastIfAvailable } from '../lib/useToastIfAvailable';
import type { ApprovalRequest } from '../types';

export type PaymentApprovalScreenProps = {
  actionId: Id;
  /** Full slide done → 44 Task completed (last step) or back to the task. */
  onPaid: (approval: Approval, request: ApprovalRequest) => void;
  /** Cancel and Back → previous screen, action cancelled. */
  onCancelled: (request: ApprovalRequest) => void;
  /** Reason pill → 43 New limit (nice to have). */
  onReasonPress?: (request: ApprovalRequest) => void;
  offline?: boolean;
};

export function PaymentApprovalScreen({ actionId, onPaid, onCancelled, onReasonPress, offline = false }: PaymentApprovalScreenProps) {
  const { t: tr, lang } = useI18n();
  const t = paymentTexts(tr);
  const [request, setRequest] = useState<ApprovalRequest | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<'pay' | 'cancel' | null>(null);
  const toast = useToastIfAvailable();

  const load = useCallback(async () => {
    setLoadError(null);
    setRequest(null);
    try {
      const { data } = await getAction(actionId, lang);
      setRequest(data);
    } catch (e) {
      setLoadError(isServiceError(e) ? e.message : t.loadError);
    }
  }, [actionId, lang]);

  useEffect(() => {
    void load();
  }, [load]);

  const payment = request?.payment ?? null;
  const amountText = payment ? formatLimit(payment.amount) : '';
  const locked = !request || busy !== null || offline;

  const pay = useCallback(async () => {
    if (!request || locked) return;
    setBusy('pay');
    setError(null);
    try {
      const { data } = await approveAction(request.id, 'slide');
      toast?.(t.paid(amountText));
      onPaid(data, { ...request, status: 'done' });
    } catch (e) {
      setError(isServiceError(e) ? e.message : t.failed);
      setBusy(null);
    }
  }, [request, locked, amountText, toast, onPaid]);

  const cancel = useCallback(async () => {
    if (!request || busy) return;
    setBusy('cancel');
    setError(null);
    try {
      await cancelAction(request.id);
      onCancelled({ ...request, status: 'blocked', blockedReason: 'You cancelled this.' });
    } catch (e) {
      setError(isServiceError(e) ? e.message : t.failed);
      setBusy(null);
    }
  }, [request, busy, onCancelled]);

  // 43 New limit helps only when the limit is what blocks; "always asks" is not a limit problem.
  const overLimit = !!payment && payment.amount > payment.autoLimit;
  const openLimit = overLimit && onReasonPress && request ? () => onReasonPress(request) : undefined;
  const reason = payment
    ? payment.amount > payment.autoLimit
      ? t.overLimit(formatLimit(payment.autoLimit))
      : t.alwaysAsks
    : '';

  const header = (
    <SafeAreaView edges={['top']} style={styles.panel}>
      <StatusBar style="dark" />
      <View style={styles.glow} />
      <View style={styles.topRow}>
        <Pressable onPress={() => void cancel()} accessibilityRole="button" accessibilityLabel={t.back} hitSlop={8} style={styles.backButton}>
          <Ionicons name="chevron-back" size={20} color={colors.ink} />
        </Pressable>
        <AppText style={styles.title}>{t.title}</AppText>
      </View>
      {payment ? (
        <View style={styles.headerBody}>
          <View style={styles.headerTexts}>
            {/* One line however long the amount is (Eda's test: "₺3.950" broke into "₺3.95 / 0"). */}
            <AppText
              style={[styles.amount, amountText.length >= 7 ? styles.amountLong : amountText.length >= 6 ? styles.amountMid : null]}
              accessibilityRole="header"
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.5}
            >
              {amountText}
            </AppText>
            <AppText style={styles.purpose}>{payment.purpose}</AppText>
            <Pressable
              onPress={openLimit}
              disabled={!openLimit}
              accessibilityRole={openLimit ? 'button' : 'text'}
              accessibilityLabel={reason}
              style={styles.reasonPill}
              testID="reason-pill"
            >
              <Feather name="alert-triangle" size={14} color={colors.amber} />
              <AppText style={styles.reasonText}>{reason}</AppText>
            </Pressable>
          </View>
          <BeemyMascot mood="waiting" width={150} height={131} />
        </View>
      ) : null}
    </SafeAreaView>
  );

  let body;
  if (loadError) {
    body = <StateView state="error" message={loadError} actionLabel={t.retry} onAction={() => void load()} />;
  } else if (!request || !payment) {
    body = <StateView state="loading" message={t.loading} />;
  } else {
    body = (
      <View style={styles.content}>
        <View style={styles.card} testID="payment-card">
          <KeyValueRow label={t.card} value={`•••• ${payment.cardLast4}`} />
          {/* Seat, departure and refund only when the payment has them (not for a shop item). */}
          {shown(payment.seat) ? <KeyValueRow label={t.seat} value={payment.seat} /> : null}
          {shown(payment.leaves) ? <KeyValueRow label={t.leaves} value={payment.leaves} /> : null}
          {shown(payment.refund) ? <KeyValueRow label={t.refund} value={payment.refund} /> : null}
        </View>
      </View>
    );
  }

  return (
    <Screen
      edges={['bottom']}
      contentStyle={styles.screenContent}
      header={header}
      footer={
        request && payment ? (
          <View style={styles.footer}>
            {offline ? (
              <AppText style={styles.note} accessibilityLiveRegion="polite">
                {t.offline}
              </AppText>
            ) : null}
            {error ? (
              <AppText color={colors.danger} style={styles.note} accessibilityLiveRegion="assertive">
                {error}
              </AppText>
            ) : null}
            <SlideToPay
              label={t.slide(amountText)}
              accessibilityHint={t.slideHint}
              onComplete={() => void pay()}
              busy={busy === 'pay'}
              busyLabel={t.paying}
              disabled={locked && busy !== 'pay'}
            />
            <Pressable onPress={() => void cancel()} disabled={busy !== null} accessibilityRole="button" accessibilityLabel={t.cancel} hitSlop={8} style={styles.cancel}>
              <AppText style={styles.cancelText}>{t.cancel}</AppText>
            </Pressable>
          </View>
        ) : null
      }
    >
      {body}
    </Screen>
  );
}

/** A row is shown only when it has a value ('—' means the payment has none). */
const shown = (v: string | null | undefined) => !!v && v.trim() !== '' && v.trim() !== '—';

const styles = StyleSheet.create({
  screenContent: { paddingHorizontal: 0, paddingVertical: 0, gap: 0 },
  panel: {
    backgroundColor: colors.amberSoft,
    borderBottomLeftRadius: 44,
    borderBottomRightRadius: 44,
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.xl + spacing.sm,
    overflow: 'hidden',
  },
  glow: { position: 'absolute', width: 300, height: 300, borderRadius: 150, top: 20, left: 170, backgroundColor: colors.sun, opacity: 0.22 },
  topRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm + 4, paddingTop: spacing.sm + 4, marginLeft: -spacing.xs },
  backButton: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
  title: { fontFamily: fonts.bold, fontSize: 16, lineHeight: 22, color: colors.ink },
  headerBody: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', marginTop: spacing.md, gap: spacing.sm },
  headerTexts: { flex: 1, gap: spacing.xs },
  amount: { fontFamily: fonts.bold, fontSize: 64, lineHeight: 72, letterSpacing: -1.28, color: colors.ink },
  amountMid: { fontSize: 52, lineHeight: 60 },
  amountLong: { fontSize: 42, lineHeight: 50 },
  purpose: { fontFamily: fonts.semibold, fontSize: 16, lineHeight: 22, color: colors.ink },
  reasonPill: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: colors.surface, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 7, marginTop: spacing.sm },
  reasonText: { fontFamily: fonts.semibold, fontSize: 12, lineHeight: 17, color: colors.amber },
  content: { paddingHorizontal: spacing.md, marginTop: spacing.lg },
  card: {
    backgroundColor: colors.surface,
    borderRadius: 26,
    paddingHorizontal: 20,
    paddingVertical: 18,
    gap: spacing.sm + 4,
    shadowColor: colors.nightSoft,
    shadowOpacity: 0.1,
    shadowRadius: 15,
    shadowOffset: { width: 0, height: 10 },
    elevation: 4,
  },
  footer: { alignItems: 'center', gap: 10 },
  note: { fontFamily: fonts.medium, fontSize: 13, lineHeight: 18, textAlign: 'center', color: colors.muted },
  cancel: { minHeight: 44, justifyContent: 'center' },
  cancelText: { fontFamily: fonts.semibold, fontSize: 15, lineHeight: 21, color: colors.danger },
});
