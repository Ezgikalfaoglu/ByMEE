/**
 * The chat view of 22 Live plan: what you asked as your message, then each
 * agent's step as a message from Beemy's agents, "…" while one is working,
 * an amber message when your approval is needed, and what was found as cards.
 * Same steps as the timeline, told as a conversation.
 */
import { Feather } from '@expo/vector-icons';
import { Pressable, StyleSheet, View } from 'react-native';
import { AppText } from '@/components';
import { colors, fonts, spacing } from '@/theme';
import type { Id } from '@/types/common';
import type { FoundOption, Plan, Step } from '../data/plan.mock';
import { OptionCard, type FoundOptionsTexts } from './FoundOptions';
import { FadeIn, TypingDots } from './Motion';

export type PlanChatTexts = FoundOptionsTexts & {
  you: string;
  approval: string;
  typing: (agent: string) => string;
};

/** "Price agent · 09:14" → "Price agent". */
const agentOf = (step: Step) => step.detail.split(' · ')[0] || '';

export function PlanChat({
  plan,
  texts,
  onApprove,
  onOpenOption,
  disabled,
}: {
  plan: Plan;
  texts: PlanChatTexts;
  onApprove: (actionId: Id, step: Step) => void;
  /** Tap a found option to open its details. */
  onOpenOption?: (option: FoundOption) => void;
  disabled?: boolean;
}) {
  const shown = plan.steps.filter((s) => s.status !== 'next');
  const lastDoneOrRunning = [...shown].reverse().find((s) => s.status === 'done' || s.status === 'running');
  return (
    <View style={styles.wrap} testID="plan-chat">
      <FadeIn style={styles.youRow}>
        <View style={styles.youBubble} accessible accessibilityLabel={`${texts.you}: ${plan.request ?? plan.title}`}>
          <AppText color={colors.surface} style={styles.text}>
            {plan.request ?? plan.title}
          </AppText>
        </View>
      </FadeIn>
      {shown.map((step, index) => {
        const waiting = step.status === 'waiting' && !!step.actionId;
        const agent = step.status === 'running' || step.status === 'waiting' ? (plan.now?.agentLabel ?? agentOf(step)) : agentOf(step);
        return (
          <FadeIn key={step.id} delay={index * 80}>
            <Pressable
              onPress={() => waiting && onApprove(step.actionId as Id, step)}
              disabled={!waiting || disabled}
              accessibilityRole={waiting ? 'button' : 'text'}
              accessibilityLabel={`${agent ? `${agent}: ` : ''}${step.title}${waiting ? `, ${texts.approval}` : ''}`}
              style={[styles.bubble, step.status === 'waiting' && styles.bubbleWaiting, step.status === 'blocked' && styles.bubbleBlocked]}
              testID={`chat-${step.id}`}
            >
              {agent ? (
                <AppText muted style={styles.agent}>
                  {agent}
                </AppText>
              ) : null}
              <View style={styles.lineRow}>
                {step.status === 'done' ? <Feather name="check-circle" size={14} color={colors.success} /> : null}
                {step.status === 'waiting' ? <Feather name="alert-circle" size={14} color={colors.amber} /> : null}
                <AppText style={styles.text}>{step.title}</AppText>
              </View>
              {step.status === 'running' ? <TypingDots label={texts.typing(agent || step.title)} color={colors.blue} /> : null}
              {waiting ? (
                <View style={styles.approvalPill}>
                  <AppText style={styles.approvalText}>{texts.approval}</AppText>
                </View>
              ) : null}
            </Pressable>
            {step === lastDoneOrRunning && plan.found?.length ? (
              <View style={styles.foundBlock}>
                <AppText muted style={styles.agent}>
                  {texts.found(plan.found.length)}
                </AppText>
                {plan.found.map((option, i) => (
                  <FadeIn key={option.id} delay={120 + i * 90}>
                    <OptionCard option={option} texts={texts} onPress={onOpenOption ? () => onOpenOption(option) : undefined} />
                  </FadeIn>
                ))}
              </View>
            ) : null}
          </FadeIn>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: spacing.sm + 2 },
  youRow: { alignItems: 'flex-end' },
  youBubble: {
    maxWidth: '85%',
    backgroundColor: colors.nightSoft,
    borderRadius: 22,
    borderBottomRightRadius: 8,
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  bubble: {
    alignSelf: 'flex-start',
    maxWidth: '88%',
    backgroundColor: colors.surface,
    borderRadius: 22,
    borderBottomLeftRadius: 8,
    paddingHorizontal: 16,
    paddingVertical: 12,
    gap: 2,
  },
  bubbleWaiting: { backgroundColor: colors.amberSoft },
  bubbleBlocked: { backgroundColor: colors.dangerSoft },
  agent: { fontFamily: fonts.semibold, fontSize: 11, lineHeight: 15 },
  lineRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  text: {
    flexShrink: 1,
    fontFamily: fonts.medium,
    fontSize: 15,
    lineHeight: 21,
  },
  approvalPill: {
    alignSelf: 'flex-start',
    backgroundColor: colors.surface,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
    marginTop: 6,
  },
  approvalText: {
    fontFamily: fonts.semibold,
    fontSize: 11,
    lineHeight: 15,
    color: colors.amber,
  },
  foundBlock: { gap: spacing.sm, marginTop: spacing.sm },
});
