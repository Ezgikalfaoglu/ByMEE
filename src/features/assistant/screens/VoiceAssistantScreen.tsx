/**
 * 18 · BM-016 · Voice assistant · Berfin  —  route /voice (full-screen modal)
 *
 * Recording starts when the screen opens. The live transcript shows confirmed
 * words in white and the still-changing tail in textSoft; understood facts
 * appear as chips while the user speaks. Done stops recording, shows "Thinking"
 * and hands the task draft to 21 Task summary. The keyboard button opens
 * 19 Type mode with the words so far. Close discards after a confirmation.
 */

import { Feather, MaterialCommunityIcons } from '@expo/vector-icons';
import { StatusBar } from 'expo-status-bar';
import { useI18n } from '@/i18n';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Linking, Pressable, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AppText, Button, confirm } from '@/components';
import { colors, fonts, spacing } from '@/theme';
import { SampleTranscriptSwitch, useSpeech, type SpeechEngine, type SpeechLanguage } from '@/voice';
import { BeemyMascot } from '../../authority/components/BeemyMascot';
import { FactChip } from '../components/FactChip';
import { RoundIconButton } from '../components/RoundIconButton';
import { StatusPill, type StatusPillTone } from '../components/StatusPill';
import { VoiceWave } from '../components/VoiceWave';
import { voiceTexts } from '../data/voice.texts';
import { draftTaskDefinition, understoodFacts, type TaskDraft } from '../lib/understoodFacts';

/** Max 2 minutes per request (story assumption). */
export const MAX_RECORDING_MS = 2 * 60 * 1000;

export type Attachment = { name: string; uri: string; mimeType?: string };

export type VoiceAssistantScreenProps = {
  /** Done → 21 Task summary with the draft. */
  onDone: (draft: TaskDraft, attachments: Attachment[]) => void;
  /** Keyboard icon and "Type instead" → 19 Type mode with the transcript so far. */
  onKeyboard: (transcript: string) => void;
  /** Close → previous screen. */
  onClose: () => void;
  /**
   * Attach → file picker (image/PDF). The route file supplies the picker so this
   * folder stays free of native modules; resolves null when the user cancels.
   */
  onAttach?: () => Promise<Attachment | null>;
  /** App language for the chip labels; the i18n language by default. */
  appLanguage?: SpeechLanguage;
  /** Tests pass their own engine. */
  engine?: SpeechEngine;
  /**
   * Correcting an open task (mic on 21 Task summary or 22 Live plan): Done passes the
   * draft even without a goal, because you only say what changes ("make it Sunday").
   */
  correcting?: boolean;
  /** Sample mode: the sentence the simulated mic replays (a correction for this task). */
  sampleText?: string;
};

