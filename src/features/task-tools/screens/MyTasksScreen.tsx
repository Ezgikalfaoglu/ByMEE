/**
 * 20 · My tasks (BM-028, Eda). Figma frame: 20 · BM-028 · My tasks · Eda. Route: /tasks (Tasks tab).
 *
 * Must have (src/features/task-tools/README.md):
 * - Header "2 need you, 3 running", mascot in its original colour, "+" starts a new task (→ 18)
 * - Tabs Needs you / Running / Done with counts
 * - Needs you cards with the action (Approve → 36, Answer → 39) and the amount; approvals in amber
 * - Running cards with a step bar (step x of y) → 22
 * - Tab bar with Tasks active
 * Loading, empty and error states; every text comes from en.json / tr.json.
 */

import Ionicons from '@expo/vector-icons/Ionicons';
import { useFocusEffect, useRouter, type Href } from 'expo-router';
import { setStatusBarStyle } from 'expo-status-bar';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppText, StateView } from '@/components';
import { useI18n } from '@/i18n';
import { isServiceError } from '@/services';
import { colors, fonts, spacing, touchTarget } from '@/theme';
import { formatMoney } from '@/utils/formatMoney';
import { GroupTabs } from '../components/GroupTabs';
import { StepBar } from '../components/StepBar';
import { TaskCard } from '../components/TaskCard';
import { WelcomeMascot } from '../components/WelcomeMascot';
import { listMyTasks } from '../data/myTasks.mock';
import { GROUPS, countByGroup, initialGroup, summaryKey, taskHref, tasksInGroup, timeAgo } from '../lib/myTasks';
import type { MyTask, MyTaskGroup } from '../types';

type Load = { state: 'loading' } | { state: 'error'; message: string } | { state: 'ready'; tasks: MyTask[] };

