import { Image, View } from 'react-native';

/**
 * The half face peeking from an edge: Beemy's signature on quiet screens (empty lists, errors), the
 * same cut-off Beemy as on Home (21 Dec, v5).
 */
const FACE = { fx: 0.534, fy: 0.474 };
export function PeekBeemy({ size = 120, tint = '#ECE8FF' }: { size?: number; tint?: string }) {
  const w = size * 2.1;
  const h = w * 0.876;
  return (
    <View style={{ width: size, height: size * 0.86, borderRadius: size * 0.24, backgroundColor: tint, overflow: 'hidden' }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" testID="peek-beemy">
      <Image source={require('@/features/start-profile/assets/mascot-home.png')} style={{ position: 'absolute', width: w, height: h, left: size * 0.62 - FACE.fx * w, top: size * 0.5 - FACE.fy * h }} />
    </View>
  );
}
