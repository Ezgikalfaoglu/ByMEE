import { Feather } from '@expo/vector-icons';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Animated, PanResponder, StyleSheet, View } from 'react-native';
import { AppText } from '@/components';
import { colors, fonts } from '@/theme';

export const KNOB = 52;
const PADDING = 6;
/** The knob has to reach this share of the track; releasing earlier springs it back. */
export const COMPLETE_AT = 0.9;
/** Accessible alternative: hold the knob this long without moving. */
export const HOLD_MS = 2000;
const HOLD_TOLERANCE = 8;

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
 * alternatives: hold the knob for 2 seconds without moving, or activate it
 * with a screen reader (double-tap).
 *
 * The knob itself is the gesture target (capture phase), so no inner button
 * can swallow the drag.
 */
export function SlideToPay({ label, accessibilityHint, onComplete, busy = false, disabled = false, busyLabel }: SlideToPayProps) {
  const [, setWidth] = useState(0);
  const x = useRef(new Animated.Value(0)).current;
  const widthRef = useRef(0);
  const locked = busy || disabled;
  const lockedRef = useRef(locked);
  lockedRef.current = locked;
  const completeRef = useRef(onComplete);
  completeRef.current = onComplete;
  const holdTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearHold = () => {
    if (holdTimer.current) clearTimeout(holdTimer.current);
    holdTimer.current = null;
  };
  useEffect(() => clearHold, []);

  const springBack = () => Animated.spring(x, { toValue: 0, useNativeDriver: false }).start();

  const pan = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => !lockedRef.current,
        onStartShouldSetPanResponderCapture: () => !lockedRef.current,
        onMoveShouldSetPanResponder: () => !lockedRef.current,
        onMoveShouldSetPanResponderCapture: () => !lockedRef.current,
        onPanResponderTerminationRequest: () => false,
        onPanResponderGrant: () => {
          clearHold();
          holdTimer.current = setTimeout(() => {
            holdTimer.current = null;
            completeRef.current();
          }, HOLD_MS);
        },
        onPanResponderMove: (_e, g) => {
          if (Math.abs(g.dx) > HOLD_TOLERANCE || Math.abs(g.dy) > HOLD_TOLERANCE) clearHold();
          const travel = Math.max(widthRef.current - KNOB - PADDING * 2, 1);
          x.setValue(slideProgress(g.dx, widthRef.current) * travel);
        },
        onPanResponderRelease: (_e, g) => {
          const held = holdTimer.current === null && Math.abs(g.dx) <= HOLD_TOLERANCE;
          clearHold();
          if (slideProgress(g.dx, widthRef.current) >= COMPLETE_AT) {
            x.setValue(Math.max(widthRef.current - KNOB - PADDING * 2, 0));
            completeRef.current();
          } else {
            springBack();
            void held; // the hold already completed in the timer when it ran out
          }
        },
        onPanResponderTerminate: () => {
          clearHold();
          springBack();
        },
      }),
    [x],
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
      <Animated.View
        {...pan.panHandlers}
        style={[styles.knob, { transform: [{ translateX: x }] }]}
        accessible
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityHint={accessibilityHint}
        accessibilityState={{ disabled: locked, busy }}
        accessibilityActions={[{ name: 'activate', label }]}
        onAccessibilityAction={(e) => {
          if (e.nativeEvent.actionName === 'activate' && !lockedRef.current) completeRef.current();
        }}
        testID="slide-knob"
      >
        {busy ? <ActivityIndicator color={colors.nightSoft} /> : <Feather name="chevron-right" size={24} color={colors.nightSoft} />}
      </Animated.View>
      <AppText color={colors.surface} style={styles.label} numberOfLines={1}>
        {busy && busyLabel ? busyLabel : label}
      </AppText>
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
  knob: { width: KNOB, height: KNOB, borderRadius: KNOB / 2, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
  label: { flex: 1, fontFamily: fonts.bold, fontSize: 16, lineHeight: 22 },
});
