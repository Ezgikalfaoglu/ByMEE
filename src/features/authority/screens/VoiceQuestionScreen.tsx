/**
 * 39 · BM-022 · Voice question · Berfin  —  route /task/[id]/question
 *
 * Full indigo screen: Beemy asks one clear question when something is
 * missing ("Window or aisle?") with the reason, 2–4 answer cards (the usual
 * one marked "Your usual") and a mic to answer by voice. Tap or voice
 * answer saves, logs, shows "Got it." and resumes the task. Close keeps the
 * question open in 20 My tasks. The task does nothing until answered.
 */

import { Feather } from '@expo/vector-icons';
import { StatusBar } from 'expo-status-bar';
import { useI18n } from '@/i18n';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AppText, StateView, confirm } from '@/components';
import { isServiceError } from '@/services';
import { colors, fonts, spacing } from '@/theme';
import type { Id } from '@/types/common';
import { useSpeech, type SpeechEngine } from '@/voice';
import { RoundIconButton } from '../../assistant/components/RoundIconButton';
import { StatusPill } from '../../assistant/components/StatusPill';
import { BeemyMascot } from '../components/BeemyMascot';
import { questionTexts } from '../data/question.texts';
import { useToastIfAvailable } from '../lib/useToastIfAvailable';
import { answerQuestion, getQuestion, matchSpokenOption } from '../data/questions.mock';
import type { ApprovalChannel } from '@/execution/types';
import type { Question, QuestionAnswer, QuestionOption } from '../types';

export type VoiceQuestionScreenProps = {
  taskId: Id;
  /** Answer → 22 Live plan, the task resumes. */
  onAnswered: (answer: QuestionAnswer, question: Question) => void;
  /** Close → previous screen; the question stays open. */
  onClose: () => void;
  /** Ask whether to keep the answer as a learned fact (story §2). On by default. */
  offerToRemember?: boolean;
  offline?: boolean;
  /** Tests pass their own engine. */
  engine?: SpeechEngine;
};

