/**
 * 27 · Price tracking (BM-066, Eda). Figma frame: 27 · BM-066 · Price tracking · Eda. Route: /watch.
 *
 * Must have (src/features/task-tools/README.md):
 * - Title "Watching 4 prices", mascot in Researching mood colour
 * - Top item: price, change pill, 30-day bars and advice ("Lowest in 30 days.")
 * - "Book it" goes through approval rules; "Keep watching"
 * - List of other items with price and weekly change (green down, red up)
 * - Alerts follow the rules in 15
 * "Book it" proposes a payment to the executor: done, approve on 37, or blocked.
 * Loading, empty and error states; every text comes from en.json / tr.json.
 */

import Ionicons from '@expo/vector-icons/Ionicons';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Image, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppText, StateView } from '@/components';
import { useI18n } from '@/i18n';
import { isServiceError } from '@/services';
import { colors, fonts, radius, spacing, touchTarget } from '@/theme';
import { bookWatch, getWatches, isWatchPaid, keepWatching, type BookOutcome, type WatchData } from '../data/watch.mock';
import { alertLine, pickTop, rowView, titleFor, topView } from '../lib/watch';

export type PriceTrackingScreenProps = {
  onBack: () => void;
  /** After "Book it": approve → 37 is routed by the route; done and blocked are shown here too. */
  onBooked: (outcome: BookOutcome) => void;
  /** Changes when the screen comes back into view (after 37): the paid state is read again. */
  refreshKey?: number;
  /** For tests: the time alerts are checked against (quiet hours). */
  now?: () => Date;
};

type Load = { state: 'loading' } | { state: 'error'; message: string } | { state: 'ready'; data: WatchData };

const PRICE_COLOR = { down: colors.success, up: colors.danger, same: colors.ink } as const;

