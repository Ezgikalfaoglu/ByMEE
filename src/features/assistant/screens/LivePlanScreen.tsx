/**
 * 22 · BM-034 · Live plan · Berfin  —  route /task/[id]
 *
 * Blue panel with the task title, "Live" pill, big step counter, time left,
 * 5-part step bar and the mascot in Researching mood colour; the "Now" card
 * with the agent and live price chips; the plan timeline (done, running,
 * waiting for approval with the amber "Approval" badge, next); "Change the
 * plan" and the red stop. Subscribes to task updates (polling in the mock),
 * replaces itself with 44 when every step is done, opens 41 when the
 * re-check fails and 42 when nothing fits. Nothing stops until 40 is confirmed.
 *
 * What the agents found shows as cards with a picture and where it was found;
 * "Plan | Chat" tells the same steps as a conversation; the mic opens 18 Voice;
 * cards and steps fade in and the running step pulses (not with reduced motion).
 */

import { Feather, Ionicons } from '@expo/vector-icons';
import { StatusBar } from 'expo-status-bar';
import { useI18n } from '@/i18n';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AppText, Button, Screen, StateView } from '@/components';
import { isServiceError } from '@/services';
import { colors, fonts, spacing } from '@/theme';
import type { Id } from '@/types/common';
import { formatMoney } from '@/utils/formatMoney';
import { BeemyMascot } from '../../authority/components/BeemyMascot';
import { SegmentedControl } from '../../authority/components/SegmentedControl';
import { FoundOptions } from '../components/FoundOptions';
import { FadeIn, Pulse } from '../components/Motion';
import { PlanChat } from '../components/PlanChat';
import { RoundIconButton } from '../components/RoundIconButton';
import { StatusPill } from '../components/StatusPill';
import { livePlanTexts } from '../data/livePlan.texts';
import { getPlan, progressOf, subscribePlan, type Plan, type Step } from '../data/plan.mock';

export type LivePlanScreenProps = {
  taskId: Id;
  onBack: () => void;
  /** Now card → 23 Agents. */
  onAgents: (plan: Plan) => void;
  /** Waiting step → 36 Approval before action (or 37/38) with the action id. */
  onApprove: (actionId: Id, step: Step) => void;
  /** Done step → 46 Log entry details. */
  onLogEntry: (logEntryId: Id, step: Step) => void;
  /** Change the plan → 21 Task summary. */
  onChangePlan: (plan: Plan) => void;
  /** Red stop → 40 Emergency stop with this task pre-selected. */
  onStop: (plan: Plan) => void;
  /** Every step done → 44 Task completed (the screen replaces itself). */
  onCompleted: (plan: Plan) => void;
  /** Re-check failed → 41 Plan changed. */
  onPlanChanged: (plan: Plan) => void;
  /** Nothing fits the constraints → 42 No valid option. */
  onNoValidOption?: (plan: Plan) => void;
  /** Honest results (BM-058): 44 opens only when this says the booking record is there; until then "Checking the booking…". */
  isVerified?: (plan: Plan) => boolean;
  /** Mic → 18 Voice assistant, to tell Beemy something about this task. */
  onVoice?: (plan: Plan) => void;
  /** Tap a found option (a flat, a table, a bus) to see where it was found and its details. */
  onOpenOption?: (optionId: Id) => void;
  /** A step started waiting for approval: the route sends the push (BM-006). */
  onNeedsApproval?: (step: Step) => void;
  offline?: boolean;
  /** Mock polling interval; tests shorten it. */
  pollIntervalMs?: number;
};

