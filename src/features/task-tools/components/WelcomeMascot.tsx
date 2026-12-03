import { Image } from 'react-native';

/**
 * Beemy in the Welcome mood, original purple-blue colour (main screens), exported from the Figma
 * component "Beemy/Karşılama". The shared <Mascot mood tinted={false} /> (BM-010, Melike) replaces it later.
 * Decorative: hidden from screen readers.
 */
export function WelcomeMascot({ width = 130, height = 114 }: { width?: number; height?: number }) {
  return (
    <Image
      source={require('../assets/beemy-welcome.png')}
      style={{ width, height }}
      resizeMode="contain"
      accessible={false}
      accessibilityElementsHidden
      importantForAccessibility="no"
    />
  );
}
