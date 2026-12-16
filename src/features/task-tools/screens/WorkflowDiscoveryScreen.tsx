/**
 * 47 · Workflow discovery (BM-078, Eda). Figma frame: 47 · BM-078 · Workflow discovery · Eda. Route: /workflows/discover.
 *
 * Must have (README + v6.3 ticket):
 * - Cream header: back, "Routines", "I spotted a routine", how often it happened, mascot (Remembering)
 * - Routine card with its steps (timeline)
 * - "If you automate it" says exactly what will happen
 * - "Automate it" → workflowService.create → 49; "Not now" hides it for 30 days
 * - Automation still asks before paying (data/workflows.mock.ts: a workflow's order goes to the executor
 *   with no rule of its own)
 * Loading, empty and error states; every text comes from en.json / tr.json.
 */

import Ionicons from '@expo/vector-icons/Ionicons';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppText, StateView } from '@/components';
import { useI18n } from '@/i18n';
import { isServiceError } from '@/services';
import { colors, fonts, radius, spacing, touchTarget } from '@/theme';
import { automateRoutine, discover, hideRoutine, type DiscoverView } from '../data/routines.mock';
import type { Workflow } from '../data/workflows.mock';
import { automateLine, frequencyLine, routineSteps, routineTitle } from '../lib/routines';

export type WorkflowDiscoveryScreenProps = {
  /** From 10 For you (Automate): the routine to show. Empty = the most frequent one. */
  routineId?: string;
  onBack: () => void;
  /** After "Automate it" → 49 Learned workflows. */
  onAutomated: (workflow: Workflow) => void;
  /** After "Not now". */
  onHidden: () => void;
};

type Load = { state: 'loading' } | { state: 'error'; message: string } | { state: 'done'; view: DiscoverView };

