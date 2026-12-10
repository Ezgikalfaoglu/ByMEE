/**
 * 26 · Travel plan (BM-053, Eda). Figma frame: 26 · BM-053 · Travel plan · Eda. Route: /task/[id]/travel.
 *
 * Must have (src/features/task-tools/README.md):
 * - Title with place and nights, dates and people
 * - Day tabs (Fri 12 … Mon 15)
 * - Timeline with time, what, details; booked items marked done
 * - Cards Total and Under budget by
 * - Buttons "Share" and "Add to calendar" (calendar tool)
 * "Add to calendar" checks every item against the calendar (BM-052) and proposes one calendar_add to
 * the executor: added, approve on 36, or blocked. Clashing items are left out and named.
 * Loading, empty and error states; every text comes from en.json / tr.json.
 */

import Ionicons from '@expo/vector-icons/Ionicons';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Image, Pressable, ScrollView, Share, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppText, StateView } from '@/components';
import { useI18n } from '@/i18n';
import { isServiceError } from '@/services';
import { colors, fonts, radius, spacing, touchTarget } from '@/theme';
import type { Id } from '@/types/common';
import { addTripToCalendar, getTrip, isTripInCalendar, type CalendarOutcome, type Trip } from '../data/travel.mock';
import { shareText, timeline, travelView } from '../lib/travel';

export type TravelPlanScreenProps = {
  taskId: Id;
  onBack: () => void;
  /** After "Add to calendar": approve → 36 is routed by the route; added / blocked are shown here. */
  onCalendar: (outcome: CalendarOutcome) => void;
};

type Load = { state: 'loading' } | { state: 'error'; message: string } | { state: 'ready'; trip: Trip };

