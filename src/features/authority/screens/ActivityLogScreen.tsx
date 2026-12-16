/**
 * 45 · BM-070 · Activity log · Berfin  —  route /log (Log tab)
 *
 * Indigo header with "Activity", "{n} actions today", "Everything I did, and
 * who approved it." and the mascot in its original colour (Remembering); the
 * filter chips All / Approved / Blocked / Automatic; the entries grouped by day
 * on a timeline with time, who approved and a status pill. Tap an entry → 46.
 * New entries appear at the top without reload (polling); 20 entries per page,
 * the next page loads at the end of the list. The tab bar comes from the tab layout.
 */

import { Ionicons } from '@expo/vector-icons';
import { StatusBar } from 'expo-status-bar';
import { useI18n } from '@/i18n';
import { useCallback, useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AppText, StateView } from '@/components';
import { isServiceError } from '@/services';
import { colors, fonts, spacing } from '@/theme';
import type { Id } from '@/types/common';
import { BeemyMascot } from '../components/BeemyMascot';
import { listLog, subscribeLog, type ActivityEntry, type LogDay, type LogFilter, type LogPage } from '../data/log.mock';
import { clockTime, logTexts, shortDate } from '../data/log.texts';

export type ActivityLogScreenProps = {
  /** From 44 "See the log": only this task's entries (can be cleared). */
  taskId?: Id | null;
  /** From 23 Agents: only this agent's entries (can be cleared). */
  agent?: string | null;
  /** Entry → 46 Log entry details. */
  onEntry: (entryId: Id) => void;
  /** Mock polling interval; tests shorten it. */
  pollIntervalMs?: number;
  /** Tests pass a fixed clock. */
  now?: () => Date;
};

const FILTERS: LogFilter[] = ['all', 'approved', 'blocked', 'auto'];

const PILL: Record<ActivityEntry['status'], { bg: string; fg: string }> = {
  approved: { bg: colors.successSoft, fg: colors.success },
  blocked: { bg: colors.dangerSoft, fg: colors.danger },
  auto: { bg: colors.infoSoft, fg: colors.info },
  waiting: { bg: colors.amberSoft, fg: colors.amber },
};

const MARK: Record<ActivityEntry['status'], { bg: string; icon: 'checkmark' | 'close' | 'hand-left-outline'; fg: string }> = {
  approved: { bg: colors.nightSoft, icon: 'checkmark', fg: colors.surface },
  auto: { bg: colors.nightSoft, icon: 'checkmark', fg: colors.surface },
  blocked: { bg: colors.dangerSoft, icon: 'close', fg: colors.danger },
  waiting: { bg: colors.amberSoft, icon: 'hand-left-outline', fg: colors.amber },
};

