/**
 * 23 · BM-035 · Agents · Berfin  —  route /agents
 *
 * Indigo header with "Agents", "4 agents on your Antalya trip" and the
 * mascot in Researching mood colour; 2×2 agent cards whose colour follows the
 * status (Done mint, Working sky, Needs you amber, Blocked pink); the
 * "What each agent may do" card with limits from the task's AuthorityRule.
 * Tap an agent → 45 Activity log filtered by that agent. Back → 22.
 */

import { Feather } from '@expo/vector-icons';
import { StatusBar } from 'expo-status-bar';
import { useI18n } from '@/i18n';
import { useCallback, useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { AppText, Screen, StateView } from '@/components';
import type { AgentName } from '@/execution/types';
import { isServiceError } from '@/services';
import { colors, fonts, spacing } from '@/theme';
import type { Id } from '@/types/common';
import { IndigoPanel } from '../../authority/components/IndigoPanel';
import { KeyValueRow } from '../../authority/components/KeyValueRow';
import { formatLimit } from '../../authority/lib/format';
import { agentsTexts, type AgentsTexts } from '../data/agents.texts';
import { getAgents, type Agent, type AgentLimits, type AgentStatus } from '../data/plan.mock';

export type AgentsScreenProps = {
  taskId: Id;
  /** Back → 22 Live plan. */
  onBack: () => void;
  /** Agent card → 45 Activity log filtered by the agent. */
  onAgentPress: (agent: Agent) => void;
  /** Limits card → 35 Authority setup (nice to have). */
  onLimitsPress?: () => void;
};

const ICONS: Record<AgentName, React.ComponentProps<typeof Feather>['name']> = {
  calendar: 'calendar',
  flights: 'send',
  prices: 'search',
  booking: 'credit-card',
  messages: 'mail',
  payments: 'dollar-sign',
};

const tonesFor = (t: AgentsTexts): Record<AgentStatus, { bg: string; fg: string; label: string }> => ({
  done: { bg: colors.successSoft, fg: colors.success, label: t.done },
  working: { bg: colors.infoSoft, fg: colors.info, label: t.working },
  needs_you: { bg: colors.amberSoft, fg: colors.amber, label: t.needsYou },
  blocked: { bg: colors.dangerSoft, fg: colors.danger, label: t.blocked },
});

export function AgentsScreen({ taskId, onBack, onAgentPress, onLimitsPress }: AgentsScreenProps) {
  const { t: tr, lang } = useI18n();
  const t = agentsTexts(tr);
  const TONES = tonesFor(t);
  const [data, setData] = useState<{ agents: Agent[]; limits: AgentLimits; title: string } | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoadError(null);
    setData(null);
    try {
      const result = await getAgents(taskId, lang);
      setData(result.data);
    } catch (e) {
      setLoadError(isServiceError(e) ? e.message : t.loadError);
    }
  }, [taskId, lang]);

  useEffect(() => {
    void load();
  }, [load]);

  let body;
  if (loadError) {
    body = <StateView state="error" message={loadError} actionLabel={t.retry} onAction={() => void load()} />;
  } else if (!data) {
    body = <StateView state="loading" message={t.loading} />;
  } else {
    const rows: Agent[][] = [];
    for (let i = 0; i < data.agents.length; i += 2) rows.push(data.agents.slice(i, i + 2));
    body = (
      <View style={styles.content}>
        {rows.map((row, r) => (
          <View key={r} style={styles.row}>
            {row.map((agent) => {
              const tone = TONES[agent.status];
              return (
                <Pressable
                  key={agent.name}
                  onPress={() => onAgentPress(agent)}
                  accessibilityRole="button"
                  accessibilityLabel={`${agent.label}, ${tone.label}, ${agent.lastAction}`}
                  style={({ pressed }) => [styles.card, { backgroundColor: tone.bg }, pressed && styles.pressed]}
                  testID={`agent-${agent.name}`}
                >
                  <Feather name={ICONS[agent.name]} size={22} color={tone.fg} />
                  <AppText style={styles.agentName}>{agent.label}</AppText>
                  <AppText muted style={styles.lastAction}>
                    {agent.lastAction}
                  </AppText>
                  <View style={styles.statusPill}>
                    <AppText style={[styles.statusText, { color: tone.fg }]}>{tone.label}</AppText>
                  </View>
                </Pressable>
              );
            })}
            {row.length === 1 ? <View style={styles.cardSpacer} /> : null}
          </View>
        ))}
        <Pressable
          onPress={onLimitsPress}
          disabled={!onLimitsPress}
          accessibilityRole={onLimitsPress ? 'button' : 'summary'}
          accessibilityLabel={t.limitsTitle}
          style={styles.limits}
          testID="limits-card"
        >
          <AppText muted style={styles.limitsTitle}>
            {t.limitsTitle}
          </AppText>
          <KeyValueRow label={t.booking} value={t.upTo(formatLimit(data.limits.booking))} />
          <KeyValueRow label={t.messages} value={t.draftsOnly} />
          <KeyValueRow label={t.payments} value={t.alwaysAsks} />
        </Pressable>
      </View>
    );
  }

  return (
    <Screen
      edges={['bottom']}
      contentStyle={styles.screenContent}
      header={
        <>
          <StatusBar style="light" />
          <IndigoPanel
            title={t.title}
            heading={data ? t.heading(data.agents.length, data.title) : ''}
            mood="researching"
            backLabel={t.back}
            onBack={onBack}
          />
        </>
      }
    >
      {body}
    </Screen>
  );
}

const styles = StyleSheet.create({
  screenContent: { paddingHorizontal: 0, paddingVertical: 0, gap: 0 },
  content: { paddingHorizontal: spacing.md, marginTop: spacing.lg, gap: 10 },
  row: { flexDirection: 'row', gap: 10 },
  card: { flex: 1, borderRadius: 24, padding: spacing.md, gap: 6 },
  cardSpacer: { flex: 1 },
  pressed: { opacity: 0.85 },
  agentName: { fontFamily: fonts.bold, fontSize: 16, lineHeight: 22, color: colors.ink },
  lastAction: { fontFamily: fonts.medium, fontSize: 12, lineHeight: 17 },
  statusPill: { alignSelf: 'flex-start', backgroundColor: colors.surface, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  statusText: { fontFamily: fonts.semibold, fontSize: 11, lineHeight: 15 },
  limits: { backgroundColor: colors.surface, borderRadius: 24, paddingHorizontal: 18, paddingVertical: 16, gap: 10 },
  limitsTitle: { fontFamily: fonts.bold, fontSize: 13, lineHeight: 18 },
});