export function LivePlanScreen({
  taskId,
  onBack,
  onAgents,
  onApprove,
  onLogEntry,
  onChangePlan,
  onStop,
  onCompleted,
  onPlanChanged,
  onNoValidOption,
  isVerified,
  onNeedsApproval,
  onVoice,
  onOpenOption,
  offline = false,
  pollIntervalMs = 3000,
}: LivePlanScreenProps) {
  const { t: tr, lang } = useI18n();
  const t = livePlanTexts(tr);
  const [plan, setPlan] = useState<Plan | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reconnecting, setReconnecting] = useState(false);
  const notified = useRef<Set<Id>>(new Set());
  const navigated = useRef(false);
  const [checking, setChecking] = useState(false);
  const [view, setView] = useState<'plan' | 'chat'>('plan');

  const apply = useCallback(
    (next: Plan) => {
      setPlan(next);
      setReconnecting(false);
      for (const step of next.steps) {
        if (step.status === 'waiting' && !notified.current.has(step.id)) {
          notified.current.add(step.id);
          onNeedsApproval?.(step);
        }
      }
      if (navigated.current) return;
      if (next.recheckFailed) {
        navigated.current = true;
        onPlanChanged(next);
      } else if (next.noValidOption && onNoValidOption) {
        navigated.current = true;
        onNoValidOption(next);
      } else if (next.steps.length && next.steps.every((s) => s.status === 'done')) {
        if (isVerified && !isVerified(next)) {
          setChecking(true);
          return;
        }
        setChecking(false);
        navigated.current = true;
        onCompleted(next);
      }
    },
    [onCompleted, onPlanChanged, onNoValidOption, onNeedsApproval, isVerified],
  );

  const load = useCallback(async () => {
    setLoadError(null);
    try {
      const { data } = await getPlan(taskId, lang);
      apply(data);
    } catch (e) {
      setLoadError(isServiceError(e) ? e.message : t.loadError);
    }
  }, [taskId, apply, lang]);

  useEffect(() => {
    void load();
  }, [load]);

  // Live updates: the mock polls; a failed poll keeps the last state and shows "Reconnecting…".
  useEffect(() => {
    if (offline) return;
    return subscribePlan(taskId, apply, () => setReconnecting(true), pollIntervalMs, lang);
  }, [taskId, apply, offline, pollIntervalMs, lang]);

  const progress = plan ? progressOf(plan) : null;
  const pill = offline
    ? { tone: 'paused' as const, label: t.offline }
    : reconnecting
      ? { tone: 'paused' as const, label: t.reconnecting }
      : checking
        ? { tone: 'thinking' as const, label: t.checking }
        : { tone: 'listening' as const, label: t.live };

  const header = (
    <SafeAreaView edges={['top']} style={styles.panel}>
      <StatusBar style="light" />
      <View style={[styles.glow, styles.glowBig]} />
      <View style={[styles.glow, styles.glowSmall]} />
      <View style={styles.topRow}>
        <Pressable onPress={onBack} accessibilityRole="button" accessibilityLabel={t.back} hitSlop={8} style={styles.backButton}>
          <Ionicons name="chevron-back" size={20} color={colors.surface} />
        </Pressable>
        <AppText color={colors.surface} style={styles.title} numberOfLines={1}>
          {plan?.title ?? ''}
        </AppText>
        <StatusPill tone={pill.tone} label={pill.label} />
      </View>
      {plan && progress ? (
        <View style={styles.panelBody}>
          <View style={styles.counterBlock} accessible accessibilityLabel={t.counterA11y(progress.done, progress.total, progress.minutesLeft)} testID="counter">
            <View style={styles.counterRow}>
              <AppText color={colors.surface} style={styles.counterBig}>
                {String(progress.done)}
              </AppText>
              <AppText style={styles.counterSmall}>{`/${progress.total}`}</AppText>
            </View>
            <AppText style={styles.timeLeft}>{t.timeLeft(progress.minutesLeft)}</AppText>
          </View>
          <BeemyMascot mood="researching" width={160} height={140} />
        </View>
      ) : null}
      {plan && progress ? (
        <View style={styles.bar} testID="step-bar">
          {plan.steps.map((step, i) => (
            i === progress.done ? (
              <Pulse key={step.id} style={[styles.barPart, styles.barCurrent]} testID="bar-current" />
            ) : (
              <View key={step.id} style={[styles.barPart, i < progress.done ? styles.barDone : styles.barRest]} testID={`bar-${i < progress.done ? 'done' : 'rest'}`} />
            )
          ))}
        </View>
      ) : null}
    </SafeAreaView>
  );

  let body;
  if (loadError && !plan) {
    body = <StateView state="error" message={loadError} actionLabel={t.retry} onAction={() => void load()} />;
  } else if (!plan) {
    body = <StateView state="loading" message={t.loading} />;
  } else {
    body = (
      <View style={[styles.content, !plan.now && styles.contentNoNow]}>
        {plan.now ? (
          <FadeIn>
          <Pressable
            onPress={() => onAgents(plan)}
            disabled={offline}
            accessibilityRole="button"
            accessibilityLabel={`${t.now}, ${plan.now.agentLabel}, ${plan.now.title}`}
            style={({ pressed }) => [styles.nowCard, pressed && styles.pressed]}
            testID="now-card"
          >
            <View style={styles.nowTop}>
              <View style={styles.nowPill}>
                <Feather name="refresh-cw" size={14} color={colors.info} />
                <AppText style={styles.nowPillText}>{t.now}</AppText>
              </View>
              <AppText muted style={styles.agentLabel}>
                {plan.now.agentLabel}
              </AppText>
            </View>
            <AppText style={styles.nowTitle}>{plan.now.title}</AppText>
            <View style={styles.chips}>
              {plan.now.prices.map((chip) => (
                <View key={chip.name} style={[styles.chip, chip.price === null && styles.chipLoading]} testID={`price-${chip.name}`}>
                  <AppText muted style={styles.chipName}>
                    {chip.name}
                  </AppText>
                  <AppText style={[styles.chipPrice, chip.price === null && styles.chipPriceLoading]}>
                    {chip.price === null ? '…' : formatMoney(chip.price)}
                  </AppText>
                </View>
              ))}
            </View>
          </Pressable>
          </FadeIn>
        ) : null}

        <SegmentedControl
          options={[
            { value: 'plan', label: t.plan },
            { value: 'chat', label: t.chatTab },
          ]}
          value={view}
          onChange={setView}
        />

        {view === 'chat' ? (
          <PlanChat plan={plan} texts={t} onApprove={onApprove} onOpenOption={onOpenOption ? (o) => onOpenOption(o.id) : undefined} disabled={offline} />
        ) : (
        <>
        {plan.found?.length ? <FoundOptions options={plan.found} map={plan.map} texts={t} onOpen={onOpenOption ? (o) => onOpenOption(o.id) : undefined} /> : null}
        {/* The "Plan" tab above names this timeline, as the "Plan" label did on frame 22. */}
        <View testID="timeline">
          {plan.steps.map((step, index) => {
            const last = index === plan.steps.length - 1;
            const tappable = !offline && ((step.status === 'waiting' && step.actionId) || (step.status === 'done' && step.logEntryId));
            const onPress = () => {
              if (step.status === 'waiting' && step.actionId) onApprove(step.actionId, step);
              else if (step.status === 'done' && step.logEntryId) onLogEntry(step.logEntryId, step);
            };
            return (
              <Pressable
                key={step.id}
                onPress={onPress}
                disabled={!tappable}
                accessibilityRole={tappable ? 'button' : 'text'}
                accessibilityLabel={`${step.title}${step.detail ? `, ${step.detail}` : ''}${step.status === 'waiting' ? `, ${t.approval}` : ''}`}
                style={styles.stepRow}
                testID={`step-${step.id}`}
              >
                <View style={styles.marker}>
                  {step.status === 'done' ? (
                    <View style={[styles.dot, styles.dotDone]}>
                      <Feather name="check" size={13} color={colors.surface} />
                    </View>
                  ) : step.status === 'running' ? (
                    <View style={[styles.dot, styles.dotRunning]}>
                      <Pulse style={styles.dotInner} />
                    </View>
                  ) : step.status === 'waiting' ? (
                    <View style={[styles.dot, styles.dotWaiting]}>
                      <Feather name="alert-circle" size={13} color={colors.amber} />
                    </View>
                  ) : step.status === 'blocked' ? (
                    <View style={[styles.dot, styles.dotBlocked]}>
                      <Feather name="x" size={13} color={colors.danger} />
                    </View>
                  ) : (
                    <View style={[styles.dot, styles.dotNext]} />
                  )}
                  {!last ? <View style={[styles.line, step.status === 'done' && styles.lineDone]} /> : null}
                </View>
                <View style={styles.stepTexts}>
                  <AppText style={[styles.stepTitle, step.status === 'running' && styles.stepTitleRunning, step.status === 'next' && styles.stepTitleNext]}>
                    {step.title}
                  </AppText>
                  {step.detail ? (
                    <AppText style={[styles.stepDetail, step.status === 'waiting' && styles.stepDetailWaiting]}>{step.detail}</AppText>
                  ) : null}
                </View>
                {step.status === 'waiting' ? (
                  <View style={styles.approvalPill}>
                    <AppText style={styles.approvalText}>{t.approval}</AppText>
                  </View>
                ) : null}
              </Pressable>
            );
          })}
        </View>
        </>
        )}
      </View>
    );
  }

  return (
    <Screen
      edges={['bottom']}
      contentStyle={styles.screenContent}
      footer={
        plan ? (
          <View style={styles.footer}>
            {onVoice ? (
              <RoundIconButton size={52} filled accessibilityLabel={t.mic} onPress={() => onVoice(plan)} disabled={offline} testID="mic">
                <Feather name="mic" size={22} color={colors.surface} />
              </RoundIconButton>
            ) : null}
            <Button label={t.changePlan} variant="secondary" onPress={() => onChangePlan(plan)} disabled={offline} style={styles.changeButton} />
            <Pressable
              onPress={() => onStop(plan)}
              disabled={offline}
              accessibilityRole="button"
              accessibilityLabel={t.stop}
              style={[styles.stopButton, offline && styles.disabled]}
              testID="stop"
            >
              <Feather name="square" size={24} color={colors.danger} />
            </Pressable>
          </View>
        ) : null
      }
    >
      {header}
      {body}
    </Screen>
  );
}

