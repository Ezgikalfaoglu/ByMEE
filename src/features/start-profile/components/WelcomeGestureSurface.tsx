import { useRef, type ReactNode } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';

export type WelcomeGestureSurfaceProps = {
  children: ReactNode;
  style: StyleProp<ViewStyle>;
  onSwipe: (dx: number, dy: number) => void;
};

/** Native touches remain available to the enclosing vertical ScrollView. */
export default function WelcomeGestureSurface({ children, style, onSwipe }: WelcomeGestureSurfaceProps) {
  const start = useRef<{ x: number; y: number } | null>(null);
  return <View style={style}
    onTouchStart={event => { const touch = event.nativeEvent.changedTouches[0] ?? event.nativeEvent; start.current = { x: touch.pageX, y: touch.pageY }; }}
    onTouchEnd={event => {
      const touch = event.nativeEvent.changedTouches[0] ?? event.nativeEvent;
      const origin = start.current;
      start.current = null;
      if (origin) onSwipe(touch.pageX - origin.x, touch.pageY - origin.y);
    }}
    onTouchCancel={() => { start.current = null; }}>
    {children}
  </View>;
}
