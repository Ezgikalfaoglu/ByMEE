/**
 * 48 · Teach by showing (BM-079, Eda). Figma frame: 48 · BM-079 · Teach by showing · Eda. Route: /workflows/teach.
 *
 * Must have (README + v6.3 ticket):
 * - Indigo recording screen: close (= Discard), pill "Recording 00:42", mascot (Remembering), "Show me once"
 * - "What I saw": captured steps, each within 1 s; the current step is marked ("now")
 * - Password and card fields are never recorded; the note says so
 * - Pause (resume), Finish (red, 76 px) → "Name this workflow" (text or voice) → Save → 49, Discard (confirm)
 * - Error: "Recording stopped. Your steps are saved." The recording state is announced.
 */

import Ionicons from '@expo/vector-icons/Ionicons';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Image, Modal, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppText, StateView } from '@/components';
import { useI18n } from '@/i18n';
import { colors, fonts, radius, spacing, touchTarget } from '@/theme';
import { useSpeech, type SpeechEngine } from '@/voice';
import { discardRecording, readSteps, startRecording, stepsNow, stopRecording } from '../data/teach.mock';
import type { Workflow } from '../data/workflows.mock';
import { clock, type CapturedStep, type UserEvent } from '../lib/teach';

export type TeachByShowingScreenProps = {
  /** After Save → 49 Learned workflows. */
  onSaved: (workflow: Workflow) => void;
  /** After Discard (or close) → back. */
  onDiscarded: () => void;
  /** A name the user already said on 49 (mic). */
  initialName?: string;
  /** Tests and research pass their own session; the app plays the Figma 48 sample. */
  session?: UserEvent[];
  speechEngine?: SpeechEngine;
};

type Status = 'starting' | 'start_error' | 'recording' | 'paused' | 'stopped';

const WHITE_16 = 'rgba(255,255,255,0.16)';
const WHITE_10 = 'rgba(255,255,255,0.10)';

