/**
 * 49 · Learned workflows (BM-080, Eda). Figma frame: 49 · BM-080 · Learned workflows · Eda. Route: /workflows.
 *
 * Must have (README + v6.3 ticket):
 * - Lavender header: back, "Workflows", "3 learned workflows", "They run only the way you allowed.", mascot (Remembering)
 * - Each card: name, trigger, switch and tags (runs, limits); tap → the steps in a sheet
 * - Paused workflows show the "Paused" tag; toast "Paused." / "On."; switching is logged and stops the trigger at once
 * - "Teach a new one" → 48, and the mic (describe a workflow by voice → 48 with that name)
 * Empty: "No workflows yet. Teach me one." Loading and error states; every text comes from en.json / tr.json.
 */

import Ionicons from '@expo/vector-icons/Ionicons';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Image, Modal, Pressable, ScrollView, StyleSheet, Switch, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppText, StateView, useToast } from '@/components';
import { useI18n } from '@/i18n';
import { isServiceError } from '@/services';
import { colors, fonts, radius, spacing, touchTarget } from '@/theme';
import { useSpeech, type SpeechEngine } from '@/voice';
import { listWorkflows, toggleWorkflow, type Workflow } from '../data/workflows.mock';
import { triggerLine, workflowTags } from '../lib/workflows';


/** react-native-web colours the thumb of an on switch teal unless told otherwise; Figma's is white. */
const WEB_THUMB = { activeThumbColor: colors.surface } as object;
export type LearnedWorkflowsScreenProps = {
  onBack: () => void;
  /** "Teach a new one" → 48; with a name when the user described it by voice. */
  onTeach: (name?: string) => void;
  /** Tests pass a speech engine; the app uses the default. */
  speechEngine?: SpeechEngine;
};

type Load = { state: 'loading' } | { state: 'error'; message: string } | { state: 'ready'; items: Workflow[] };

