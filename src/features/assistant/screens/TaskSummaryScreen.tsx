/**
 * 21 · BM-020 · Task summary · Berfin  —  route /task/[id]/summary
 *
 * 22 Dec, new design (Ezgi: "o ekranları tamamen değiştirmeli, yeni tasarıma uyarlamalıyız"; Hakan
 * Hoca: "çok yazı"). The job sits in the coloured card of the helper Beemy that takes it, like on
 * Tasks: its face, the goal in big words, then one small chip per fact (when, who, budget, must have,
 * avoid) and a shield chip for what Beemy may do alone. No labels, no hint lines. A chip is edited by
 * tap (sheet) or by voice (mic → 18). A missing when or budget is a white "?" chip; Beemy can still
 * start, only a missing goal holds it. Start goes straight to 22 Live plan: the permissions step (35)
 * opens only from the shield chip. Back returns to 18 with the transcript kept.
 */

import { Feather, Ionicons } from '@expo/vector-icons';
import { StatusBar } from 'expo-status-bar';
import { useI18n } from '@/i18n';
import { useCallback, useEffect, useState, type ComponentProps } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { AppText, Screen, StateView } from '@/components';
import { isServiceError } from '@/services';
import { colors } from '@/theme';
import type { Id } from '@/types/common';
import { readRule } from '../../authority/data/authority.mock';
import { DEFAULT_LIMIT } from '../../authority/lib/authority';
import { formatLimit } from '../../authority/lib/format';
import { EditSheet } from '../components/EditSheet';
import { RoundIconButton } from '../components/RoundIconButton';
import { cardSt, HelperCard, MainPill, PAGE, TopBar, Tx } from '../../proactive/components/HelperCard';
import { MINI } from '../../proactive/components/minis';
import { guessHelper, HELPERS } from '../../proactive/data/brief';
import { getTask, missingFields, startTask, updateDefinition } from '../data/task.mock';
import { taskSummaryTexts, type TaskSummaryTexts } from '../data/taskSummary.texts';
import type { TaskDefinition, TaskField } from '../types';

/** Where "Looks good, start" goes. Since 22 Dec always 22 Live plan; 35 opens from the shield tile. */
export type StartTarget = 'authority' | 'plan';

export type TaskSummaryScreenProps = {
  taskId: Id;
  onStart: (target: StartTarget, task: TaskDefinition) => void;
  /** Mic → 18 Voice assistant in correction mode. */
  onCorrectByVoice: (task: TaskDefinition) => void;
  /** Back → 18 Voice assistant, transcript kept. */
  onBack: () => void;
  /** Shield tile → 35 Authority setup, to change what Beemy may do alone. */
  onEditPermissions?: (task: TaskDefinition) => void;
  /** "Save" when opened with Edit from the done screen; "Looks good, start" otherwise. */
  startLabel?: string;
};

type FeatherName = ComponentProps<typeof Feather>['name'];
type Row = { field: TaskField; label: string; question?: string; list?: boolean; icon: keyof typeof Ionicons.glyphMap };

const rowsFor = (t: TaskSummaryTexts): Row[] => [
  { field: 'goal', label: t.goal, question: t.missingGoal, icon: 'flag' },
  { field: 'when', label: t.when, question: t.missingWhen, icon: 'calendar' },
  { field: 'who', label: t.who, icon: 'people' },
  { field: 'budget', label: t.budget, question: t.missingBudget, icon: 'wallet' },
  { field: 'mustHave', label: t.mustHave, list: true, icon: 'checkmark-circle' },
  { field: 'avoid', label: t.avoid, list: true, icon: 'ban' },
];

/** A picture for the goal, from its words (TR and EN), like the icon tiles on the option cards. */
export function goalIcon(goal: string | null): FeatherName {
  const g = (goal ?? '').toLocaleLowerCase('tr');
  if (/\b(ev|daire|kiral|flat|apartment|house|home|rent)/.test(g)) return 'home';
  if (/(otel|hotel|tatil|holiday|weekend|hafta sonu|trip|gezi|uçak|flight|bilet|ticket|seyahat|travel|otobüs|bus)/.test(g)) return 'map';
  if (/(masa|restoran|restaurant|yemek|dinner|lunch|kahve|coffee|table)/.test(g)) return 'coffee';
  if (/(cv|staj|intern|iş başvur|job|ön yazı|cover letter|başvuru)/.test(g)) return 'briefcase';
  if (/(hediye|gift|doğum günü|birthday)/.test(g)) return 'gift';
  if (/(satın al|\bbuy\b|\border\b|sipariş|kargo|parcel|alışveriş|shopping)/.test(g)) return 'shopping-bag';
  if (/(toplantı|meeting|randevu|appointment|takvim|calendar)/.test(g)) return 'calendar';
  return 'star';
}

