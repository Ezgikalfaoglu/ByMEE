/**
 * The picture on a found option: a small illustration drawn in the app's own
 * colours (a tinted tile, soft circles and an icon for the kind of thing), so
 * every scenario has a visual without using photos from other sites.
 */
import { Feather } from '@expo/vector-icons';
import type { ComponentProps } from 'react';
import { StyleSheet, View } from 'react-native';
import { colors } from '@/theme';
import type { OptionKind } from '../data/plan.mock';

type FeatherName = ComponentProps<typeof Feather>['name'];

const LOOK: Record<OptionKind, { icon: FeatherName; tile: string; glow: string; ink: string }> = {
  letter: {
    icon: 'file-text',
    tile: colors.primarySoft,
    glow: colors.violet,
    ink: colors.primary,
  },
  hotel: {
    icon: 'sun',
    tile: colors.infoSoft,
    glow: colors.blue,
    ink: colors.blue,
  },
  home: {
    icon: 'home',
    tile: colors.primarySoft,
    glow: colors.violet,
    ink: colors.primary,
  },
  table: {
    icon: 'coffee',
    tile: colors.cream,
    glow: colors.sun,
    ink: colors.warn,
  },
  bus: {
    icon: 'navigation',
    tile: colors.successSoft,
    glow: colors.mint,
    ink: colors.success,
  },
  job: {
    icon: 'briefcase',
    tile: colors.primarySoft,
    glow: colors.violet,
    ink: colors.nightSoft,
  },
};

export function OptionPicture({ kind, size = 64, testID }: { kind: OptionKind; size?: number; testID?: string }) {
  const look = LOOK[kind];
  return (
    <View
      style={[
        styles.tile,
        {
          width: size,
          height: size,
          borderRadius: size * 0.3,
          backgroundColor: look.tile,
        },
      ]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      testID={testID ?? `picture-${kind}`}
    >
      <View
        style={[
          styles.circle,
          {
            width: size * 0.9,
            height: size * 0.9,
            top: -size * 0.35,
            right: -size * 0.3,
            backgroundColor: look.glow,
          },
        ]}
      />
      <View
        style={[
          styles.circle,
          {
            width: size * 0.5,
            height: size * 0.5,
            bottom: -size * 0.18,
            left: -size * 0.12,
            backgroundColor: look.glow,
            opacity: 0.12,
          },
        ]}
      />
      <Feather name={look.icon} size={size * 0.42} color={look.ink} />
    </View>
  );
}

const styles = StyleSheet.create({
  tile: { alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  circle: { position: 'absolute', borderRadius: 999, opacity: 0.18 },
});
