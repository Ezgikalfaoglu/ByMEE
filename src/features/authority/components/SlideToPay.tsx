import { Feather } from '@expo/vector-icons';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Animated, Platform, Pressable, StyleSheet, View } from 'react-native';
import { Gesture, GestureDetector, GestureHandlerRootView } from 'react-native-gesture-handler';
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
 * The drag is a gesture-handler pan on the knob, so neither the stack's
 * back-swipe nor a scroll view can take it. The control hosts its own
 * GestureHandlerRootView, so it works without touching the app root.
 */
export function SlideToPay({ label, accessibilityHint, onComplete, busy = false, disabled = false, busyLabel }: SlideToPayProps) {
  const [, setWidth] = useState(0);
  const x = useRef(new Animated.Value(0)).current;
  const widthRef = useRef(0);
  const locked = busy || disabled;
  const completeRef = useRef(onComplete);
  completeRef.current = onComplete;
  const holdTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearHold = () => {
    if (holdTimer.current) clearTimeout(holdTimer.current);
    holdTimer.current = null;
  };
  useEffect(() => clearHold, []);

  const travel = () => Math.max(widthRef.current - KNOB - PADDING * 2, 1);
  const springBack = () => Animated.spring(x, { toValue: 0, useNativeDriver: false }).start();

  const pan = useMemo(
    () =>
      Gesture.Pan()
        .enabled(!locked)
        .runOnJS(true)
        .activeOffsetX([-4, 4])
        .failOffsetY([-24, 24])
        .onBegin(() => {
          clearHold();
          holdTimer.current = setTimeout(() => {
            holdTimer.current = null;
            completeRef.current();
          }, HOLD_MS);
        })
        .onUpdate((e) => {
          if (Math.abs(e.translationX) > HOLD_TOLERANCE || Math.abs(e.translationY) > HOLD_TOLERANCE) clearHold();
          x.setValue(slideProgress(e.translationX, widthRef.current) * travel());
        })
        .onEnd((e) => {
          clearHold();
          if (slideProgress(e.translationX, widthRef.current) >= COMPLETE_AT) {
            x.setValue(travel());
            completeRef.current();
          } else {
            springBack();
          }
        })
        .onFinalize((_e, success) => {
          clearHold();
          if (!success) springBack();
        }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [locked],
  );

  return (
    <GestureHandlerRootView style={styles.root}>
    <View
      style={[styles.track, locked && styles.trackLocked]}
      onLayout={(e) => {
        widthRef.current = e.nativeEvent.layout.width;
        setWidth(e.nativeEvent.layout.width);
      }}
      testID="slide-to-pay"
      accessibilityState={{ disabled: locked, busy }}
    >
      {Platform.OS === 'web' ? (
        // Web build (Expo web / browser demo): the pan did not react to a mouse in the 17 Dec test,
        // so the accessible alternative is the way in: hold the knob for 2 seconds.
        <Pressable
          style={styles.knob}
          accessibilityRole="button"
          accessibilityLabel={label}
          accessibilityHint={accessibilityHint}
          accessibilityState={{ disabled: locked, busy }}
          disabled={locked}
          delayLongPress={HOLD_MS}
          onLongPress={() => completeRef.current()}
          testID="slide-knob"
        >
          {busy ? <ActivityIndicator color={colors.nightSoft} /> : <Feather name="chevron-right" size={24} color={colors.nightSoft} />}
        </Pressable>
      ) : (
      <GestureDetector gesture={pan}>
        <Animated.View
          style={[styles.knob, { transform: [{ translateX: x }] }]}
          accessible
          accessibilityRole="button"
          accessibilityLabel={label}
          accessibilityHint={accessibilityHint}
          accessibilityState={{ disabled: locked, busy }}
          accessibilityActions={[{ name: 'activate', label }]}
          onAccessibilityAction={(e) => {
            if (e.nativeEvent.actionName === 'activate' && !locked) completeRef.current();
          }}
          testID="slide-knob"
        >
          {busy ? <ActivityIndicator color={colors.nightSoft} /> : <Feather name="chevron-right" size={24} color={colors.nightSoft} />}
        </Animated.View>
      </GestureDetector>
      )}
      <AppText color={colors.surface} style={styles.label} numberOfLines={1}>
        {busy && busyLabel ? busyLabel : label}
      </AppText>
    </View>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  root: { alignSelf: 'stretch' },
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