export function MyTasksScreen() {
  const { t, lang } = useI18n();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [load, setLoad] = useState<Load>({ state: 'loading' });
  const [group, setGroup] = useState<MyTaskGroup | null>(null);

  const fetchTasks = useCallback(async () => {
    setLoad({ state: 'loading' });
    try {
      const { data } = await listMyTasks();
      setLoad({ state: 'ready', tasks: data });
    } catch (error) {
      setLoad({ state: 'error', message: isServiceError(error) ? error.message : t('myTasks.error') });
    }
  }, [t]);

  useEffect(() => {
    fetchTasks();
  }, [fetchTasks]);

  // Light status bar on the dark header; back to dark when another tab opens.
  // The tab stays mounted: read the list again whenever it comes back into view (after 36 / 39).
  const firstFocus = useRef(true);
  useFocusEffect(
    useCallback(() => {
      if (firstFocus.current) firstFocus.current = false;
      else void fetchTasks();
    }, [fetchTasks]),
  );

  useFocusEffect(
    useCallback(() => {
      setStatusBarStyle('light');
      return () => setStatusBarStyle('dark');
    }, []),
  );

  const tasks = load.state === 'ready' ? load.tasks : [];
  const counts = useMemo(() => countByGroup(tasks), [tasks]);
  const active = group ?? initialGroup(counts);
  const visible = useMemo(() => tasksInGroup(tasks, active), [tasks, active]);

  const open = (href: string) => router.push(href as Href);

  const renderCard = (task: MyTask) => {
    const title = task.title[lang];
    const detail = task.detail[lang];
    const time = timeAgo(task.updatedAt);
    const timeText = t(time.key, time.n !== undefined ? { n: time.n } : undefined);
    const hasSteps = task.step !== undefined && task.totalSteps !== undefined;
    const stepText = hasSteps ? t('myTasks.step', { step: task.step!, total: task.totalSteps! }) : '';
    const actionText = task.action ? t(`myTasks.action.${task.action}`) : undefined;
    const amount = task.amount !== undefined ? formatMoney(task.amount) : undefined;

    return (
      <TaskCard
        key={task.id}
        title={title}
        detail={detail}
        pill={actionText && task.action ? { label: actionText, tone: task.action } : undefined}
        meta={task.action === 'approve' || !hasSteps ? timeText : stepText}
        amount={amount}
        highlighted={task.action === 'approve'}
        footer={
          hasSteps && task.group !== 'done' ? (
            <StepBar step={task.step!} total={task.totalSteps!} label={stepText} />
          ) : null
        }
        onPress={() => open(taskHref(task))}
        accessibilityLabel={[actionText, title, detail, amount, hasSteps ? stepText : timeText]
          .filter(Boolean)
          .join(', ')}
      />
    );
  };

  return (
    <View style={styles.screen}>
      <ScrollView contentContainerStyle={styles.scroll}>
        <View style={[styles.panel, { paddingTop: insets.top + spacing.sm }]}>
          <Glow size={320} style={{ right: -110, top: -60 }} />
          <Glow size={220} style={{ left: -130, top: 40 }} />

          <View style={styles.panelTop}>
            <AppText variant="bodyStrong" color={colors.textSoft} accessibilityRole="header">
              {t('myTasks.title')}
            </AppText>
            <Pressable
              onPress={() => open('/voice')}
              accessibilityRole="button"
              accessibilityLabel={t('myTasks.newTask')}
              style={({ pressed }) => [styles.plus, pressed && styles.pressed]}
              hitSlop={8}
            >
              <Ionicons name="add" size={26} color={colors.onPrimary} />
            </Pressable>
          </View>

          <View style={styles.panelBody}>
            <AppText style={styles.summary} color={colors.onPrimary} accessibilityLiveRegion="polite">
              {load.state === 'ready'
                ? t(summaryKey(counts), { needs: counts.needs_you, running: counts.running })
                : ' '}
            </AppText>
            <View style={styles.mascot}>
              <WelcomeMascot />
            </View>
          </View>
        </View>

        <View style={styles.content}>
          {load.state === 'loading' ? (
            <StateView state="loading" message={t('myTasks.loading')} />
          ) : load.state === 'error' ? (
            <StateView state="error" message={load.message} actionLabel={t('myTasks.retry')} onAction={fetchTasks} />
          ) : (
            <>
              <GroupTabs
                tabs={GROUPS.map((key) => ({ key, label: t(`myTasks.tabs.${key}`, { n: counts[key] }) }))}
                active={active}
                onChange={setGroup}
              />
              {visible.length === 0 ? (
                <StateView state="empty" message={t(`myTasks.empty.${active}`)} />
              ) : (
                visible.map(renderCard)
              )}
            </>
          )}
        </View>
      </ScrollView>
    </View>
  );
}

/** Soft light spot on the indigo panel ("Işık" in Figma): rings that fade towards the edge. */
function Glow({ size, style }: { size: number; style: { left?: number; right?: number; top: number } }) {
  return (
    <View pointerEvents="none" style={[styles.glowBox, { width: size, height: size }, style]}>
      {[1, 0.8, 0.6, 0.4].map((scale) => (
        <View
          key={scale}
          style={[
            styles.glowRing,
            { width: size * scale, height: size * scale, borderRadius: (size * scale) / 2 },
          ]}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  scroll: { paddingBottom: spacing.xl },
  panel: {
    backgroundColor: colors.nightSoft,
    borderBottomLeftRadius: 36,
    borderBottomRightRadius: 36,
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.lg,
    overflow: 'hidden',
    minHeight: 270,
  },
  glowBox: { position: 'absolute', alignItems: 'center', justifyContent: 'center' },
  glowRing: { position: 'absolute', backgroundColor: colors.violet, opacity: 0.07 },
  panelTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: touchTarget },
  plus: {
    width: touchTarget,
    height: touchTarget,
    borderRadius: touchTarget / 2,
    backgroundColor: 'rgba(255,255,255,0.16)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: { opacity: 0.8 },
  panelBody: { flexDirection: 'row', alignItems: 'flex-end', marginTop: spacing.xs },
  summary: { flex: 1, fontFamily: fonts.bold, fontSize: 30, lineHeight: 36, paddingBottom: spacing.xl },
  mascot: { marginRight: -spacing.sm },
  content: { paddingHorizontal: spacing.md, paddingTop: spacing.lg, gap: spacing.md },
});