const rowValue = (task: TaskDefinition, field: TaskField): string | null => {
  const value = task[field];
  if (Array.isArray(value)) return value.length ? value.join(', ') : null;
  return value;
};

export function TaskSummaryScreen({ taskId, onStart, onCorrectByVoice, onBack, onEditPermissions, startLabel }: TaskSummaryScreenProps) {
  const { t: tr, lang } = useI18n();
  const t = taskSummaryTexts(tr);
  const ROWS = rowsFor(t);
  const [task, setTask] = useState<TaskDefinition | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [editing, setEditing] = useState<TaskField | null>(null);
  const [starting, setStarting] = useState(false);

  const load = useCallback(async () => {
    setLoadError(null);
    setTask(null);
    try {
      const { data } = await getTask(taskId, lang);
      setTask(data);
    } catch (e) {
      setLoadError(isServiceError(e) ? e.message : t.loadError);
    }
  }, [taskId, lang]);

  useEffect(() => {
    void load();
  }, [load]);

  const saveEdit = useCallback(
    async (field: TaskField, text: string) => {
      if (!task) return;
      setEditing(null);
      setActionError(null);
      const row = ROWS.find((r) => r.field === field);
      const value = row?.list
        ? text.split(',').map((s) => s.trim()).filter(Boolean)
        : text || null;
      try {
        const { data } = await updateDefinition(task.id, { [field]: value });
        setTask(data);
      } catch (e) {
        setActionError(isServiceError(e) ? e.message : t.actionFailed);
      }
    },
    [task],
  );

  const start = useCallback(async () => {
    if (!task) return;
    setStarting(true);
    setActionError(null);
    try {
      const { data } = await startTask(task.id);
      onStart('plan', data);
    } catch (e) {
      setActionError(isServiceError(e) ? e.message : t.actionFailed);
    } finally {
      setStarting(false);
    }
  }, [task, onStart]);

  const limit = readRule(taskId)?.limitPerAction ?? DEFAULT_LIMIT;
  const missing = task ? missingFields(task).filter((field) => field === 'goal') : [];
  const editingRow = ROWS.find((r) => r.field === editing);
  const helper = HELPERS[guessHelper(task?.transcript || task?.goal || '')];
  const ink = MINI[helper.color].ink;
  const helperName = lang === 'tr' ? helper.name.tr : helper.name.en;

  let body;
  if (loadError) {
    body = <StateView state="error" message={loadError} actionLabel={t.retry} onAction={() => void load()} />;
  } else if (!task) {
    body = <StateView state="loading" message={t.loading} />;
  } else {
    const goalRow = ROWS[0];
    body = (
      <View style={styles.content}>
        <HelperCard color={helper.color} name={helperName} line={t.heading} testID="summary-card">
          <Pressable
            onPress={() => setEditing('goal')}
            accessibilityRole="button"
            accessibilityLabel={`${goalRow.label}, ${task.goal ?? goalRow.question}`}
            accessibilityHint={t.edit}
            style={({ pressed }) => [styles.goal, pressed && styles.pressed]}
            testID={`row-${goalRow.label}`}
          >
            <View style={styles.goalIcon}>
              <Feather name={goalIcon(task.goal)} size={22} color={ink} />
            </View>
            <Tx f="display" size={26} lh={1.15} style={{ flex: 1 }} lines={3}>
              {task.goal ?? goalRow.question}
            </Tx>
            {task.edited.includes('goal') ? <EditedMark label={t.edited} /> : null}
          </Pressable>
          <View style={styles.chips}>
            {ROWS.slice(1).map((row) => {
              const value = rowValue(task, row.field);
              const asks = !value && !!row.question;
              const empty = !value && !row.question;
              return (
                <Pressable
                  key={row.field}
                  onPress={() => setEditing(row.field)}
                  accessibilityRole="button"
                  accessibilityLabel={`${row.label}, ${value ?? row.question ?? t.add}`}
                  accessibilityHint={t.edit}
                  style={({ pressed }) => [styles.chip, asks ? styles.askChip : empty ? styles.emptyChip : cardSt.glass, pressed && styles.pressed]}
                  testID={`row-${row.label}`}
                >
                  <Ionicons name={asks ? 'help-circle' : empty ? 'add' : row.icon} size={16} color={asks ? ink : '#FFFFFF'} />
                  <Tx f={empty ? 'medium' : 'bold'} size={14} color={asks ? ink : empty ? '#FFFFFFCC' : '#FFFFFF'} lines={2} style={styles.chipText}>
                    {value ?? (asks ? row.question : row.label)}
                  </Tx>
                  {task.edited.includes(row.field) ? <EditedMark label={t.edited} /> : null}
                </Pressable>
              );
            })}
          </View>
          <Pressable
            onPress={() => onEditPermissions?.(task)}
            accessibilityRole="button"
            accessibilityLabel={`${t.permission}, ${t.permissionValue(formatLimit(limit))}`}
            accessibilityHint={t.permissionHint}
            style={({ pressed }) => [styles.shield, cardSt.glass, pressed && styles.pressed]}
            testID="permission-tile"
          >
            <Ionicons name="shield-checkmark" size={18} color="#FFFFFF" />
            <Tx f="semibold" size={14} style={{ flex: 1 }}>
              {t.permission} · {t.permissionValue(formatLimit(limit))}
            </Tx>
            <Ionicons name="chevron-forward" size={16} color="#FFFFFFB3" />
          </Pressable>
        </HelperCard>
        {actionError ? (
          <AppText color={colors.danger} style={styles.error} accessibilityLiveRegion="polite">
            {actionError}
          </AppText>
        ) : null}
      </View>
    );
  }

  return (
    <Screen
      edges={['top', 'bottom']}
      contentStyle={styles.screenContent}
      footer={
        task ? (
          <View style={styles.footer}>
            <RoundIconButton size={52} filled accessibilityLabel={t.mic} onPress={() => onCorrectByVoice(task)} testID="mic">
              <Feather name="mic" size={22} color={colors.surface} />
            </RoundIconButton>
            <MainPill label={startLabel ?? t.start} onPress={() => void start()} disabled={missing.length > 0} busy={starting} />
          </View>
        ) : null
      }
    >
      <StatusBar style="dark" />
      <TopBar title={t.title} backLabel={t.back} onBack={onBack} />
      {body}
      {editingRow && task ? (
        <EditSheet
          visible
          label={editingRow.label}
          value={rowValue(task, editingRow.field) ?? ''}
          hint={editingRow.list ? t.listHint : undefined}
          saveLabel={t.save}
          cancelLabel={t.cancel}
          onSave={(text) => void saveEdit(editingRow.field, text)}
          onCancel={() => setEditing(null)}
        />
      ) : null}
    </Screen>
  );
}

function EditedMark({ label }: { label: string }) {
  return (
    <View accessible accessibilityLabel={label} style={styles.edited}>
      <Ionicons name="checkmark" size={12} color={PAGE.night} />
    </View>
  );
}

const styles = StyleSheet.create({
  screenContent: { paddingHorizontal: 0, paddingVertical: 0, gap: 0 },
  content: { paddingHorizontal: 14, gap: 12 },
  pressed: { opacity: 0.8 },
  goal: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  goalIcon: { width: 48, height: 48, borderRadius: 16, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 9, borderRadius: 18, maxWidth: '100%' },
  chipText: { flexShrink: 1 },
  askChip: { backgroundColor: '#FFFFFF' },
  emptyChip: { borderWidth: 1.5, borderColor: '#FFFFFF66', borderStyle: 'dashed' },
  shield: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, paddingVertical: 12 },
  edited: { width: 18, height: 18, borderRadius: 9, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center' },
  error: { textAlign: 'center' },
  footer: { flexDirection: 'row', alignItems: 'center', gap: 10 },
});