export function VoiceAssistantScreen({
  onDone,
  onKeyboard,
  onClose,
  onAttach,
  appLanguage: appLanguageProp,
  engine,
  correcting = false,
  sampleText,
}: VoiceAssistantScreenProps) {
  const { t: tr, lang } = useI18n();
  const t = voiceTexts(tr);
  const appLanguage: SpeechLanguage = appLanguageProp ?? lang;
  const speech = useSpeech({ appLanguage, engine, sampleText });
  const { state, partial, confirmed, level, error, start, pause, stop, reset } = speech;

  const [noGoal, setNoGoal] = useState(false);
  const [attachments, setAttachments] = useState<Attachment[]>([]);
  const [failed, setFailed] = useState(false);
  const startedAt = useRef<number | null>(null);

  // Recording starts when the screen opens.
  useEffect(() => {
    void start();
  }, [start]);

  // Max 2 minutes: pause by itself.
  useEffect(() => {
    if (state !== 'listening') return;
    startedAt.current ??= Date.now();
    const left = MAX_RECORDING_MS - (Date.now() - startedAt.current);
    const timer = setTimeout(pause, Math.max(left, 0));
    return () => clearTimeout(timer);
  }, [state, pause]);

  const facts = understoodFacts(partial, appLanguage);
  const unconfirmedTail = partial.startsWith(confirmed) ? partial.slice(confirmed.length) : '';
  const hasSpeech = partial.trim().length > 0;

  const handleDone = useCallback(async () => {
    setNoGoal(false);
    setFailed(false);
    try {
      const result = await stop();
      const draft = draftTaskDefinition(result?.transcript ?? partial, result?.language ?? appLanguage);
      if (!draft.goal && !(correcting && draft.transcript.trim())) {
        setNoGoal(true);
        return;
      }
      onDone(draft, attachments);
    } catch {
      setFailed(true);
    }
  }, [stop, partial, appLanguage, onDone, attachments, correcting]);

  const handleKeyboard = useCallback(() => {
    reset();
    onKeyboard(partial);
  }, [reset, onKeyboard, partial]);

  const handleClose = useCallback(async () => {
    if (hasSpeech) {
      const discard = await confirm({
        title: t.discardTitle,
        confirmLabel: t.discard,
        cancelLabel: t.keepTalking,
        destructive: true,
      });
      if (!discard) return;
    }
    reset();
    onClose();
  }, [hasSpeech, reset, onClose]);

  const handlePause = useCallback(() => {
    if (state === 'listening') pause();
    else if (state === 'paused') void start();
  }, [state, pause, start]);

  const handleAttach = useCallback(async () => {
    const file = await onAttach?.();
    if (file) setAttachments((list) => [...list, file]);
  }, [onAttach]);

  const handleRetry = useCallback(() => {
    setFailed(false);
    setNoGoal(false);
    reset();
    void start();
  }, [reset, start]);

  const tone: StatusPillTone = state === 'thinking' ? 'thinking' : state === 'listening' ? 'listening' : 'paused';
  const pillLabel = tone === 'thinking' ? t.thinking : tone === 'paused' ? t.paused : t.listening;

  return (
    <SafeAreaView style={styles.panel} edges={['top', 'bottom']}>
      <StatusBar style="light" />
      <View style={[styles.glow, styles.glowBig]} />
      <View style={[styles.glow, styles.glowSmall]} />

      <View style={styles.topRow}>
        <RoundIconButton accessibilityLabel={t.close} onPress={handleClose} testID="close">
          <Feather name="x" size={20} color={colors.surface} />
        </RoundIconButton>
        {state === 'denied' ? <View /> : <StatusPill tone={tone} label={pillLabel} />}
        <RoundIconButton accessibilityLabel={t.keyboard} onPress={handleKeyboard} testID="keyboard">
          <MaterialCommunityIcons name="keyboard-outline" size={20} color={colors.surface} />
        </RoundIconButton>
      </View>

      {state === 'denied' ? (
        <View style={styles.centre}>
          <BeemyMascot mood="listening" width={210} height={184} />
          <AppText color={colors.surface} style={styles.micOff} accessibilityLiveRegion="polite">
            {t.micOff}
          </AppText>
          <View style={styles.micOffButtons}>
            <Button label={t.turnOn} onPress={() => void Linking.openSettings()} style={styles.violetButton} />
            <Button label={t.typeInstead} variant="secondary" onPress={() => onKeyboard('')} style={styles.ghostButton} />
          </View>
        </View>
      ) : (
        <>
          <View style={styles.mascot}>
            <BeemyMascot mood="listening" width={210} height={184} />
          </View>

          <View style={styles.transcriptBlock}>
            <AppText
              color={colors.surface}
              style={styles.transcript}
              accessibilityLiveRegion="polite"
              testID="transcript"
            >
              {confirmed}
              {unconfirmedTail ? (
                <AppText color={colors.textSoft} style={styles.transcript}>
                  {unconfirmedTail}
                </AppText>
              ) : null}
            </AppText>
            {noGoal ? (
              <AppText color={colors.textSoft} style={styles.hint} accessibilityLiveRegion="polite">
                {t.noGoal}
              </AppText>
            ) : null}
            {failed || error ? (
              <Pressable onPress={handleRetry} accessibilityRole="button" accessibilityLabel={t.retry}>
                <AppText color={colors.textSoft} style={styles.hint} accessibilityLiveRegion="polite">
                  {t.actionFailed}
                </AppText>
              </Pressable>
            ) : null}
            {facts.length || attachments.length ? (
              <View style={styles.chips} testID="facts">
                {facts.map((fact) => (
                  <FactChip key={fact.kind} label={fact.label} />
                ))}
                {attachments.map((file, i) => (
                  <FactChip key={`file-${i}`} label={file.name} />
                ))}
              </View>
            ) : null}
          </View>

          <View style={styles.bottom}>
            <VoiceWave level={state === 'listening' ? level : 0} />
            <View style={styles.controls}>
              <RoundIconButton
                size={52}
                label={t.pause}
                accessibilityLabel={state === 'paused' ? t.resume : t.pause}
                onPress={handlePause}
                disabled={state === 'thinking'}
                testID="pause"
              >
                <Feather name={state === 'paused' ? 'play' : 'pause'} size={24} color={colors.surface} />
              </RoundIconButton>
              <RoundIconButton
                size={84}
                filled
                label={t.done}
                accessibilityLabel={t.doneHint}
                onPress={() => void handleDone()}
                disabled={state === 'thinking'}
                testID="done"
              >
                <Feather name="check" size={35} color={colors.surface} />
              </RoundIconButton>
              <RoundIconButton
                size={52}
                label={t.attach}
                accessibilityLabel={t.attach}
                onPress={() => void handleAttach()}
                disabled={state === 'thinking'}
                testID="attach"
              >
                <Feather name="paperclip" size={24} color={colors.surface} />
              </RoundIconButton>
            </View>
            {__DEV__ ? (
              <View style={styles.devSwitch}>
                <SampleTranscriptSwitch />
              </View>
            ) : null}
          </View>
        </>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  panel: { flex: 1, backgroundColor: colors.nightSoft, overflow: 'hidden' },
  glow: { position: 'absolute', borderRadius: 999, backgroundColor: colors.violet, opacity: 0.16 },
  glowBig: { width: 460, height: 460, top: 90, left: -35 },
  glowSmall: { width: 300, height: 300, top: 230, left: 45, opacity: 0.12 },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingTop: spacing.sm + 4,
  },
  mascot: { alignItems: 'center', marginTop: spacing.xl + spacing.sm },
  transcriptBlock: { flex: 1, paddingHorizontal: 28, paddingTop: spacing.xl + spacing.sm, gap: spacing.md },
  transcript: { fontFamily: fonts.bold, fontSize: 25, lineHeight: 31 },
  hint: { fontFamily: fonts.medium, fontSize: 15, lineHeight: 22 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  bottom: { paddingBottom: spacing.lg, gap: spacing.lg },
  controls: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'center', gap: 36 },
  devSwitch: { paddingHorizontal: 28, opacity: 0.7 },
  centre: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 28, gap: spacing.lg },
  micOff: { fontFamily: fonts.bold, fontSize: 25, lineHeight: 31, textAlign: 'center' },
  micOffButtons: { alignSelf: 'stretch', gap: spacing.sm },
  violetButton: { backgroundColor: colors.violet, borderRadius: 28, minHeight: 56 },
  ghostButton: { borderColor: colors.textSoft, borderRadius: 28, minHeight: 56 },
});
