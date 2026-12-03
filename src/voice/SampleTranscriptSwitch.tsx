import { StyleSheet, Switch, View } from 'react-native';
import { AppText, Tag } from '@/components';
import { colors, spacing } from '@/theme';
import { setVoiceDevSettings, useVoiceDevSettings } from './devSettings';
import { getSampleTranscript } from './sampleTranscripts';

/**
 * Dev switch “Use sample transcript” (BM-015). Rendered by 18 Voice assistant
 * and the dev menu in development builds only; returns nothing in release.
 */
export function SampleTranscriptSwitch() {
  const settings = useVoiceDevSettings();
  if (!__DEV__) return null;

  const sample = getSampleTranscript(settings.sampleId);

  return (
    <View style={styles.row} testID="sample-transcript-switch">
      <View style={styles.texts}>
        <View style={styles.titleRow}>
          <AppText variant="body" style={styles.title}>
            Use sample transcript
          </AppText>
          <Tag label="DEV" tone="info" />
        </View>
        <AppText variant="caption" muted numberOfLines={1}>
          {sample.text}
        </AppText>
      </View>
      <Switch
        value={settings.useSampleTranscript}
        onValueChange={(value) => setVoiceDevSettings({ useSampleTranscript: value })}
        trackColor={{ true: colors.nightSoft, false: colors.line }}
        accessibilityLabel="Use sample transcript"
      />
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.sm,
  },
  texts: { flex: 1 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  title: { fontWeight: '600' },
});