const styles = StyleSheet.create({
  screenContent: { paddingHorizontal: 0, paddingVertical: 0, gap: 0 },
  panel: { backgroundColor: colors.blue, borderBottomLeftRadius: 44, borderBottomRightRadius: 44, paddingHorizontal: spacing.lg, paddingTop: spacing.sm + 4, paddingBottom: spacing.xl + spacing.xl, overflow: 'hidden' },
  glow: { position: 'absolute', borderRadius: 999, backgroundColor: colors.surface, opacity: 0.12 },
  glowBig: { width: 280, height: 280, top: -50, left: 200 },
  glowSmall: { width: 220, height: 220, top: 70, left: 190, opacity: 0.08 },
  topRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm + 4, marginLeft: -spacing.xs },
  backButton: { width: 44, height: 44, borderRadius: 22, backgroundColor: 'rgba(255,255,255,0.18)', alignItems: 'center', justifyContent: 'center' },
  title: { flex: 1, fontFamily: fonts.bold, fontSize: 16, lineHeight: 22 },
  panelBody: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', marginTop: spacing.xs },
  counterBlock: { flex: 1, gap: spacing.xs },
  counterRow: { flexDirection: 'row', alignItems: 'flex-end', gap: spacing.xs },
  counterBig: { fontFamily: fonts.bold, fontSize: 104, lineHeight: 104, letterSpacing: -2.08 },
  counterSmall: { fontFamily: fonts.bold, fontSize: 40, lineHeight: 45, letterSpacing: -0.8, color: 'rgba(255,255,255,0.6)', marginBottom: spacing.sm },
  timeLeft: { fontFamily: fonts.semibold, fontSize: 14, lineHeight: 20, color: 'rgba(255,255,255,0.85)' },
  bar: { flexDirection: 'row', gap: 6, marginTop: spacing.md },
  barPart: { flex: 1, height: 8, borderRadius: 4 },
  barDone: { backgroundColor: colors.surface },
  barCurrent: { backgroundColor: 'rgba(255,255,255,0.45)' },
  barRest: { backgroundColor: 'rgba(255,255,255,0.25)' },
  content: { paddingHorizontal: spacing.md, marginTop: -spacing.xl - spacing.sm, gap: spacing.md },
  /** Without the Now card nothing overlaps the panel, so the timeline starts below it. */
  contentNoNow: { marginTop: spacing.lg },
  nowCard: { backgroundColor: colors.surface, borderRadius: 28, paddingHorizontal: 20, paddingVertical: 18, gap: 10, shadowColor: colors.nightSoft, shadowOpacity: 0.12, shadowRadius: 15, shadowOffset: { width: 0, height: 10 }, elevation: 4 },
  pressed: { opacity: 0.9 },
  nowTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  nowPill: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: colors.infoSoft, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 7 },
  nowPillText: { fontFamily: fonts.semibold, fontSize: 12, lineHeight: 17, color: colors.info },
  agentLabel: { fontFamily: fonts.semibold, fontSize: 12, lineHeight: 17 },
  nowTitle: { fontFamily: fonts.bold, fontSize: 21, lineHeight: 29, color: colors.ink },
  chips: { flexDirection: 'row', gap: spacing.sm },
  chip: { flex: 1, backgroundColor: colors.bg, borderRadius: 14, paddingHorizontal: 10, paddingVertical: 8 },
  chipLoading: { backgroundColor: colors.surface, borderWidth: 1, borderStyle: 'dashed', borderColor: colors.line },
  chipName: { fontFamily: fonts.medium, fontSize: 11, lineHeight: 15 },
  chipPrice: { fontFamily: fonts.bold, fontSize: 15, lineHeight: 21, color: colors.ink },
  chipPriceLoading: { color: colors.muted },
  stepRow: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm + 4, paddingTop: spacing.xs, minHeight: 44 },
  marker: { alignItems: 'center', gap: spacing.xs },
  dot: { width: 22, height: 22, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  dotDone: { backgroundColor: colors.nightSoft },
  dotRunning: { borderWidth: 2, borderColor: colors.blue },
  dotInner: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.blue },
  dotWaiting: { backgroundColor: colors.amberSoft },
  dotBlocked: { backgroundColor: colors.dangerSoft },
  dotNext: { backgroundColor: colors.surface, borderWidth: 2, borderColor: colors.line },
  line: { width: 2, height: 14, borderRadius: 1, backgroundColor: colors.line },
  lineDone: { backgroundColor: colors.nightSoft },
  stepTexts: { flex: 1, gap: 1 },
  stepTitle: { fontFamily: fonts.semibold, fontSize: 14, lineHeight: 20, color: colors.ink },
  stepTitleRunning: { fontFamily: fonts.bold },
  stepTitleNext: { color: colors.muted },
  stepDetail: { fontFamily: fonts.medium, fontSize: 12, lineHeight: 17, color: colors.muted },
  stepDetailWaiting: { color: colors.amber },
  approvalPill: { backgroundColor: colors.amberSoft, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4, marginTop: 2 },
  approvalText: { fontFamily: fonts.semibold, fontSize: 11, lineHeight: 15, color: colors.amber },
  footer: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  changeButton: { flex: 1, backgroundColor: colors.primarySoft, borderWidth: 0, borderRadius: 28, minHeight: 56 },
  stopButton: { width: 52, height: 52, borderRadius: 26, backgroundColor: colors.dangerSoft, alignItems: 'center', justifyContent: 'center' },
  disabled: { opacity: 0.5 },
});
