/**
 * 35 · BM-013 · Authority setup · Berfin  —  route /task/[id]/authority
 *
 * The user sets how much Beemy may do on its own for this task: a spending
 * limit per action, three permission switches and how long the rule is valid.
 * 22 Dec, new design (Ezgi: "o ekranları tamamen değiştirmeli"): all of it sits in the helper's
 * coloured card, like on Tasks: the limit in big numbers with − and + and a bar, three switches as
 * see-through rows with an icon, how long as three pills. No hint lines under the switches.
 * It opens from the shield chip on 21; "Save permissions" stores the AuthorityRule and goes back.
 */

import { StatusBar } from 'expo-status-bar';
import { useI18n } from '@/i18n';
import { useCallback, useEffect, useState } from 'react';
import { Ionicons } from '@expo/vector-icons';
import { Pressable, StyleSheet, Switch, View } from 'react-native';
import { AppText, Screen, StateView } from '@/components';
import { isServiceError } from '@/services';
import { colors } from '@/theme';
import type { Id } from '@/types/common';
import { cardSt, HelperCard, MainPill, TopBar, Tx } from '../../proactive/components/HelperCard';
import { MINI } from '../../proactive/components/minis';
import { guessHelper, HELPERS } from '../../proactive/data/brief';
import { getAuthoritySetup, saveRule } from '../data/authority.mock';
import { authorityTexts } from '../data/authority.texts';
import {
  LIMIT_MAX,
  LIMIT_MIN,
  LIMIT_STEP,
  asksBeforeEveryAction,
  createDefaultRule,
  setLimit,
  setSwitch,
  setValidFor,
} from '../lib/authority';
import { formatLimit, formatLiraSpoken } from '../lib/format';
import type { AuthorityRule, AuthorityTask, ValidFor } from '../types';

export type AuthorityScreenProps = {
  taskId: Id;
  /** Called after the rule is stored with the task. The route opens 22 Live plan. */
  onSaved: (rule: AuthorityRule) => void;
  /** Back arrow → 21 Task summary. */
  onBack: () => void;
};

type LoadState = { status: 'loading' } | { status: 'error'; message: string } | { status: 'ready' };

