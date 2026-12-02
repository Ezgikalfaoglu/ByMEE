import { Feather } from '@expo/vector-icons';
import { useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Animated, PanResponder, Pressable, StyleSheet, View } from 'react-native';
import { AppText } from '@/components';
import { colors, fonts } from '@/theme';

export const KNOB = 52;
const PADDING = 6;
/** The knob has to reach this share of the track; releasing earlier springs it back. */
export const COMPLETE_AT = 0.9;

/** 0..1 progress of a drag of `dx` px on a track `width` px wide. */
export function slideProgress(dx: number, width: number): number {
  const travel = Math.max(width - KNOB - PADDING * 2, 1);
  return Math.min(Math.max(dx / travel, 0), 1);
}

export type SlideToPayProps = {
  /** "Slide to pay ₺650" */
  label: string;
  accessibilityHint: string;
  onComplete: () => void;
  busy?: boolean;
  disabled?: boolean;
  busyLabel?: string;
};

/**
 * Indigo pill with a white knob (37 Payment approval). Only a full slide pays;
 * releasing before the end returns the knob and nothing happens. Accessible
 * alternative: double-tap and hold the knob for 2 seconds.
 */
export function SlideToPay({ label, accessibilityHint, onComplete, busy = false, disabled = false, busyLabel }: SlideToPayProps) {
  const [width, setWidth] = useState(0);
  const x = useRef(new Animated.Value(0)).current;
  const widthRef = useRef(0);
  const locked = busy || disabled;
  const lockedRef = useRef(locked);
  lockedRef.current = locked;

  const pan = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => !lockedRef.current,
        onMoveShouldSetPanResponder: (_e, g) => !lockedRef.current && Math.abs(g.dx) > 2,
        onPanResponderMove: (_e, g) => {
          const travel = Math.max(widthRef.current - KNOB - PADDING * 2, 1);
          x.setValue(slideProgress(g.dx, widthRef.current) * travel);
        },
        onPanResponderRelease: (_e, g) => {
          if (slideProgress(g.dx, widthRef.current) >= COMPLETE_AT) {
            onComplete();
          } else {
            Animated.spring(x, { toValue: 0, useNativeDriver: false }).start();
          }
        },
        onPanResponderTerminate: () => Animated.spring(x, { toValue: 0, useNativeDriver: false }).start(),
      }),
    [onComplete, x],
  );

  return (
    <View
      style={[styles.track, locked && styles.trackLocked]}
      onLayout={(e) => {
        widthRef.current = e.nativeEvent.layout.width;
        setWidth(e.nativeEvent.layout.width);
      }}
      testID="slide-to-pay"
      accessibilityState={{ disabled: locked, busy }}
    >
      <Animated.View style={[styles.knobWrap, { transform: [{ translateX: x }] }]} {...pan.panHandlers}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={label}
          accessibilityHint={accessibilityHint}
          accessibilityState={{ disabled: locked, busy }}
          disabled={locked}
          delayLongPress={2000}
          onLongPress={onComplete}
          style={styles.knob}
          testID="slide-knob"
        >
          {busy ? <ActivityIndicator color={colors.nightSoft} /> : <Feather name="chevron-right" size={24} color={colors.nightSoft} />}
        </Pressable>
      </Animated.View>
      <AppText color={colors.surface} style={styles.label} numberOfLines={1}>
        {busy && busyLabel ? busyLabel : label}
      </AppText>
      {width === 0 ? null : null}
    </View>
  );
}

const styles = StyleSheet.create({
  track: {
    alignSelf: 'stretch',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: PADDING,
    borderRadius: 32,
    backgroundColor: colors.nightSoft,
  },
  trackLocked: { opacity: 0.6 },
  knobWrap: { width: KNOB, height: KNOB },
  knob: { width: KNOB, height: KNOB, borderRadius: KNOB / 2, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
  label: { flex: 1, fontFamily: fonts.bold, fontSize: 16, lineHeight: 22 },
});
