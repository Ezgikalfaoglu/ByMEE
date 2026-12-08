import { Feather } from '@expo/vector-icons';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import { colors } from '@/theme';

/** Press and hold this long to confirm (BM-047 "Hold for 2 seconds"). */
export const HOLD_MS = 2000;
const TICK_MS = 50;

export type HoldToStopButtonProps = {
  /** Screen-reader label, e.g. "Stop everything. Press and hold for 2 seconds". */
  label: string;
  onConfirm: () => void;
  /** Spinner instead of the icon while the stop runs. */
  busy?: boolean;
  disabled?: boolean;
  holdMs?: number;
  testID?: string;
};

/**
 * The big red stop button of 40: a 190 px danger circle on a soft 250 px disc.
 * While the finger holds it, a ring grows from the button to the disc edge and
 * fills in `holdMs`; letting go earlier resets it and nothing happens. Screen
 * readers get the same result with "activate" (double-tap and hold).
 */
export function HoldToStopButton({ label, onConfirm, busy = false, disabled = false, holdMs = HOLD_MS, testID = 'hold-to-stop' }: HoldToStopButtonProps) {
  const [progress, setProgress] = useState(0);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);
  const startedAt = useRef<number | null>(null);
  const fired = useRef(false);

  const clear = useCallback(() => {
    if (timer.current) clearInterval(timer.current);
    timer.current = null;
    startedAt.current = null;
  }, []);

  const release = useCallback(() => {
    clear();
    setProgress(0);
  }, [clear]);

  const begin = useCallback(() => {
    if (disabled || busy || timer.current) return;
    fired.current = false;
    startedAt.current = Date.now();
    setProgress(0.02);
    timer.current = setInterval(() => {
      const elapsed = Date.now() - (startedAt.current ?? Date.now());
      const next = Math.min(1, elapsed / holdMs);
      setProgress(next);
      if (next >= 1 && !fired.current) {
        fired.current = true;
        clear();
        onConfirm();
      }
    }, TICK_MS);
  }, [busy, clear, disabled, holdMs, onConfirm]);

  useEffect(() => clear, [clear]);

  const ringScale = 0.76 + 0.24 * progress;

  return (
    <View style={styles.wrap} testID={`${testID}-wrap`}>
      <View style={styles.disc} />
      <View
        pointerEvents="none"
        style={[styles.ring, { transform: [{ scale: ringScale }], opacity: progress > 0 ? 1 : 0 }]}
        testID={`${testID}-ring`}
        accessibilityElementsHidden
        importantForAccessibility="no"
      />
      <Pressable
        onPressIn={begin}
        onPressOut={release}
        disabled={disabled || busy}
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityState={{ disabled: disabled || busy, busy }}
        accessibilityActions={[{ name: 'activate', label }]}
        onAccessibilityAction={(e) => {
          if (e.nativeEvent.actionName === 'activate' && !disabled && !busy) onConfirm();
        }}
        style={({ pressed }) => [styles.button, pressed && styles.pressed, (disabled || busy) && styles.disabled]}
        testID={testID}
      >
        {busy ? <ActivityIndicator color={colors.surface} size="large" /> : <Feather name="square" size={72} color={colors.surface} />}
      </Pressable>
    </View>
  );
}

const DISC = 250;
const BUTTON = 190;

const styles = StyleSheet.create({
  wrap: { width: DISC, height: DISC, alignItems: 'center', justifyContent: 'center', alignSelf: 'center' },
  disc: { position: 'absolute', width: DISC, height: DISC, borderRadius: DISC / 2, backgroundColor: colors.danger, opacity: 0.12 },
  ring: { position: 'absolute', width: DISC, height: DISC, borderRadius: DISC / 2, borderWidth: 6, borderColor: colors.danger },
  button: {
    width: BUTTON,
    height: BUTTON,
    borderRadius: BUTTON / 2,
    backgroundColor: colors.danger,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#292470',
    shadowOpacity: 0.3,
    shadowRadius: 15,
    shadowOffset: { width: 0, height: 14 },
    elevation: 10,
  },
  pressed: { transform: [{ scale: 0.97 }] },
  disabled: { opacity: 0.6 },
});
