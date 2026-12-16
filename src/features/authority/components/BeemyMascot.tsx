import { Image, StyleSheet } from 'react-native';

/**
 * Beemy mascot, exported from the Figma components "Beemy/Düşünüyor",
 * "Beemy/Dinliyor" and "Beemy/Onay bekliyor" with the mood colour on (task and status screens). Only the
 * moods Berfin's screens need live here; the shared <Mascot mood tinted />
 * component (BM-010, Melike) replaces it later.
 */
export type MascotMood = 'thinking' | 'listening' | 'waiting' | 'asking' | 'researching' | 'noResult' | 'done' | 'remembering' | 'approved';

const images: Record<MascotMood, number> = {
  thinking: require('../assets/beemy-thinking.png'),
  listening: require('../../assistant/assets/beemy-listening.png'),
  /** "Beemy/Onay bekliyor": Waiting for approval, orange. */
  waiting: require('../assets/beemy-waiting.png'),
  /** "Beemy/Bilgi istiyor": Asking, yellow. */
  asking: require('../assets/beemy-asking.png'),
  /** "Beemy/Araştırıyor": Researching, sky blue. */
  researching: require('../../assistant/assets/beemy-researching.png'),
  /** "Beemy/Sonuç yok": No result, grey (42). */
  noResult: require('../assets/beemy-noresult.png'),
  /** "Beemy/Tamamlandı": Done, green (44). */
  done: require('../assets/beemy-done.png'),
  /** "Beemy/Hatırlıyor" in its original colour (45 is a main screen). */
  remembering: require('../assets/beemy-remembering.png'),
  /** "Beemy/Onaylandı": Approved, green (46). */
  approved: require('../assets/beemy-approved.png'),
};

/** Decorative by default (rule: "Decorative for screen readers unless the story gives a label"). */
export function BeemyMascot({ mood, width = 120, height = 105 }: { mood: MascotMood; width?: number; height?: number }) {
  return (
    <Image
      source={images[mood]}
      style={[styles.image, { width, height }]}
      resizeMode="contain"
      accessible={false}
      accessibilityElementsHidden
      importantForAccessibility="no"
    />
  );
}

const styles = StyleSheet.create({
  image: { width: 120, height: 105 },
});
