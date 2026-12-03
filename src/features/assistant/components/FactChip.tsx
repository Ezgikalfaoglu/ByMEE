import { Feather } from '@expo/vector-icons';
import { StyleSheet, View } from 'react-native';
import { AppText } from '@/components';
import { colors, fonts } from '@/theme';

/** Understood-fact chip on the dark panel: tick + "Sat 20:00". */
export function FactChip({ label }: { label: string }) {
  return (
    <View style={styles.chip} accessibilityRole="text" accessibilityLabel={label}>
      <Feather name="check" size={14} color={colors.surface} />
      <AppText color={colors.surface} style={styles.text}>
        {label}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.12)',
  },
  text: { fontFamily: fonts.semibold, fontSize: 13, lineHeight: 18 },
});
