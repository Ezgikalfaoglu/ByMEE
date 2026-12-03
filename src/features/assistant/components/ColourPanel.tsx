import { Ionicons } from '@expo/vector-icons';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AppText } from '@/components';
import { colors, fonts, spacing } from '@/theme';
import { BeemyMascot, type MascotMood } from '../../authority/components/BeemyMascot';

export type ColourPanelProps = {
  /** Panel colour: cream (21), mint, blue… */
  background: string;
  /** Glow circle colour behind the mascot. */
  glow?: string;
  /** Small title next to the back button, e.g. "New task". */
  title: string;
  heading: string;
  mood: MascotMood;
  backLabel: string;
  onBack: () => void;
  children?: ReactNode;
};

/**
 * Light "colour panel" at the top of task screens: coloured block with rounded
 * bottom corners (44), a white round back button, title, heading and the
 * mascot in its mood colour. Dark panels use IndigoPanel.
 */
export function ColourPanel({ background, glow = colors.sun, title, heading, mood, backLabel, onBack, children }: ColourPanelProps) {
  return (
    <SafeAreaView edges={['top']} style={[styles.panel, { backgroundColor: background }]}>
      <View style={[styles.glow, { backgroundColor: glow }]} />
      <View style={styles.topRow}>
        <Pressable onPress={onBack} accessibilityRole="button" accessibilityLabel={backLabel} hitSlop={8} style={styles.backButton}>
          <Ionicons name="chevron-back" size={20} color={colors.ink} />
        </Pressable>
        <AppText style={styles.title} numberOfLines={1}>
          {title}
        </AppText>
      </View>
      <View style={styles.headingRow}>
        <AppText style={styles.heading} accessibilityRole="header">
          {heading}
        </AppText>
        <BeemyMascot mood={mood} width={130} height={114} />
      </View>
      {children}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  panel: {
    borderBottomLeftRadius: 44,
    borderBottomRightRadius: 44,
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.xl + spacing.lg,
    overflow: 'hidden',
  },
  glow: { position: 'absolute', width: 300, height: 300, borderRadius: 150, top: -60, left: 170, opacity: 0.22 },
  topRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm + 4, paddingTop: spacing.sm + 4, marginLeft: -spacing.xs },
  backButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: { fontFamily: fonts.bold, fontSize: 16, lineHeight: 22, flex: 1 },
  headingRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.md, marginTop: spacing.md },
  heading: { fontFamily: fonts.bold, fontSize: 30, lineHeight: 34, letterSpacing: -0.6, flex: 1, maxWidth: 210 },
});