export function PriceTrackingScreen({ onBack, onBooked, now = () => new Date(), refreshKey = 0 }: PriceTrackingScreenProps) {
  const { t, lang } = useI18n();
  const insets = useSafeAreaInsets();
  const [load, setLoad] = useState<Load>({ state: 'loading' });
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ text: string; bad: boolean } | null>(null);
  const latest = useRef(0);

  const fetchWatches = useCallback(async () => {
    const request = ++latest.current;
    setLoad((prev) => (prev.state === 'ready' ? prev : { state: 'loading' }));
    try {
      const { data } = await getWatches();
      if (request === latest.current) setLoad({ state: 'ready', data });
    } catch (error) {
      if (request === latest.current) setLoad({ state: 'error', message: isServiceError(error) ? error.message : t('watch.error') });
    }
  }, [t]);

  useEffect(() => {
    fetchWatches();
  }, [fetchWatches]);

  const data = load.state === 'ready' ? load.data : null;
  const top = useMemo(() => (data ? pickTop(data.items) : null), [data]);
  const topCard = useMemo(() => (top ? topView(top, lang, t) : null), [top, lang, t]);
  const rows = useMemo(() => (data ? data.items.filter((i) => i.id !== top?.id).map((i) => rowView(i, lang, t)) : []), [data, top, lang, t]);
  const subtitle = data ? alertLine(data.items, data.rules, now(), lang, t) : null;
  // Back from 37: the payment ran, so the deal is booked and "Book it" goes away (no second payment).
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const paid = useMemo(() => (topCard ? isWatchPaid(topCard.id) : false), [topCard, refreshKey, note]);
  const shownNote = note ?? (paid && topCard ? { text: t('watch.booked', { name: topCard.name, price: topCard.price }), bad: false } : null);

  const book = async () => {
    if (!topCard || busy) return;
    setBusy(true);
    setNote(null);
    try {
      const { data: outcome } = await bookWatch(topCard.id, lang);
      if (outcome.kind === 'done') setNote({ text: t('watch.booked', { name: topCard.name, price: topCard.price }), bad: false });
      else if (outcome.kind === 'blocked') setNote({ text: t('watch.blocked', { reason: outcome.reason }), bad: true });
      onBooked(outcome);
    } catch (error) {
      setNote({ text: error instanceof Error ? error.message : t('watch.error'), bad: true });
    } finally {
      setBusy(false);
    }
  };

  // "Keep watching" closes the advice; the card stays (v6.3).
  const keep = () => {
    if (!topCard || !data) return;
    keepWatching(topCard.id);
    setLoad({ state: 'ready', data: { ...data, adviceClosed: [...data.adviceClosed, topCard.id] } });
  };
  const adviceClosed = !!topCard && !!data?.adviceClosed.includes(topCard.id);

  return (
    <View style={styles.screen}>
      <ScrollView contentContainerStyle={[styles.scroll, { paddingBottom: insets.bottom + spacing.lg }]}>
        <View style={[styles.header, { paddingTop: insets.top + spacing.sm }]}>
          <View style={styles.topRow}>
            <Pressable
              onPress={onBack}
              accessibilityRole="button"
              accessibilityLabel={t('watch.back')}
              style={({ pressed }) => [styles.back, pressed && styles.pressed]}
              hitSlop={4}
            >
              <Ionicons name="chevron-back" size={22} color={colors.ink} />
            </Pressable>
            <AppText style={styles.headerLabel}>{t('watch.header')}</AppText>
          </View>
          <View style={styles.headerBody}>
            <View style={styles.headerText}>
              <AppText style={styles.title} accessibilityRole="header">
                {data ? titleFor(data.items.length, t) : ' '}
              </AppText>
              {subtitle ? (
                <AppText style={styles.subtitle} color={colors.muted}>
                  {subtitle}
                </AppText>
              ) : null}
            </View>
            <Image
              source={require('../assets/beemy-researching.png')}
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
            <StateView state="loading" message={t('watch.loading')} />
          ) : load.state === 'error' ? (
            <StateView state="error" message={load.message} actionLabel={t('watch.retry')} onAction={fetchWatches} />
          ) : !topCard ? (
            <StateView state="empty" message={t('watch.empty')} />
          ) : (
            <>
              <View style={styles.topCard}>
                <View style={styles.topHead}>
                  <AppText style={styles.topName} color={colors.onPrimary} numberOfLines={2}>
                    {topCard.name}
                  </AppText>
                  <View
                    style={[styles.pill, topCard.direction === 'up' ? styles.pillUp : styles.pillDown]}
                    accessible
                    accessibilityLabel={topCard.pillLabel}
                  >
                    <AppText style={styles.pillText} color={topCard.direction === 'up' ? colors.danger : colors.success}>
                      {topCard.pill}
                    </AppText>
                  </View>
                </View>
                <View style={styles.priceRow}>
                  <AppText style={styles.topPrice} color={colors.onPrimary}>
                    {topCard.price}
                  </AppText>
                  <View style={styles.bars} accessible accessibilityLabel={topCard.barsLabel}>
                    {topCard.bars.map((b, i) => (
                      <View key={i} style={[styles.bar, { height: Math.round(BAR_AREA * b.height) }, b.now && styles.barNow]} />
                    ))}
                  </View>
                </View>
                <AppText style={styles.advice} color={colors.textSoft} accessibilityLiveRegion="polite">
                  {paid ? t('watch.bought', { price: topCard.price }) : adviceClosed ? t('watch.kept') : topCard.advice}
                </AppText>
                <View style={styles.actions}>
                  {paid ? null : <Pressable
                    onPress={book}
                    disabled={busy}
                    accessibilityRole="button"
                    accessibilityLabel={t('watch.bookLabel', { name: topCard.name, price: topCard.price })}
                    accessibilityState={{ disabled: busy, busy }}
                    style={({ pressed }) => [styles.bookBtn, pressed && styles.pressed]}
                  >
                    {busy ? (
                      <ActivityIndicator color={colors.ink} />
                    ) : (
                      <AppText style={styles.btnText}>{t('watch.book')}</AppText>
                    )}
                  </Pressable>}
                  {adviceClosed || paid ? null : (
                    <Pressable onPress={keep} accessibilityRole="button" style={({ pressed }) => [styles.keepBtn, pressed && styles.pressed]}>
                      <AppText style={styles.btnText} color={colors.nightSoft}>
                        {t('watch.keep')}
                      </AppText>
                    </Pressable>
                  )}
                </View>
              </View>

              {shownNote ? (
                <AppText style={[styles.note, shownNote.bad && styles.noteBad]} color={shownNote.bad ? colors.danger : colors.success} accessibilityLiveRegion="polite">
                  {shownNote.text}
                </AppText>
              ) : null}

              {rows.length > 0 ? (
                <View style={styles.list}>
                  {rows.map((r, i) => (
                    <View
                      key={r.id}
                      style={[styles.row, i > 0 && styles.rowLine]}
                      accessible
                      accessibilityLabel={r.a11y}
                    >
                      <View style={styles.rowText}>
                        <AppText style={styles.rowName}>{r.name}</AppText>
                        <AppText style={styles.rowDetail} color={colors.muted}>
                          {r.detail}
                        </AppText>
                      </View>
                      <AppText style={[styles.rowPrice, r.soldOut && styles.soldOut]} color={PRICE_COLOR[r.direction]}>
                        {r.price}
                      </AppText>
                    </View>
                  ))}
                </View>
              ) : null}
            </>
          )}
        </View>
      </ScrollView>
    </View>
  );
}