export function AuthorityScreen({ taskId, onSaved, onBack }: AuthorityScreenProps) {
  const { t: tr, lang } = useI18n();
  const t = authorityTexts(tr);
  const validForOptions: { value: ValidFor; label: string }[] = [
    { value: 'task', label: t.thisTask },
    { value: '7d', label: t.sevenDays },
    { value: 'always', label: t.always },
  ];
  const [load, setLoad] = useState<LoadState>({ status: 'loading' });
  const [task, setTask] = useState<AuthorityTask | null>(null);
  const [rule, setRule] = useState<AuthorityRule | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  const loadSetup = useCallback(async () => {
    setLoad({ status: 'loading' });
    try {
      const { data } = await getAuthoritySetup(taskId, lang);
      setTask(data.task);
      setRule(data.rule ?? createDefaultRule(data.task));
      setLoad({ status: 'ready' });
    } catch (error) {
      setLoad({ status: 'error', message: isServiceError(error) ? error.message : t.loadError });
    }
  }, [taskId, lang]);

  useEffect(() => {
    void loadSetup();
  }, [loadSetup]);

  const update = (change: (current: AuthorityRule) => AuthorityRule) =>
    setRule((current) => (current ? change(current) : current));

  const save = async () => {
    if (!rule || !task || saving) return;
    setSaving(true);
    setSaveError(null);
    try {
      const { data } = await saveRule(rule, task.title);
      onSaved(data);
    } catch (error) {
      setSaveError(isServiceError(error) ? error.message : t.actionFailed);
    } finally {
      setSaving(false);
    }
  };

  if (load.status !== 'ready' || !rule || !task) {
    return (
      <Screen scroll={false}>
        {load.status === 'error' ? (
          <StateView state="error" message={load.message} actionLabel={t.retry} onAction={loadSetup} />
        ) : (
          <StateView state="loading" message={t.loading} />
        )}
      </Screen>
    );
  }

  const helper = HELPERS[guessHelper(task.title)];
  const ink = MINI[helper.color].ink;
  const share = rule.limitPerAction / (LIMIT_MAX - LIMIT_MIN);
  const step = (by: number) => update((current) => setLimit(current, Math.min(LIMIT_MAX, Math.max(LIMIT_MIN, current.limitPerAction + by))));
  const switches: { key: 'autoBook' | 'shareContact' | 'payWithSavedCard'; title: string; icon: keyof typeof Ionicons.glyphMap }[] = [
    { key: 'autoBook', title: t.autoBook, icon: 'flash' },
    { key: 'shareContact', title: t.shareContact, icon: 'call' },
    { key: 'payWithSavedCard', title: t.payWithSavedCard, icon: 'card' },
  ];

  return (
    <Screen
      edges={['top', 'bottom']}
      contentStyle={styles.content}
      footer={
        <View style={styles.footer}>
          {saveError ? (
            <AppText variant="caption" color={colors.danger} center accessibilityLiveRegion="polite">
              {saveError}
            </AppText>
          ) : null}
          <View style={{ flexDirection: 'row' }}>
            <MainPill label={t.save} onPress={() => void save()} busy={saving} />
          </View>
        </View>
      }
    >
      <StatusBar style="dark" />
      <TopBar title={task.title} backLabel={t.back} onBack={onBack} />
      <View style={styles.body}>
        <HelperCard color={helper.color} name={t.heading}>
          <View style={styles.limit}>
            <Tx f="medium" size={13} color="#FFFFFFD9">{t.limitLabel}</Tx>
            <Tx f="display" size={46} lh={1.1} style={{ letterSpacing: -0.5 }}>
              {formatLimit(rule.limitPerAction)}
            </Tx>
            <View
              accessible
              accessibilityRole="adjustable"
              accessibilityLabel={t.drag}
              accessibilityValue={{ min: LIMIT_MIN, max: LIMIT_MAX, now: rule.limitPerAction, text: formatLiraSpoken(rule.limitPerAction) }}
              accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
              onAccessibilityAction={(e) => step(e.nativeEvent.actionName === 'increment' ? LIMIT_STEP : -LIMIT_STEP)}
              style={styles.stepper}
            >
              <Round icon="remove" label="−" color={ink} onPress={() => step(-LIMIT_STEP)} />
              <View style={styles.track}>
                <View style={[styles.fill, { width: `${Math.round(share * 100)}%` }]} />
              </View>
              <Round icon="add" label="+" color={ink} onPress={() => step(LIMIT_STEP)} />
            </View>
            <View style={styles.ends}>
              <Tx f="medium" size={12} color="#FFFFFFB3">{formatLimit(LIMIT_MIN)}</Tx>
              <Tx f="medium" size={12} color="#FFFFFFB3">{formatLimit(LIMIT_MAX)}</Tx>
            </View>
            {asksBeforeEveryAction(rule) ? (
              <Tx f="semibold" size={13}>
                {t.limitZeroNote}
              </Tx>
            ) : null}
          </View>
          <View style={styles.rows}>
            {switches.map((sw) => (
              <View key={sw.key} style={[styles.row, cardSt.glass]}>
                <Ionicons name={sw.icon} size={18} color="#FFFFFF" />
                <Tx f="semibold" size={14} style={{ flex: 1 }}>{sw.title}</Tx>
                <Switch
                  accessibilityLabel={sw.title}
                  value={rule[sw.key]}
                  onValueChange={(value) => update((current) => setSwitch(current, sw.key, value))}
                  trackColor={{ false: '#FFFFFF40', true: '#FFFFFF' }}
                  thumbColor={rule[sw.key] ? MINI[helper.color].main : '#FFFFFF'}
                  ios_backgroundColor="#FFFFFF40"
                  {...({ activeThumbColor: MINI[helper.color].main, activeTrackColor: '#FFFFFF' } as object)}
                />
              </View>
            ))}
          </View>
          <View style={styles.valid}>
            <Tx f="medium" size={13} color="#FFFFFFD9">{t.validFor}</Tx>
            <View accessibilityRole="radiogroup" style={styles.pills}>
              {validForOptions.map((o) => {
                const on = rule.validFor === o.value;
                return (
                  <Pressable
                    key={o.value}
                    accessibilityRole="radio"
                    accessibilityLabel={o.label}
                    accessibilityState={{ checked: on }}
                    onPress={() => update((current) => setValidFor(current, o.value, task))}
                    style={[styles.pill, on ? { backgroundColor: '#FFFFFF' } : cardSt.glass]}
                  >
                    <Tx f="bold" size={13} color={on ? ink : '#FFFFFF'}>{o.label}</Tx>
                  </Pressable>
                );
              })}
            </View>
          </View>
        </HelperCard>
      </View>
    </Screen>
  );
}

function Round({ icon, label, color, onPress }: { icon: keyof typeof Ionicons.glyphMap; label: string; color: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} hitSlop={6} onPress={onPress} style={({ pressed }) => [styles.round, pressed && { transform: [{ scale: 0.92 }] }]}>
      <Ionicons name={icon} size={20} color={color} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: 0, paddingVertical: 0, gap: 0 },
  body: { paddingHorizontal: 14 },
  limit: { gap: 6 },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 4 },
  track: { flex: 1, height: 8, borderRadius: 4, backgroundColor: '#FFFFFF40', overflow: 'hidden' },
  fill: { height: 8, borderRadius: 4, backgroundColor: '#FFFFFF' },
  ends: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 52 },
  round: { width: 40, height: 40, borderRadius: 20, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center' },
  rows: { gap: 8 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, paddingVertical: 10 },
  valid: { gap: 8 },
  pills: { flexDirection: 'row', gap: 8 },
  pill: { flex: 1, alignItems: 'center', paddingVertical: 10, borderRadius: 18 },
  footer: { gap: 8 },
});
