/**
 * 28 · Offers and negotiation (BM-067, Eda). Figma frame: 28 · BM-067 · Offers and negotiation · Eda.
 * Route: /task/[id]/offers.
 *
 * Must have (src/features/task-tools/README.md):
 * - Title "Talking to 2 sellers" and the item with my limit
 * - Offer history per seller (asked, offered, came back with)
 * - Best offer card in mint
 * - Note "I won't go above ₺4.000 without asking you."
 * - "Accept ₺3.950" (approval rules) and "Stop"
 * "Accept" proposes the payment to the executor: done, approve on 37, or blocked. "Stop" ends the talk.
 * Loading, empty and error states; every text comes from en.json / tr.json.
 */

import Ionicons from '@expo/vector-icons/Ionicons';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Image, Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppText, StateView } from '@/components';
import { useI18n } from '@/i18n';
import { isServiceError } from '@/services';
import { colors, fonts, radius, spacing, touchTarget } from '@/theme';
import type { Id, Money } from '@/types/common';
import { formatMoney } from '@/utils/formatMoney';
import { acceptOffer, getNegotiation, isOfferPaid, stopNegotiation, type AcceptOutcome } from '../data/offers.mock';
import { bestOffer, offersView, type MoveRow, type Negotiation, type SellerCard } from '../lib/offers';

export type OffersAndNegotiationScreenProps = {
  taskId: Id;
  /** Changes when the screen comes back into view (after 37): the paid state is read again. */
  refreshKey?: number;
  onBack: () => void;
  /** After "Accept": approve → 37 is routed by the route; done and blocked are shown here too. */
  onAccepted: (outcome: AcceptOutcome) => void;
  /** "Raise my limit" on a thread above the limit → 43 New limit with the seller's price. */
  onRaiseLimit: (amount: Money) => void;
  /** Live updates (v6.3: every 5 s). 0 turns them off. */
  refreshMs?: number;
};

type Load = { state: 'loading' } | { state: 'error'; message: string } | { state: 'ready'; talk: Negotiation };

const AMOUNT_COLOR: Record<MoveRow['tone'], string> = {
  ink: colors.ink,
  mine: colors.primary,
  theirs: colors.amber,
  good: colors.success,
  bad: colors.danger,
};

