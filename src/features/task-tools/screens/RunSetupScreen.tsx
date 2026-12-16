/**
 * 33 · Run setup (BM-069, Eda). Figma frame: 33 · BM-069 · Run setup · Eda. Route: /research/run/new.
 *
 * Must have (src/features/task-tools/README.md):
 * - Scenario field with "Change"
 * - Condition A / B and who approves (decided 11 Dec: Figma's "Agent version" and "Approvals" become
 *   Condition A · approve each / B · delegate and Real user / Simulated user, so "A/B" means only the
 *   research condition, BM-046)
 * - Repetitions slider (per language) and a language choice
 * - Switches Use simulator data (always on in the prototype) and Record every step
 * - "Start run" → 51
 * The run's slots come from runPlan(), the plan of the 360 evaluation runs.
 */

import Ionicons from '@expo/vector-icons/Ionicons';
import { useMemo, useState } from 'react';
import { ActivityIndicator, Image, Pressable, ScrollView, StyleSheet, Switch, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppText, StateView, Tag } from '@/components';
import { useI18n } from '@/i18n';
import { isServiceError } from '@/services';
import { colors, fonts, radius, spacing, touchTarget } from '@/theme';
import type { Condition, Lang } from '@/types/common';
import { StepSlider } from '../components/StepSlider';
import { readScenario } from '../data/library.mock';
import { defaultRunConfig, REPETITIONS, runCount, startRun, type Approver, type EvalRun, type RunConfig } from '../data/runs.mock';


/** react-native-web colours the thumb of an on switch teal unless told otherwise; Figma's is white. */
const WEB_THUMB = { activeThumbColor: colors.surface } as object;
export type RunSetupScreenProps = {
  scenarioId: string;
  onBack: () => void;
  /** "Change" → 32 with this scenario selected. */
  onChangeScenario: (scenarioId: string) => void;
  /** After "Start run" → 51. */
  onStarted: (run: EvalRun) => void;
  /** "Run again" / "Run A" on 34: start from this setup instead of the defaults. */
  initial?: Partial<Pick<RunConfig, 'condition' | 'langs' | 'repetitions'>>;
};

type LangChoice = 'en' | 'tr' | 'both';
const LANGS: Record<LangChoice, Lang[]> = { en: ['en'], tr: ['tr'], both: ['en', 'tr'] };

function Segmented<T extends string>({ options, value, onChange }: { options: Array<{ value: T; label: string }>; value: T; onChange: (v: T) => void }) {
  return (
    <View style={styles.segmented} accessibilityRole="radiogroup">
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Pressable
            key={o.value}
            onPress={() => onChange(o.value)}
            accessibilityRole="radio"
            accessibilityState={{ checked: on }}
            accessibilityLabel={o.label}
            style={({ pressed }) => [styles.segment, on && styles.segmentOn, pressed && styles.pressed]}
          >
            <AppText style={styles.segmentText} color={on ? colors.onPrimary : colors.muted} numberOfLines={1}>
              {o.label}
            </AppText>
          </Pressable>
        );
      })}
    </View>
  );
}