export function TeachByShowingScreen({ onSaved, onDiscarded, initialName, session, speechEngine }: TeachByShowingScreenProps) {
  const { t, lang } = useI18n();
  const insets = useSafeAreaInsets();
  const speech = useSpeech({ engine: speechEngine, appLanguage: lang });
  const [status, setStatus] = useState<Status>('starting');
  const [id, setId] = useState<string | null>(null);
  const [seconds, setSeconds] = useState(0);
  const [steps, setSteps] = useState<CapturedStep[]>([]);
  const [sheet, setSheet] = useState<'none' | 'name' | 'discard'>('none');
  const [name, setName] = useState(initialName ?? '');
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const before = useRef<Status>('recording');

  const announce = (key: string) => AccessibilityInfo.announceForAccessibility?.(t(key));

  const start = useCallback(async () => {
    setStatus('starting');
    try {
      const { data } = await startRecording(session);
      setId(data.id);
      setSeconds(0);
      setSteps([]);
      setStatus('recording');
      AccessibilityInfo.announceForAccessibility?.(t('teach.a11y.started'));
    } catch {
      setStatus('start_error');
    }
  }, [session, t]);

  useEffect(() => {
    start();
  }, [start]);

  // The clock: one second at a time while recording.
  useEffect(() => {
    if (status !== 'recording') return;
    const timer = setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => clearInterval(timer);
  }, [status]);

  // Each second, the steps seen so far (a new step shows within 1 s).
  useEffect(() => {
    if (status !== 'recording' || !id || seconds === 0) return;
    let live = true;
    readSteps(id, seconds)
      .then(({ data }) => live && setSteps(data))
      .catch(() => {
        if (!live) return;
        setSteps(stepsNow(id, seconds));
        setStatus('stopped');
        AccessibilityInfo.announceForAccessibility?.(t('teach.stopped'));
      });
    return () => {
      live = false;
    };
  }, [id, seconds, status, t]);

  const pauseOrResume = () => {
    if (status === 'recording') {
      setStatus('paused');
      announce('teach.a11y.paused');
    } else if (status === 'paused') {
      setStatus('recording');
      announce('teach.a11y.resumed');
    }
  };

  const hold = (next: 'name' | 'discard') => {
    before.current = status;
    if (status === 'recording') setStatus('paused');
    setSaveError(null);
    setSheet(next);
  };

  const backToRecording = () => {
    setSheet('none');
    if (before.current === 'recording') setStatus('recording');
  };

  const discard = () => {
    if (id) discardRecording(id);
    setSheet('none');
    onDiscarded();
  };

  const save = async () => {
    if (!id || saving) return;
    if (!name.trim()) {
      setSaveError(t('teach.name.empty'));
      return;
    }
    setSaving(true);
    setSaveError(null);
    try {
      const { data } = await stopRecording(id, name, seconds);
      setSheet('none');
      onSaved(data);
    } catch {
      setSaveError(t('teach.saveError'));
    } finally {
      setSaving(false);
    }
  };

  const listening = speech.state === 'listening';
  const nameMic = async () => {
    if (listening) {
      const heard = await speech.stop();
      const text = heard?.transcript?.trim() || speech.partial.trim();
      if (text) setName(text);
    } else {
      await speech.start();
    }
  };
  useEffect(() => {
    if (listening && speech.partial) setName(speech.partial);
  }, [listening, speech.partial]);

  const current = steps[steps.length - 1];
  const done = steps.slice(0, -1);
  const time = clock(seconds);
  const pill = status === 'paused' ? t('teach.paused', { time }) : t('teach.recording', { time });
  const canAct = status === 'recording' || status === 'paused' || status === 'stopped';

  if (status === 'starting' || status === 'start_error') {
    return (
      <View style={[styles.screen, styles.center, { paddingTop: insets.top }]}>
        {status === 'starting' ? (
          <StateView state="loading" message={t('teach.starting')} />
        ) : (
          <View style={styles.startError}>
            <StateView state="error" message={t('teach.startError')} actionLabel={t('teach.retry')} onAction={start} />
            <Pressable onPress={onDiscarded} accessibilityRole="button" style={({ pressed }) => [styles.roundBtn, pressed && styles.pressed]}>
              <Ionicons name="close" size={22} color={colors.onPrimary} />
            </Pressable>
          </View>
        )}
      </View>
    );
  }

  return (
    <View style={styles.screen}>
      <View style={[styles.glow, styles.glowOuter]} pointerEvents="none" />
      <View style={[styles.glow, styles.glowInner]} pointerEvents="none" />
      <ScrollView contentContainerStyle={[styles.scroll, { paddingTop: insets.top + spacing.sm, paddingBottom: insets.bottom + 150 }]}>
        <View style={styles.topRow}>
          <Pressable
            onPress={() => hold('discard')}
            accessibilityRole="button"
            accessibilityLabel={t('teach.close')}
            style={({ pressed }) => [styles.close, pressed && styles.pressed]}
            hitSlop={4}
          >
            <Ionicons name="close" size={22} color={colors.onPrimary} />
          </Pressable>
          <View style={styles.pill} accessibilityLiveRegion="polite" accessible accessibilityLabel={status === 'stopped' ? t('teach.stopped') : pill}>
            <View style={[styles.dot, status !== 'recording' && styles.dotOff]} />
            <AppText style={styles.pillText} color={colors.onPrimary}>
              {pill}
            </AppText>
          </View>
        </View>

        <Image
          source={require('../assets/beemy-remembering.png')}
          style={styles.mascot}
          resizeMode="contain"
          accessible={false}
          accessibilityElementsHidden
          importantForAccessibility="no"
        />
        <AppText style={styles.title} color={colors.onPrimary} accessibilityRole="header">
          {t('teach.title')}
        </AppText>
        <AppText style={styles.subtitle} color={colors.textSoft}>
          {t('teach.subtitle')}
        </AppText>

        <View style={styles.content}>
          {status === 'stopped' ? (
            <View style={styles.stopped} accessibilityRole="alert">
              <Ionicons name="alert-circle" size={18} color={colors.danger} />
              <AppText style={styles.stoppedText}>{t('teach.stopped')}</AppText>
            </View>
          ) : null}
          <View
            style={styles.card}
            accessible
            accessibilityLabel={
              current
                ? t('teach.stepsLabel', { steps: done.map((s) => s.done[lang]).join('; ') || '—', current: current.doing[lang] })
                : `${t('teach.whatISaw')}: ${t('teach.waiting')}`
            }
          >
            <AppText style={styles.cardLabel} color={colors.muted}>
              {t('teach.whatISaw')}
            </AppText>
            {current ? (
              <View>
                {done.map((s) => (
                  <View key={`${s.at}`} style={styles.step}>
                    <View style={styles.mark}>
                      <View style={styles.check}>
                        <Ionicons name="checkmark" size={13} color={colors.onPrimary} />
                      </View>
                      <View style={styles.line} />
                    </View>
                    <AppText style={styles.stepText}>{s.done[lang]}</AppText>
                  </View>
                ))}
                <View style={styles.step}>
                  <View style={styles.mark}>
                    <View style={styles.nowDot}>
                      <View style={styles.nowInner} />
                    </View>
                  </View>
                  <View style={styles.nowText}>
                    <AppText style={styles.stepTextNow}>{status === 'stopped' ? current.done[lang] : current.doing[lang]}</AppText>
                    {status === 'stopped' ? null : (
                      <AppText style={styles.nowLabel} color={colors.muted}>
                        {t('teach.now')}
                      </AppText>
                    )}
                  </View>
                </View>
              </View>
            ) : (
              <AppText style={styles.waiting} color={colors.muted}>
                {t('teach.waiting')}
              </AppText>
            )}
          </View>
          <View style={styles.note}>
            <Ionicons name="lock-closed-outline" size={18} color={colors.textSoft} />
            <AppText style={styles.noteText} color={colors.textSoft}>
              {t('teach.passwordNote')}
            </AppText>
          </View>
        </View>
      </ScrollView>

      <View style={[styles.controls, { paddingBottom: insets.bottom + spacing.lg }]}>
        <View style={styles.control}>
          <Pressable
            onPress={pauseOrResume}
            disabled={status === 'stopped'}
            accessibilityRole="button"
            accessibilityLabel={status === 'paused' ? t('teach.resume') : t('teach.pause')}
            accessibilityState={{ disabled: status === 'stopped' }}
            style={({ pressed }) => [styles.roundBtn, status === 'stopped' && styles.disabled, pressed && styles.pressed]}
          >
            <Ionicons name={status === 'paused' ? 'play' : 'pause'} size={24} color={colors.onPrimary} />
          </Pressable>
          <AppText style={styles.controlLabel} color={colors.textSoft} accessible={false}>
            {status === 'paused' ? t('teach.resume') : t('teach.pause')}
          </AppText>
        </View>
        <View style={styles.control}>
          <Pressable
            onPress={() => hold('name')}
            disabled={!canAct || steps.length === 0}
            accessibilityRole="button"
            accessibilityLabel={t('teach.finish')}
            accessibilityState={{ disabled: steps.length === 0 }}
            style={({ pressed }) => [styles.finish, steps.length === 0 && styles.disabled, pressed && styles.pressed]}
          >
            <View style={styles.stopSquare} />
          </Pressable>
          <AppText style={styles.finishLabel} color={colors.onPrimary} accessible={false}>
            {t('teach.finish')}
          </AppText>
        </View>
        <View style={styles.control}>
          <Pressable
            onPress={() => hold('discard')}
            accessibilityRole="button"
            accessibilityLabel={t('teach.discard')}
            style={({ pressed }) => [styles.roundBtn, pressed && styles.pressed]}
          >
            <Ionicons name="close" size={24} color={colors.onPrimary} />
          </Pressable>
          <AppText style={styles.controlLabel} color={colors.textSoft} accessible={false}>
            {t('teach.discard')}
          </AppText>
        </View>
      </View>

      <Modal visible={sheet !== 'none'} transparent animationType="slide" onRequestClose={backToRecording}>
        <Pressable style={styles.shade} onPress={backToRecording} accessibilityLabel={sheet === 'name' ? t('teach.name.back') : t('teach.discardSheet.no')} />
        <View style={[styles.sheet, { paddingBottom: insets.bottom + spacing.lg }]} accessibilityViewIsModal>
          {sheet === 'name' ? (
            <>
              <AppText style={styles.sheetTitle} accessibilityRole="header">
                {t('teach.name.title')}
              </AppText>
              <View style={styles.inputRow}>
                <TextInput
                  value={name}
                  onChangeText={setName}
                  accessibilityLabel={t('teach.name.label')}
                  placeholder={t('teach.name.placeholder')}
                  placeholderTextColor={colors.muted}
                  style={styles.input}
                  autoFocus
                  onSubmitEditing={() => void save()}
                />
                <Pressable
                  onPress={nameMic}
                  accessibilityRole="button"
                  accessibilityLabel={t(listening ? 'teach.name.micStop' : 'teach.name.mic')}
                  style={({ pressed }) => [styles.mic, listening && styles.micOn, pressed && styles.pressed]}
                >
                  <Ionicons name={listening ? 'stop' : 'mic'} size={20} color={colors.onPrimary} />
                </Pressable>
              </View>
              {saveError ? (
                <AppText style={styles.saveError} color={colors.danger} accessibilityLiveRegion="polite">
                  {saveError}
                </AppText>
              ) : null}
              <Pressable onPress={() => void save()} disabled={saving} accessibilityRole="button" style={({ pressed }) => [styles.sheetPrimary, (pressed || saving) && styles.pressed]}>
                <AppText style={styles.btnText} color={colors.onPrimary}>
                  {t('teach.name.save')}
                </AppText>
              </Pressable>
              <Pressable onPress={backToRecording} accessibilityRole="button" style={({ pressed }) => [styles.sheetSecondary, pressed && styles.pressed]}>
                <AppText style={styles.btnText} color={colors.nightSoft}>
                  {t('teach.name.back')}
                </AppText>
              </Pressable>
            </>
          ) : (
            <>
              <AppText style={styles.sheetTitle} accessibilityRole="header">
                {t('teach.discardSheet.title')}
              </AppText>
              <AppText style={styles.sheetBody} color={colors.muted}>
                {t('teach.discardSheet.body')}
              </AppText>
              <Pressable onPress={discard} accessibilityRole="button" style={({ pressed }) => [styles.sheetDanger, pressed && styles.pressed]}>
                <AppText style={styles.btnText} color={colors.onPrimary}>
                  {t('teach.discardSheet.yes')}
                </AppText>
              </Pressable>
              <Pressable onPress={backToRecording} accessibilityRole="button" style={({ pressed }) => [styles.sheetSecondary, pressed && styles.pressed]}>
                <AppText style={styles.btnText} color={colors.nightSoft}>
                  {t('teach.discardSheet.no')}
                </AppText>
              </Pressable>
            </>
          )}
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.nightSoft, overflow: 'hidden' },
  center: { justifyContent: 'center' },
  startError: { alignItems: 'center', gap: spacing.lg, paddingHorizontal: spacing.md },
  // Figma's soft light behind the mascot: two faint circles instead of one hard-edged one.
  glow: { position: 'absolute', alignSelf: 'center' },
  glowOuter: { top: -10, width: 420, height: 420, borderRadius: 210, backgroundColor: 'rgba(124,92,250,0.10)' },
  glowInner: { top: 40, width: 300, height: 300, borderRadius: 150, backgroundColor: 'rgba(124,92,250,0.12)' },
  scroll: { flexGrow: 1, paddingHorizontal: spacing.md },
  topRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: touchTarget, paddingHorizontal: 4 },
  close: { width: touchTarget, height: touchTarget, borderRadius: touchTarget / 2, backgroundColor: WHITE_16, alignItems: 'center', justifyContent: 'center' },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 32, borderRadius: 16, paddingHorizontal: 12, backgroundColor: WHITE_16 },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.danger },
  dotOff: { backgroundColor: colors.textSoft },
  pillText: { fontFamily: fonts.semibold, fontSize: 14 },
  mascot: { width: 150, height: 131, alignSelf: 'center', marginTop: -4 },
  title: { fontFamily: fonts.bold, fontSize: 28, lineHeight: 34, textAlign: 'center', marginTop: 20 },
  subtitle: { fontFamily: fonts.regular, fontSize: 14, lineHeight: 20, textAlign: 'center', maxWidth: 300, alignSelf: 'center', marginTop: 8 },
  content: { marginTop: 18, gap: 10 },
  stopped: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: colors.dangerSoft, borderRadius: 16, paddingHorizontal: 14, paddingVertical: 10 },
  stoppedText: { flex: 1, fontFamily: fonts.medium, fontSize: 13, color: colors.ink },
  card: { backgroundColor: colors.surface, borderRadius: 24, paddingHorizontal: 18, paddingTop: 16, paddingBottom: 16, gap: 6 },
  cardLabel: { fontFamily: fonts.semibold, fontSize: 13 },
  step: { flexDirection: 'row', gap: 12 },
  mark: { width: 22, alignItems: 'center', paddingTop: 4 },
  check: { width: 22, height: 22, borderRadius: 11, backgroundColor: colors.nightSoft, alignItems: 'center', justifyContent: 'center' },
  line: { width: 2, height: 10, borderRadius: 1, marginTop: 4, backgroundColor: colors.nightSoft },
  stepText: { flex: 1, paddingTop: 4, paddingBottom: 12, fontFamily: fonts.medium, fontSize: 15, lineHeight: 20, color: colors.ink },
  nowDot: { width: 22, height: 22, borderRadius: 11, backgroundColor: colors.blue, alignItems: 'center', justifyContent: 'center' },
  nowInner: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.surface },
  nowText: { flex: 1, paddingTop: 4 },
  stepTextNow: { fontFamily: fonts.semibold, fontSize: 15, lineHeight: 20, color: colors.ink },
  nowLabel: { fontFamily: fonts.regular, fontSize: 12, marginTop: 1 },
  waiting: { fontFamily: fonts.regular, fontSize: 14, paddingVertical: 8 },
  note: { flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: 16, paddingHorizontal: 16, paddingVertical: 12, backgroundColor: WHITE_10 },
  noteText: { flex: 1, fontFamily: fonts.regular, fontSize: 14 },
  controls: { position: 'absolute', left: 0, right: 0, bottom: 0, flexDirection: 'row', justifyContent: 'center', alignItems: 'flex-start', gap: 36, paddingTop: spacing.sm },
  control: { alignItems: 'center', gap: 8, width: 76 },
  roundBtn: { width: 52, height: 52, borderRadius: 26, backgroundColor: WHITE_16, alignItems: 'center', justifyContent: 'center', marginTop: 12 },
  finish: { width: 76, height: 76, borderRadius: 38, backgroundColor: colors.danger, alignItems: 'center', justifyContent: 'center' },
  stopSquare: { width: 22, height: 22, borderRadius: 4, borderWidth: 3, borderColor: colors.onPrimary },
  controlLabel: { fontFamily: fonts.regular, fontSize: 13 },
  finishLabel: { fontFamily: fonts.bold, fontSize: 13 },
  disabled: { opacity: 0.45 },
  shade: { flex: 1, backgroundColor: 'rgba(21,18,63,0.5)' },
  sheet: { backgroundColor: colors.surface, borderTopLeftRadius: 28, borderTopRightRadius: 28, paddingHorizontal: 20, paddingTop: 22, gap: 10 },
  sheetTitle: { fontFamily: fonts.bold, fontSize: 22, color: colors.ink },
  sheetBody: { fontFamily: fonts.regular, fontSize: 15 },
  inputRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  input: { flex: 1, minHeight: 52, borderRadius: 16, borderWidth: 1, borderColor: colors.line, paddingHorizontal: 16, fontFamily: fonts.medium, fontSize: 16, color: colors.ink },
  mic: { width: 48, height: 48, borderRadius: 24, backgroundColor: colors.violet, alignItems: 'center', justifyContent: 'center' },
  micOn: { backgroundColor: colors.danger },
  saveError: { fontFamily: fonts.medium, fontSize: 13 },
  sheetPrimary: { minHeight: 52, borderRadius: radius.pill, backgroundColor: colors.nightSoft, alignItems: 'center', justifyContent: 'center', marginTop: spacing.xs },
  sheetDanger: { minHeight: 52, borderRadius: radius.pill, backgroundColor: colors.danger, alignItems: 'center', justifyContent: 'center', marginTop: spacing.xs },
  sheetSecondary: { minHeight: 52, borderRadius: radius.pill, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center' },
  btnText: { fontFamily: fonts.semibold, fontSize: 17 },
  pressed: { opacity: 0.85 },
});