export function TravelPlanScreen({ taskId, onBack, onCalendar }: TravelPlanScreenProps) {
  const { t, lang } = useI18n();
  const insets = useSafeAreaInsets();
  const [load, setLoad] = useState<Load>({ state: 'loading' });
  const [day, setDay] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [inCalendar, setInCalendar] = useState(false);
  const [notes, setNotes] = useState<Array<{ text: string; bad: boolean }>>([]);
  const latest = useRef(0);

  const fetchTrip = useCallback(async () => {
    const request = ++latest.current;
    setLoad((prev) => (prev.state === 'ready' ? prev : { state: 'loading' }));
    try {
      const { data } = await getTrip(taskId);
      if (request !== latest.current) return;
      setLoad({ state: 'ready', trip: data });
      setDay((d) => d ?? data.days[0] ?? null);
      setInCalendar(isTripInCalendar(data.id));
    } catch (error) {
      if (request === latest.current) setLoad({ state: 'error', message: isServiceError(error) ? error.message : t('travel.error') });
    }
  }, [taskId, t]);

  useEffect(() => {
    fetchTrip();
  }, [fetchTrip]);

  const trip = load.state === 'ready' ? load.trip : null;
  const view = useMemo(() => (trip ? travelView(trip, t) : null), [trip, t]);
  const items = useMemo(() => (trip && day ? timeline(trip, day, lang, t) : []), [trip, day, lang, t]);

  const share = async () => {
    if (!trip) return;
    try {
      await Share.share({ message: shareText(trip, lang, t), title: view?.title });
    } catch {
      setNotes([{ text: t('travel.shareError'), bad: true }]);
    }
  };

  const addToCalendar = async () => {
    if (!trip || busy) return;
    setBusy(true);
    setNotes([]);
    try {
      const { data } = await addTripToCalendar(trip.id, lang);
      const clashNotes = data.clashes.map((c) => ({ text: t('travel.clash', { title: c.item.title[lang], with: c.with.map((e) => e.title).join(', ') }), bad: true }));
      if (data.kind === 'added') {
        setInCalendar(true);
        setNotes([{ text: t('travel.added', { n: data.count }), bad: false }, ...clashNotes]);
      } else if (data.kind === 'nothing') setNotes([{ text: t('travel.nothing'), bad: true }, ...clashNotes]);
      else if (data.kind === 'blocked') setNotes([{ text: t('travel.blocked', { reason: data.reason ?? '' }), bad: true }, ...clashNotes]);
      else setNotes(clashNotes);
      onCalendar(data);
    } catch (error) {
      setNotes([{ text: isServiceError(error) ? error.message : t('travel.error'), bad: true }]);
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={styles.screen}>
      <ScrollView contentContainerStyle={[styles.scroll, { paddingBottom: insets.bottom + 96 }]}>
        <View style={[styles.header, { paddingTop: insets.top + spacing.sm }]}>
          <View style={styles.topRow}>
            <Pressable
              onPress={onBack}
              accessibilityRole="button"
              accessibilityLabel={t('travel.back')}
              style={({ pressed }) => [styles.back, pressed && styles.pressed]}
              hitSlop={4}
            >
              <Ionicons name="chevron-back" size={22} color={colors.onPrimary} />
            </Pressable>
            <AppText style={styles.headerLabel} color={colors.onPrimary}>
              {t('travel.header')}
            </AppText>
          </View>
          <View style={styles.headerBody}>
            <View style={styles.headerText}>
              <AppText style={styles.title} color={colors.onPrimary} accessibilityRole="header">
                {view ? view.title : ' '}
              </AppText>
              {view ? (
                <AppText style={styles.subtitle} color="rgba(255,255,255,0.72)">
                  {view.subtitle}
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
            <StateView state="loading" message={t('travel.loading')} />
          ) : load.state === 'error' ? (
            <StateView
              state="error"
              message={load.message}
              actionLabel={t('travel.retry')}
              onAction={() => {
                setLoad({ state: 'loading' });
                fetchTrip();
              }}
            />
          ) : view ? (
            <>
              <View style={styles.tabs} accessibilityRole="tablist">
                {view.tabs.map((tab) => {
                  const on = tab.day === day;
                  return (
                    <Pressable
                      key={tab.day}
                      onPress={() => setDay(tab.day)}
                      accessibilityRole="tab"
                      accessibilityState={{ selected: on }}
                      accessibilityLabel={tab.a11y}
                      style={({ pressed }) => [styles.tab, on && styles.tabOn, pressed && styles.pressed]}
                    >
                      <AppText style={styles.tabText} color={on ? colors.onPrimary : colors.muted}>
                        {tab.label}
                      </AppText>
                    </Pressable>
                  );
                })}
              </View>

              <View style={styles.card}>
                {items.length === 0 ? (
                  <AppText color={colors.muted}>{t('travel.empty')}</AppText>
                ) : (
                  items.map((item, i) => (
                    <View key={item.id} style={styles.item} accessible accessibilityLabel={item.a11y}>
                      <View style={styles.rail}>
                        <View style={[styles.dot, item.done && styles.dotDone]}>
                          {item.done ? <Ionicons name="checkmark" size={14} color={colors.onPrimary} /> : null}
                        </View>
                        {i < items.length - 1 ? <View style={[styles.line, item.done && styles.lineDone]} /> : null}
                      </View>
                      <View style={styles.itemText}>
                        <AppText style={[styles.itemTitle, !item.done && styles.itemTitlePlanned]}>
                          {item.time} {item.title}
                        </AppText>
                        <AppText style={styles.itemDetail} color={colors.muted}>
                          {item.detail}
                        </AppText>
                      </View>
                    </View>
                  ))
                )}
              </View>

              <View style={styles.money}>
                <View style={[styles.moneyCard, { backgroundColor: colors.surface }]} accessible>
                  <AppText style={styles.moneyLabel} color={colors.muted}>
                    {t('travel.total')}
                  </AppText>
                  <AppText style={styles.moneyValue}>{view.total}</AppText>
                </View>
                <View style={[styles.moneyCard, { backgroundColor: view.budget.over ? colors.dangerSoft : colors.successSoft }]} accessible>
                  <AppText style={styles.moneyLabel} color={view.budget.over ? colors.danger : colors.muted}>
                    {view.budget.label}
                  </AppText>
                  <AppText style={styles.moneyValue} color={view.budget.over ? colors.danger : colors.ink}>
                    {view.budget.amount}
                  </AppText>
                </View>
              </View>

              {notes.map((n, i) => (
                <AppText key={i} style={styles.note} color={n.bad ? colors.danger : colors.success} accessibilityLiveRegion="polite">
                  {n.text}
                </AppText>
              ))}
            </>
          ) : null}
        </View>
      </ScrollView>

      {view ? (
        <View style={[styles.footer, { paddingBottom: insets.bottom + spacing.md }]}>
          <Pressable onPress={share} accessibilityRole="button" style={({ pressed }) => [styles.share, pressed && styles.pressed]}>
            <AppText style={styles.btnText} color={colors.nightSoft}>
              {t('travel.share')}
            </AppText>
          </Pressable>
          <Pressable
            onPress={addToCalendar}
            disabled={busy || inCalendar}
            accessibilityRole="button"
            accessibilityState={{ busy, disabled: busy || inCalendar }}
            style={({ pressed }) => [styles.add, inCalendar && styles.addDone, pressed && styles.pressed]}
          >
            {busy ? (
              <ActivityIndicator color={colors.onPrimary} />
            ) : (
              <AppText style={styles.btnText} color={inCalendar ? colors.success : colors.onPrimary}>
                {inCalendar ? t('travel.inCalendar') : t('travel.addToCalendar')}
              </AppText>
            )}
          </Pressable>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  scroll: { flexGrow: 1 },
  header: { backgroundColor: colors.blue, borderBottomLeftRadius: 36, borderBottomRightRadius: 36, paddingHorizontal: 20, paddingBottom: 28 },
  topRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: touchTarget },
  back: {
    width: touchTarget,
    height: touchTarget,
    borderRadius: touchTarget / 2,
    backgroundColor: 'rgba(255,255,255,0.2)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerLabel: { fontFamily: fonts.semibold, fontSize: 17 },
  headerBody: { flexDirection: 'row', alignItems: 'center', marginTop: spacing.md },
  headerText: { flex: 1, maxWidth: 230, paddingLeft: 4, gap: spacing.sm },
  title: { fontFamily: fonts.bold, fontSize: 28, lineHeight: 34 },
  subtitle: { fontFamily: fonts.regular, fontSize: 14 },
  mascot: { width: 120, height: 105, marginLeft: 'auto', marginRight: -spacing.sm },
  content: { paddingHorizontal: spacing.md, paddingTop: 20, gap: 12 },
  tabs: { flexDirection: 'row', backgroundColor: colors.surface, borderRadius: radius.pill, padding: 4 },
  tab: { flex: 1, minHeight: touchTarget - 4, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  tabOn: { backgroundColor: colors.nightSoft },
  tabText: { fontFamily: fonts.semibold, fontSize: 14 },
  card: { backgroundColor: colors.surface, borderRadius: 24, paddingHorizontal: 18, paddingVertical: 16 },
  item: { flexDirection: 'row', gap: 12, minHeight: 49 },
  rail: { width: 22, alignItems: 'center' },
  dot: { width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: colors.line, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface },
  dotDone: { backgroundColor: colors.nightSoft, borderColor: colors.nightSoft },
  line: { flex: 1, width: 2, backgroundColor: colors.line, marginVertical: 2 },
  lineDone: { backgroundColor: colors.nightSoft },
  itemText: { flex: 1, paddingBottom: 8, gap: 1 },
  itemTitle: { fontFamily: fonts.semibold, fontSize: 15, color: colors.ink },
  itemTitlePlanned: { color: colors.muted },
  itemDetail: { fontFamily: fonts.regular, fontSize: 12 },
  money: { flexDirection: 'row', gap: 10 },
  moneyCard: { flex: 1, borderRadius: 22, paddingHorizontal: 16, paddingVertical: 14, gap: 4 },
  moneyLabel: { fontFamily: fonts.regular, fontSize: 13 },
  moneyValue: { fontFamily: fonts.bold, fontSize: 24, color: colors.ink },
  note: { fontFamily: fonts.medium, fontSize: 14, paddingHorizontal: spacing.xs },
  footer: { position: 'absolute', left: 0, right: 0, bottom: 0, flexDirection: 'row', gap: 10, paddingHorizontal: spacing.md, paddingTop: spacing.sm, backgroundColor: colors.bg },
  share: { flex: 1, minHeight: 56, borderRadius: radius.pill, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center' },
  add: { flex: 1, minHeight: 56, borderRadius: radius.pill, backgroundColor: colors.nightSoft, alignItems: 'center', justifyContent: 'center' },
  addDone: { backgroundColor: colors.successSoft },
  btnText: { fontFamily: fonts.semibold, fontSize: 17 },
  pressed: { opacity: 0.85 },
});
