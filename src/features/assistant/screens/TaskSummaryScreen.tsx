/**
 * 21 · BM-020 · Task summary · Berfin  —  route /task/[id]/summary
 *
 * Beemy shows what it understood in six rows (Goal, When, Who, Budget, Must
 * have, Avoid). A row is edited by tap (sheet) or by voice (mic → 18). A
 * missing required row is amber with its question and "Looks good, start"
 * stays disabled. Start opens 35 Authority setup when the task has no rule
 * yet, otherwise 22 Live plan. Back returns to 18 with the transcript kept.
 */

import { Feather } from '@expo/vector-icons';
import { StatusBar } from 'expo-status-bar';
import { useI18n } from '@/i18n';
import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { AppText, Button, Screen, StateView } from '@/components';
import { isServiceError } from '@/services';
import { colors, fonts, spacing } from '@/theme';
import type { Id } from '@/types/common';
import { readRule } from '../../authority/data/authority.mock';
import { DEFAULT_LIMIT } from '../../authority/lib/authority';
import { formatLimit } from '../../authority/lib/format';
import { ColourPanel } from '../components/ColourPanel';
import { EditSheet } from '../components/EditSheet';
import { RoundIconButton } from '../components/RoundIconButton';
import { SummaryRow } from '../components/SummaryRow';
import { getTask, missingFields, startTask, updateDefinition } from '../data/task.mock';
import { taskSummaryTexts, type TaskSummaryTexts } from '../data/taskSummary.texts';
import type { TaskDefinition, TaskField } from '../types';

/** Where "Looks good, start" goes: 35 when no rule is saved for the task yet, else 22. */
export type StartTarget = 'authority' | 'plan';

export type TaskSummaryScreenProps = {
  taskId: Id;
  onStart: (target: StartTarget, task: TaskDefinition) => void;
  /** Mic → 18 Voice assistant in correction mode. */
  onCorrectByVoice: (task: TaskDefinition) => void;
  /** Back → 18 Voice assistant, transcript kept. */
  onBack: () => void;
};

const rowsFor = (t: TaskSummaryTexts): Array<{ field: TaskField; label: string; question?: string; list?: boolean; numeric?: boolean }> => [
  { field: 'goal', label: t.goal, question: t.missingGoal },
  { field: 'when', label: t.when, question: t.missingWhen },
  { field: 'who', label: t.who },
  { field: 'budget', label: t.budget, question: t.missingBudget },
  { field: 'mustHave', label: t.mustHave, list: true },
  { field: 'avoid', label: t.avoid, list: true },
];

const rowValue = (task: TaskDefinition, field: TaskField): string | null => {
  const value = task[field];
  if (Array.isArray(value)) return value.length ? value.join(', ') : null;
  return value;
};

export function TaskSummaryScreen({ taskId, onStart, onCorrectByVoice, onBack }: TaskSummaryScreenProps) {
  const { t: tr } = useI18n();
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
      const { data } = await getTask(taskId);
      setTask(data);
    } catch (e) {
      setLoadError(isServiceError(e) ? e.message : t.loadError);
    }
  }, [taskId]);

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
      onStart(readRule(task.id) ? 'plan' : 'authority', data);
    } catch (e) {
      setActionError(isServiceError(e) ? e.message : t.actionFailed);
    } finally {
      setStarting(false);
    }
  }, [task, onStart]);

  const limit = readRule(taskId)?.limitPerAction ?? DEFAULT_LIMIT;
  const missing = task ? missingFields(task) : [];
  const editingRow = ROWS.find((r) => r.field === editing);

  let body;
  if (loadError) {
    body = <StateView state="error" message={loadError} actionLabel={t.retry} onAction={() => void load()} />;
  } else if (!task) {
    body = <StateView state="loading" message={t.loading} />;
  } else {
    body = (
      <View style={styles.content}>
        <View style={styles.card} testID="summary-card">
          {ROWS.map((row) => (
            <SummaryRow
              key={row.field}
              label={row.label}
              value={rowValue(task, row.field)}
              missingQuestion={row.question}
              edited={task.edited.includes(row.field)}
              editedLabel={t.edited}
              editHint={t.edit}
              onPress={() => setEditing(row.field)}
            />
          ))}
        </View>
        <View style={styles.note} accessibilityRole="text">
          <Feather name="shield" size={20} color={colors.primary} />
          <AppText style={styles.noteText}>{t.permissionNote(formatLimit(limit))}</AppText>
        </View>
        <AppText style={styles.hint}>{t.hint}</AppText>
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
      edges={['bottom']}
      contentStyle={styles.screenContent}
      header={
        <>
          <StatusBar style="dark" />
          <ColourPanel background={colors.cream} title={t.title} heading={t.heading} mood="thinking" backLabel={t.back} onBack={onBack} />
        </>
      }
      footer={
        task ? (
          <View style={styles.footer}>
            <RoundIconButton size={52} filled accessibilityLabel={t.mic} onPress={() => onCorrectByVoice(task)} testID="mic">
              <Feather name="mic" size={22} color={colors.surface} />
            </RoundIconButton>
            <Button
              label={t.start}
              onPress={() => void start()}
              disabled={missing.length > 0}
              loading={starting}
              style={styles.startButton}
            />
          </View>
        ) : null
      }
    >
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

const styles = StyleSheet.create({
  screenContent: { paddingHorizontal: 0, paddingVertical: 0, gap: 0 },
  content: { paddingHorizontal: spacing.md, marginTop: -spacing.lg - spacing.sm, gap: spacing.sm + 4 },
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
  note: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm + 4,
    backgroundColor: colors.primarySoft,
    borderRadius: 22,
    paddingHorizontal: spacing.md,
    paddingVertical: 14,
  },
  noteText: { flex: 1, fontFamily: fonts.semibold, fontSize: 13, lineHeight: 18, color: colors.ink },
  hint: { fontFamily: fonts.medium, fontSize: 13, lineHeight: 18, color: colors.muted, textAlign: 'center' },
  error: { textAlign: 'center' },
  footer: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  startButton: { flex: 1, backgroundColor: colors.nightSoft, borderRadius: 28, minHeight: 56 },
});
