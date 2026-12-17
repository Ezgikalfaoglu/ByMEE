/**
 * Pictures of a found option to swipe through (living room, kitchen, sea
 * view…). A picture with a `uri` shows a real sample photo (Unsplash, free to
 * use) with a "Sample photo" note, so nobody takes it for the named place itself.
 * Without a uri, or when the photo cannot load (offline, blocked network), the
 * picture is drawn in the app's own colours with its caption.
 * Arrows on the sides help on the web, where you can't swipe with a mouse.
 */
import { Feather } from '@expo/vector-icons';
import { useRef, useState, type ComponentRef } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, View, type LayoutChangeEvent, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';
import { AppText } from '@/components';
import { colors, fonts, spacing } from '@/theme';
import type { OptionKind, OptionPhoto } from '../data/plan.mock';

const TINTS: Record<OptionKind, string[]> = {
  hotel: [colors.infoSoft, colors.cream, colors.successSoft, colors.primarySoft],
  home: [colors.primarySoft, colors.cream, colors.infoSoft, colors.successSoft],
  table: [colors.cream, colors.primarySoft, colors.successSoft, colors.infoSoft],
  bus: [colors.successSoft, colors.infoSoft, colors.cream, colors.primarySoft],
  job: [colors.primarySoft, colors.infoSoft, colors.cream, colors.successSoft],
  letter: [colors.primarySoft, colors.cream, colors.infoSoft, colors.successSoft],
};
const GLOWS = [colors.violet, colors.sun, colors.blue, colors.mint];

export type GalleryTexts = { photo: (n: number, total: number) => string; prev: string; next: string; sample?: string };

export function PhotoGallery({ kind, photos, texts, height = 200 }: { kind: OptionKind; photos: OptionPhoto[]; texts: GalleryTexts; height?: number }) {
  const [width, setWidth] = useState(0);
  const [index, setIndex] = useState(0);
  // Photos that could not load fall back to the drawn picture.
  const [failed, setFailed] = useState<Record<number, true>>({});
  const scroller = useRef<ComponentRef<typeof ScrollView>>(null);
  if (!photos.length) return null;

  const onLayout = (e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width);
  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    if (!width) return;
    const next = Math.round(e.nativeEvent.contentOffset.x / width);
    if (next !== index) setIndex(Math.max(0, Math.min(photos.length - 1, next)));
  };
  const go = (to: number) => {
    const target = Math.max(0, Math.min(photos.length - 1, to));
    setIndex(target);
    scroller.current?.scrollTo({ x: target * width, animated: true });
  };
  const tints = TINTS[kind];

  return (
    <View style={[styles.wrap, { height }]} onLayout={onLayout} testID="photo-gallery">
      <ScrollView ref={scroller} horizontal pagingEnabled showsHorizontalScrollIndicator={false} onScroll={onScroll} scrollEventThrottle={32}>
        {photos.map((photo, i) => (
          <View
            key={`${photo.caption}-${i}`}
            style={[styles.photo, { width: width || 1, height, backgroundColor: tints[i % tints.length] }]}
            accessible
            accessibilityLabel={`${photo.caption}, ${texts.photo(i + 1, photos.length)}`}
            testID={`photo-${i}`}
          >
            <View
              style={[
                styles.glow,
                {
                  backgroundColor: GLOWS[i % GLOWS.length],
                  width: height * 0.9,
                  height: height * 0.9,
                  borderRadius: height * 0.45,
                  top: -height * 0.25,
                  right: -height * 0.15,
                },
              ]}
            />
            <View
              style={[
                styles.glow,
                {
                  backgroundColor: GLOWS[(i + 2) % GLOWS.length],
                  width: height * 0.5,
                  height: height * 0.5,
                  borderRadius: height * 0.25,
                  bottom: -height * 0.15,
                  left: -height * 0.1,
                },
              ]}
            />
            <View style={styles.iconCircle}>
              <Feather name={photo.icon} size={34} color={colors.nightSoft} />
            </View>
            {photo.uri && !failed[i] ? (
              <>
                <Image
                  source={{ uri: photo.uri }}
                  style={StyleSheet.absoluteFill}
                  resizeMode="cover"
                  onError={() => setFailed((f) => ({ ...f, [i]: true }))}
                  accessibilityIgnoresInvertColors
                  testID={`photo-image-${i}`}
                />
                {texts.sample ? (
                  <View style={styles.sample} pointerEvents="none">
                    <AppText style={styles.sampleText}>{texts.sample}</AppText>
                  </View>
                ) : null}
              </>
            ) : null}
            <View style={styles.caption}>
              <AppText style={styles.captionText}>{photo.caption}</AppText>
            </View>
          </View>
        ))}
      </ScrollView>

      <View style={styles.counter} pointerEvents="none">
        <AppText style={styles.counterText}>{texts.photo(index + 1, photos.length)}</AppText>
      </View>
      {photos.length > 1 ? (
        <>
          <Arrow side="left" label={texts.prev} disabled={index === 0} onPress={() => go(index - 1)} />
          <Arrow side="right" label={texts.next} disabled={index === photos.length - 1} onPress={() => go(index + 1)} />
          <View style={styles.dots} pointerEvents="none">
            {photos.map((_, i) => (
              <View key={i} style={[styles.dot, i === index && styles.dotOn]} />
            ))}
          </View>
        </>
      ) : null}
    </View>
  );
}

function Arrow({ side, label, disabled, onPress }: { side: 'left' | 'right'; label: string; disabled: boolean; onPress: () => void }) {
  if (disabled) return null;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={8}
      style={[styles.arrow, side === 'left' ? { left: spacing.sm } : { right: spacing.sm }]}
      testID={`photo-${side === 'left' ? 'prev' : 'next'}`}
    >
      <Feather name={side === 'left' ? 'chevron-left' : 'chevron-right'} size={18} color={colors.ink} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  wrap: { borderRadius: 24, overflow: 'hidden', backgroundColor: colors.primarySoft },
  photo: { alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  glow: { position: 'absolute', opacity: 0.35 },
  sample: { position: 'absolute', left: spacing.sm, top: spacing.sm, backgroundColor: 'rgba(27,21,48,0.55)', borderRadius: 10, paddingHorizontal: 8, paddingVertical: 3 },
  sampleText: { color: '#FFFFFF', fontSize: 11, fontFamily: fonts.medium },
  iconCircle: {
    width: 76,
    height: 76,
    borderRadius: 38,
    backgroundColor: 'rgba(255,255,255,0.75)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  caption: {
    position: 'absolute',
    left: spacing.md,
    bottom: spacing.md,
    backgroundColor: colors.surface,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  captionText: { fontFamily: fonts.semibold, fontSize: 12, lineHeight: 16, color: colors.ink },
  counter: {
    position: 'absolute',
    top: spacing.sm,
    right: spacing.sm,
    backgroundColor: 'rgba(27,21,48,0.55)',
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  counterText: { fontFamily: fonts.semibold, fontSize: 11, lineHeight: 15, color: colors.surface },
  arrow: {
    position: 'absolute',
    top: '50%',
    marginTop: -16,
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: 'rgba(255,255,255,0.9)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  dots: { position: 'absolute', bottom: spacing.md, right: spacing.md, flexDirection: 'row', gap: 4 },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.6)' },
  dotOn: { backgroundColor: colors.surface, width: 14 },
});
