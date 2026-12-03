import { Pressable, StyleSheet, View } from 'react-native';
import { AppText } from '@/components';
import { colors, fonts, radius, touchTarget } from '@/theme';

export type GroupTab<K extends string> = { key: K; label: string };

/**
 * Segmented tabs from Figma ("Sekmeler"): white pill, the active tab is filled indigo.
 * Each tab is 36 pt high as in Figma; hitSlop makes the touch target 44 pt (requirements §6).
 * Labels never shrink below 12 pt.
 */
export function GroupTabs<K extends string>({
  tabs,
  active,
  onChange,
}: {
  tabs: GroupTab<K>[];
  active: K;
  onChange: (key: K) => void;
}) {
  return (
    <View style={styles.wrap} accessibilityRole="tablist">
      {tabs.map((tab) => {
        const selected = tab.key === active;
        return (
          <Pressable
            key={tab.key}
            onPress={() => onChange(tab.key)}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            accessibilityLabel={tab.label}
            hitSlop={{ top: 4, bottom: 4 }}
            style={[styles.tab, selected && styles.selected]}
          >
            <AppText
              variant="bodyStrong"
              color={selected ? colors.onPrimary : colors.muted}
              style={[styles.label, selected && styles.selectedLabel]}
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.86}
            >
              {tab.label}
            </AppText>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    flexDirection: 'row',
    backgroundColor: colors.surface,
    borderRadius: radius.pill,
    padding: 4,
    gap: 4,
  },
  tab: {
    flex: 1,
    minHeight: touchTarget - 8,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6,
  },
  selected: { backgroundColor: colors.nightSoft },
  label: { fontSize: 14 },
  selectedLabel: { fontFamily: fonts.bold },
});