export function RunSetupScreen({ scenarioId, onBack, onChangeScenario, onStarted, initial }: RunSetupScreenProps) {
  const { t, lang } = useI18n();
  const insets = useSafeAreaInsets();
  const scenario = useMemo(() => readScenario(scenarioId), [scenarioId]);
  const [config, setConfig] = useState<RunConfig>(() => ({ ...defaultRunConfig(scenarioId), ...initial }));
  // 34's "Run again" / "Run A" bring the languages of the run they compare.
  const [langChoice, setLangChoice] = useState<LangChoice>(() => {
    const l = initial?.langs ?? [];
    return l.length === 1 ? (l[0] === 'en' ? 'en' : 'tr') : 'both';
  });
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const patch = (p: Partial<RunConfig>) => setConfig((c) => ({ ...c, ...p }));
  const total = runCount({ ...config, langs: LANGS[langChoice] });
  const runsLabel = t(total === 1 ? 'runSetup.runs.one' : 'runSetup.runs.many', { n: total });
  const title = scenario?.title[lang] ?? '';

  const start = async () => {
    if (!scenario || starting) return;
    setStarting(true);
    setError(null);
    try {
      const { data } = await startRun({ ...config, scenarioId, langs: LANGS[langChoice] });
      onStarted(data);
    } catch (e) {
      setError(isServiceError(e) || e instanceof Error ? e.message : t('runSetup.error'));
    } finally {
      setStarting(false);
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
              accessibilityLabel={t('runSetup.back')}
              style={({ pressed }) => [styles.back, pressed && styles.pressed]}
              hitSlop={4}
            >
              <Ionicons name="chevron-back" size={22} color={colors.ink} />
            </Pressable>
            <AppText style={styles.headerLabel}>{t('runSetup.header')}</AppText>
          </View>
          <View style={styles.headerBody}>
            <View style={styles.headerText}>
              <AppText style={styles.title} accessibilityRole="header">
                {t('runSetup.title')}
              </AppText>
              <View style={styles.badge}>
                <Tag label={t('common.simulationBadge')} />
              </View>
            </View>
            <Image
              source={require('../assets/beemy-thinking.png')}
              style={styles.mascot}
              resizeMode="contain"
              accessible={false}
              accessibilityElementsHidden
              importantForAccessibility="no"
            />
          </View>
        </View>

        <View style={styles.content}>
          {!scenario ? (
            <StateView state="empty" message={t('runSetup.notFound')} actionLabel={t('runSetup.pick')} onAction={() => onChangeScenario(scenarioId)} />
          ) : (
            <>
              <AppText style={styles.label} color={colors.muted}>
                {t('runSetup.scenario')}
              </AppText>
              <View style={styles.field}>
                <AppText style={styles.fieldText} numberOfLines={2}>
                  {title}
                </AppText>
                <Pressable
                  onPress={() => onChangeScenario(scenarioId)}
                  accessibilityRole="button"
                  accessibilityLabel={t('runSetup.changeA11y', { title })}
                  hitSlop={8}
                  style={({ pressed }) => [styles.change, pressed && styles.pressed]}
                >
                  <AppText style={styles.changeText} color={colors.primary}>
                    {t('runSetup.change')}
                  </AppText>
                </Pressable>
              </View>

              <AppText style={styles.label} color={colors.muted}>
                {t('runSetup.condition')}
              </AppText>
              <Segmented<Condition>
                value={config.condition}
                onChange={(condition) => patch({ condition })}
                options={[
                  { value: 'A', label: t('runSetup.conditionA') },
                  { value: 'B', label: t('runSetup.conditionB') },
                ]}
              />

              <AppText style={styles.label} color={colors.muted}>
                {t('runSetup.approver')}
              </AppText>
              <Segmented<Approver>
                value={config.approver}
                onChange={(approver) => patch({ approver })}
                options={[
                  { value: 'real', label: t('runSetup.real') },
                  { value: 'simulated', label: t('runSetup.simulated') },
                ]}
              />

              <AppText style={styles.label} color={colors.muted}>
                {t('runSetup.language')}
              </AppText>
              <Segmented<LangChoice>
                value={langChoice}
                onChange={setLangChoice}
                options={[
                  { value: 'en', label: t('runSetup.en') },
                  { value: 'tr', label: t('runSetup.tr') },
                  { value: 'both', label: t('runSetup.both') },
                ]}
              />

              <View style={styles.card}>
                <View style={styles.cardRow}>
                  <AppText style={styles.cardTitle}>{t('runSetup.repetitions')}</AppText>
                  <AppText style={styles.runs} color={colors.primary} accessibilityLiveRegion="polite">
                    {runsLabel}
                  </AppText>
                </View>
                <StepSlider
                  value={config.repetitions}
                  min={REPETITIONS.min}
                  max={REPETITIONS.max}
                  onChange={(repetitions) => patch({ repetitions })}
                  accessibilityLabel={t('runSetup.repetitionsA11y', { n: config.repetitions })}
                />
              </View>

              <View style={styles.card}>
                <View style={[styles.switchRow, styles.divider]}>
                  <View style={styles.switchText}>
                    <AppText style={styles.cardTitle}>{t('runSetup.simulatorData')}</AppText>
                    <AppText style={styles.hint} color={colors.muted}>
                      {t('runSetup.simulatorHint')}
                    </AppText>
                  </View>
                  <Switch
                    value
                    disabled
                    accessibilityLabel={t('runSetup.simulatorData')}
                    accessibilityHint={t('runSetup.simulatorHint')}
                    trackColor={{ true: colors.nightSoft, false: colors.line }}
                    thumbColor={colors.surface}
                    {...WEB_THUMB}
                  />
                </View>
                <View style={styles.switchRow}>
                  <AppText style={[styles.cardTitle, styles.switchText]}>{t('runSetup.recordSteps')}</AppText>
                  <Switch
                    value={config.recordSteps}
                    onValueChange={(recordSteps) => patch({ recordSteps })}
                    accessibilityLabel={t('runSetup.recordSteps')}
                    trackColor={{ true: colors.nightSoft, false: colors.line }}
                    thumbColor={colors.surface}
                    {...WEB_THUMB}
                  />
                </View>
              </View>

              {error ? (
                <AppText style={styles.error} color={colors.danger} accessibilityLiveRegion="assertive">
                  {error}
                </AppText>
              ) : null}
            </>
          )}
        </View>
      </ScrollView>

      {scenario ? (
        <View style={[styles.footer, { paddingBottom: insets.bottom + spacing.md }]}>
          <Pressable
            onPress={start}
            disabled={starting}
            accessibilityRole="button"
            accessibilityState={{ busy: starting, disabled: starting }}
            accessibilityLabel={t('runSetup.startA11y', { runs: runsLabel, title, condition: config.condition })}
            style={({ pressed }) => [styles.start, pressed && styles.pressed]}
          >
            {starting ? (
              <ActivityIndicator color={colors.onPrimary} />
            ) : (
              <AppText style={styles.startText} color={colors.onPrimary}>
                {t('runSetup.start')}
              </AppText>
            )}
          </Pressable>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  badge: { marginTop: spacing.sm },
  screen: { flex: 1, backgroundColor: colors.bg },
  scroll: { flexGrow: 1 },
  header: { backgroundColor: colors.primarySoft, borderBottomLeftRadius: 36, borderBottomRightRadius: 36, paddingHorizontal: 20, paddingBottom: 20 },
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
  headerBody: { flexDirection: 'row', alignItems: 'center' },
  headerText: { flex: 1 },
  title: { paddingLeft: 4, fontFamily: fonts.bold, fontSize: 28, lineHeight: 34, color: colors.ink },
  mascot: { width: 96, height: 84 },
  content: { paddingHorizontal: spacing.md, paddingTop: 14, gap: 8 },
  label: { fontFamily: fonts.medium, fontSize: 14, marginTop: 6 },
  field: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, backgroundColor: colors.surface, borderRadius: 18, paddingHorizontal: 16, minHeight: 54 },
  fieldText: { flex: 1, fontFamily: fonts.medium, fontSize: 15, color: colors.ink, paddingVertical: 10 },
  change: { minHeight: touchTarget, justifyContent: 'center' },
  changeText: { fontFamily: fonts.semibold, fontSize: 14 },
  segmented: { flexDirection: 'row', backgroundColor: colors.surface, borderRadius: radius.pill, padding: 4 },
  segment: { flex: 1, minHeight: touchTarget - 4, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6 },
  segmentOn: { backgroundColor: colors.nightSoft },
  segmentText: { fontFamily: fonts.semibold, fontSize: 13 },
  card: { backgroundColor: colors.surface, borderRadius: 20, paddingHorizontal: 18, paddingVertical: 10, marginTop: 6 },
  cardRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingTop: 6 },
  cardTitle: { fontFamily: fonts.medium, fontSize: 15, color: colors.ink },
  runs: { fontFamily: fonts.semibold, fontSize: 14 },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: 50, paddingVertical: 6 },
  switchText: { flex: 1 },
  hint: { fontFamily: fonts.regular, fontSize: 12 },
  divider: { borderBottomWidth: StyleSheet.hairlineWidth * 2, borderBottomColor: colors.line },
  error: { fontFamily: fonts.medium, fontSize: 14 },
  footer: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: spacing.md, paddingTop: spacing.sm, backgroundColor: colors.bg },
  start: { minHeight: 56, borderRadius: radius.pill, backgroundColor: colors.nightSoft, alignItems: 'center', justifyContent: 'center' },
  startText: { fontFamily: fonts.semibold, fontSize: 17 },
  pressed: { opacity: 0.85 },
});
