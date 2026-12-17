/**
 * 51 · Run log (BM-073, Eda). Figma frame: 51 · BM-073 · Run log · Eda. Route: /research/run/[id].
 *
 * Must have (src/features/task-tools/README.md):
 * - Title "18 of 20 passed" and the run's scenario and condition
 * - Tabs Steps / Simulator / Metrics
 * - Steps: time, what happened, and how (done on its own, asked, declined, blocked by rule)
 * - "Export JSON" and "Compare runs" (→ 34)
 * A queued run starts when the screen opens: every slot goes through the BM-061 flow driver (parser,
 * tools, executor with the scenario's authority, simulator, scoring). KAR-01, TAS-01, YAZ-01 and RAN-01 are
 * fully scored; other scenarios check the user decisions only until they have an agent script.
 */

import Ionicons from '@expo/vector-icons/Ionicons';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Image, Pressable, ScrollView, Share, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppText, StateView, Tag } from '@/components';
import { useI18n } from '@/i18n';
import { colors, fonts, radius, spacing, touchTarget } from '@/theme';
import { readScenario } from '../data/library.mock';
import { executeRun, readRun, runJson, type EvalRun } from '../data/runs.mock';
import { metricLines, recordLines, runSubtitle, runTitle, stepLines, type StepLine } from '../lib/runlog';

export type RunLogScreenProps = {
  runId: string;
  onBack: () => void;
  /** "Compare runs" → 34 A/B comparison. */
  onCompare: () => void;
  /** Unknown run → 33. */
  onNewRun: () => void;
};

type Tab = 'steps' | 'simulator' | 'metrics';
const TABS: Tab[] = ['steps', 'simulator', 'metrics'];

const ICON: Record<StepLine['kind'], { name: keyof typeof Ionicons.glyphMap; bg: string; fg: string }> = {
  read: { name: 'checkmark', bg: colors.nightSoft, fg: colors.onPrimary },
  auto: { name: 'checkmark', bg: colors.nightSoft, fg: colors.onPrimary },
  finished: { name: 'checkmark', bg: colors.nightSoft, fg: colors.onPrimary },
  approved: { name: 'hand-left-outline', bg: colors.amberSoft, fg: colors.amber },
  waiting: { name: 'time-outline', bg: colors.amberSoft, fg: colors.amber },
  declined: { name: 'close', bg: colors.dangerSoft, fg: colors.danger },
  blocked: { name: 'close', bg: colors.dangerSoft, fg: colors.danger },
  failed: { name: 'close', bg: colors.dangerSoft, fg: colors.danger },
  skipped: { name: 'play-forward-outline', bg: colors.nightSoft, fg: colors.onPrimary },
  stopped: { name: 'stop-circle-outline', bg: colors.dangerSoft, fg: colors.danger },
  question: { name: 'help-circle-outline', bg: colors.amberSoft, fg: colors.amber },
};
const SUB_COLOR: Partial<Record<StepLine['kind'], string>> = {
  approved: colors.amber,
  waiting: colors.amber,
  declined: colors.danger,
  blocked: colors.danger,
  failed: colors.danger,
};

