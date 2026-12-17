import { useRef, type ComponentRef, type ReactNode } from 'react';
import { View, type GestureResponderEvent, type ViewProps } from 'react-native';

/**
 * A 0–100 track you can drag or tap (17 Dec: the sliders on Decision twin only took a tap, measured
 * against a fixed 318 px, so they did not move with the finger or the mouse). The value follows the
 * finger while it moves; `onDone` runs once when it is let go (that is when the choice is saved).
 * Holds the gesture, so the page does not scroll while you drag.
 */
type Props = Omit<ViewProps, 'children'> & {
  value: number;
  onMove: (value: number) => void;
  onDone: (value: number) => void;
  children: ReactNode;
};

export function DragTrack({ value, onMove, onDone, children, ...rest }: Props) {
  const ref = useRef<ComponentRef<typeof View>>(null);
  const box = useRef({ x: 0, width: 0 });
  const last = useRef(value);

  const toValue = (pageX: number) => {
    const { x, width } = box.current;
    if (width <= 0) return last.current;
    return Math.round(Math.max(0, Math.min(1, (pageX - x) / width)) * 100);
  };
  const move = (e: GestureResponderEvent) => {
    const v = toValue(e.nativeEvent.pageX);
    if (v !== last.current) {
      last.current = v;
      onMove(v);
    }
  };
  const measure = (then: () => void) =>
    ref.current?.measureInWindow((x: number, _y: number, width: number) => {
      box.current = { x, width };
      then();
    });

  return (
    <View
      ref={ref}
      accessible
      {...rest}
      onLayout={() => measure(() => undefined)}
      onStartShouldSetResponder={() => true}
      onMoveShouldSetResponder={() => true}
      onResponderTerminationRequest={() => false}
      onResponderGrant={(e) => {
        last.current = value;
        const pageX = e.nativeEvent.pageX;
        // Measure again (the page may have scrolled), then jump to where the finger landed.
        measure(() => {
          const v = toValue(pageX);
          last.current = v;
          onMove(v);
        });
      }}
      onResponderMove={move}
      onResponderRelease={(e) => {
        move(e);
        onDone(last.current);
      }}
      onResponderTerminate={() => onDone(last.current)}
    >
      {children}
    </View>
  );
}