export function VoiceQuestionScreen({ taskId, onAnswered, onClose, offerToRemember = true, offline = false, engine }: VoiceQuestionScreenProps) {
  const { t: tr, lang } = useI18n();
  const t = questionTexts(tr);
  const [question, setQuestion] = useState<Question | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<Id | null>(null);
  const toast = useToastIfAvailable();
  // In sample mode the mic replays the usual answer, so the voice path can be tried in Expo Go.
  const sampleText = question ? `${(question.options.find((o) => o.id === question.usual) ?? question.options[0]).label}, please` : undefined;
  const { state: speechState, partial, start, stop, reset } = useSpeech({ engine, sampleText });

  const load = useCallback(async () => {
    setLoadError(null);
    setQuestion(null);
    try {
      const { data } = await getQuestion(taskId, lang);
      setQuestion(data);
    } catch (e) {
      setLoadError(isServiceError(e) ? e.message : t.loadError);
    }
  }, [taskId, lang]);

  useEffect(() => {
    void load();
  }, [load]);

  const answer = useCallback(
    async (option: QuestionOption, channel: ApprovalChannel, transcript?: string) => {
      if (!question || busy || offline) return;
      setBusy(option.id);
      setError(null);
      reset();
      try {
        const remember = offerToRemember
          ? await confirm({ title: t.rememberTitle, confirmLabel: t.remember, cancelLabel: t.notNow })
          : false;
        const { data } = await answerQuestion(question.id, option.id, channel, transcript, remember);
        toast?.(t.gotIt);
        onAnswered(data, { ...question, status: 'answered' });
      } catch (e) {
        setError(isServiceError(e) ? e.message : t.actionFailed);
        setBusy(null);
      }
    },
    [question, busy, offline, reset, offerToRemember, toast, onAnswered],
  );

  // Voice: the mic starts listening; the first option named in the speech answers.
  const heard = useRef('');
  useEffect(() => {
    if (!question || !partial || partial === heard.current) return;
    heard.current = partial;
    const option = matchSpokenOption(question, partial);
    if (option) void answer(option, 'voice', partial);
  }, [partial, question, answer]);

  const toggleMic = useCallback(() => {
    if (speechState === 'listening') void stop();
    else void start();
  }, [speechState, start, stop]);

  let body;
  if (loadError) {
    body = <StateView state="error" message={loadError} actionLabel={t.retry} onAction={() => void load()} />;
  } else if (!question) {
    body = <StateView state="loading" message={t.loading} />;
  } else {
    body = (
      <>
        <View style={styles.mascot}>
          <BeemyMascot mood="asking" width={190} height={166} />
        </View>
        <AppText color={colors.surface} style={styles.question} accessibilityRole="header">
          {question.text}
        </AppText>
        <AppText color={colors.textSoft} style={styles.reason}>
          {question.reason}
        </AppText>

        <View style={styles.options} accessibilityRole="radiogroup">
          {question.options.map((option) => {
            const usual = option.id === question.usual;
            return (
              <Pressable
                key={option.id}
                onPress={() => void answer(option, 'tap')}
                disabled={busy !== null || offline}
                accessibilityRole="radio"
                accessibilityLabel={usual ? `${option.label}, ${t.usual}` : option.label}
                accessibilityState={{ checked: busy === option.id, disabled: busy !== null || offline }}
                style={({ pressed }) => [styles.option, usual ? styles.optionUsual : styles.optionOther, pressed && styles.pressed]}
                testID={`option-${option.id}`}
              >
                <AppText style={[styles.optionText, { color: usual ? colors.ink : colors.surface }]}>{option.label}</AppText>
                {usual ? (
                  <View style={styles.usualPill}>
                    <AppText style={styles.usualText}>{t.usual}</AppText>
                  </View>
                ) : null}
              </Pressable>
            );
          })}
        </View>

        {offline ? (
          <AppText color={colors.textSoft} style={styles.note} accessibilityLiveRegion="polite">
            {t.offline}
          </AppText>
        ) : null}
        {error ? (
          <AppText color={colors.danger} style={styles.note} accessibilityLiveRegion="assertive">
            {error}
          </AppText>
        ) : null}
        {speechState === 'denied' ? (
          <AppText color={colors.textSoft} style={styles.note}>
            {t.micOff}
          </AppText>
        ) : null}

        <View style={styles.micBlock}>
          {partial && speechState === 'listening' ? (
            <AppText color={colors.textSoft} style={styles.heard} accessibilityLiveRegion="polite" testID="heard">
              {`“${partial}”`}
            </AppText>
          ) : null}
          <RoundIconButton
            size={84}
            filled
            accessibilityLabel={t.mic}
            onPress={toggleMic}
            disabled={busy !== null || offline}
            label={speechState === 'listening' ? t.listening : t.micHint}
            testID="mic"
          >
            <Feather name="mic" size={32} color={colors.surface} />
          </RoundIconButton>
        </View>
      </>
    );
  }

  return (
    <SafeAreaView style={styles.screen} edges={['top', 'bottom']}>
      <StatusBar style="light" />
      <View style={[styles.glow, styles.glowBig]} />
      <View style={[styles.glow, styles.glowSmall]} />
      <View style={styles.topRow}>
        <RoundIconButton accessibilityLabel={t.close} onPress={onClose} testID="close">
          <Feather name="x" size={20} color={colors.surface} />
        </RoundIconButton>
        <StatusPill tone="paused" label={t.pill} />
        <View style={styles.topSpacer} />
      </View>
      {body}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.nightSoft, overflow: 'hidden' },
  glow: { position: 'absolute', borderRadius: 999, backgroundColor: colors.violet, opacity: 0.16 },
  glowBig: { width: 440, height: 440, top: 30, left: -25 },
  glowSmall: { width: 280, height: 280, top: 160, left: 55, opacity: 0.12 },
  topRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, paddingTop: spacing.sm + 4 },
  topSpacer: { width: 44 },
  mascot: { alignItems: 'center', marginTop: spacing.sm },
  question: { fontFamily: fonts.bold, fontSize: 34, lineHeight: 38, letterSpacing: -0.68, textAlign: 'center', paddingHorizontal: spacing.lg, marginTop: spacing.lg },
  reason: { fontFamily: fonts.medium, fontSize: 14, lineHeight: 20, textAlign: 'center', paddingHorizontal: 45, marginTop: spacing.sm + 2 },
  options: { paddingHorizontal: spacing.lg, marginTop: spacing.xl + spacing.sm, gap: 10 },
  option: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 20, paddingVertical: 16, borderRadius: 22 },
  optionUsual: { backgroundColor: colors.surface },
  optionOther: { backgroundColor: 'rgba(255,255,255,0.12)' },
  pressed: { opacity: 0.8 },
  optionText: { flex: 1, fontFamily: fonts.bold, fontSize: 18, lineHeight: 25 },
  usualPill: { backgroundColor: colors.amberSoft, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  usualText: { fontFamily: fonts.semibold, fontSize: 11, lineHeight: 15, color: colors.amber },
  note: { fontFamily: fonts.medium, fontSize: 13, lineHeight: 18, textAlign: 'center', marginTop: spacing.md, paddingHorizontal: spacing.lg },
  micBlock: { flex: 1, justifyContent: 'flex-end', alignItems: 'center', paddingBottom: spacing.lg, gap: spacing.md },
  heard: { fontFamily: fonts.medium, fontSize: 14, lineHeight: 20, textAlign: 'center', paddingHorizontal: spacing.lg },
});