const BAR_AREA = 50;

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  scroll: { flexGrow: 1 },
  header: { backgroundColor: colors.cream, borderBottomLeftRadius: 36, borderBottomRightRadius: 36, paddingHorizontal: 20, paddingBottom: 24 },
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
  topCard: { backgroundColor: colors.nightSoft, borderRadius: 28, paddingHorizontal: 20, paddingTop: 20, paddingBottom: 18, gap: 6 },
  topHead: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  topName: { flex: 1, fontFamily: fonts.semibold, fontSize: 15 },
  pill: { borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 4 },
  pillDown: { backgroundColor: colors.successSoft },
  pillUp: { backgroundColor: colors.dangerSoft },
  pillText: { fontFamily: fonts.semibold, fontSize: 12 },
  priceRow: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', minHeight: 56 },
  topPrice: { fontFamily: fonts.bold, fontSize: 44, lineHeight: 52 },
  bars: { flexDirection: 'row', alignItems: 'flex-end', gap: 6, height: BAR_AREA },
  bar: { width: 10, borderRadius: 5, backgroundColor: 'rgba(255,255,255,0.1)' },
  barNow: { backgroundColor: colors.mint },
  advice: { fontFamily: fonts.regular, fontSize: 13 },
  actions: { flexDirection: 'row', gap: 10, marginTop: spacing.sm },
  bookBtn: { minWidth: 102, minHeight: 56, paddingHorizontal: 24, borderRadius: radius.pill, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
  keepBtn: { minHeight: 56, paddingHorizontal: 24, borderRadius: radius.pill, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center' },
  btnText: { fontFamily: fonts.semibold, fontSize: 17, color: colors.ink },
  note: { fontFamily: fonts.medium, fontSize: 14, paddingHorizontal: spacing.xs },
  noteBad: { backgroundColor: colors.dangerSoft, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 10 },
  list: { backgroundColor: colors.surface, borderRadius: 24, paddingHorizontal: 18 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 63, paddingVertical: 10 },
  rowLine: { borderTopWidth: 1, borderTopColor: colors.line },
  rowText: { flex: 1, gap: 2 },
  rowName: { fontFamily: fonts.semibold, fontSize: 15, color: colors.ink },
  rowDetail: { fontFamily: fonts.regular, fontSize: 12 },
  rowPrice: { fontFamily: fonts.bold, fontSize: 15 },
  soldOut: { textDecorationLine: 'line-through', color: colors.muted },
  pressed: { opacity: 0.85 },
});