export function ActivityLogScreen({ taskId = null, agent = null, onEntry, pollIntervalMs = 3000, now = () => new Date() }: ActivityLogScreenProps) {
  const { t: tr, lang } = useI18n();
  const t = logTexts(tr);
  const [filter, setFilter] = useState<LogFilter>('all');
  const [scope, setScope] = useState<{ taskId: Id | null; agent: string | null }>({ taskId, agent });
  const [page, setPage] = useState<LogPage | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);

  useEffect(() => setScope({ taskId, agent }), [taskId, agent]);

  const options = { filter, taskId: scope.taskId, agent: scope.agent, lang, now: now() };

  const load = useCallback(async () => {
    setLoadError(null);
    try {
      const { data } = await listLog({ ...options, cursor: 0 });
      setPage(data);
    } catch (e) {
      setLoadError(isServiceError(e) ? e.message : t.loadError);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filter, scope.taskId, scope.agent, lang, t.loadError]);

  useEffect(() => {
    setPage(null);
    void load();
  }, [load]);

  // New entries appear at the top without reload; already loaded older pages stay.
  useEffect(() => {
    return subscribeLog(
      options,
      (fresh) =>
        setPage((old) => {
          if (!old || old.nextCursor === null || fresh.nextCursor === null) return fresh;
          return old;
        }),
      () => undefined,
      pollIntervalMs,
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filter, scope.taskId, scope.agent, lang, pollIntervalMs]);

  const loadMore = useCallback(async () => {
    if (!page || page.nextCursor === null || loadingMore) return;
    setLoadingMore(true);
    try {
      const { data } = await listLog({ ...options, cursor: page.nextCursor });
      setPage((old) => (old ? { ...data, todayCount: old.todayCount, days: mergeDays(old.days, data.days) } : data));
    } finally {
      setLoadingMore(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, loadingMore, filter, scope.taskId, scope.agent, lang]);

  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const { layoutMeasurement, contentOffset, contentSize } = e.nativeEvent;
    if (layoutMeasurement.height + contentOffset.y >= contentSize.height - 120) void loadMore();
  };

  const todayKey = keyOf(now());
  const yesterdayKey = keyOf(new Date(now().getTime() - 24 * 60 * 60 * 1000));
  const dayLabel = (day: LogDay) => (day.key === todayKey ? t.today : day.key === yesterdayKey ? t.yesterday : shortDate(day.date, lang));
  const empty = page && page.days.length === 0;

  return (
    <View style={styles.screen}>
      <StatusBar style="light" />
      <ScrollView contentContainerStyle={styles.scroll} onScroll={onScroll} scrollEventThrottle={200} showsVerticalScrollIndicator={false} testID="log-scroll">
        <SafeAreaView edges={['top']} style={styles.panel}>
          <View style={[styles.glow, styles.glowBig]} />
          <View style={[styles.glow, styles.glowSmall]} />
          <View style={styles.headerRow}>
            <View style={styles.headerTexts}>
              <AppText style={styles.eyebrow}>{t.eyebrow}</AppText>
              <AppText style={styles.heading} accessibilityRole="header">
                {t.heading(page?.todayCount ?? 0)}
              </AppText>
              <AppText style={styles.sub}>{t.sub}</AppText>
            </View>
            <BeemyMascot mood="remembering" width={120} height={105} />
          </View>
        </SafeAreaView>

        <View style={styles.content}>
          <View style={styles.chips} accessibilityRole="radiogroup">
            {FILTERS.map((f) => {
              const on = filter === f;
              return (
                <Pressable
                  key={f}
                  onPress={() => setFilter(f)}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: on }}
                  style={[styles.chip, on && styles.chipOn]}
                  testID={`filter-${f}`}
                >
                  <AppText style={[styles.chipText, on && styles.chipTextOn]}>{t.filter(f)}</AppText>
                </Pressable>
              );
            })}
            {scope.taskId || scope.agent ? (
              <Pressable onPress={() => setScope({ taskId: null, agent: null })} accessibilityRole="button" accessibilityLabel={t.showAll} style={styles.scopeChip} testID="clear-scope">
                <AppText style={styles.scopeText}>{t.forTask}</AppText>
                <Ionicons name="close" size={14} color={colors.nightSoft} />
              </Pressable>
            ) : null}
          </View>

          {page ? (
            empty ? (
              <View style={styles.card}>
                <AppText style={styles.emptyText}>{filter === 'all' && !scope.taskId && !scope.agent ? t.empty : t.emptyFilter}</AppText>
              </View>
            ) : (
              page.days.map((day) => (
                <View key={day.key} style={styles.card} testID={`day-${day.key}`}>
                  <AppText style={styles.dayLabel}>{dayLabel(day)}</AppText>
                  {day.entries.map((entry, i) => {
                    const mark = MARK[entry.status];
                    const pill = PILL[entry.status];
                    const last = i === day.entries.length - 1;
                    const time = clockTime(entry.at);
                    return (
                      <Pressable
                        key={entry.id}
                        onPress={() => onEntry(entry.id)}
                        accessibilityRole="button"
                        accessibilityLabel={t.entryA11y(entry.title, t.status(entry.status), time)}
                        style={styles.row}
                        testID={`entry-${entry.id}`}
                      >
                        <View style={styles.marker}>
                          <View style={[styles.dot, { backgroundColor: mark.bg }]}>
                            <Ionicons name={mark.icon} size={13} color={mark.fg} />
                          </View>
                          {!last && <View style={[styles.connector, { backgroundColor: entry.status === 'blocked' || entry.status === 'waiting' ? colors.line : colors.nightSoft }]} />}
                        </View>
                        <View style={styles.rowText}>
                          <AppText style={styles.title}>{entry.title}</AppText>
                          <AppText
                            style={[styles.line, entry.status === 'blocked' && styles.lineBlocked, entry.status === 'waiting' && styles.lineWaiting]}
                          >{`${time} · ${entry.line}`}</AppText>
                        </View>
                        <View style={[styles.pill, { backgroundColor: pill.bg }]}>
                          <AppText style={[styles.pillText, { color: pill.fg }]}>{t.status(entry.status)}</AppText>
                        </View>
                      </Pressable>
                    );
                  })}
                </View>
              ))
            )
          ) : loadError ? (
            <StateView state="error" message={loadError} actionLabel={t.retry} onAction={() => void load()} />
          ) : (
            <StateView state="loading" message={t.loading} />
          )}
          {loadingMore && <AppText style={styles.more}>{t.loadingMore}</AppText>}
        </View>
      </ScrollView>
    </View>
  );
}