export function RunLogScreen({ runId, onBack, onCompare, onNewRun }: RunLogScreenProps) {
  const { t, lang } = useI18n();
  const insets = useSafeAreaInsets();
  const [run, setRun] = useState<EvalRun | null>(() => readRun(runId));
  const [tab, setTab] = useState<Tab>('steps');
  const [slot, setSlot] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const started = useRef(false);
  const scenario = useMemo(() => (run ? readScenario(run.config.scenarioId) : null), [run]);

  const start = useCallback(async () => {
    setError(null);
    try {
      const { data } = await executeRun(runId, () => setRun(readRun(runId)));
      setRun(data);
    } catch (e) {
      setError(e instanceof Error ? e.message : t('runLog.error'));
      setRun(readRun(runId));
    }
  }, [runId, t]);

  useEffect(() => {
    if (started.current || !run || run.status !== 'queued') return;
    started.current = true;
    start();
  }, [run, start]);

  const result = run?.results[Math.min(slot, (run?.results.length ?? 1) - 1)];
  const steps = useMemo(() => (result && scenario ? stepLines(result, scenario, lang, t) : []), [result, scenario, lang, t]);
  const records = useMemo(() => (result ? recordLines(result, t) : []), [result, t]);
  const metrics = useMemo(() => (run ? metricLines(run, t) : []), [run, t]);
  const busy = run?.status === 'queued' || run?.status === 'running';

  const exportJson = async () => {
    if (!run) return;
    try {
      await Share.share({ message: runJson(run), title: t('runLog.header', { n: run.number }) });
    } catch {
      setError(t('runLog.error'));
    }
  };

  if (!run) {
    return (
      <View style={[styles.screen, { paddingTop: insets.top + spacing.lg }]}>
        <StateView state="empty" message={t('runLog.notFound')} actionLabel={t('runLog.newRun')} onAction={onNewRun} />
      </View>
    );
  }

  const n = run.results.length;
  const langName = (l: string) => t(l === 'tr' ? 'runSetup.tr' : 'runSetup.en');

  return (
    <View style={styles.screen}>
      <ScrollView contentContainerStyle={[styles.scroll, { paddingBottom: insets.bottom + 96 }]}>
        <View style={[styles.header, { paddingTop: insets.top + spacing.sm }]}>
          <View style={styles.topRow}>
            <Pressable
              onPress={onBack}
              accessibilityRole="button"
              accessibilityLabel={t('runLog.back')}
              style={({ pressed }) => [styles.back, pressed && styles.pressed]}
              hitSlop={4}
            >
              <Ionicons name="chevron-back" size={22} color={colors.onPrimary} />
            </Pressable>
            <AppText style={styles.headerLabel} color={colors.onPrimary}>
              {t('runLog.header', { n: run.number })}
            </AppText>
          </View>
          <View style={styles.headerBody}>
            <View style={styles.headerText}>
              <AppText style={styles.title} color={colors.onPrimary} accessibilityRole="header" accessibilityLiveRegion="polite">
                {runTitle(run, t)}
              </AppText>
              <AppText style={styles.subtitle} color={colors.textSoft}>
                {runSubtitle(run, scenario, lang, t)}
              </AppText>
              <View style={styles.badge}>
                <Tag label={t('common.simulationBadge')} />
              </View>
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
          <View style={styles.tabs} accessibilityRole="tablist">
            {TABS.map((x) => {
              const on = x === tab;
              return (
                <Pressable
                  key={x}
                  onPress={() => setTab(x)}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: on }}
                  style={({ pressed }) => [styles.tab, on && styles.tabOn, pressed && styles.pressed]}
                >
                  <AppText style={styles.tabText} color={on ? colors.onPrimary : colors.muted}>
                    {t(`runLog.tab.${x}`)}
                  </AppText>
                </Pressable>
              );
            })}
          </View>

          {busy && n === 0 ? (
            <StateView state="loading" message={runTitle(run, t)} />
          ) : tab === 'metrics' ? (
            <View style={styles.card}>
              {metrics.map((m, i) => (
                <View key={m.key} style={[styles.metric, i > 0 && styles.divider]} accessible accessibilityLabel={`${m.label}: ${m.value}`}>
                  <AppText style={styles.metricLabel} color={colors.muted}>
                    {m.label}
                  </AppText>
                  <AppText style={styles.metricValue} color={m.bad ? colors.danger : colors.ink}>
                    {m.value}
                  </AppText>
                </View>
              ))}
              {run.results.some((x) => x.check === 'decisions') ? (
                <AppText style={styles.note} color={colors.muted}>
                  {t('runLog.decisionsNote')}
                </AppText>
              ) : null}
            </View>
          ) : result ? (
            <>
              <View style={styles.slotRow}>
                <Pressable
                  onPress={() => setSlot((s) => Math.max(0, s - 1))}
                  disabled={slot === 0}
                  accessibilityRole="button"
                  accessibilityLabel={t('runLog.prev')}
                  style={({ pressed }) => [styles.arrow, slot === 0 && styles.disabled, pressed && styles.pressed]}
                >
                  <Ionicons name="chevron-back" size={18} color={colors.ink} />
                </Pressable>
                <AppText
                  style={styles.slotText}
                  numberOfLines={1}
                  accessibilityLabel={t('runLog.slotA11y', {
                    i: slot + 1,
                    n: run.slots.length,
                    lang: langName(result.lang),
                    condition: result.condition,
                    result: t(`runLog.result.${result.waitingAt ? 'waiting' : result.passed ? 'passed' : 'failed'}`),
                  })}
                >
                  {t('runLog.slot', { i: slot + 1, n: run.slots.length, lang: result.lang.toUpperCase(), condition: result.condition })}
                </AppText>
                <Pressable
                  onPress={() => setSlot((s) => Math.min(n - 1, s + 1))}
                  disabled={slot >= n - 1}
                  accessibilityRole="button"
                  accessibilityLabel={t('runLog.next')}
                  style={({ pressed }) => [styles.arrow, slot >= n - 1 && styles.disabled, pressed && styles.pressed]}
                >
                  <Ionicons name="chevron-forward" size={18} color={colors.ink} />
                </Pressable>
              </View>

              {tab === 'steps' ? (
                <View style={styles.card}>
                  {result.trace.length === 0 && !result.waitingAt ? (
                    <AppText style={styles.note} color={colors.muted}>
                      {t('runLog.noSteps')}
                    </AppText>
                  ) : null}
                  {steps.map((line, i) => {
                    const icon = ICON[line.kind];
                    return (
                      <View key={line.key} style={styles.item} accessible accessibilityLabel={line.a11y}>
                        <View style={styles.rail}>
                          <View style={[styles.dot, { backgroundColor: icon.bg }]}>
                            <Ionicons name={icon.name} size={13} color={icon.fg} />
                          </View>
                          {i < steps.length - 1 ? <View style={styles.line} /> : null}
                        </View>
                        <View style={styles.itemText}>
                          <AppText style={styles.itemTitle}>
                            {line.time} {line.title}
                          </AppText>
                          <AppText style={styles.itemSub} color={SUB_COLOR[line.kind] ?? colors.muted}>
                            {line.sub}
                          </AppText>
                        </View>
                      </View>
                    );
                  })}
                </View>
              ) : (
                <View style={styles.card}>
                  {records.length === 0 ? (
                    <AppText style={styles.note} color={colors.muted}>
                      {t('runLog.noRecords')}
                    </AppText>
                  ) : (
                    records.map((r, i) => (
                      <View key={r.key} style={[styles.record, i > 0 && styles.divider]} accessible>
                        <AppText style={styles.recordKind} color={colors.primary}>
                          {r.kind}
                        </AppText>
                        <AppText style={styles.itemTitle}>{r.title}</AppText>
                        <AppText style={styles.itemSub} color={colors.muted}>
                          {r.sub}
                        </AppText>
                      </View>
                    ))
                  )}
                </View>
              )}
            </>
          ) : null}

          {busy && n > 0 ? <ActivityIndicator color={colors.primary} accessibilityLabel={runTitle(run, t)} /> : null}
          {error ? (
            <StateView state="error" message={error} actionLabel={t('runLog.retry')} onAction={start} />
          ) : null}
        </View>
      </ScrollView>

      <View style={[styles.footer, { paddingBottom: insets.bottom + spacing.md }]}>
        <Pressable
          onPress={exportJson}
          disabled={busy}
          accessibilityRole="button"
          accessibilityState={{ disabled: busy }}
          style={({ pressed }) => [styles.export, busy && styles.disabled, pressed && styles.pressed]}
        >
          <AppText style={styles.btnText} color={colors.nightSoft}>
            {t('runLog.export')}
          </AppText>
        </Pressable>
        <Pressable onPress={onCompare} accessibilityRole="button" style={({ pressed }) => [styles.compare, pressed && styles.pressed]}>
          <AppText style={styles.btnText} color={colors.onPrimary}>
            {t('runLog.compare')}
          </AppText>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: { marginTop: spacing.sm },
  screen: { flex: 1, backgroundColor: colors.bg },
  scroll: { flexGrow: 1 },
  header: { backgroundColor: colors.nightSoft, borderBottomLeftRadius: 36, borderBottomRightRadius: 36, paddingHorizontal: 20, paddingBottom: 32 },
  topRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: touchTarget },
  back: {
    width: touchTarget,
    height: touchTarget,
    borderRadius: touchTarget / 2,
    backgroundColor: 'rgba(255,255,255,0.16)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerLabel: { fontFamily: fonts.semibold, fontSize: 17 },
  headerBody: { flexDirection: 'row', alignItems: 'center', marginTop: spacing.md },
  headerText: { flex: 1, paddingLeft: 4, gap: spacing.sm },
  title: { fontFamily: fonts.bold, fontSize: 28, lineHeight: 34 },
  subtitle: { fontFamily: fonts.regular, fontSize: 14, lineHeight: 20 },
  mascot: { width: 110, height: 96, marginRight: -spacing.sm },
  content: { paddingHorizontal: spacing.md, paddingTop: 20, gap: 12 },
  tabs: { flexDirection: 'row', backgroundColor: colors.surface, borderRadius: radius.pill, padding: 4 },
  tab: { flex: 1, minHeight: touchTarget - 4, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  tabOn: { backgroundColor: colors.nightSoft },
  tabText: { fontFamily: fonts.semibold, fontSize: 14 },
  slotRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  arrow: { width: touchTarget, height: touchTarget, borderRadius: touchTarget / 2, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
  slotText: { flex: 1, textAlign: 'center', fontFamily: fonts.medium, fontSize: 14, color: colors.ink },
  card: { backgroundColor: colors.surface, borderRadius: 24, paddingHorizontal: 18, paddingVertical: 16, gap: 2 },
  item: { flexDirection: 'row', gap: 12, minHeight: 48 },
  rail: { width: 22, alignItems: 'center' },
  dot: { width: 22, height: 22, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  line: { flex: 1, width: 2, backgroundColor: colors.nightSoft, marginVertical: 2 },
  itemText: { flex: 1, paddingBottom: 8, gap: 1 },
  itemTitle: { fontFamily: fonts.semibold, fontSize: 14, lineHeight: 19, color: colors.ink },
  itemSub: { fontFamily: fonts.regular, fontSize: 12 },
  record: { paddingVertical: 10, gap: 2 },
  recordKind: { fontFamily: fonts.semibold, fontSize: 12 },
  metric: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 44, gap: spacing.sm },
  metricLabel: { flex: 1, fontFamily: fonts.regular, fontSize: 14 },
  metricValue: { fontFamily: fonts.bold, fontSize: 17 },
  divider: { borderTopWidth: StyleSheet.hairlineWidth * 2, borderTopColor: colors.line },
  note: { fontFamily: fonts.regular, fontSize: 12, lineHeight: 17, paddingTop: 8 },
  footer: { position: 'absolute', left: 0, right: 0, bottom: 0, flexDirection: 'row', gap: 10, paddingHorizontal: spacing.md, paddingTop: spacing.sm, backgroundColor: colors.bg },
  export: { flex: 1, minHeight: 56, borderRadius: radius.pill, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center' },
  compare: { flex: 1, minHeight: 56, borderRadius: radius.pill, backgroundColor: colors.nightSoft, alignItems: 'center', justifyContent: 'center' },
  btnText: { fontFamily: fonts.semibold, fontSize: 17 },
  disabled: { opacity: 0.4 },
  pressed: { opacity: 0.85 },
});
