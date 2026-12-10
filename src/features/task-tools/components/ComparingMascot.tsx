import { Image } from 'react-native';

/**
 * Beemy in the Comparing mood (24, 25), exported from the Figma component "Beemy/Karşılaştırıyor".
 * The shared <Mascot mood tinted /> (BM-010, Melike) replaces it later. Decorative: hidden from screen readers.
 */
export function ComparingMascot({ width = 120, height = 105 }: { width?: number; height?: number }) {
  return (
    <Image
      source={require('../assets/beemy-comparing.png')}
      style={{ width, height }}
      resizeMode="contain"
      accessible={false}
      accessibilityElementsHidden
      importantForAccessibility="no"
    />
  );
}