export function OffersAndNegotiationScreen({ taskId, onBack, onAccepted, onRaiseLimit, refreshMs = 5000, refreshKey = 0 }: OffersAndNegotiationScreenProps) {
  const { t, lang } = useI18n();
  const insets = useSafeAreaInsets();
  const [load, setLoad] = useState<Load>({ state: 'loading' });
  const [busy, setBusy] = useState<'accept' | 'stop' | null>(null);
  const [note, setNote] = useState<{ text: string; bad: boolean } | null>(null);
  const [confirmStop, setConfirmStop] = useState(false);
  const latest = useRef(0);

  const fetchTalk = useCallback(async () => {
    const request = ++latest.current;
    setLoad((prev) => (prev.state === 'ready' ? prev : { state: 'loading' }));
    try {
      const { data } = await getNegotiation(taskId);
      if (request === latest.current) setLoad({ state: 'ready', talk: data });
    } catch (error) {
      if (request === latest.current) setLoad({ state: 'error', message: isServiceError(error) ? error.message : t('offers.error') });
    }
  }, [taskId, t]);

  useEffect(() => {
    fetchTalk();
  }, [fetchTalk]);

  const talk = load.state === 'ready' ? load.talk : null;
  // Back from 37 (Eda's test, 17 Dec): the best offer is paid, so the talk is over and "Accept" goes away.
  const best = talk ? bestOffer(talk) : null;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const paid = useMemo(() => (best ? isOfferPaid(taskId, best.seller.id) : false), [best?.seller.id, taskId, refreshKey, note]);
  // Paid: the talk is over, nothing more is polled.
  const live = !!talk && !talk.stopped && !paid && refreshMs > 0;

  // Live updates while the talk goes on: a quiet re-read, the screen keeps what it shows on an error.
  useEffect(() => {
    if (!live) return undefined;
    const timer = setInterval(async () => {
      const request = ++latest.current;
      try {
        const { data } = await getNegotiation(taskId);
        if (request === latest.current) setLoad({ state: 'ready', talk: data });
      } catch {
        // Keep the last talk on screen; the next tick tries again.
      }
    }, refreshMs);
    return () => clearInterval(timer);
  }, [live, refreshMs, taskId]);
  const view = useMemo(() => (talk ? offersView(talk, lang, t, paid && best ? best.seller.id : undefined) : null), [talk, lang, t, paid, best]);
  const shownNote = note ?? (paid && best ? { text: t('offers.done', { seller: best.seller.name, amount: formatMoney(best.amount) }), bad: false } : null);

  const accept = async () => {
    if (!view?.accept || busy) return;
    const { sellerId, seller, amountText } = view.accept;
    setBusy('accept');
    setNote(null);
    try {
      const { data } = await acceptOffer(taskId, sellerId, lang);
      if (data.kind === 'done') setNote({ text: t('offers.done', { seller, amount: amountText }), bad: false });
      else if (data.kind === 'blocked') setNote({ text: t('offers.blocked', { reason: data.reason }), bad: true });
      onAccepted(data);
    } catch (error) {
      setNote({ text: error instanceof Error ? error.message : t('offers.error'), bad: true });
    } finally {
      setBusy(null);
    }
  };

  const stop = async () => {
    setConfirmStop(false);
    if (busy) return;
    setBusy('stop');
    try {
      const { data } = await stopNegotiation(taskId);
      setLoad({ state: 'ready', talk: data });
      setNote({ text: t('offers.stopped'), bad: false });
    } catch (error) {
      setNote({ text: isServiceError(error) ? error.message : t('offers.error'), bad: true });
    } finally {
      setBusy(null);
    }
  };

  // Paid: the talk is over, so neither Accept nor Stop is left.
  const showFooter = !!talk && !talk.stopped && !paid && talk.sellers.length > 0;

  return (
    <View style={styles.screen}>
      <ScrollView contentContainerStyle={[styles.scroll, { paddingBottom: insets.bottom + (showFooter ? 96 : spacing.lg) }]}>
        <View style={[styles.header, { paddingTop: insets.top + spacing.sm }]}>
          <View style={styles.topRow}>
            <Pressable
              onPress={onBack}
              accessibilityRole="button"
              accessibilityLabel={t('offers.back')}
              style={({ pressed }) => [styles.back, pressed && styles.pressed]}
              hitSlop={4}
            >
              <Ionicons name="chevron-back" size={22} color={colors.ink} />
            </Pressable>
            <AppText style={styles.headerLabel}>{t('offers.header')}</AppText>
          </View>
          <View style={styles.headerBody}>
            <View style={styles.headerText}>
              <AppText style={styles.title} accessibilityRole="header">
                {view ? view.title : ' '}
              </AppText>
              {view ? (
                <AppText style={styles.subtitle} color={colors.muted}>
                  {view.subtitle}
                </AppText>
              ) : null}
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
            <StateView state="loading" message={t('offers.loading')} />
          ) : load.state === 'error' ? (
            <StateView state="error" message={load.message} actionLabel={t('offers.retry')} onAction={fetchTalk} />
          ) : !view || view.cards.length === 0 ? (
            <StateView state="empty" message={t('offers.empty')} />
          ) : (
            <>
              {view.cards.map((card) => (
                <Card key={card.id} card={card} t={t} onRaise={onRaiseLimit} />
              ))}
              <View style={styles.limitNote}>
                <Ionicons name="shield-outline" size={20} color={colors.nightSoft} />
                <AppText style={styles.limitText}>{view.note}</AppText>
              </View>
              {!view.accept && !talk?.stopped && !paid ? (
                <AppText style={styles.note} color={colors.muted}>
                  {t('offers.noBest')}
                </AppText>
              ) : null}
              {shownNote ? (
                <AppText style={[styles.note, shownNote.bad && styles.noteBad]} color={shownNote.bad ? colors.danger : colors.success} accessibilityLiveRegion="polite">
                  {shownNote.text}
                </AppText>
              ) : null}
            </>
          )}
        </View>
      </ScrollView>

      {showFooter && view ? (
        <View style={[styles.footer, { paddingBottom: insets.bottom + spacing.sm }]}>
          {view.accept ? (
            <Pressable
              onPress={accept}
              disabled={!!busy}
              accessibilityRole="button"
              accessibilityLabel={t('offers.acceptLabel', { amount: view.accept.amountText, seller: view.accept.seller })}
              accessibilityState={{ disabled: !!busy, busy: busy === 'accept' }}
              style={({ pressed }) => [styles.acceptBtn, pressed && styles.pressed]}
            >
              {busy === 'accept' ? (
                <ActivityIndicator color={colors.onPrimary} />
              ) : (
                <AppText style={styles.btnText} color={colors.onPrimary}>
                  {view.accept.label}
                </AppText>
              )}
            </Pressable>
          ) : null}
          <Pressable
            onPress={() => setConfirmStop(true)}
            disabled={!!busy}
            accessibilityRole="button"
            accessibilityLabel={t('offers.stopLabel')}
            accessibilityState={{ disabled: !!busy, busy: busy === 'stop' }}
            style={({ pressed }) => [styles.stopBtn, !view.accept && styles.stopWide, pressed && styles.pressed]}
          >
            <AppText style={styles.btnText} color={colors.danger}>
              {t('offers.stop')}
            </AppText>
          </Pressable>
        </View>
      ) : null}

      <Modal visible={confirmStop} transparent animationType="slide" onRequestClose={() => setConfirmStop(false)}>
        <Pressable style={styles.shade} onPress={() => setConfirmStop(false)} accessibilityRole="button" accessibilityLabel={t('offers.confirm.keep')} />
        <View style={[styles.sheet, { paddingBottom: insets.bottom + spacing.lg }]} accessibilityViewIsModal>
          <AppText style={styles.sheetTitle} accessibilityRole="header">
            {t('offers.confirm.title')}
          </AppText>
          <AppText style={styles.sheetBody} color={colors.muted}>
            {t('offers.confirm.body')}
          </AppText>
          <Pressable onPress={stop} accessibilityRole="button" style={({ pressed }) => [styles.sheetStop, pressed && styles.pressed]}>
            <AppText style={styles.btnText} color={colors.danger}>
              {t('offers.confirm.stop')}
            </AppText>
          </Pressable>
          <Pressable onPress={() => setConfirmStop(false)} accessibilityRole="button" style={({ pressed }) => [styles.sheetKeep, pressed && styles.pressed]}>
            <AppText style={styles.btnText} color={colors.nightSoft}>
              {t('offers.confirm.keep')}
            </AppText>
          </Pressable>
        </View>
      </Modal>
    </View>
  );
}