function keyOf(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** Adds a next page to the days already shown (the same day continues in one card). */
function mergeDays(old: LogDay[], next: LogDay[]): LogDay[] {
  const days = old.map((d) => ({ ...d, entries: [...d.entries] }));
  for (const day of next) {
    const same = days.find((d) => d.key === day.key);
    if (same) same.entries.push(...day.entries.filter((e) => !same.entries.some((x) => x.id === e.id)));
    else days.push(day);
  }
  return days;
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  scroll: { paddingBottom: 110 },
  panel: { backgroundColor: colors.nightSoft, borderBottomLeftRadius: 44, borderBottomRightRadius: 44, paddingHorizontal: spacing.lg, paddingBottom: spacing.xl, overflow: 'hidden' },
  glow: { position: 'absolute', borderRadius: 999, backgroundColor: colors.violet, opacity: 0.25 },
  glowBig: { width: 320, height: 320, top: -50, left: 170 },
  glowSmall: { width: 220, height: 220, top: 20, left: -120 },
  headerRow: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: spacing.md, paddingTop: 28 },
  headerTexts: { flex: 1, maxWidth: 230 },
  eyebrow: { fontFamily: fonts.semibold, fontSize: 14, lineHeight: 20, color: colors.textSoft },
  heading: { fontFamily: fonts.bold, fontSize: 30, lineHeight: 34, letterSpacing: -0.6, color: colors.surface, marginTop: 6 },
  sub: { fontFamily: fonts.medium, fontSize: 14, lineHeight: 20, color: colors.textSoft, marginTop: spacing.sm },
  content: { paddingHorizontal: spacing.lg, paddingTop: 20, gap: spacing.sm + 4 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  chip: { backgroundColor: colors.surface, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 7, minHeight: 32, justifyContent: 'center' },
  chipOn: { backgroundColor: colors.nightSoft },
  chipText: { fontFamily: fonts.semibold, fontSize: 12, lineHeight: 17, color: colors.ink },
  chipTextOn: { color: colors.surface },
  scopeChip: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: colors.primarySoft, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 7 },
  scopeText: { fontFamily: fonts.semibold, fontSize: 12, lineHeight: 17, color: colors.nightSoft },
  card: { backgroundColor: colors.surface, borderRadius: 24, paddingHorizontal: 18, paddingVertical: spacing.md, gap: spacing.xs },
  dayLabel: { fontFamily: fonts.bold, fontSize: 13, lineHeight: 18, color: colors.muted },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm + 4, paddingTop: spacing.xs },
  marker: { alignItems: 'center', gap: spacing.xs },
  dot: { width: 22, height: 22, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  connector: { width: 2, height: 12, borderRadius: 1 },
  rowText: { flex: 1, gap: 1 },
  title: { fontFamily: fonts.semibold, fontSize: 14, lineHeight: 20, color: colors.ink },
  line: { fontFamily: fonts.medium, fontSize: 12, lineHeight: 17, color: colors.muted },
  lineBlocked: { color: colors.danger },
  lineWaiting: { color: colors.amber },
  pill: { borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  pillText: { fontFamily: fonts.semibold, fontSize: 11, lineHeight: 15 },
  emptyText: { fontFamily: fonts.medium, fontSize: 14, lineHeight: 20, color: colors.muted, textAlign: 'center', paddingVertical: spacing.md },
  more: { fontFamily: fonts.medium, fontSize: 12, lineHeight: 17, color: colors.muted, textAlign: 'center' },
});