export function WorkflowDiscoveryScreen({ routineId, onBack, onAutomated, onHidden }: WorkflowDiscoveryScreenProps) {
  const { t, lang } = useI18n();
  const insets = useSafeAreaInsets();
  const [load, setLoad] = useState<Load>({ state: 'loading' });
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const latest = useRef(0);

  const fetchRoutine = useCallback(async () => {
    const request = ++latest.current;
    setLoad({ state: 'loading' });
    try {
      const { data } = await discover(routineId);
      if (request === latest.current) setLoad({ state: 'done', view: data });
    } catch (error) {
      if (request === latest.current) setLoad({ state: 'error', message: isServiceError(error) ? error.message : t('routines.error') });
    }
  }, [routineId, t]);

  useEffect(() => {
    fetchRoutine();
  }, [fetchRoutine]);

  const routine = load.state === 'done' && load.view.state === 'ready' ? load.view.routine : null;
  const steps = routine ? routineSteps(routine, lang, t) : [];

  const automate = async () => {
    if (!routine || saving) return;
    setSaving(true);
    setSaveError(null);
    try {
      const { data } = await automateRoutine(routine);
      onAutomated(data);
    } catch {
      setSaveError(t('routines.automateError'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <View style={styles.screen}>
      <ScrollView contentContainerStyle={[styles.scroll, { paddingBottom: insets.bottom + 96 }]}>
        <View style={[styles.header, { paddingTop: insets.top + spacing.sm }]}>
          <View style={styles.topRow}>
            <Pressable
              onPress={onBack}
              accessibilityRole="button"
              accessibilityLabel={t('routines.back')}
              style={({ pressed }) => [styles.back, pressed && styles.pressed]}
              hitSlop={4}
            >
              <Ionicons name="chevron-back" size={22} color={colors.ink} />
            </Pressable>
            <AppText style={styles.headerLabel}>{t('routines.header')}</AppText>
          </View>
          <View style={styles.headerBody}>
            <View style={styles.headerText}>
              <AppText style={styles.title} accessibilityRole="header">
                {t('routines.heading')}
              </AppText>
              {routine ? (
                <AppText style={styles.subtitle} color={colors.muted}>
                  {frequencyLine(routine, lang, t)}
                </AppText>
              ) : null}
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
            <StateView state="loading" message={t('routines.loading')} />
          ) : load.state === 'error' ? (
            <StateView state="error" message={load.message} actionLabel={t('routines.retry')} onAction={fetchRoutine} />
          ) : !routine ? (
            <StateView state="empty" message={t('routines.none')} />
          ) : (
            <>
              <View style={styles.card}>
                <AppText style={styles.cardTitle}>{routineTitle(routine, lang, t)}</AppText>
                <View accessible accessibilityLabel={`${t('routines.stepsLabel')}: ${steps.join('; ')}`}>
                  {steps.map((step, i) => (
                    <View key={step} style={styles.step}>
                      <View style={styles.mark}>
                        <View style={styles.dot}>
                          <Ionicons name="checkmark" size={13} color={colors.onPrimary} />
                        </View>
                        {i < steps.length - 1 ? <View style={styles.line} /> : null}
                      </View>
                      <AppText style={styles.stepText}>{step}</AppText>
                    </View>
                  ))}
                </View>
              </View>
              <View style={styles.explain} accessible>
                <AppText style={styles.explainLabel} color={colors.muted}>
                  {t('routines.ifAutomate')}
                </AppText>
                <AppText style={styles.explainText}>{automateLine(routine, lang, t)}</AppText>
              </View>
              {saveError ? (
                <AppText style={styles.error} color={colors.danger} accessibilityLiveRegion="polite">
                  {saveError}
                </AppText>
              ) : null}
            </>
          )}
        </View>
      </ScrollView>

      {routine ? (
        <View style={[styles.footer, { paddingBottom: insets.bottom + spacing.sm }]}>
          <Pressable
            onPress={automate}
            disabled={saving}
            accessibilityRole="button"
            accessibilityState={{ disabled: saving, busy: saving }}
            style={({ pressed }) => [styles.primary, (pressed || saving) && styles.pressed]}
          >
            <AppText style={styles.btnText} color={colors.onPrimary}>
              {t('routines.automate')}
            </AppText>
          </Pressable>
          <Pressable
            onPress={() => {
              hideRoutine(routine.id);
              onHidden();
            }}
            accessibilityRole="button"
            style={({ pressed }) => [styles.secondary, pressed && styles.pressed]}
          >
            <AppText style={styles.btnText} color={colors.nightSoft}>
              {t('routines.notNow')}
            </AppText>
          </Pressable>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  scroll: { flexGrow: 1 },
  header: { backgroundColor: colors.cream, borderBottomLeftRadius: 36, borderBottomRightRadius: 36, paddingHorizontal: 20, paddingBottom: 40 },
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
  subtitle: { fontFamily: fonts.regular, fontSize: 14 },
  mascot: { width: 130, height: 114, marginLeft: 'auto', marginRight: -spacing.sm },
  content: { paddingHorizontal: spacing.md, paddingTop: 20, gap: 12 },
  card: { backgroundColor: colors.surface, borderRadius: 24, paddingHorizontal: 20, paddingTop: 18, paddingBottom: 18, gap: 6 },
  cardTitle: { fontFamily: fonts.bold, fontSize: 20, lineHeight: 28, color: colors.ink },
  step: { flexDirection: 'row', gap: 12 },
  mark: { width: 22, alignItems: 'center', paddingTop: 4 },
  dot: { width: 22, height: 22, borderRadius: 11, backgroundColor: colors.nightSoft, alignItems: 'center', justifyContent: 'center' },
  line: { width: 2, height: 10, borderRadius: 1, marginTop: 4, backgroundColor: colors.nightSoft },
  stepText: { flex: 1, paddingTop: 4, paddingBottom: 12, fontFamily: fonts.medium, fontSize: 15, lineHeight: 20, color: colors.ink },
  explain: { backgroundColor: colors.primarySoft, borderRadius: 20, paddingHorizontal: 18, paddingVertical: 16, gap: 4 },
  explainLabel: { fontFamily: fonts.regular, fontSize: 13 },
  explainText: { fontFamily: fonts.medium, fontSize: 15, lineHeight: 20, color: colors.ink },
  error: { fontFamily: fonts.medium, fontSize: 13, paddingHorizontal: spacing.xs },
  footer: { position: 'absolute', left: 0, right: 0, bottom: 0, flexDirection: 'row', gap: 10, paddingHorizontal: spacing.md, paddingTop: spacing.sm, backgroundColor: colors.bg },
  primary: { flex: 235, minHeight: 56, borderRadius: radius.pill, backgroundColor: colors.nightSoft, alignItems: 'center', justifyContent: 'center' },
  secondary: { flex: 113, minHeight: 56, borderRadius: radius.pill, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center' },
  btnText: { fontFamily: fonts.semibold, fontSize: 17 },
  pressed: { opacity: 0.85 },
});