type T = (key: string, params?: Record<string, string | number>) => string;

const PILL: Record<SellerCard['tone'], { bg: string; fg: string }> = {
  waiting: { bg: colors.amberSoft, fg: colors.amber },
  best: { bg: colors.surface, fg: colors.success },
  limit: { bg: colors.dangerSoft, fg: colors.danger },
  out: { bg: colors.line, fg: colors.muted },
};

function Card({ card, t, onRaise }: { card: SellerCard; t: T; onRaise: (amount: Money) => void }) {
  const best = card.tone === 'best';
  return (
    <View style={[styles.card, best && styles.cardBest]} accessibilityLabel={t('offers.cardLabel', { seller: card.name, status: card.status })}>
      <View style={styles.cardHead}>
        <AppText style={styles.seller}>{card.name}</AppText>
        <View style={[styles.pill, { backgroundColor: PILL[card.tone].bg }]}>
          <AppText style={styles.pillText} color={PILL[card.tone].fg}>
            {card.status}
          </AppText>
        </View>
      </View>
      {card.rows.map((row, i) => (
        <View key={i} style={styles.move}>
          <AppText style={styles.moveLabel} color={colors.muted}>
            {row.label}
          </AppText>
          <AppText style={styles.moveAmount} color={AMOUNT_COLOR[row.tone]}>
            {row.amount}
          </AppText>
        </View>
      ))}
      {card.raiseTo !== null ? (
        <Pressable
          onPress={() => onRaise(card.raiseTo!)}
          accessibilityRole="button"
          accessibilityLabel={t('offers.raiseLabel', { seller: card.name, amount: formatMoney(card.raiseTo) })}
          style={({ pressed }) => [styles.raise, pressed && styles.pressed]}
          hitSlop={6}
        >
          <AppText style={styles.raiseText} color={colors.primary}>
            {t('offers.raise')} →
          </AppText>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  scroll: { flexGrow: 1 },
  header: { backgroundColor: colors.amberSoft, borderBottomLeftRadius: 36, borderBottomRightRadius: 36, paddingHorizontal: 20, paddingBottom: 24 },
  topRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: touchTarget },
  back: {
    width: touchTarget,
    height: touchTarget,
    borderRadius: touchTarget / 2,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerLabel: { fontFamily: fonts.semibold, fontSize: 17, color: colors.ink },
  headerBody: { flexDirection: 'row', alignItems: 'center', marginTop: spacing.md },
  headerText: { flex: 1, maxWidth: 230, paddingLeft: 4, gap: spacing.xs },
  title: { fontFamily: fonts.bold, fontSize: 32, lineHeight: 38, color: colors.ink },
  subtitle: { fontFamily: fonts.regular, fontSize: 14 },
  mascot: { width: 120, height: 105, marginLeft: 'auto', marginRight: -spacing.sm },
  content: { paddingHorizontal: spacing.md, paddingTop: 20, gap: 12 },
  card: { backgroundColor: colors.surface, borderRadius: 24, paddingHorizontal: 18, paddingTop: 16, paddingBottom: 10 },
  cardBest: { backgroundColor: colors.successSoft },
  cardHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm, marginBottom: 4 },
  seller: { fontFamily: fonts.bold, fontSize: 16, color: colors.ink, flexShrink: 1 },
  pill: { borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 4 },
  pillText: { fontFamily: fonts.semibold, fontSize: 12 },
  move: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 30, gap: spacing.sm },
  moveLabel: { fontFamily: fonts.regular, fontSize: 15, flexShrink: 1 },
  moveAmount: { fontFamily: fonts.bold, fontSize: 15 },
  limitNote: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: colors.primarySoft, borderRadius: 20, paddingHorizontal: 18, paddingVertical: 14 },
  limitText: { flex: 1, fontFamily: fonts.medium, fontSize: 13, lineHeight: 18, color: colors.ink },
  note: { fontFamily: fonts.medium, fontSize: 14, paddingHorizontal: spacing.xs },
  noteBad: { backgroundColor: colors.dangerSoft, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 10 },
  raise: { alignSelf: 'flex-start', minHeight: touchTarget, justifyContent: 'center' },
  raiseText: { fontFamily: fonts.semibold, fontSize: 15 },
  shade: { flex: 1, backgroundColor: 'rgba(21,18,63,0.4)' },
  sheet: { backgroundColor: colors.surface, borderTopLeftRadius: 28, borderTopRightRadius: 28, paddingHorizontal: 20, paddingTop: 24, gap: 10 },
  sheetTitle: { fontFamily: fonts.bold, fontSize: 22, color: colors.ink },
  sheetBody: { fontFamily: fonts.regular, fontSize: 15, marginBottom: spacing.sm },
  sheetStop: { minHeight: 56, borderRadius: radius.pill, backgroundColor: colors.dangerSoft, alignItems: 'center', justifyContent: 'center' },
  sheetKeep: { minHeight: 56, borderRadius: radius.pill, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center' },
  footer: { position: 'absolute', left: 0, right: 0, bottom: 0, flexDirection: 'row', gap: 10, paddingHorizontal: spacing.md, paddingTop: spacing.sm, backgroundColor: colors.bg },
  acceptBtn: { flex: 1, minHeight: 56, borderRadius: radius.pill, backgroundColor: colors.nightSoft, alignItems: 'center', justifyContent: 'center' },
  stopBtn: { minWidth: 86, minHeight: 56, paddingHorizontal: 20, borderRadius: radius.pill, backgroundColor: colors.dangerSoft, alignItems: 'center', justifyContent: 'center' },
  stopWide: { flex: 1 },
  btnText: { fontFamily: fonts.semibold, fontSize: 17 },
  pressed: { opacity: 0.85 },
});
