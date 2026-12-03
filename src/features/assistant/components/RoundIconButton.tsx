import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { AppText } from '@/components';
import { colors, fonts, spacing } from '@/theme';

export type RoundIconButtonProps = {
  /** Accessibility label; the visible label is `label`. */
  accessibilityLabel: string;
  accessibilityHint?: string;
  onPress: () => void;
  children: ReactNode;
  /** 44 (top row), 52 (controls) or 84 (Done). */
  size?: 44 | 52 | 84;
  /** Small text under the button, e.g. "Pause". */
  label?: string;
  /** Violet filled button with a shadow (Done); otherwise 12% white on the dark panel. */
  filled?: boolean;
  /** Light screens: bg-coloured circle instead of translucent white. */
  light?: boolean;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
  testID?: string;
};

/** Round icon button on the indigo panel (18 Voice assistant, 39 Voice question). */
export function RoundIconButton({
  accessibilityLabel,
  accessibilityHint,
  onPress,
  children,
  size = 44,
  label,
  filled = false,
  light = false,
  disabled = false,
  style,
  testID,
}: RoundIconButtonProps) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled }}
      hitSlop={size < 52 ? 6 : 0}
      style={({ pressed }) => [styles.column, pressed && styles.pressed, style]}
      testID={testID}
    >
      <View
        style={[
          styles.circle,
          { width: size, height: size, borderRadius: size / 2 },
          filled ? styles.filled : light ? styles.light : styles.translucent,
        ]}
      >
        {children}
      </View>
      {label ? (
        <AppText
          color={filled ? colors.surface : colors.textSoft}
          style={[styles.label, filled && styles.labelStrong]}
        >
          {label}
        </AppText>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  column: { alignItems: 'center', gap: spacing.sm },
  pressed: { opacity: 0.8 },
  circle: { alignItems: 'center', justifyContent: 'center' },
  translucent: { backgroundColor: 'rgba(255,255,255,0.12)' },
  light: { backgroundColor: colors.bg },
  filled: {
    backgroundColor: colors.violet,
    shadowColor: colors.nightSoft,
    shadowOpacity: 0.28,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 10 },
    elevation: 8,
  },
  label: { fontFamily: fonts.medium, fontSize: 12, lineHeight: 17 },
  labelStrong: { fontFamily: fonts.bold },
});