export function LearnedWorkflowsScreen({ onBack, onTeach, speechEngine }: LearnedWorkflowsScreenProps) {
  const { t, lang } = useI18n();
  const toast = useToast();
  const insets = useSafeAreaInsets();
  const speech = useSpeech({ engine: speechEngine, appLanguage: lang });
  const [load, setLoad] = useState<Load>({ state: 'loading' });
  const [open, setOpen] = useState<Workflow | null>(null);
  const latest = useRef(0);

  const fetchWorkflows = useCallback(async () => {
    const request = ++latest.current;
    setLoad({ state: 'loading' });
    try {
      const { data } = await listWorkflows();
      if (request === latest.current) setLoad({ state: 'ready', items: data });
    } catch (error) {
      if (request === latest.current) setLoad({ state: 'error', message: isServiceError(error) ? error.message : t('workflows.error') });
    }
  }, [t]);

  useEffect(() => {
    fetchWorkflows();
  }, [fetchWorkflows]);

  const items = load.state === 'ready' ? load.items : [];

  const setOn = async (w: Workflow, on: boolean) => {
    // Shown at once; put back if saving fails.
    const swap = (next: Workflow) => setLoad((l) => (l.state === 'ready' ? { ...l, items: l.items.map((x) => (x.id === next.id ? next : x)) } : l));
    swap({ ...w, on });
    try {
      const { data } = await toggleWorkflow(w.id, on);
      swap(data);
      toast(t(on ? 'workflows.toastOn' : 'workflows.toastPaused'));
    } catch {
      swap(w);
      toast(t('workflows.toggleError'));
    }
  };

  const listening = speech.state === 'listening';
  const mic = async () => {
    if (listening) {
      const heard = await speech.stop();
      const text = heard?.transcript?.trim() || speech.partial.trim();
      if (text) onTeach(text);
    } else {
      await speech.start();
    }
  };

  const heading = items.length === 1 ? t('workflows.heading.one') : t('workflows.heading.many', { n: items.length });

  return (
    <View style={styles.screen}>
      <ScrollView contentContainerStyle={[styles.scroll, { paddingBottom: insets.bottom + 96 }]}>
        <View style={[styles.header, { paddingTop: insets.top + spacing.sm }]}>
          <View style={styles.topRow}>
            <Pressable
              onPress={onBack}
              accessibilityRole="button"
              accessibilityLabel={t('workflows.back')}
              style={({ pressed }) => [styles.back, pressed && styles.pressed]}
              hitSlop={4}
            >
              <Ionicons name="chevron-back" size={22} color={colors.ink} />
            </Pressable>
            <AppText style={styles.headerLabel}>{t('workflows.header')}</AppText>
          </View>
          <View style={styles.headerBody}>
            <View style={styles.headerText}>
              <AppText style={styles.title} accessibilityRole="header">
                {load.state === 'ready' ? heading : ' '}
              </AppText>
              <AppText style={styles.subtitle} color={colors.muted}>
                {t('workflows.subtitle')}
              </AppText>
            </View>
            <Image
              source={require('../assets/beemy-remembering.png')}
              style={styles.mascot}
              resizeMode="contain"
              accessible={false}
              accessibilityElementsHidden
              importantForAccessibility="no"
            />
          </View>
        </View>

        <View style={styles.content}>
          {load.state === 'loading' ? (
            <StateView state="loading" message={t('workflows.loading')} />
          ) : load.state === 'error' ? (
            <StateView state="error" message={load.message} actionLabel={t('workflows.retry')} onAction={fetchWorkflows} />
          ) : items.length === 0 ? (
            <StateView state="empty" message={t('workflows.empty')} />
          ) : (
            items.map((w) => (
              <View key={w.id} style={styles.card}>
                <View style={styles.cardTop}>
                  <Pressable
                    onPress={() => setOpen(w)}
                    accessibilityRole="button"
                    accessibilityLabel={`${w.name[lang]}, ${triggerLine(w, lang, t)}, ${workflowTags(w, t).join(', ')}`}
                    accessibilityHint={t('workflows.openDetails', { name: w.name[lang] })}
                    style={({ pressed }) => [styles.cardText, pressed && styles.pressed]}
                  >
                    <AppText style={styles.cardTitle}>{w.name[lang]}</AppText>
                    <AppText style={styles.cardSub} color={colors.muted}>
                      {triggerLine(w, lang, t)}
                    </AppText>
                  </Pressable>
                  <Switch
                    value={w.on}
                    onValueChange={(on) => setOn(w, on)}
                    accessibilityLabel={t('workflows.switchLabel', { name: w.name[lang] })}
                    trackColor={{ false: colors.line, true: colors.nightSoft }}
                    thumbColor={colors.surface}
                    {...WEB_THUMB}
                    ios_backgroundColor={colors.line}
                  />
                </View>
                <View style={styles.tags}>
                  {workflowTags(w, t).map((tag) => (
                    <View key={tag} style={styles.tag}>
                      <AppText style={styles.tagText} color={colors.muted}>
                        {tag}
                      </AppText>
                    </View>
                  ))}
                </View>
              </View>
            ))
          )}
        </View>
      </ScrollView>

      {load.state === 'ready' ? (
        <View style={[styles.footer, { paddingBottom: insets.bottom + spacing.sm }]}>
          <Pressable onPress={() => onTeach()} accessibilityRole="button" style={({ pressed }) => [styles.teach, pressed && styles.pressed]}>
            <AppText style={styles.btnText} color={colors.nightSoft}>
              {listening ? speech.partial || t('workflows.listening') : t('workflows.teach')}
            </AppText>
          </Pressable>
          <Pressable
            onPress={mic}
            accessibilityRole="button"
            accessibilityLabel={t(listening ? 'workflows.micStop' : 'workflows.mic')}
            accessibilityState={{ selected: listening }}
            style={({ pressed }) => [styles.mic, listening && styles.micOn, pressed && styles.pressed]}
          >
            <Ionicons name={listening ? 'stop' : 'mic'} size={22} color={colors.onPrimary} />
          </Pressable>
        </View>
      ) : null}

      <Modal visible={open !== null} transparent animationType="slide" onRequestClose={() => setOpen(null)}>
        <Pressable style={styles.shade} onPress={() => setOpen(null)} accessibilityLabel={t('workflows.close')} />
        {open ? (
          <View style={[styles.sheet, { paddingBottom: insets.bottom + spacing.lg }]} accessibilityViewIsModal>
            <AppText style={styles.sheetTitle} accessibilityRole="header">
              {open.name[lang]}
            </AppText>
            <AppText style={styles.cardSub} color={colors.muted}>
              {triggerLine(open, lang, t)}
            </AppText>
            <AppText style={styles.sheetLabel} color={colors.muted}>
              {t('workflows.stepsTitle')}
            </AppText>
            {open.steps.map((s, i) => (
              <View key={s.en} style={styles.sheetStep}>
                <AppText style={styles.sheetNum} color={colors.onPrimary}>
                  {i + 1}
                </AppText>
                <AppText style={styles.sheetStepText}>{s[lang]}</AppText>
              </View>
            ))}
            <Pressable onPress={() => setOpen(null)} accessibilityRole="button" style={({ pressed }) => [styles.sheetClose, pressed && styles.pressed]}>
              <AppText style={styles.btnText} color={colors.nightSoft}>
                {t('workflows.close')}
              </AppText>
            </Pressable>
          </View>
        ) : null}
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  scroll: { flexGrow: 1 },
  header: { backgroundColor: colors.primarySoft, borderBottomLeftRadius: 36, borderBottomRightRadius: 36, paddingHorizontal: 20, paddingBottom: 24 },
  topRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: touchTarget },
  back: {
    width: touchTarget,
    height: touchTarget,
    borderRadius: touchTarget / 2,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerLabel: { fontFamily: fonts.semibold, fontSize: 17, color: colors.ink },
  headerBody: { flexDirection: 'row', alignItems: 'center', marginTop: spacing.md },
  headerText: { flex: 1, maxWidth: 230, paddingLeft: 4, gap: spacing.sm },
  title: { fontFamily: fonts.bold, fontSize: 30, lineHeight: 34, color: colors.ink },
  subtitle: { fontFamily: fonts.regular, fontSize: 14, lineHeight: 20, maxWidth: 200 },
  mascot: { width: 120, height: 105, marginLeft: 'auto', marginRight: -spacing.sm },
  content: { paddingHorizontal: spacing.md, paddingTop: 20, gap: 10 },
  card: { backgroundColor: colors.surface, borderRadius: 24, paddingHorizontal: 18, paddingVertical: 16, gap: 8 },
  cardTop: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  cardText: { flex: 1, gap: 2 },
  cardTitle: { fontFamily: fonts.bold, fontSize: 18, lineHeight: 24, color: colors.ink },
  cardSub: { fontFamily: fonts.regular, fontSize: 13, lineHeight: 17 },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  tag: { backgroundColor: colors.bg, borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 4 },
  tagText: { fontFamily: fonts.medium, fontSize: 12 },
  footer: { position: 'absolute', left: 0, right: 0, bottom: 0, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: spacing.md, paddingTop: spacing.sm, backgroundColor: colors.bg },
  teach: { flex: 1, minHeight: 56, borderRadius: radius.pill, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center', paddingHorizontal: spacing.md },
  mic: { width: 52, height: 52, borderRadius: 26, backgroundColor: colors.violet, alignItems: 'center', justifyContent: 'center' },
  micOn: { backgroundColor: colors.danger },
  btnText: { fontFamily: fonts.semibold, fontSize: 17 },
  shade: { flex: 1, backgroundColor: 'rgba(21,18,63,0.4)' },
  sheet: { backgroundColor: colors.surface, borderTopLeftRadius: 28, borderTopRightRadius: 28, paddingHorizontal: 20, paddingTop: 22, gap: 8 },
  sheetTitle: { fontFamily: fonts.bold, fontSize: 22, color: colors.ink },
  sheetLabel: { fontFamily: fonts.medium, fontSize: 13, marginTop: spacing.sm },
  sheetStep: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 4 },
  sheetNum: { width: 24, height: 24, borderRadius: 12, backgroundColor: colors.nightSoft, textAlign: 'center', lineHeight: 24, fontFamily: fonts.semibold, fontSize: 13, overflow: 'hidden' },
  sheetStepText: { flex: 1, fontFamily: fonts.medium, fontSize: 15, color: colors.ink },
  sheetClose: { marginTop: spacing.md, minHeight: 52, borderRadius: radius.pill, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: 0.85 },
});
